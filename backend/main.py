"""
Nexus Doc RAG — FastAPI Application
Serve a API REST de RAG Híbrido e a interface executiva localizada em /docs.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.llm_router import HybridLLMRouter
from backend.rag_engine import RAGEngine

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DOCS_DIR = BASE_DIR / "docs"
SAMPLE_DOCS_DIR = BASE_DIR / "sample_docs"
DB_PATH = BASE_DIR / "data" / "nexus_rag.db"

app = FastAPI(
    title="Nexus Doc RAG API",
    description="Assistente Inteligente de Documentos Corporativos com RAG Híbrido (Gemini Flash + Ollama) e Citações Exatas de Página.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

rag_engine = RAGEngine(db_path=DB_PATH)
llm_router = HybridLLMRouter()


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=2000)
    top_k: int = Field(default=5, ge=1, le=10)
    doc_id: str | None = None
    prefer_local: bool = False


@app.on_event("startup")
def on_startup() -> None:
    rag_engine.seed_sample_docs(SAMPLE_DOCS_DIR)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    llm_status = await llm_router.get_status()
    docs = rag_engine.list_documents()
    return {
        "status": "online",
        "mode": "local-fastapi",
        "vector_engine": rag_engine.engine_backend,
        "documents_count": len(docs),
        "chunks_count": sum(d["chunk_count"] for d in docs),
        "llm": llm_status,
    }


@app.get("/api/documents")
async def list_documents() -> dict[str, Any]:
    return {"documents": rag_engine.list_documents()}


@app.post("/api/upload")
async def upload_document(file: UploadFile = File(...)) -> dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")

    ext = Path(file.filename).suffix.lower()
    if ext not in {".pdf", ".txt", ".md", ".csv"}:
        raise HTTPException(
            status_code=400,
            detail=f"Formato '{ext}' não suportado. Envie arquivos PDF, TXT ou MD.",
        )

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="O arquivo enviado está vazio.")
    if len(raw_bytes) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Arquivo excede o limite de 25 MB.")

    doc_meta = rag_engine.ingest_document(file.filename, raw_bytes)
    return {"status": "indexed", "document": doc_meta}


@app.delete("/api/documents/{doc_id}")
async def delete_document(doc_id: str) -> dict[str, Any]:
    removed = rag_engine.delete_document(doc_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    return {"status": "deleted", "doc_id": doc_id}


@app.get("/api/documents/{doc_id}/page/{page_number}")
async def get_document_page(doc_id: str, page_number: int) -> dict[str, Any]:
    page_data = rag_engine.get_page(doc_id, page_number)
    if not page_data:
        raise HTTPException(status_code=404, detail="Página ou documento não encontrado.")
    return page_data


@app.post("/api/chat")
async def chat(
    payload: ChatRequest,
    x_gemini_api_key: str | None = Header(default=None, alias="X-Gemini-Api-Key"),
) -> dict[str, Any]:
    chunks = rag_engine.search(payload.question, top_k=payload.top_k, doc_id=payload.doc_id)
    llm_result = await llm_router.generate_answer(
        question=payload.question,
        chunks=chunks,
        override_gemini_key=x_gemini_api_key,
        prefer_local=payload.prefer_local,
    )

    citations = [
        {
            "id": idx + 1,
            "doc_id": ch.doc_id,
            "filename": ch.filename,
            "page": ch.page,
            "score": ch.score,
            "excerpt": ch.content,
        }
        for idx, ch in enumerate(chunks)
    ]

    return {
        "answer": llm_result["answer"],
        "provider": llm_result["provider"],
        "model": llm_result["model"],
        "fallback_used": llm_result.get("fallback_used", False),
        "fallback_reason": llm_result.get("fallback_reason"),
        "latency_ms": llm_result["latency_ms"],
        "citations": citations,
    }


# Serve the Executive UI from /docs so Local FastAPI and GitHub Pages share the exact same UI
if DOCS_DIR.exists():
    app.mount("/", StaticFiles(directory=str(DOCS_DIR), html=True), name="static")
else:

    @app.get("/")
    async def root_fallback() -> dict[str, str]:
        return {"message": "Nexus Doc RAG API is running. Place frontend files in /docs."}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "backend.main:app",
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "8000")),
        reload=False,
    )
