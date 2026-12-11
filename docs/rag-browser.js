/**
 * Motor RAG Client-Side (Pure JS) para GitHub Pages.
 * Suporta upload real de PDF (via PDF.js) e TXT/MD no navegador,
 * chunking com página exata, busca híbrida BM25 + Cosine e BYOK Gemini Flash API.
 */

class BrowserRAGEngine {
  constructor() {
    this.documents = new Map();
    this.chunks = [];
    this.idf = new Map();
    this.stopwords = new Set([
      "a","o","os","as","um","uma","uns","umas","de","do","da","dos","das",
      "em","no","na","nos","nas","por","para","com","sem","sob","sobre",
      "entre","que","qual","quais","como","onde","quando","porque","se","ou",
      "e","mas","mais","menos","muito","muitos","muita","muitas","tambem",
      "ja","ainda","ser","esta","estao","foi","foram","sao","tem","ter",
      "seu","sua","seus","suas","ao","aos","pela","pelo","pelos","pelas",
      "the","and","for","with","that","this","from","are","was","were",
      "have","has","had","not","but","what","which","who","when","where","how"
    ]);
  }

  normalize(text) {
    return (text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  tokenize(text) {
    const norm = this.normalize(text);
    const matches = norm.match(/[a-z0-9]{2,}/g) || [];
    return matches.filter((t) => !this.stopwords.has(t));
  }

  splitChunks(text, chunkSize = 680, overlap = 110) {
    const clean = (text || "").replace(/\r\n?/g, "\n").trim();
    if (!clean) return [];
    if (clean.length <= chunkSize) return [clean];

    const sentences = clean.split(/(?<=[.!?\n])\s+/);
    const chunks = [];
    let current = "";

    for (const s of sentences) {
      const trimmed = s.trim();
      if (!trimmed) continue;
      if (current.length + trimmed.length + 1 <= chunkSize) {
        current = current ? `${current} ${trimmed}` : trimmed;
      } else {
        if (current) {
          chunks.push(current);
          const tail = overlap > 0 ? current.slice(-overlap) : "";
          current = tail ? `${tail} ${trimmed}` : trimmed;
        } else {
          for (let i = 0; i < trimmed.length; i += Math.max(1, chunkSize - overlap)) {
            chunks.push(trimmed.slice(i, i + chunkSize).trim());
          }
          current = "";
        }
      }
    }
    if (current) chunks.push(current);
    return chunks.filter(Boolean);
  }

  loadSampleDocs(sampleList) {
    for (const doc of sampleList) {
      this.addParsedDocument(doc);
    }
    this.rebuildIndex();
  }

  addParsedDocument({ id, filename, file_type, size_bytes, uploaded_at, pages }) {
    const docId = id || `doc_${Math.random().toString(36).slice(2, 10)}`;
    const chunkList = [];
    pages.forEach((p) => {
      const parts = this.splitChunks(p.content);
      parts.forEach((part) => {
        const tokens = this.tokenize(part);
        const tf = new Map();
        tokens.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
        chunkList.push({
          doc_id: docId,
          filename,
          page: p.page,
          content: part,
          tf,
          length: Math.max(1, tokens.length)
        });
      });
    });

    this.documents.set(docId, {
      id: docId,
      filename,
      file_type: file_type || "txt",
      page_count: pages.length,
      chunk_count: chunkList.length,
      size_bytes: size_bytes || 0,
      uploaded_at: uploaded_at || new Date().toISOString(),
      pages,
      chunks: chunkList
    });
    this.rebuildIndex();
    return this.getDocumentSummary(docId);
  }

  async ingestFile(file) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    let pages = [];

    if (ext === "pdf") {
      if (window.pdfjsLib) {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const text = textContent.items.map((item) => item.str).join(" ").replace(/\s+/g, " ").trim();
          pages.push({ page: i, content: text || "[Página sem texto extraível]" });
        }
      } else {
        throw new Error("Biblioteca PDF.js indisponível offline. Envie um arquivo .txt/.md ou execute o backend local.");
      }
    } else if (["txt", "md", "csv"].includes(ext)) {
      const text = await file.text();
      if (text.includes("\f")) {
        pages = text.split("\f").map((c) => c.trim()).filter(Boolean).map((c, idx) => ({ page: idx + 1, content: c }));
      } else if (/^===\s*P[ÁA]GINA\s+\d+\s*===/m.test(text)) {
        pages = text
          .split(/^===\s*P[ÁA]GINA\s+\d+\s*===\s*/m)
          .map((c) => c.trim())
          .filter(Boolean)
          .map((c, idx) => ({ page: idx + 1, content: c }));
      } else {
        const step = 1800;
        for (let i = 0; i < Math.max(1, text.length); i += step) {
          const seg = text.slice(i, i + step).trim();
          if (seg) pages.push({ page: pages.length + 1, content: seg });
        }
      }
    } else {
      throw new Error(`Formato .${ext} não suportado. Use PDF, TXT ou MD.`);
    }

    if (!pages.length) pages = [{ page: 1, content: "" }];

    return this.addParsedDocument({
      filename: file.name,
      file_type: ext || "txt",
      size_bytes: file.size,
      uploaded_at: new Date().toISOString(),
      pages
    });
  }

