"""
Agente IA Híbrida — Roteador Automático Cloud (Gemini Flash) -> Local (Ollama) -> Extrativo.
Garante alta velocidade na nuvem com privacidade e continuidade operacional offline.
"""

from __future__ import annotations

import os
import time
from typing import Any

import httpx

from backend.rag_engine import RetrievedChunk

try:
    from google import genai  # type: ignore

    HAS_GENAI_SDK = True
except Exception:
    genai = None
    HAS_GENAI_SDK = False


SYSTEM_PROMPT = """Você é o Nexus Doc RAG, um Assistente Inteligente de Documentos Corporativos de precisão executiva.

REGRAS CRÍTICAS:
1. Responda EXCLUSIVAMENTE com base nos trechos de documentos fornecidos no CONTEXTO abaixo.
2. NUNCA invente números, cláusulas, datas ou políticas que não estejam no contexto. Se a informação não constar nos documentos, informe claramente.
3. Para CADA afirmação factual, insira a citação exata no formato: [NomeDoArquivo, Pág. X].
4. Seja objetivo, executivo e estruturado (use tópicos quando listar cláusulas, métricas ou requisitos).
5. Responda no mesmo idioma da pergunta do usuário (padrão: Português do Brasil)."""


def build_rag_prompt(question: str, chunks: list[RetrievedChunk]) -> str:
    context_blocks: list[str] = []
    for idx, ch in enumerate(chunks, start=1):
        context_blocks.append(
            f"[TRECHO {idx} | Arquivo: {ch.filename} | Página: {ch.page} | Relevância: {int(ch.score * 100)}%]\n{ch.content}"
        )
    context_text = "\n\n---\n\n".join(context_blocks)
    return (
        f"{SYSTEM_PROMPT}\n\n"
        f"=== CONTEXTO RECUPERADO ===\n{context_text}\n=== FIM DO CONTEXTO ===\n\n"
        f"PERGUNTA DO USUÁRIO:\n{question}\n\n"
        f"RESPOSTA FUNDAMENTADA COM CITAÇÕES:"
    )


