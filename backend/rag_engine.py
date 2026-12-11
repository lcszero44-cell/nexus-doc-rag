"""
Agente Arquiteto de RAG — Motor de Ingestão, Chunking e Busca Vetorial Leve
Suporta PDF e TXT/MD com rastreamento exato de página, persistência em SQLite
e busca vetorial híbrida (FAISS + Similaridade Cosseno/BM25) sem Docker.
"""

from __future__ import annotations

import hashlib
import io
import math
import os
import re
import sqlite3
import unicodedata
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from pypdf import PdfReader

try:
    import faiss  # type: ignore

    HAS_FAISS = True
except Exception:
    faiss = None
    HAS_FAISS = False


EMBEDDING_DIM = 384
STOPWORDS_PT_EN = {
    "a", "o", "os", "as", "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das",
    "em", "no", "na", "nos", "nas", "por", "para", "com", "sem", "sob", "sobre",
    "entre", "que", "qual", "quais", "como", "onde", "quando", "porque", "se", "ou",
    "e", "mas", "mais", "menos", "muito", "muitos", "muita", "muitas", "tambem",
    "ja", "ainda", "ser", "esta", "estao", "foi", "foram", "sao", "tem", "ter",
    "seu", "sua", "seus", "suas", "ao", "aos", "pela", "pelo", "pelos", "pelas",
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "what", "which", "who", "when", "where",
    "how", "can", "will", "should", "could", "into", "about", "there", "their",
}


@dataclass
class RetrievedChunk:
    chunk_id: int
    doc_id: str
    filename: str
    page: int
    content: str
    score: float


def normalize_text(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text.lower())
    without_accents = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", without_accents).strip()


def tokenize(text: str) -> list[str]:
    norm = normalize_text(text)
    tokens = re.findall(r"[a-z0-9]{2,}", norm)
    return [t for t in tokens if t not in STOPWORDS_PT_EN]


def compute_hashed_embedding(text: str, dim: int = EMBEDDING_DIM) -> np.ndarray:
    """
    Lightweight deterministic feature-hashing embedding combining word unigrams,
    bigrams and character 3-grams into a unit-normalized float32 vector.
    Requires zero external ML downloads and runs in sub-millisecond latency.
    """
    vec = np.zeros(dim, dtype=np.float32)
    tokens = tokenize(text)
    if not tokens:
        return vec

    features: list[tuple[str, float]] = []
    for tok in tokens:
        features.append((f"w:{tok}", 1.5))
        if len(tok) >= 4:
            for i in range(len(tok) - 2):
                features.append((f"c:{tok[i:i+3]}", 0.35))

    for i in range(len(tokens) - 1):
        features.append((f"b:{tokens[i]}_{tokens[i+1]}", 1.8))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        val = int.from_bytes(digest, "little")
        idx = val % dim
        sign = 1.0 if ((val >> 16) & 1) == 0 else -1.0
        vec[idx] += sign * weight

    norm = float(np.linalg.norm(vec))
    if norm > 1e-8:
        vec /= norm
    return vec


def split_into_chunks(text: str, chunk_size: int = 700, overlap: int = 120) -> list[str]:
    """Sentence-aware sliding window chunker preserving paragraph integrity."""
    cleaned = re.sub(r"\r\n?", "\n", text).strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]

    sentences = re.split(r"(?<=[.!?\n])\s+", cleaned)
    chunks: list[str] = []
    current = ""

    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence:
            continue
        if len(current) + len(sentence) + 1 <= chunk_size:
            current = f"{current} {sentence}".strip() if current else sentence
        else:
            if current:
                chunks.append(current)
                tail = current[-overlap:] if overlap > 0 else ""
                current = f"{tail} {sentence}".strip() if tail else sentence
            else:
                # Very long single sentence fallback
                for start in range(0, len(sentence), max(1, chunk_size - overlap)):
                    chunks.append(sentence[start : start + chunk_size].strip())
                current = ""

    if current:
        chunks.append(current)
    return [c for c in chunks if c]