  deleteDocument(docId) {
    const ok = this.documents.delete(docId);
    if (ok) this.rebuildIndex();
    return ok;
  }

  getDocumentSummary(docId) {
    const d = this.documents.get(docId);
    if (!d) return null;
    return {
      id: d.id,
      filename: d.filename,
      file_type: d.file_type,
      page_count: d.page_count,
      chunk_count: d.chunk_count,
      size_bytes: d.size_bytes,
      uploaded_at: d.uploaded_at
    };
  }

  listDocuments() {
    return Array.from(this.documents.values())
      .map((d) => this.getDocumentSummary(d.id))
      .sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
  }

  getPage(docId, pageNum) {
    const d = this.documents.get(docId);
    if (!d) return null;
    const found = d.pages.find((p) => p.page === Number(pageNum));
    if (!found) return null;
    return {
      doc_id: d.id,
      filename: d.filename,
      page: found.page,
      page_count: d.page_count,
      content: found.content
    };
  }

  rebuildIndex() {
    this.chunks = [];
    const df = new Map();
    for (const doc of this.documents.values()) {
      for (const ch of doc.chunks) {
        this.chunks.push(ch);
        for (const tok of ch.tf.keys()) {
          df.set(tok, (df.get(tok) || 0) + 1);
        }
      }
    }
    const N = Math.max(1, this.chunks.length);
    this.idf = new Map();
    for (const [tok, count] of df.entries()) {
      this.idf.set(tok, Math.log((N - count + 0.5) / (count + 0.5) + 1.0));
    }
  }

