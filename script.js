(() => {
    "use strict";

    const STORAGE_KEY = "notext3.documents";
    const ACTIVE_KEY = "notext3.activeDocument";
    const THEME_KEY = "notext3.darkMode";
    const BACKGROUND_KEY = "notext3.backgroundMode";
    const DOCK_KEY = "notext3.documentDockOpen";
    const DEFAULT_TITLE = "Dokumen tanpa judul";
    const AUTOSAVE_DELAY = 550;

    const editor = document.getElementById("editor");
    const fileTitle = document.getElementById("fileTitle");
    const documentTabs = document.getElementById("documentTabs");
    const newTabButton = document.getElementById("newTabButton");
    const saveState = document.getElementById("saveState");
    const saveStateText = document.getElementById("saveStateText");
    const wordCount = document.getElementById("wordCount");
    const charCount = document.getElementById("charCount");
    const pageStatus = document.getElementById("pageStatus");
    const saveFormat = document.getElementById("saveFormat");
    const downloadButton = document.getElementById("downloadButton");
    const themeToggle = document.getElementById("themeToggle");
    const backgroundToggle = document.getElementById("backgroundToggle");
    const blockFormat = document.getElementById("blockFormat");
    const fontFamily = document.getElementById("fontFamily");
    const fontSize = document.getElementById("fontSize");
    const textColor = document.getElementById("textColor");
    const highlightText = document.getElementById("highlightText");
    const capitalizeOptions = document.getElementById("capitalizeOptions");
    const applyCaseButton = document.getElementById("applyCaseButton");
    const clearFormatButton = document.getElementById("clearFormatButton");
    const insertImageButton = document.getElementById("insertImageButton");
    const imageInput = document.getElementById("imageInput");
    const imageToolbar = document.getElementById("imageToolbar");
    const imgWidthInput = document.getElementById("imgWidth");
    const imgHeightInput = document.getElementById("imgHeight");
    const dragHandle = document.getElementById("dragHandle");
    const toast = document.getElementById("toast");
    const toastMessage = document.getElementById("toastMessage");
    const toastAction = document.getElementById("toastAction");
    const helpDialog = document.getElementById("helpDialog");
    const documentDock = document.getElementById("documentDock");
    const dockMain = document.getElementById("dockMain");
    const dockToggle = document.getElementById("dockToggle");
    const documentIdentity = document.querySelector(".document-identity");
    const exportControl = document.querySelector(".export-control");
    const tabsRow = document.querySelector(".tabs-row");
    const formatToolbar = document.getElementById("formatToolbar");

    let documents = [];
    let activeDocumentId = "";
    let saveTimer = null;
    let toastTimer = null;
    let lastRange = null;
    let selectedImage = null;
    let closedDocument = null;
    let dragState = null;
    let tabDragState = null;
    let suppressTabClick = false;
    let documentDockOpen = false;
    let dockRestorePoints = null;

    function createId() {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return window.crypto.randomUUID();
        }
        return `doc-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }

    function createDocument(overrides = {}) {
        const now = new Date().toISOString();
        return {
            id: createId(),
            title: DEFAULT_TITLE,
            content: "",
            createdAt: now,
            updatedAt: now,
            ...overrides
        };
    }

    function getActiveDocument() {
        return documents.find((documentItem) => documentItem.id === activeDocumentId) || documents[0];
    }

    function loadDocuments() {
        try {
            const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (Array.isArray(stored) && stored.length) {
                documents = stored.filter((item) => item && item.id).map((item) => ({
                    ...createDocument(),
                    ...item,
                    title: item.title || DEFAULT_TITLE,
                    content: item.content || ""
                }));
            }
        } catch (error) {
            console.warn("Data dokumen Notext 3 tidak dapat dibaca.", error);
        }

        if (!documents.length) {
            const legacyContent = localStorage.getItem("editorContent") || "";
            const legacyTitle = localStorage.getItem("fileTitle") || DEFAULT_TITLE;
            documents = [createDocument({ title: legacyTitle, content: legacyContent })];
        }

        const storedActiveId = localStorage.getItem(ACTIVE_KEY);
        activeDocumentId = documents.some((item) => item.id === storedActiveId)
            ? storedActiveId
            : documents[0].id;
    }

    function syncCurrentDocument() {
        const currentDocument = getActiveDocument();
        if (!currentDocument) return;
        currentDocument.title = fileTitle.value.trim() || DEFAULT_TITLE;
        currentDocument.content = editor.innerHTML;
        currentDocument.updatedAt = new Date().toISOString();
    }

    function persistDocuments({ showConfirmation = false } = {}) {
        clearTimeout(saveTimer);
        syncCurrentDocument();

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(documents));
            localStorage.setItem(ACTIVE_KEY, activeDocumentId);
            setSaveState(false);
            if (showConfirmation) showToast("Dokumen tersimpan di perangkat ini");
        } catch (error) {
            console.error("Dokumen tidak dapat disimpan.", error);
            saveState.classList.remove("saving");
            saveStateText.textContent = "Penyimpanan penuh";
            showToast("Penyimpanan browser penuh. Coba kurangi ukuran gambar.");
        }
    }

    function setSaveState(isSaving) {
        saveState.classList.toggle("saving", isSaving);
        saveStateText.textContent = isSaving ? "Menyimpan perubahan..." : "Tersimpan di perangkat";
    }

    function scheduleSave() {
        setSaveState(true);
        clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => persistDocuments(), AUTOSAVE_DELAY);
    }

    function loadActiveDocument({ focusEditor = false } = {}) {
        const currentDocument = getActiveDocument();
        if (!currentDocument) return;

        activeDocumentId = currentDocument.id;
        fileTitle.value = currentDocument.title || DEFAULT_TITLE;
        editor.innerHTML = currentDocument.content || "";
        document.title = `${currentDocument.title || DEFAULT_TITLE} — Notext 3`;
        lastRange = null;
        hideImageToolbar();
        renderTabs();
        updateCounters();
        setSaveState(false);

        if (focusEditor) {
            editor.focus();
            placeCaretAtEnd(editor);
        }
    }

    function renderTabs() {
        documentTabs.replaceChildren();
        const fragment = document.createDocumentFragment();

        documents.forEach((documentItem) => {
            const tab = document.createElement("div");
            tab.className = "document-tab";
            tab.dataset.documentId = documentItem.id;
            tab.setAttribute("role", "tab");
            tab.setAttribute("tabindex", documentItem.id === activeDocumentId ? "0" : "-1");
            tab.setAttribute("aria-selected", String(documentItem.id === activeDocumentId));
            tab.setAttribute("aria-label", `Buka ${documentItem.title || DEFAULT_TITLE}`);
            tab.setAttribute("aria-roledescription", "tab yang dapat dipindahkan");
            tab.setAttribute("aria-grabbed", "false");
            tab.title = "Klik untuk membuka · drag untuk memindahkan";

            const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            icon.setAttribute("viewBox", "0 0 18 20");
            icon.setAttribute("aria-hidden", "true");
            icon.classList.add("tab-icon");
            icon.innerHTML = '<path d="M3 1h7l5 5v11a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Z" fill="currentColor" opacity=".18"/><path d="M10 1v4a1 1 0 0 0 1 1h4M4.5 10h7M4.5 13h7" fill="none" stroke="currentColor" stroke-width="1.3"/>';

            const title = document.createElement("span");
            title.className = "tab-title";
            title.textContent = documentItem.title || DEFAULT_TITLE;

            const closeButton = document.createElement("button");
            closeButton.className = "close-tab";
            closeButton.type = "button";
            closeButton.dataset.closeDocument = documentItem.id;
            closeButton.setAttribute("aria-label", `Tutup ${documentItem.title || DEFAULT_TITLE}`);
            closeButton.title = "Tutup tab";
            closeButton.textContent = "×";

            tab.append(icon, title, closeButton);
            fragment.append(tab);
        });

        documentTabs.append(fragment);
        requestAnimationFrame(() => {
            documentTabs.querySelector('[aria-selected="true"]')?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
        });
    }

    function startTabDrag() {
        if (!tabDragState || tabDragState.started) return;
        tabDragState.started = true;
        suppressTabClick = true;
        tabDragState.tab.classList.add("dragging");
        tabDragState.tab.setAttribute("aria-grabbed", "true");
        documentTabs.classList.add("reordering");
        document.body.classList.add("dragging-tab");
    }

    function updateDraggedTabPosition(clientX) {
        if (!tabDragState?.started) return;
        const tab = tabDragState.tab;
        const tabsRect = documentTabs.getBoundingClientRect();
        const edgeSize = 42;

        if (clientX < tabsRect.left + edgeSize) documentTabs.scrollLeft -= 14;
        if (clientX > tabsRect.right - edgeSize) documentTabs.scrollLeft += 14;

        const otherTabs = [...documentTabs.querySelectorAll(".document-tab:not(.dragging)")];
        const nextTab = otherTabs.find((candidate) => {
            const rect = candidate.getBoundingClientRect();
            return clientX < rect.left + rect.width / 2;
        });

        if (nextTab) documentTabs.insertBefore(tab, nextTab);
        else documentTabs.append(tab);
    }

    function finishTabDrag({ cancelled = false } = {}) {
        if (!tabDragState) return;
        clearTimeout(tabDragState.holdTimer);
        const { tab, started, documentId } = tabDragState;
        tabDragState = null;

        if (!started) return;

        tab.classList.remove("dragging");
        tab.setAttribute("aria-grabbed", "false");
        documentTabs.classList.remove("reordering");
        document.body.classList.remove("dragging-tab");

        if (cancelled) {
            renderTabs();
        } else {
            const documentsById = new Map(documents.map((item) => [item.id, item]));
            const orderedIds = [...documentTabs.querySelectorAll("[data-document-id]")]
                .map((item) => item.dataset.documentId);
            documents = orderedIds.map((id) => documentsById.get(id)).filter(Boolean);
            persistDocuments();
            showToast("Urutan tab diperbarui");
            documentTabs.querySelector(`[data-document-id="${CSS.escape(documentId)}"]`)?.focus({ preventScroll: true });
        }

        window.setTimeout(() => { suppressTabClick = false; }, 180);
    }

    function moveTabWithKeyboard(documentId, direction) {
        const currentIndex = documents.findIndex((item) => item.id === documentId);
        const targetIndex = currentIndex + direction;
        if (currentIndex < 0 || targetIndex < 0 || targetIndex >= documents.length) return;

        syncCurrentDocument();
        const [movedDocument] = documents.splice(currentIndex, 1);
        documents.splice(targetIndex, 0, movedDocument);
        persistDocuments();
        renderTabs();

        requestAnimationFrame(() => {
            documentTabs.querySelector(`[data-document-id="${CSS.escape(documentId)}"]`)?.focus({ preventScroll: true });
        });
        showToast(`Tab dipindahkan ke posisi ${targetIndex + 1}`);
    }

    function addNewDocument() {
        syncCurrentDocument();
        const newDocument = createDocument();
        documents.push(newDocument);
        activeDocumentId = newDocument.id;
        loadActiveDocument({ focusEditor: true });
        persistDocuments();
        showToast("Tab dokumen baru dibuat");
    }

    function switchDocument(documentId) {
        if (documentId === activeDocumentId || !documents.some((item) => item.id === documentId)) return;
        persistDocuments();
        activeDocumentId = documentId;
        loadActiveDocument({ focusEditor: true });
        localStorage.setItem(ACTIVE_KEY, activeDocumentId);
    }

    function closeDocument(documentId) {
        const index = documents.findIndex((item) => item.id === documentId);
        if (index === -1) return;

        syncCurrentDocument();
        closedDocument = { documentItem: documents[index], index };
        documents.splice(index, 1);

        if (!documents.length) documents.push(createDocument());

        if (documentId === activeDocumentId) {
            activeDocumentId = documents[Math.min(index, documents.length - 1)].id;
            loadActiveDocument();
        } else {
            renderTabs();
        }

        persistDocuments();
        showToast("Tab dokumen ditutup", "Urungkan", restoreClosedDocument);
    }

    function restoreClosedDocument() {
        if (!closedDocument) return;
        const restoreIndex = Math.min(closedDocument.index, documents.length);
        documents.splice(restoreIndex, 0, closedDocument.documentItem);
        activeDocumentId = closedDocument.documentItem.id;
        closedDocument = null;
        loadActiveDocument({ focusEditor: true });
        persistDocuments();
        showToast("Tab dokumen dipulihkan");
    }

    function placeCaretAtEnd(element) {
        const range = document.createRange();
        range.selectNodeContents(element);
        range.collapse(false);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        lastRange = range.cloneRange();
    }

    function selectionIsInsideEditor(range) {
        if (!range) return false;
        const container = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement;
        return container === editor || editor.contains(container);
    }

    function rememberSelection() {
        const selection = window.getSelection();
        if (selection.rangeCount && selectionIsInsideEditor(selection.getRangeAt(0))) {
            lastRange = selection.getRangeAt(0).cloneRange();
        }
    }

    function restoreSelection() {
        editor.focus({ preventScroll: true });
        if (!lastRange || !selectionIsInsideEditor(lastRange)) return;
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(lastRange);
    }

    function runCommand(command, value = null) {
        restoreSelection();
        document.execCommand(command, false, value);
        rememberSelection();
        updateCounters();
        updateToolbarState();
        scheduleSave();
    }

    function updateToolbarState() {
        ["bold", "italic", "underline"].forEach((command) => {
            document.querySelectorAll(`[data-command="${command}"]`).forEach((button) => {
                let active = false;
                try { active = document.queryCommandState(command); } catch (error) { active = false; }
                button.classList.toggle("active", active);
                button.setAttribute("aria-pressed", String(active));
            });
        });
    }

    function changeFontSize(size) {
        runCommand("fontSize", size);
        const sizeMap = { "1": "8pt", "2": "10pt", "3": "12pt", "4": "14pt", "5": "18pt", "6": "24pt", "7": "36pt" };
        editor.querySelectorAll("font[size]").forEach((fontElement) => {
            const span = document.createElement("span");
            span.style.fontSize = sizeMap[fontElement.getAttribute("size")] || "12pt";
            span.innerHTML = fontElement.innerHTML;
            fontElement.replaceWith(span);
        });
        scheduleSave();
    }

    function clearFormatting() {
        restoreSelection();
        document.execCommand("removeFormat", false, null);
        document.execCommand("unlink", false, null);
        updateToolbarState();
        scheduleSave();
    }

    function transformSelectedText(mode) {
        restoreSelection();
        const selection = window.getSelection();
        if (!selection.rangeCount || selection.isCollapsed) {
            showToast("Pilih teks yang ingin diubah terlebih dahulu");
            return;
        }

        const range = selection.getRangeAt(0);
        if (!selectionIsInsideEditor(range)) return;
        const selectedText = range.toString();
        let transformedText = selectedText;

        switch (mode) {
            case "lowercase":
                transformedText = selectedText.toLowerCase();
                break;
            case "uppercase":
                transformedText = selectedText.toUpperCase();
                break;
            case "sentencecase":
                transformedText = selectedText.charAt(0).toUpperCase() + selectedText.slice(1).toLowerCase();
                break;
            case "capitalize":
                transformedText = selectedText.replace(/\b\w/g, (letter) => letter.toUpperCase());
                break;
            default:
                return;
        }

        range.deleteContents();
        const textNode = document.createTextNode(transformedText);
        range.insertNode(textNode);
        range.selectNodeContents(textNode);
        selection.removeAllRanges();
        selection.addRange(range);
        lastRange = range.cloneRange();
        scheduleSave();
        updateCounters();
    }

    function updateCounters() {
        const text = editor.innerText || "";
        const trimmedText = text.trim();
        const words = trimmedText ? trimmedText.split(/\s+/).length : 0;
        const characters = text.length;
        const pages = Math.max(1, Math.ceil(editor.scrollHeight / 1054));
        wordCount.textContent = String(words);
        charCount.textContent = String(characters);
        pageStatus.textContent = `${pages} halaman`;
    }

    function insertImageFile(file) {
        if (!file || !file.type.startsWith("image/")) {
            showToast("Pilih file gambar yang valid");
            return;
        }

        const reader = new FileReader();
        reader.addEventListener("load", () => {
            const image = document.createElement("img");
            image.src = reader.result;
            image.alt = file.name ? `Gambar ${file.name}` : "Gambar yang disisipkan";
            image.style.display = "block";
            image.style.margin = "12px auto";
            image.style.maxWidth = "100%";
            insertNodeAtSelection(image);
            scheduleSave();
            updateCounters();
        });
        reader.readAsDataURL(file);
    }

    function insertNodeAtSelection(node) {
        restoreSelection();
        const selection = window.getSelection();
        let range;

        if (selection.rangeCount && selectionIsInsideEditor(selection.getRangeAt(0))) {
            range = selection.getRangeAt(0);
        } else {
            range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false);
        }

        range.deleteContents();
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
        lastRange = range.cloneRange();
    }

    function showImageToolbar(image) {
        if (selectedImage && selectedImage !== image) selectedImage.classList.remove("selected-image");
        selectedImage = image;
        selectedImage.classList.add("selected-image");
        imageToolbar.hidden = false;
        imgWidthInput.value = Math.round(image.getBoundingClientRect().width);
        imgHeightInput.value = Math.round(image.getBoundingClientRect().height);

        requestAnimationFrame(() => {
            const imageRect = image.getBoundingClientRect();
            const toolbarRect = imageToolbar.getBoundingClientRect();
            const left = Math.min(Math.max(6, imageRect.left), window.innerWidth - toolbarRect.width - 6);
            let top = imageRect.bottom + 10;
            if (top + toolbarRect.height > window.innerHeight - 8) top = imageRect.top - toolbarRect.height - 10;
            imageToolbar.style.left = `${left}px`;
            imageToolbar.style.top = `${Math.max(6, top)}px`;
        });
    }

    function hideImageToolbar() {
        selectedImage?.classList.remove("selected-image");
        selectedImage = null;
        imageToolbar.hidden = true;
    }

    function alignSelectedImage(alignment) {
        if (!selectedImage) return;
        selectedImage.style.display = "block";
        selectedImage.style.clear = "both";
        selectedImage.style.float = "none";

        if (alignment === "left") selectedImage.style.margin = "12px auto 12px 0";
        if (alignment === "center") selectedImage.style.margin = "12px auto";
        if (alignment === "right") selectedImage.style.margin = "12px 0 12px auto";
        scheduleSave();
        showImageToolbar(selectedImage);
    }

    function getSafeFilename() {
        return (fileTitle.value.trim() || "Dokumen Notext")
            .replace(/[\\/:*?"<>|]+/g, "-")
            .replace(/\s+/g, " ")
            .slice(0, 80);
    }

    function downloadBlob(blob, extension) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${getSafeFilename()}.${extension}`;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function saveDoc() {
        const content = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(fileTitle.value)}</title><style>body{font-family:Arial,sans-serif;line-height:1.6;padding:36px}img{max-width:100%;height:auto}</style></head><body>${editor.innerHTML}</body></html>`;
        downloadBlob(new Blob([content], { type: "application/msword;charset=utf-8" }), "doc");
    }

    async function savePdf() {
        if (typeof window.html2pdf !== "function") {
            showToast("Library PDF belum termuat. Periksa koneksi internet.");
            return;
        }

        const clone = editor.cloneNode(true);
        clone.style.minHeight = "auto";
        clone.style.padding = "48px";
        clone.style.background = "#fff";
        const options = {
            margin: 0.35,
            filename: `${getSafeFilename()}.pdf`,
            image: { type: "jpeg", quality: 0.98 },
            html2canvas: { scale: 2, backgroundColor: "#ffffff" },
            jsPDF: { unit: "in", format: "a4", orientation: "portrait" },
            pagebreak: { mode: ["css", "legacy"] }
        };

        showToast("Menyiapkan PDF...");
        try {
            await window.html2pdf().from(clone).set(options).save();
        } catch (error) {
            console.error(error);
            showToast("PDF gagal dibuat. Silakan coba lagi.");
        }
    }

    function saveTxt() {
        downloadBlob(new Blob([editor.innerText], { type: "text/plain;charset=utf-8" }), "txt");
    }

    async function saveAsImage(format) {
        if (typeof window.html2canvas !== "function") {
            showToast("Library gambar belum termuat. Periksa koneksi internet.");
            return;
        }

        showToast("Menyiapkan gambar...");
        try {
            const canvas = await window.html2canvas(editor, { backgroundColor: "#ffffff", scale: 2, useCORS: true });
            const mimeType = format === "jpg" ? "image/jpeg" : "image/png";
            const link = document.createElement("a");
            link.href = canvas.toDataURL(mimeType, 0.94);
            link.download = `${getSafeFilename()}.${format}`;
            document.body.append(link);
            link.click();
            link.remove();
        } catch (error) {
            console.error(error);
            showToast("Gambar gagal dibuat. Silakan coba lagi.");
        }
    }

    function handleSave(format = saveFormat.value) {
        persistDocuments();
        if (format === "word") saveDoc();
        else if (format === "pdf") savePdf();
        else if (format === "txt") saveTxt();
        else if (format === "png" || format === "jpg") saveAsImage(format);
    }

    function escapeHtml(value) {
        const span = document.createElement("span");
        span.textContent = value;
        return span.innerHTML;
    }

    function showToast(message, actionLabel = "", action = null) {
        clearTimeout(toastTimer);
        toastMessage.textContent = message;
        toastAction.hidden = !actionLabel || typeof action !== "function";
        toastAction.textContent = actionLabel;
        toastAction.onclick = action;
        toast.classList.add("show");
        toastTimer = window.setTimeout(() => toast.classList.remove("show"), action ? 5000 : 2800);
    }

    function toggleTheme() {
        const isDark = document.body.classList.toggle("dark-mode");
        localStorage.setItem(THEME_KEY, String(isDark));
        themeToggle.title = isDark ? "Mode terang" : "Mode gelap";
        themeToggle.setAttribute("aria-label", isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap");
    }

    function toggleBackground() {
        const isStatic = document.body.classList.toggle("static-background");
        localStorage.setItem(BACKGROUND_KEY, isStatic ? "static" : "animated");
        showToast(isStatic ? "Latar statis diaktifkan" : "Latar lembut bergerak diaktifkan");
    }

    function parkElement(element, { preserveSpace = false, placeholderClass = "" } = {}) {
        const marker = document.createComment(`restore-${element.id || element.className}`);
        const parent = element.parentNode;
        parent.insertBefore(marker, element);
        let placeholder = null;

        if (preserveSpace) {
            placeholder = document.createElement("div");
            placeholder.className = `dock-layout-placeholder ${placeholderClass}`.trim();
            parent.insertBefore(placeholder, element);
        }

        return { element, marker, placeholder };
    }

    function restoreParkedElement(restorePoint) {
        if (!restorePoint?.marker?.parentNode) return;
        const { element, marker, placeholder } = restorePoint;
        marker.parentNode.insertBefore(element, placeholder || marker.nextSibling);
        placeholder?.remove();
        marker.remove();
    }

    function setDocumentDock(open, { silent = false } = {}) {
        if (open === documentDockOpen) return;
        documentDockOpen = open;

        if (open) {
            dockRestorePoints = {
                identity: parkElement(documentIdentity),
                exportControl: parkElement(exportControl),
                tabs: parkElement(tabsRow, { preserveSpace: true, placeholderClass: "tabs-placeholder" }),
                toolbar: parkElement(formatToolbar, { preserveSpace: true, placeholderClass: "toolbar-placeholder" })
            };

            documentDock.hidden = false;
            dockMain.append(documentIdentity, exportControl);
            documentDock.append(tabsRow, formatToolbar);
            document.body.classList.add("document-dock-open");
            dockToggle.setAttribute("aria-expanded", "true");
            dockToggle.setAttribute("aria-label", "Kecilkan panel dokumen");
            dockToggle.title = "Kecilkan panel dokumen";
            if (!silent) showToast("Panel dokumen dimaksimalkan");
        } else {
            restoreParkedElement(dockRestorePoints?.toolbar);
            restoreParkedElement(dockRestorePoints?.tabs);
            restoreParkedElement(dockRestorePoints?.exportControl);
            restoreParkedElement(dockRestorePoints?.identity);
            dockRestorePoints = null;
            documentDock.hidden = true;
            document.body.classList.remove("document-dock-open");
            dockToggle.setAttribute("aria-expanded", "false");
            dockToggle.setAttribute("aria-label", "Maksimalkan panel dokumen");
            dockToggle.title = "Maksimalkan panel dokumen";
            if (!silent) showToast("Panel dokumen dikecilkan");
        }

        localStorage.setItem(DOCK_KEY, String(open));
    }

    function initializePreferences() {
        const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
        const storedTheme = localStorage.getItem(THEME_KEY);
        const useDark = storedTheme === "true" || (storedTheme === null && prefersDark);
        document.body.classList.toggle("dark-mode", useDark);
        document.body.classList.toggle("static-background", localStorage.getItem(BACKGROUND_KEY) === "static");
        themeToggle.title = useDark ? "Mode terang" : "Mode gelap";
        themeToggle.setAttribute("aria-label", useDark ? "Aktifkan mode terang" : "Aktifkan mode gelap");
    }

    function handleMenuAction(action) {
        if (action === "new-document") addNewDocument();
        if (action === "download") handleSave();
        if (action === "insert-image") imageInput.click();
        if (action === "clear-format") clearFormatting();
        if (action === "show-help") helpDialog.showModal?.();
        if (action === "focus-mode") {
            document.body.classList.toggle("focus-mode");
            if (document.body.classList.contains("focus-mode")) {
                editor.focus();
                showToast("Mode fokus aktif — tekan Esc untuk keluar");
            }
        }
    }

    documentTabs.addEventListener("click", (event) => {
        if (suppressTabClick) {
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        const closeButton = event.target.closest("[data-close-document]");
        if (closeButton) {
            event.stopPropagation();
            closeDocument(closeButton.dataset.closeDocument);
            return;
        }
        const tab = event.target.closest("[data-document-id]");
        if (tab) switchDocument(tab.dataset.documentId);
    });

    documentTabs.addEventListener("keydown", (event) => {
        const tab = event.target.closest("[data-document-id]");
        if (!tab) return;
        if (event.altKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
            event.preventDefault();
            moveTabWithKeyboard(tab.dataset.documentId, event.key === "ArrowLeft" ? -1 : 1);
            return;
        }
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            switchDocument(tab.dataset.documentId);
        }
    });

    documentTabs.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || event.target.closest(".close-tab")) return;
        const tab = event.target.closest(".document-tab");
        if (!tab) return;

        tab.setPointerCapture(event.pointerId);
        tabDragState = {
            pointerId: event.pointerId,
            pointerType: event.pointerType,
            documentId: tab.dataset.documentId,
            tab,
            startX: event.clientX,
            startY: event.clientY,
            started: false,
            holdTimer: null
        };

        if (event.pointerType === "touch") {
            tabDragState.holdTimer = window.setTimeout(startTabDrag, 220);
        }
    });

    documentTabs.addEventListener("pointermove", (event) => {
        if (!tabDragState || tabDragState.pointerId !== event.pointerId) return;
        const distance = Math.hypot(event.clientX - tabDragState.startX, event.clientY - tabDragState.startY);

        if (!tabDragState.started && tabDragState.pointerType !== "touch" && distance > 6) startTabDrag();
        if (!tabDragState.started && tabDragState.pointerType === "touch" && distance > 10) {
            clearTimeout(tabDragState.holdTimer);
            tabDragState = null;
            return;
        }
        if (!tabDragState?.started) return;

        event.preventDefault();
        updateDraggedTabPosition(event.clientX);
    });

    documentTabs.addEventListener("pointerup", (event) => {
        if (tabDragState?.pointerId === event.pointerId) finishTabDrag();
    });
    documentTabs.addEventListener("pointercancel", (event) => {
        if (tabDragState?.pointerId === event.pointerId) finishTabDrag({ cancelled: true });
    });

    newTabButton.addEventListener("click", addNewDocument);
    downloadButton.addEventListener("click", () => handleSave());
    themeToggle.addEventListener("click", toggleTheme);
    backgroundToggle.addEventListener("click", toggleBackground);
    dockToggle.addEventListener("click", () => setDocumentDock(!documentDockOpen));

    fileTitle.addEventListener("input", () => {
        const currentDocument = getActiveDocument();
        if (currentDocument) currentDocument.title = fileTitle.value.trim() || DEFAULT_TITLE;
        document.title = `${fileTitle.value.trim() || DEFAULT_TITLE} — Notext 3`;
        renderTabs();
        scheduleSave();
    });

    fileTitle.addEventListener("blur", () => {
        if (!fileTitle.value.trim()) fileTitle.value = DEFAULT_TITLE;
        scheduleSave();
    });

    editor.addEventListener("input", () => {
        updateCounters();
        rememberSelection();
        scheduleSave();
    });
    editor.addEventListener("keyup", () => { rememberSelection(); updateToolbarState(); });
    editor.addEventListener("mouseup", () => { rememberSelection(); updateToolbarState(); });
    editor.addEventListener("focus", rememberSelection);

    editor.addEventListener("keydown", (event) => {
        if (event.key === "Tab") {
            event.preventDefault();
            runCommand("insertHTML", "&nbsp;&nbsp;&nbsp;&nbsp;");
        }
    });

    editor.addEventListener("paste", (event) => {
        const imageItem = Array.from(event.clipboardData?.items || []).find((item) => item.type.startsWith("image/"));
        if (!imageItem) return;
        event.preventDefault();
        insertImageFile(imageItem.getAsFile());
    });

    editor.addEventListener("click", (event) => {
        if (event.target instanceof HTMLImageElement) showImageToolbar(event.target);
        else hideImageToolbar();
    });

    document.querySelectorAll("[data-command]").forEach((button) => {
        button.addEventListener("mousedown", (event) => event.preventDefault());
        button.addEventListener("click", () => runCommand(button.dataset.command));
    });

    document.querySelectorAll("[data-action]").forEach((button) => {
        button.addEventListener("click", () => {
            handleMenuAction(button.dataset.action);
            button.closest("details")?.removeAttribute("open");
        });
    });

    document.querySelectorAll("[data-export-format]").forEach((button) => {
        button.addEventListener("click", () => {
            handleSave(button.dataset.exportFormat);
            button.closest("details")?.removeAttribute("open");
        });
    });

    blockFormat.addEventListener("change", () => runCommand("formatBlock", `<${blockFormat.value}>`));
    fontFamily.addEventListener("change", () => runCommand("fontName", fontFamily.value));
    fontSize.addEventListener("change", () => changeFontSize(fontSize.value));
    textColor.addEventListener("input", () => runCommand("foreColor", textColor.value));
    highlightText.addEventListener("change", () => {
        if (highlightText.value) runCommand("hiliteColor", highlightText.value);
        highlightText.selectedIndex = 0;
    });
    applyCaseButton.addEventListener("mousedown", (event) => event.preventDefault());
    applyCaseButton.addEventListener("click", () => transformSelectedText(capitalizeOptions.value));
    clearFormatButton.addEventListener("mousedown", (event) => event.preventDefault());
    clearFormatButton.addEventListener("click", clearFormatting);
    insertImageButton.addEventListener("click", () => imageInput.click());
    imageInput.addEventListener("change", () => {
        insertImageFile(imageInput.files?.[0]);
        imageInput.value = "";
    });

    imgWidthInput.addEventListener("input", () => {
        if (!selectedImage) return;
        const width = Number(imgWidthInput.value);
        if (width >= 20) {
            selectedImage.style.width = `${width}px`;
            selectedImage.style.maxWidth = "100%";
            scheduleSave();
        }
    });
    imgHeightInput.addEventListener("input", () => {
        if (!selectedImage) return;
        const height = Number(imgHeightInput.value);
        if (height >= 20) {
            selectedImage.style.height = `${height}px`;
            scheduleSave();
        }
    });
    document.getElementById("alignLeft").addEventListener("click", () => alignSelectedImage("left"));
    document.getElementById("alignCenter").addEventListener("click", () => alignSelectedImage("center"));
    document.getElementById("alignRight").addEventListener("click", () => alignSelectedImage("right"));
    document.getElementById("deleteImage").addEventListener("click", () => {
        if (!selectedImage) return;
        selectedImage.remove();
        hideImageToolbar();
        updateCounters();
        scheduleSave();
    });

    dragHandle.addEventListener("pointerdown", (event) => {
        if (imageToolbar.hidden) return;
        event.preventDefault();
        dragHandle.setPointerCapture(event.pointerId);
        const rect = imageToolbar.getBoundingClientRect();
        dragState = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top };
    });
    dragHandle.addEventListener("pointermove", (event) => {
        if (!dragState || dragState.pointerId !== event.pointerId) return;
        imageToolbar.style.left = `${Math.max(4, dragState.left + event.clientX - dragState.startX)}px`;
        imageToolbar.style.top = `${Math.max(4, dragState.top + event.clientY - dragState.startY)}px`;
    });
    dragHandle.addEventListener("pointerup", () => { dragState = null; });
    dragHandle.addEventListener("pointercancel", () => { dragState = null; });

    document.addEventListener("pointerdown", (event) => {
        if (!imageToolbar.hidden && !imageToolbar.contains(event.target) && !event.target.closest("#editor img")) hideImageToolbar();
        if (!event.target.closest(".menu-dropdown")) document.querySelectorAll(".menu-dropdown[open]").forEach((menu) => menu.removeAttribute("open"));
    });

    document.getElementById("closeHelpButton").addEventListener("click", () => helpDialog.close());
    helpDialog.addEventListener("click", (event) => {
        if (event.target === helpDialog) helpDialog.close();
    });

    document.addEventListener("keydown", (event) => {
        const controlKey = event.ctrlKey || event.metaKey;
        const key = event.key.toLowerCase();

        if (event.key === "Escape" && document.body.classList.contains("focus-mode")) {
            document.body.classList.remove("focus-mode");
            return;
        }

        if (event.key === "Escape" && documentDockOpen) {
            setDocumentDock(false);
            return;
        }

        if (controlKey && event.shiftKey && key === "m") {
            event.preventDefault();
            setDocumentDock(!documentDockOpen);
            return;
        }

        if (controlKey && event.altKey && key === "n") {
            event.preventDefault();
            addNewDocument();
            return;
        }

        if (controlKey && event.shiftKey && key === "s") {
            event.preventDefault();
            handleSave();
            return;
        }

        if (controlKey && !event.shiftKey && key === "s") {
            event.preventDefault();
            persistDocuments({ showConfirmation: true });
            return;
        }

        if (!selectionIsInsideEditor(window.getSelection().rangeCount ? window.getSelection().getRangeAt(0) : null)) return;

        if (controlKey && ["b", "i", "u"].includes(key)) {
            event.preventDefault();
            const commandMap = { b: "bold", i: "italic", u: "underline" };
            runCommand(commandMap[key]);
        } else if (controlKey && key === "q") {
            event.preventDefault();
            runCommand("indent");
        } else if (controlKey && event.shiftKey && key === "c") {
            event.preventDefault();
            clearFormatting();
        } else if (controlKey && event.shiftKey && key === "e") {
            event.preventDefault();
            runCommand("justifyCenter");
        } else if (controlKey && event.shiftKey && key === "l") {
            event.preventDefault();
            runCommand("justifyLeft");
        } else if (controlKey && event.shiftKey && key === "r") {
            event.preventDefault();
            runCommand("justifyRight");
        }
    });

    window.addEventListener("resize", () => {
        if (selectedImage) showImageToolbar(selectedImage);
        updateCounters();
    });
    window.addEventListener("beforeunload", () => persistDocuments());

    initializePreferences();
    loadDocuments();
    loadActiveDocument();
    if (localStorage.getItem(DOCK_KEY) === "true") {
        requestAnimationFrame(() => setDocumentDock(true, { silent: true }));
    }
})();