class HybridLLMRouter:
    def __init__(self) -> None:
        self.gemini_model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
        self.ollama_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
        raw_models = os.getenv("OLLAMA_MODELS", "qwen3.5:4b,llama3,llama3.2,mistral")
        self.ollama_preferred = [m.strip() for m in raw_models.split(",") if m.strip()]

    async def check_ollama_models(self) -> list[str]:
        try:
            async with httpx.AsyncClient(timeout=2.0) as client:
                resp = await client.get(f"{self.ollama_url}/api/tags")
                if resp.status_code == 200:
                    data = resp.json()
                    return [m.get("name", "") for m in data.get("models", []) if m.get("name")]
        except Exception:
            pass
        return []

    async def get_status(self) -> dict[str, Any]:
        env_key = bool(os.getenv("GEMINI_API_KEY", "").strip())
        ollama_models = await self.check_ollama_models()
        return {
            "gemini_configured": env_key,
            "gemini_model": self.gemini_model,
            "ollama_online": len(ollama_models) > 0,
            "ollama_models": ollama_models,
            "cascade_order": ["Gemini Flash API", "Ollama Local (qwen3.5:4b / llama3)", "Extractive RAG Fallback"],
        }

    async def _call_gemini(self, prompt: str, api_key: str) -> tuple[str, str]:
        models_to_try = [self.gemini_model, "gemini-2.5-flash", "gemini-2.0-flash"]
        seen: set[str] = set()
        unique_models = [m for m in models_to_try if not (m in seen or seen.add(m))]

        last_err: Exception | None = None

        # Prefer official google-genai SDK when available
        if HAS_GENAI_SDK and genai is not None:
            for model_name in unique_models:
                try:
                    client = genai.Client(api_key=api_key)
                    response = client.models.generate_content(model=model_name, contents=prompt)
                    text = getattr(response, "text", None)
                    if text and text.strip():
                        return text.strip(), model_name
                except Exception as exc:
                    last_err = exc

        # Clean REST fallback via httpx
        async with httpx.AsyncClient(timeout=30.0) as client:
            for model_name in unique_models:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
                try:
                    resp = await client.post(
                        url,
                        params={"key": api_key},
                        json={
                            "contents": [{"parts": [{"text": prompt}]}],
                            "generationConfig": {"temperature": 0.15, "maxOutputTokens": 1200},
                        },
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        candidates = data.get("candidates", [])
                        if candidates:
                            parts = candidates[0].get("content", {}).get("parts", [])
                            text = "".join(p.get("text", "") for p in parts).strip()
                            if text:
                                return text, model_name
                    else:
                        last_err = RuntimeError(f"Gemini HTTP {resp.status_code}: {resp.text[:200]}")
                except Exception as exc:
                    last_err = exc

        raise RuntimeError(f"Gemini indisponível: {last_err}")

    async def _call_ollama(self, prompt: str) -> tuple[str, str]:
        installed = await self.check_ollama_models()
        if not installed:
            raise RuntimeError("Ollama offline ou sem modelos instalados.")

        chosen = None
        for pref in self.ollama_preferred:
            for avail in installed:
                if avail == pref or avail.startswith(f"{pref}:") or pref.split(":")[0] == avail.split(":")[0]:
                    chosen = avail
                    break
            if chosen:
                break
        if not chosen:
            chosen = installed[0]

        async with httpx.AsyncClient(timeout=90.0) as client:
            resp = await client.post(
                f"{self.ollama_url}/api/generate",
                json={
                    "model": chosen,
                    "prompt": prompt,
                    "stream": False,
                    "options": {"temperature": 0.15},
                },
            )
            resp.raise_for_status()
            data = resp.json()
            text = (data.get("response") or "").strip()
            if not text:
                raise RuntimeError("Resposta vazia do Ollama.")
            return text, chosen

    def _extractive_fallback(self, question: str, chunks: list[RetrievedChunk]) -> str:
        if not chunks:
            return (
                "Não encontrei trechos relevantes na base de documentos atual para responder a essa pergunta. "
                "Tente reformular a consulta ou fazer upload do documento correspondente."
            )

        lines = [
            "**Resumo direto dos trechos mais relevantes encontrados na base documental:**\n",
        ]
        for ch in chunks[:3]:
            snippet = ch.content.replace("\n", " ").strip()
            if len(snippet) > 360:
                snippet = snippet[:357].rsplit(" ", 1)[0] + "..."
            lines.append(f"- {snippet} [{ch.filename}, Pág. {ch.page}]")

        lines.append(
            "\n> *Nota de execução:* Resposta gerada pelo motor **RAG Extrativo Local** (sem chave Gemini ou servidor Ollama ativo). "
            "Configure `GEMINI_API_KEY` ou inicie o **Ollama** (`qwen3.5:4b` / `llama3`) para síntese generativa completa."
        )
        return "\n".join(lines)

    async def generate_answer(
        self,
        question: str,
        chunks: list[RetrievedChunk],
        override_gemini_key: str | None = None,
        prefer_local: bool = False,
    ) -> dict[str, Any]:
        t0 = time.perf_counter()

        if not chunks:
            return {
                "answer": "Nenhum documento ou trecho correspondente foi encontrado para sua pergunta. Faça upload de um PDF/TXT ou selecione outro documento.",
                "provider": "rag-empty",
                "model": "none",
                "fallback_used": False,
                "latency_ms": int((time.perf_counter() - t0) * 1000),
            }

        prompt = build_rag_prompt(question, chunks)
        api_key = (override_gemini_key or "").strip() or os.getenv("GEMINI_API_KEY", "").strip()
        fallback_reason: str | None = None

        # Tier 1: Gemini Flash (unless user explicitly requested local-only)
        if api_key and not prefer_local:
            try:
                answer, used_model = await self._call_gemini(prompt, api_key)
                return {
                    "answer": answer,
                    "provider": "gemini-cloud",
                    "model": used_model,
                    "fallback_used": False,
                    "latency_ms": int((time.perf_counter() - t0) * 1000),
                }
            except Exception as exc:
                fallback_reason = str(exc)

        # Tier 2: Ollama Local Fallback
        try:
            answer, used_model = await self._call_ollama(prompt)
            return {
                "answer": answer,
                "provider": "ollama-local",
                "model": used_model,
                "fallback_used": bool(fallback_reason),
                "fallback_reason": fallback_reason,
                "latency_ms": int((time.perf_counter() - t0) * 1000),
            }
        except Exception as exc:
            if not fallback_reason:
                fallback_reason = str(exc)

        # Tier 3: Grounded Extractive RAG Fallback
        answer = self._extractive_fallback(question, chunks)
        return {
            "answer": answer,
            "provider": "extractive-local",
            "model": "bm25+vector-extractive",
            "fallback_used": True,
            "fallback_reason": fallback_reason,
            "latency_ms": int((time.perf_counter() - t0) * 1000),
        }