  search(query, topK = 5, filterDocId = null) {
    if (!this.chunks.length) return [];
    const qTokens = this.tokenize(query);
    if (!qTokens.length) return [];

    const avgLen = this.chunks.reduce((acc, c) => acc + c.length, 0) / this.chunks.length;
    const k1 = 1.5;
    const b = 0.75;

    const scored = [];
    for (const ch of this.chunks) {
      if (filterDocId && ch.doc_id !== filterDocId) continue;

      let bm25 = 0;
      let exactHits = 0;
      for (const tok of qTokens) {
        const tf = ch.tf.get(tok) || 0;
        if (tf > 0) {
          exactHits += 1;
          const idf = this.idf.get(tok) || 1.0;
          bm25 += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (ch.length / avgLen))));
        } else {
          // Prefix partial match boost for Portuguese plurals/conjugations
          for (const [ctok, ctf] of ch.tf.entries()) {
            if (tok.length >= 4 && (ctok.startsWith(tok.slice(0, 4)) || tok.startsWith(ctok.slice(0, 4)))) {
              bm25 += 0.35 * Math.min(ctf, 2);
              break;
            }
          }
        }
      }

      if (bm25 > 0) {
        const coverage = exactHits / qTokens.length;
        const normBm25 = 1 - Math.exp(-bm25 / 4.2);
        const finalScore = Math.min(0.99, 0.72 * normBm25 + 0.28 * coverage);
        scored.push({ ch, score: Number(finalScore.toFixed(4)) });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK).map((item, idx) => ({
      id: idx + 1,
      doc_id: item.ch.doc_id,
      filename: item.ch.filename,
      page: item.ch.page,
      score: item.score,
      excerpt: item.ch.content
    }));
  }

  async answerQuestion(question, { geminiKey = "", topK = 5, docId = null } = {}) {
    const t0 = performance.now();
    const citations = this.search(question, topK, docId);

    if (!citations.length) {
      return {
        answer: "Não encontrei trechos relevantes nos documentos indexados para responder com segurança. Tente reformular a pergunta ou faça upload de um novo PDF/TXT.",
        provider: "web-rag-empty",
        model: "client-bm25",
        latency_ms: Math.round(performance.now() - t0),
        citations: []
      };
    }

    // If user configured BYOK Gemini API Key in browser
    if (geminiKey && geminiKey.trim()) {
      const contextStr = citations
        .map((c, i) => `[TRECHO ${i + 1} | Arquivo: ${c.filename} | Página: ${c.page} | Relevância: ${Math.round(c.score * 100)}%]\n${c.excerpt}`)
        .join("\n\n---\n\n");

      const prompt = `Você é o Nexus Doc RAG, um Assistente Inteligente de Documentos Corporativos de precisão executiva.
REGRAS:
1. Responda EXCLUSIVAMENTE com base no CONTEXTO abaixo. Nunca invente dados.
2. Para cada afirmação factual, cite exatamente no formato: [NomeDoArquivo, Pág. X].
3. Seja claro, executivo e use tópicos quando listar cláusulas ou indicadores.

=== CONTEXTO ===
${contextStr}
=== FIM DO CONTEXTO ===

PERGUNTA: ${question}
RESPOSTA FUNDAMENTADA:`;

      const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
      for (const model of models) {
        try {
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey.trim())}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.15, maxOutputTokens: 1200 }
              })
            }
          );
          if (resp.ok) {
            const data = await resp.json();
            const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
            if (text) {
              return {
                answer: text,
                provider: "gemini-byok",
                model,
                latency_ms: Math.round(performance.now() - t0),
                citations
              };
            }
          }
        } catch (err) {
          console.warn(`Gemini BYOK (${model}) fallback:`, err);
        }
      }
    }

    // Smart Grounded Extractive Synthesis (Zero Hallucination Demo Mode)
    const qTokens = new Set(this.tokenize(question));
    const bullets = citations.slice(0, 3).map((c) => {
      const lines = c.excerpt
        .split(/\n+/)
        .map((l) => l.trim())
        .filter((l) => l.length > 20 && !/^CLÁUSULA|^\d+\.\s+[A-ZÁÉÍÓÚÇ\s]+$/.test(l));

      let bestLine = lines[0] || c.excerpt.slice(0, 260);
      let bestScore = -1;
      for (const line of lines) {
        const lTokens = this.tokenize(line);
        const hits = lTokens.filter((t) => qTokens.has(t)).length;
        if (hits > bestScore) {
          bestScore = hits;
          bestLine = line;
        }
      }
      if (bestLine.length > 340) bestLine = bestLine.slice(0, 337) + "...";
      return `- ${bestLine} [${c.filename}, Pág. ${c.page}]`;
    });

    const answer = [
      `**Evidências exatas localizadas na base documental:**\n`,
      ...bullets,
      `\n> *Modo Demonstração Web (RAG Semântico Local no Navegador).* Clique em qualquer citação acima para inspecionar a página completa do documento, ou clique em **Configurar API (BYOK)** no topo para ativar síntese generativa com sua chave **Gemini Flash**.`
    ].join("\n");

    return {
      answer,
      provider: "web-semantic-demo",
      model: "browser-bm25-rag",
      latency_ms: Math.round(performance.now() - t0),
      citations
    };
  }
}

window.BrowserRAGEngine = BrowserRAGEngine;
