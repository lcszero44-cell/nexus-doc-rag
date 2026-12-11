/**
 * Nexus Doc RAG — Executive Frontend Controller
 * Detecta automaticamente o backend FastAPI local (/api/health).
 * Quando hospedado no GitHub Pages, ativa o Motor RAG Client-Side + BYOK Gemini Flash.
 */

(function () {
  const STORAGE_KEY_API = "nexus_doc_rag_gemini_key";
  const STORAGE_KEY_THEME = "nexus_doc_rag_theme";
  const STORAGE_KEY_PREFER_LOCAL = "nexus_doc_rag_prefer_local";

  const state = {
    mode: "detecting", // "local-fastapi" | "web-demo"
    documents: [],
    activeFilterDocId: null,
    activeInspector: null, // { doc_id, filename, page, page_count, highlight }
    geminiKey: localStorage.getItem(STORAGE_KEY_API) || "",
    preferLocal: localStorage.getItem(STORAGE_KEY_PREFER_LOCAL) === "true",
    browserRag: new window.BrowserRAGEngine(),
    isBusy: false,
    lastCitations: []
  };

  // DOM Elements
  const el = {
    statusDot: document.getElementById("engineStatusDot"),
    statusText: document.getElementById("engineStatusText"),
    vectorBadge: document.getElementById("vectorEngineBadge"),
    statDocs: document.getElementById("statDocs"),
    statPages: document.getElementById("statPages"),
    statChunks: document.getElementById("statChunks"),
    dropzone: document.getElementById("dropzone"),
    fileInput: document.getElementById("fileInput"),
    docsList: document.getElementById("docsList"),
    clearFilterBtn: document.getElementById("clearFilterBtn"),
    filterIndicator: document.getElementById("filterIndicator"),
    filterIndicatorText: document.getElementById("filterIndicatorText"),
    removeFilterInline: document.getElementById("removeFilterInline"),
    chatMessages: document.getElementById("chatMessages"),
    welcomeCard: document.getElementById("welcomeCard"),
    chatForm: document.getElementById("chatForm"),
    questionInput: document.getElementById("questionInput"),
    sendBtn: document.getElementById("sendBtn"),
    inspectorPane: document.getElementById("inspectorPane"),
    inspectorBody: document.getElementById("inspectorBody"),
    closeInspectorBtn: document.getElementById("closeInspectorBtn"),
    settingsModal: document.getElementById("settingsModal"),
    openSettingsBtn: document.getElementById("openSettingsBtn"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    geminiKeyInput: document.getElementById("geminiKeyInput"),
    preferLocalCheckbox: document.getElementById("preferLocalCheckbox"),
    saveSettingsBtn: document.getElementById("saveSettingsBtn"),
    clearKeyBtn: document.getElementById("clearKeyBtn"),
    byokBtnLabel: document.getElementById("byokBtnLabel"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    toast: document.getElementById("toast")
  };

  // Configure PDF.js worker if loaded
  window.addEventListener("load", () => {
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
  });

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.toast.classList.remove("show"), 3200);
  }

  function escapeHtml(str) {
    return (str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  }

  function updateStatusUI(healthData = null) {
    el.byokBtnLabel.textContent = state.geminiKey ? "BYOK Ativo ✓" : "API Key (BYOK)";

    if (state.mode === "local-fastapi") {
      el.statusDot.className = "status-dot";
      const llm = healthData?.llm || {};
      const tiers = [];
      if (state.geminiKey || llm.gemini_configured) tiers.push("Gemini Flash");
      if (llm.ollama_online) tiers.push(`Ollama (${llm.ollama_models?.[0] || "local"})`);
      if (!tiers.length) tiers.push("RAG Extrativo Local");
      el.statusText.textContent = `FastAPI Local · ${tiers.join(" → ")}`;
      el.vectorBadge.textContent = healthData?.vector_engine || "SQLite + FAISS";
    } else {
      if (state.geminiKey) {
        el.statusDot.className = "status-dot byok";
        el.statusText.textContent = "GitHub Pages · Gemini Flash (BYOK)";
      } else {
        el.statusDot.className = "status-dot demo";
        el.statusText.textContent = "GitHub Pages · Demo RAG no Navegador";
      }
      el.vectorBadge.textContent = "Browser BM25";
    }
  }

  async function detectBackendAndInit() {
    // Load saved theme
    const savedTheme = localStorage.getItem(STORAGE_KEY_THEME) || "dark";
    updateTheme(savedTheme);

    // Attempt local FastAPI health check (short timeout so GitHub Pages loads instantly)
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1400);
      const resp = await fetch("/api/health", { signal: controller.signal });
      clearTimeout(timeout);
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.mode === "local-fastapi") {
          state.mode = "local-fastapi";
          updateStatusUI(data);
          await refreshDocuments();
          return;
        }
      }
    } catch (_) {
      // Expected on GitHub Pages static hosting
    }

    // Fallback to Client-Side Web RAG Mode
    state.mode = "web-demo";
    state.browserRag.loadSampleDocs(window.NEXUS_SAMPLE_DOCS || []);
    updateStatusUI();
    await refreshDocuments();
  }

  async function refreshDocuments() {
    if (state.mode === "local-fastapi") {
      const resp = await fetch("/api/documents");
      const data = await resp.json();
      state.documents = data.documents || [];
    } else {
      state.documents = state.browserRag.listDocuments();
    }
    renderDocuments();
  }

  function renderDocuments() {
    const totalDocs = state.documents.length;
    const totalPages = state.documents.reduce((acc, d) => acc + (d.page_count || 0), 0);
    const totalChunks = state.documents.reduce((acc, d) => acc + (d.chunk_count || 0), 0);

    el.statDocs.textContent = totalDocs;
    el.statPages.textContent = totalPages;
    el.statChunks.textContent = totalChunks;

    if (!totalDocs) {
      el.docsList.innerHTML = `<p style="font-size:12px; color:var(--text-muted); text-align:center; padding:16px 0;">Nenhum documento indexado. Arraste um PDF ou TXT acima.</p>`;
      return;
    }

    el.docsList.innerHTML = state.documents
      .map((doc) => {
        const isActive = state.activeFilterDocId === doc.id;
        return `
          <div class="doc-item ${isActive ? "active-filter" : ""}" data-doc-id="${escapeHtml(doc.id)}">
            <div class="doc-item-top">
              <div class="doc-name">${escapeHtml(doc.filename)}</div>
              <div class="doc-actions">
                <button class="doc-action-btn inspect" data-action="inspect" data-doc-id="${escapeHtml(doc.id)}" title="Inspecionar página 1">👁️</button>
                <button class="doc-action-btn delete" data-action="delete" data-doc-id="${escapeHtml(doc.id)}" title="Remover documento">🗑️</button>
              </div>
            </div>
            <div class="doc-meta">
              <span class="badge-type">${escapeHtml(doc.file_type || "doc")}</span>
              <span>${doc.page_count} pág.</span>
              <span>·</span>
              <span>${doc.chunk_count} chunks</span>
            </div>
          </div>
        `;
      })
      .join("");

    // Bind clicks
    el.docsList.querySelectorAll(".doc-item").forEach((node) => {
      node.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        const docId = node.dataset.docId;
        if (btn) {
          e.stopPropagation();
          if (btn.dataset.action === "inspect") {
            openSourcePage(docId, 1, "");
          } else if (btn.dataset.action === "delete") {
            handleDeleteDocument(docId);
          }
          return;
        }
        toggleDocumentFilter(docId);
      });
    });
  }

  function toggleDocumentFilter(docId) {
    if (state.activeFilterDocId === docId) {
      state.activeFilterDocId = null;
    } else {
      state.activeFilterDocId = docId;
    }
    const found = state.documents.find((d) => d.id === state.activeFilterDocId);
    if (found) {
      el.clearFilterBtn.style.display = "inline";
      el.filterIndicator.style.display = "flex";
      el.filterIndicatorText.textContent = `🎯 Filtrando busca apenas em: ${found.filename}`;
    } else {
      el.clearFilterBtn.style.display = "none";
      el.filterIndicator.style.display = "none";
    }
    renderDocuments();
  }

  async function handleDeleteDocument(docId) {
    if (state.mode === "local-fastapi") {
      await fetch(`/api/documents/${encodeURIComponent(docId)}`, { method: "DELETE" });
    } else {
      state.browserRag.deleteDocument(docId);
    }
    if (state.activeFilterDocId === docId) {
      toggleDocumentFilter(docId);
    }
    await refreshDocuments();
    showToast("Documento removido da base vetorial.");
  }

  async function handleFilesUpload(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    for (const file of files) {
      try {
        showToast(`Indexando ${file.name}...`);
        if (state.mode === "local-fastapi") {
          const formData = new FormData();
          formData.append("file", file);
          const resp = await fetch("/api/upload", { method: "POST", body: formData });
          if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            throw new Error(err.detail || "Erro ao indexar arquivo.");
          }
        } else {
          await state.browserRag.ingestFile(file);
        }
        await refreshDocuments();
        showToast(`✓ ${file.name} indexado com sucesso!`);
      } catch (err) {
        showToast(`Erro: ${err.message}`);
      }
    }
    el.fileInput.value = "";
  }

  function formatAnswerMarkdown(rawText, citations) {
    // Convert basic markdown safely and turn [Filename, Pág. X] into clickable citation pills
    let html = escapeHtml(rawText);

    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    // Inline code
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    // Italic
    html = html.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");

    // Clickable inline citations: [Filename, Pág. 3] or [Filename, Pag. 3] or [Filename · Pág. 3]
    html = html.replace(
      /\[([^\]\n]{3,90}?)[,·|-]\s*P[áa]g\.?\s*(\d+)\]/gi,
      (match, fname, pageNum) => {
        const cleanName = fname.trim();
        const found = citations.find(
          (c) =>
            c.filename.toLowerCase().includes(cleanName.toLowerCase()) ||
            cleanName.toLowerCase().includes(c.filename.toLowerCase().replace(/\.[^.]+$/, ""))
        );
        const docId = found ? found.doc_id : "";
        const excerpt = found ? encodeURIComponent(found.excerpt.slice(0, 140)) : "";
        return `<button type="button" class="cite-pill" data-doc-id="${escapeHtml(docId)}" data-filename="${escapeHtml(cleanName)}" data-page="${pageNum}" data-excerpt="${excerpt}">📄 ${escapeHtml(cleanName)} · Pág. ${pageNum}</button>`;
      }
    );

    // Split paragraphs, lists and blockquotes
    const lines = html.split("\n");
    const out = [];
    let inList = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        continue;
      }
      if (/^[-•*]\s+/.test(trimmed)) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li>${trimmed.replace(/^[-•*]\s+/, "")}</li>`);
      } else if (trimmed.startsWith("&gt;")) {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        out.push(`<blockquote>${trimmed.replace(/^&gt;\s*/, "")}</blockquote>`);
      } else {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        out.push(`<p>${trimmed}</p>`);
      }
    }
    if (inList) out.push("</ul>");
    return out.join("");
  }

  function appendUserMessage(text) {
    if (el.welcomeCard) el.welcomeCard.style.display = "none";
    const div = document.createElement("div");
    div.className = "msg user";
    div.innerHTML = `<div class="msg-bubble">${escapeHtml(text)}</div>`;
    el.chatMessages.appendChild(div);
    el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
  }

  function appendLoadingMessage() {
    const div = document.createElement("div");
    div.className = "msg assistant";
    div.id = "loadingMsg";
    div.innerHTML = `
      <div class="msg-bubble">
        <div class="msg-header">
          <span>Consultando base vetorial e sintetizando resposta...</span>
        </div>
        <div class="typing-dots"><span></span><span></span><span></span></div>
      </div>
    `;
    el.chatMessages.appendChild(div);
    el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
    return div;
  }

  function appendAssistantMessage(data) {
    const citations = data.citations || [];
    state.lastCitations = citations;

    let providerLabel = data.model || "RAG";
    let providerClass = "demo";
    if (data.provider === "gemini-cloud" || data.provider === "gemini-byok") {
      providerLabel = `✦ ${data.model || "gemini-2.5-flash"} (Cloud)`;
      providerClass = "cloud";
    } else if (data.provider === "ollama-local") {
      providerLabel = `🦙 Ollama Local · ${data.model}`;
      providerClass = "";
    } else {
      providerLabel = `⚡ RAG Semântico Local`;
      providerClass = "demo";
    }

    const citationsHtml = citations.length
      ? `
        <div class="citations-strip">
          <div class="citations-strip-title">Fontes Recuperadas (clique para abrir a página exata)</div>
          <div class="citations-grid">
            ${citations
              .slice(0, 4)
              .map(
                (c) => `
              <button type="button" class="citation-card" data-doc-id="${escapeHtml(c.doc_id)}" data-filename="${escapeHtml(c.filename)}" data-page="${c.page}" data-excerpt="${encodeURIComponent(c.excerpt.slice(0, 140))}">
                <span>📑 ${escapeHtml(c.filename)}</span>
                <strong>Pág. ${c.page}</strong>
                <span class="score">${Math.round((c.score || 0) * 100)}%</span>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      `
      : "";

    const div = document.createElement("div");
    div.className = "msg assistant";
    div.innerHTML = `
      <div class="msg-bubble">
        <div class="msg-header">
          <span class="provider-tag ${providerClass}">${escapeHtml(providerLabel)}</span>
          <span>${data.latency_ms || 0} ms</span>
        </div>
        <div class="msg-content">${formatAnswerMarkdown(data.answer || "", citations)}</div>
        ${citationsHtml}
      </div>
    `;

    // Bind citation click handlers
    div.querySelectorAll(".cite-pill, .citation-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        let docId = btn.dataset.docId;
        const filename = btn.dataset.filename;
        const page = Number(btn.dataset.page || 1);
        const excerpt = btn.dataset.excerpt ? decodeURIComponent(btn.dataset.excerpt) : "";

        if (!docId && filename) {
          const matchDoc = state.documents.find(
            (d) =>
              d.filename.toLowerCase().includes(filename.toLowerCase()) ||
              filename.toLowerCase().includes(d.filename.toLowerCase().replace(/\.[^.]+$/, ""))
          );
          if (matchDoc) docId = matchDoc.id;
        }
        if (docId) {
          openSourcePage(docId, page, excerpt);
        } else {
          showToast("Documento não encontrado na base atual.");
        }
      });
    });

    el.chatMessages.appendChild(div);
    el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
  }

  async function openSourcePage(docId, pageNum, highlightExcerpt = "") {
    let pageData = null;
    if (state.mode === "local-fastapi") {
      const resp = await fetch(`/api/documents/${encodeURIComponent(docId)}/page/${pageNum}`);
      if (resp.ok) pageData = await resp.json();
    } else {
      pageData = state.browserRag.getPage(docId, pageNum);
    }

    if (!pageData) {
      showToast("Não foi possível carregar essa página.");
      return;
    }

    state.activeInspector = {
      doc_id: pageData.doc_id,
      filename: pageData.filename,
      page: pageData.page,
      page_count: pageData.page_count,
      highlight: highlightExcerpt
    };

    let contentHtml = escapeHtml(pageData.content);
    if (highlightExcerpt && highlightExcerpt.length > 18) {
      const snippet = highlightExcerpt.slice(0, 75).trim();
      const escapedSnippet = escapeHtml(snippet);
      const idx = contentHtml.toLowerCase().indexOf(escapedSnippet.toLowerCase());
      if (idx !== -1) {
        const end = Math.min(contentHtml.length, idx + Math.max(escapedSnippet.length, 160));
        contentHtml =
          contentHtml.slice(0, idx) +
          "<mark>" +
          contentHtml.slice(idx, end) +
          "</mark>" +
          contentHtml.slice(end);
      }
    }

    el.inspectorBody.innerHTML = `
      <div class="source-meta-card">
        <div class="filename">📄 ${escapeHtml(pageData.filename)}</div>
        <div class="source-meta-row">
          <span>Página ${pageData.page} de ${pageData.page_count}</span>
          <span style="color: var(--emerald);">Fonte Verificada ✓</span>
        </div>
      </div>
      <div class="page-nav">
        <button class="btn" id="prevPageBtn" ${pageData.page <= 1 ? "disabled" : ""}>← Anterior</button>
        <span style="font-size:11.5px; color:var(--text-secondary); font-family:var(--font-mono);">Pág. ${pageData.page}/${pageData.page_count}</span>
        <button class="btn" id="nextPageBtn" ${pageData.page >= pageData.page_count ? "disabled" : ""}>Próxima →</button>
      </div>
      <div class="source-page-box">${contentHtml}</div>
    `;

    el.inspectorPane.classList.add("mobile-open");

    const prevBtn = document.getElementById("prevPageBtn");
    const nextBtn = document.getElementById("nextPageBtn");
    if (prevBtn) prevBtn.addEventListener("click", () => openSourcePage(docId, pageData.page - 1, ""));
    if (nextBtn) nextBtn.addEventListener("click", () => openSourcePage(docId, pageData.page + 1, ""));

    const mark = el.inspectorBody.querySelector("mark");
    if (mark) mark.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function handleAsk(question) {
    const cleanQ = (question || "").trim();
    if (!cleanQ || state.isBusy) return;

    state.isBusy = true;
    el.sendBtn.disabled = true;
    appendUserMessage(cleanQ);
    const loader = appendLoadingMessage();

    try {
      let result;
      if (state.mode === "local-fastapi") {
        const headers = { "Content-Type": "application/json" };
        if (state.geminiKey) headers["X-Gemini-Api-Key"] = state.geminiKey;

        const resp = await fetch("/api/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({
            question: cleanQ,
            top_k: 5,
            doc_id: state.activeFilterDocId,
            prefer_local: state.preferLocal
          })
        });
        if (!resp.ok) throw new Error("Falha ao consultar API local.");
        result = await resp.json();
      } else {
        result = await state.browserRag.answerQuestion(cleanQ, {
          geminiKey: state.geminiKey,
          topK: 5,
          docId: state.activeFilterDocId
        });
      }

      loader.remove();
      appendAssistantMessage(result);

      // Automatically preview top citation on desktop for immediate executive grounding
      if (result.citations && result.citations.length && window.innerWidth > 1120) {
        const top = result.citations[0];
        openSourcePage(top.doc_id, top.page, top.excerpt.slice(0, 140));
      }
    } catch (err) {
      loader.remove();
      appendAssistantMessage({
        answer: `Ocorreu um erro ao processar a consulta: ${err.message}`,
        provider: "error",
        model: "error",
        latency_ms: 0,
        citations: []
      });
    } finally {
      state.isBusy = false;
      el.sendBtn.disabled = false;
    }
  }

  // Event Listeners
  el.chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = el.questionInput.value;
    el.questionInput.value = "";
    el.questionInput.style.height = "auto";
    handleAsk(q);
  });

  el.questionInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      el.chatForm.requestSubmit();
    }
  });

  el.questionInput.addEventListener("input", () => {
    el.questionInput.style.height = "auto";
    el.questionInput.style.height = Math.min(el.questionInput.scrollHeight, 120) + "px";
  });

  document.querySelectorAll(".suggestion-chip").forEach((chip) => {
    chip.addEventListener("click", () => handleAsk(chip.dataset.query));
  });

  // Drag & Drop Upload
  el.dropzone.addEventListener("click", () => el.fileInput.click());
  el.dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") el.fileInput.click();
  });
  el.fileInput.addEventListener("change", (e) => handleFilesUpload(e.target.files));

  ["dragenter", "dragover"].forEach((evt) => {
    el.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      el.dropzone.classList.add("drag-over");
    });
  });
  ["dragleave", "drop"].forEach((evt) => {
    el.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      el.dropzone.classList.remove("drag-over");
    });
  });
  el.dropzone.addEventListener("drop", (e) => {
    handleFilesUpload(e.dataTransfer.files);
  });

  // Filters
  el.clearFilterBtn.addEventListener("click", () => toggleDocumentFilter(state.activeFilterDocId));
  el.removeFilterInline.addEventListener("click", () => toggleDocumentFilter(state.activeFilterDocId));

  // Inspector close
  el.closeInspectorBtn.addEventListener("click", () => {
    el.inspectorPane.classList.remove("mobile-open");
  });

  // Settings Modal (BYOK)
  el.openSettingsBtn.addEventListener("click", () => {
    el.geminiKeyInput.value = state.geminiKey;
    el.preferLocalCheckbox.checked = state.preferLocal;
    el.settingsModal.classList.add("open");
  });
  el.closeSettingsBtn.addEventListener("click", () => el.settingsModal.classList.remove("open"));
  el.settingsModal.addEventListener("click", (e) => {
    if (e.target === el.settingsModal) el.settingsModal.classList.remove("open");
  });

  el.saveSettingsBtn.addEventListener("click", () => {
    state.geminiKey = el.geminiKeyInput.value.trim();
    state.preferLocal = el.preferLocalCheckbox.checked;
    if (state.geminiKey) {
      localStorage.setItem(STORAGE_KEY_API, state.geminiKey);
    } else {
      localStorage.removeItem(STORAGE_KEY_API);
    }
    localStorage.setItem(STORAGE_KEY_PREFER_LOCAL, String(state.preferLocal));
    updateStatusUI();
    el.settingsModal.classList.remove("open");
    showToast(state.geminiKey ? "Chave Gemini BYOK salva localmente ✓" : "Configuração atualizada.");
  });

  el.clearKeyBtn.addEventListener("click", () => {
    state.geminiKey = "";
    el.geminiKeyInput.value = "";
    localStorage.removeItem(STORAGE_KEY_API);
    updateStatusUI();
    showToast("Chave API removida do navegador.");
  });

  // Theme Toggle
  el.themeToggleBtn.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    updateTheme(current === "dark" ? "light" : "dark");
  });

  // Boot
  detectBackendAndInit();
})();
