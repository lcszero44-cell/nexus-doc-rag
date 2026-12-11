# ⚡ Nexus Doc RAG

**Assistente Inteligente de Documentos Corporativos com RAG Híbrido (Gemini Flash + Ollama Local) e Citações Exatas de Página.**  
*Intelligent Enterprise Document Assistant with Hybrid RAG (Gemini Flash + Local Ollama) and Exact Clickable Page Citations.*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0ea5e9?style=for-the-badge&logo=github)](https://lcszero44-cell.github.io/nexus-doc-rag/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Hybrid AI](https://img.shields.io/badge/IA%20H%C3%ADbrida-Gemini%20Flash%20%2B%20Ollama-6366f1?style=for-the-badge)](https://ai.google.dev/)

> 🔗 **Teste agora no navegador (sem instalar nada):** [https://lcszero44-cell.github.io/nexus-doc-rag/](https://lcszero44-cell.github.io/nexus-doc-rag/)

---

## 🇧🇷 Português

### 🎯 Visão Geral

O **Nexus Doc RAG** elimina horas de leitura manual de contratos, políticas internas, manuais e relatórios financeiros. Você arrasta arquivos **PDF, TXT ou MD**, faz perguntas em linguagem natural e recebe respostas executivas em segundos — **citando exatamente o arquivo e a página da fonte** em botões clicáveis que abrem o texto original destacado no Inspetor Lateral.

### ✨ Principais Diferenciais

- **IA Híbrida em Cascata Automática (Nuvem → Local → Extrativo):**
  1. **Tier 1 (Nuvem):** Google **Gemini Flash API** (`gemini-2.5-flash`) via `GEMINI_API_KEY` ou BYOK no navegador.
  2. **Tier 2 (Local Offline):** Fallback automático para **Ollama** (`qwen3.5:4b`, `llama3`, `llama3.2`) caso esteja sem internet ou sem chave de nuvem.
  3. **Tier 3 (Extrativo Grounded):** Motor determinístico baseado nos chunks recuperados caso nenhum LLM esteja ativo — zero alucinação e zero crashes.
- **Busca Vetorial Leve sem Docker:** Persistência em **SQLite** + busca híbrida **FAISS (`IndexFlatIP`) / NumPy Cosine + BM25** com rastreamento exato de número de página.
- **Interface Executiva Dark Mode + Glassmorphism:** Upload arrasta-e-solta, filtro por documento, tema Claro/Escuro e **Inspetor de Citação Exata** com navegação entre páginas.
- **Modo Duplo (Local FastAPI + GitHub Pages):** A pasta `/docs` funciona 100% no navegador (com 3 documentos corporativos pré-carregados, leitor de PDF via PDF.js e opção **BYOK** para colar sua chave Gemini no `localStorage`).
- **Instalação em 1 Clique (Windows):** Basta executar `Iniciar_Nexus_Doc_RAG.bat`.

---

### 🏗️ Arquitetura do Sistema

```mermaid
flowchart TD
    U["Usuário / Navegador (Executive Dark UI)"] -->|Upload PDF/TXT/MD| M{Modo de Execução}
    U -->|Pergunta + Opcional BYOK| M

    M -->|Online: GitHub Pages| W["Browser RAG Engine (Pure JS + PDF.js + BM25)"]
    W -->|Com Chave BYOK| G1["Google Gemini 2.5 Flash API"]
    W -->|Sem Chave| E1["Síntese Extrativa Grounded"]

    M -->|Local: FastAPI :8000| API["FastAPI Backend (backend/main.py)"]
    API --> ING["RAG Engine: pypdf + Chunker + SQLite + FAISS/BM25"]
    ING -->|Top-K Chunks + Página Exata| RTR["Hybrid LLM Router (backend/llm_router.py)"]

    RTR -->|1. Tier Cloud| G2["Gemini Flash API (GEMINI_API_KEY)"]
    RTR -->|2. Fallback Offline| OL["Ollama Local (qwen3.5:4b / llama3)"]
    RTR -->|3. Fallback Seguro| E2["RAG Extrativo Local"]

    G2 & OL & E2 & G1 & E1 -->|Resposta + Citações Clicáveis| U
```

---

### 🚀 Como Instalar e Rodar Localmente

#### Opção 1 — 1 Clique no Windows (Recomendado)
1. Clone o repositório:
   ```bash
   git clone https://github.com/lcszero44-cell/nexus-doc-rag.git
   cd nexus-doc-rag
   ```
2. Dê um duplo clique em **`Iniciar_Nexus_Doc_RAG.bat`**.
   - Ele cria automaticamente o `.venv`, instala as dependências, gera o `.env`, inicia o FastAPI em `http://127.0.0.1:8000` e abre o navegador.

#### Opção 2 — Terminal (Windows / Linux / macOS)
```bash
git clone https://github.com/lcszero44-cell/nexus-doc-rag.git
cd nexus-doc-rag

python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# (Opcional) Edite .env e adicione sua GEMINI_API_KEY

uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
Acesse **`http://127.0.0.1:8000`** no navegador.

#### Configurando Fallback Offline (Ollama)
Para operar 100% offline com modelos locais:
```bash
ollama pull qwen3.5:4b
# ou
ollama pull llama3
```
O `HybridLLMRouter` detecta o servidor Ollama em `http://localhost:11434` automaticamente.

---

### 🔌 Endpoints da API (FastAPI)

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Status do motor vetorial, documentos e provedores LLM (Gemini/Ollama) |
| `GET` | `/api/documents` | Lista todos os documentos indexados |
| `POST` | `/api/upload` | Ingere, extrai páginas e indexa arquivo `.pdf`, `.txt`, `.md` ou `.csv` |
| `DELETE` | `/api/documents/{doc_id}` | Remove documento e reconstrói índice vetorial |
| `GET` | `/api/documents/{doc_id}/page/{page}` | Retorna o conteúdo integral da página exata para auditoria |
| `POST` | `/api/chat` | Executa busca híbrida + cascata LLM e retorna resposta com citações |

---

## 🇺🇸 English

### 🎯 Overview

**Nexus Doc RAG** is an Enterprise Document Assistant designed to eliminate manual searching across contracts, compliance policies, and financial reports. Upload **PDF, TXT, or MD** files and get grounded executive answers in seconds — complete with **clickable exact-page citations** that open the original highlighted source page.

### ✨ Key Features

- **Automatic Hybrid AI Cascade:** Google **Gemini Flash API** (`gemini-2.5-flash`) → automatic local offline fallback via **Ollama** (`qwen3.5:4b` / `llama3`) → zero-hallucination **Grounded Extractive Fallback**.
- **Lightweight Dockerless Vector Search:** Built with **SQLite + FAISS (`IndexFlatIP`) / NumPy Cosine + BM25** with exact page-number tracking.
- **Dual-Mode Architecture:** Runs natively on **FastAPI** locally and as a zero-install interactive **GitHub Pages** web app (`/docs`) with pre-loaded corporate documents + browser **BYOK** (Bring Your Own Key stored strictly in `localStorage`).
- **1-Click Windows Launcher:** Run `Iniciar_Nexus_Doc_RAG.bat` to auto-provision `.venv`, install dependencies, start the server, and launch the browser.

### 📁 Project Structure

```text
01-nexus-doc-rag/
├── backend/
│   ├── main.py              # FastAPI REST API + static UI serving
│   ├── rag_engine.py        # PDF/TXT parser, page chunker, SQLite + FAISS/BM25 search
│   └── llm_router.py        # Hybrid AI Cascade (Gemini Flash -> Ollama -> Extractive)
├── docs/                    # GitHub Pages standalone executive UI (HTML/CSS/JS)
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   ├── rag-browser.js       # Client-side RAG + PDF.js + BYOK Gemini integration
│   └── data/sample-docs.js  # Pre-loaded corporate sample documents
├── sample_docs/             # Matching sample documents for local FastAPI seeding
├── Iniciar_Nexus_Doc_RAG.bat
├── requirements.txt
├── .env.example
└── README.md
```

---

### 👨‍💻 Autor / Author

**Lucas Rocha** — Engenharia de IA & Automação de Processos  
🔗 GitHub: [@lcszero44-cell](https://github.com/lcszero44-cell)  
🌐 Demo Online: [https://lcszero44-cell.github.io/nexus-doc-rag/](https://lcszero44-cell.github.io/nexus-doc-rag/)