class RAGEngine:
    def __init__(self, db_path: str | Path = "data/nexus_rag.db") -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()
        self._faiss_index: Any = None
        self._chunk_meta: list[dict[str, Any]] = []
        self._vectors: np.ndarray = np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
        self._idf: dict[str, float] = {}
        self.rebuild_index()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    filename TEXT NOT NULL,
                    file_type TEXT NOT NULL,
                    page_count INTEGER NOT NULL,
                    chunk_count INTEGER NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    uploaded_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS pages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    doc_id TEXT NOT NULL,
                    page_number INTEGER NOT NULL,
                    content TEXT NOT NULL,
                    FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS chunks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    doc_id TEXT NOT NULL,
                    filename TEXT NOT NULL,
                    page_number INTEGER NOT NULL,
                    chunk_index INTEGER NOT NULL,
                    content TEXT NOT NULL,
                    embedding BLOB NOT NULL,
                    FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_pages_doc ON pages(doc_id, page_number);
                CREATE INDEX IF NOT EXISTS idx_chunks_doc ON chunks(doc_id);
                """
            )

    def parse_file_pages(self, filename: str, raw_bytes: bytes) -> tuple[str, list[tuple[int, str]]]:
        ext = Path(filename).suffix.lower()
        pages: list[tuple[int, str]] = []

        if ext == ".pdf":
            reader = PdfReader(io.BytesIO(raw_bytes))
            for idx, page in enumerate(reader.pages, start=1):
                extracted = (page.extract_text() or "").strip()
                if extracted:
                    pages.append((idx, extracted))
            if not pages:
                pages.append((1, "[PDF sem camada de texto extraível]"))
            return "pdf", pages

        # TXT / MD / CSV / JSON
        try:
            decoded = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            decoded = raw_bytes.decode("latin-1", errors="replace")

        # Support explicit page markers (--- PÁGINA N --- or form-feed \f)
        if "\f" in decoded:
            raw_pages = [p.strip() for p in decoded.split("\f") if p.strip()]
            pages = [(i + 1, p) for i, p in enumerate(raw_pages)]
        elif re.search(r"(?m)^===\s*P[ÁA]GINA\s+\d+\s*===$", decoded):
            parts = re.split(r"(?m)^===\s*P[ÁA]GINA\s+\d+\s*===\s*", decoded)
            raw_pages = [p.strip() for p in parts if p.strip()]
            pages = [(i + 1, p) for i, p in enumerate(raw_pages)]
        else:
            # Paginate long plain text into ~1800-char virtual pages
            step = 1800
            for idx, start in enumerate(range(0, max(1, len(decoded)), step), start=1):
                segment = decoded[start : start + step].strip()
                if segment:
                    pages.append((idx, segment))

        if not pages:
            pages.append((1, ""))
        return ext.lstrip(".") or "txt", pages

    def ingest_document(self, filename: str, raw_bytes: bytes) -> dict[str, Any]:
        file_type, pages = self.parse_file_pages(filename, raw_bytes)
        doc_hash = hashlib.sha256(f"{filename}:{len(raw_bytes)}".encode("utf-8") + raw_bytes[:512]).hexdigest()[:12]
        doc_id = f"doc_{doc_hash}"
        now_iso = datetime.now(timezone.utc).isoformat()

        chunks_to_insert: list[tuple[str, str, int, int, str, bytes]] = []
        chunk_counter = 0

        for page_num, page_text in pages:
            page_chunks = split_into_chunks(page_text)
            for chunk_text in page_chunks:
                vec = compute_hashed_embedding(chunk_text)
                chunks_to_insert.append(
                    (doc_id, filename, page_num, chunk_counter, chunk_text, vec.tobytes())
                )
                chunk_counter += 1

        with self._connect() as conn:
            conn.execute("PRAGMA foreign_keys = ON")
            conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
            conn.execute(
                """
                INSERT INTO documents (id, filename, file_type, page_count, chunk_count, size_bytes, uploaded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (doc_id, filename, file_type, len(pages), len(chunks_to_insert), len(raw_bytes), now_iso),
            )
            conn.executemany(
                "INSERT INTO pages (doc_id, page_number, content) VALUES (?, ?, ?)",
                [(doc_id, p_num, p_txt) for p_num, p_txt in pages],
            )
            conn.executemany(
                """
                INSERT INTO chunks (doc_id, filename, page_number, chunk_index, content, embedding)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                chunks_to_insert,
            )

        self.rebuild_index()
        return {
            "id": doc_id,
            "filename": filename,
            "file_type": file_type,
            "page_count": len(pages),
            "chunk_count": len(chunks_to_insert),
            "size_bytes": len(raw_bytes),
            "uploaded_at": now_iso,
        }

    def delete_document(self, doc_id: str) -> bool:
        with self._connect() as conn:
            conn.execute("PRAGMA foreign_keys = ON")
            cur = conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
            deleted = cur.rowcount > 0
        if deleted:
            self.rebuild_index()
        return deleted

    def list_documents(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, filename, file_type, page_count, chunk_count, size_bytes, uploaded_at FROM documents ORDER BY uploaded_at DESC"
            ).fetchall()
        return [dict(r) for r in rows]

    def get_page(self, doc_id: str, page_number: int) -> dict[str, Any] | None:
        with self._connect() as conn:
            doc = conn.execute(
                "SELECT id, filename, page_count FROM documents WHERE id = ?", (doc_id,)
            ).fetchone()
            if not doc:
                return None
            page = conn.execute(
                "SELECT page_number, content FROM pages WHERE doc_id = ? AND page_number = ?",
                (doc_id, page_number),
            ).fetchone()
            if not page:
                return None
            return {
                "doc_id": doc["id"],
                "filename": doc["filename"],
                "page": page["page_number"],
                "page_count": doc["page_count"],
                "content": page["content"],
            }

    def rebuild_index(self) -> None:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, doc_id, filename, page_number, content, embedding FROM chunks ORDER BY id ASC"
            ).fetchall()

        self._chunk_meta = []
        vectors: list[np.ndarray] = []
        doc_freq: Counter[str] = Counter()

        for row in rows:
            tokens = tokenize(row["content"])
            for tok in set(tokens):
                doc_freq[tok] += 1
            vec = np.frombuffer(row["embedding"], dtype=np.float32).copy()
            vectors.append(vec)
            self._chunk_meta.append(
                {
                    "id": row["id"],
                    "doc_id": row["doc_id"],
                    "filename": row["filename"],
                    "page": row["page_number"],
                    "content": row["content"],
                    "tokens": Counter(tokens),
                    "length": max(1, len(tokens)),
                }
            )

        total_docs = max(1, len(self._chunk_meta))
        self._idf = {
            tok: math.log((total_docs - df + 0.5) / (df + 0.5) + 1.0)
            for tok, df in doc_freq.items()
        }

        if vectors:
            self._vectors = np.vstack(vectors).astype(np.float32)
            if HAS_FAISS:
                index = faiss.IndexFlatIP(EMBEDDING_DIM)
                index.add(self._vectors)
                self._faiss_index = index
            else:
                self._faiss_index = None
        else:
            self._vectors = np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
            self._faiss_index = None

    def search(self, query: str, top_k: int = 5, doc_id: str | None = None) -> list[RetrievedChunk]:
        if not self._chunk_meta:
            return []

        q_vec = compute_hashed_embedding(query).reshape(1, -1)
        q_tokens = tokenize(query)

        # 1. Dense vector score (FAISS IndexFlatIP or NumPy dot product)
        if HAS_FAISS and self._faiss_index is not None:
            k_search = min(len(self._chunk_meta), max(top_k * 4, 20))
            scores, indices = self._faiss_index.search(q_vec, k_search)
            vec_scores = {int(idx): float(sc) for idx, sc in zip(indices[0], scores[0]) if idx >= 0}
        else:
            dots = (self._vectors @ q_vec.T).ravel()
            vec_scores = {i: float(dots[i]) for i in range(len(dots))}

        # 2. Hybrid fusion with BM25 lexical precision for exact clauses/numbers
        avg_len = sum(m["length"] for m in self._chunk_meta) / max(1, len(self._chunk_meta))
        k1, b = 1.5, 0.75

        ranked: list[tuple[float, dict[str, Any]]] = []
        for idx, meta in enumerate(self._chunk_meta):
            if doc_id and meta["doc_id"] != doc_id:
                continue

            bm25 = 0.0
            for tok in q_tokens:
                tf = meta["tokens"].get(tok, 0)
                if tf > 0:
                    idf = self._idf.get(tok, 1.0)
                    bm25 += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (meta["length"] / avg_len))))

            v_score = max(0.0, vec_scores.get(idx, 0.0))
            # Normalize BM25 roughly to [0, 1] and fuse with dense score
            bm25_norm = 1.0 - math.exp(-bm25 / 4.0) if bm25 > 0 else 0.0
            final_score = 0.55 * bm25_norm + 0.45 * v_score

            if final_score > 0.02:
                ranked.append((final_score, meta))

        ranked.sort(key=lambda item: item[0], reverse=True)
        results: list[RetrievedChunk] = []
        for score, meta in ranked[:top_k]:
            results.append(
                RetrievedChunk(
                    chunk_id=meta["id"],
                    doc_id=meta["doc_id"],
                    filename=meta["filename"],
                    page=meta["page"],
                    content=meta["content"],
                    score=round(min(0.99, score), 4),
                )
            )
        return results

    def seed_sample_docs(self, sample_dir: str | Path) -> int:
        if self.list_documents():
            return 0
        sample_path = Path(sample_dir)
        if not sample_path.exists():
            return 0
        count = 0
        for file in sorted(sample_path.iterdir()):
            if file.is_file() and file.suffix.lower() in {".pdf", ".txt", ".md"}:
                self.ingest_document(file.name, file.read_bytes())
                count += 1
        return count

    @property
    def engine_backend(self) -> str:
        return "SQLite + FAISS (IndexFlatIP + BM25)" if HAS_FAISS else "SQLite + NumPy Cosine + BM25"
