// MediaForge Text Continuity Repair · Phase 1 readers
// Local-only extraction. This module does not modify or export the source EPUB.
export async function readPdfReference(file, onProgress = () => {}) {
  if (!file || !/\.pdf$/i.test(file.name)) throw new Error("Pilih file PDF yang valid.");
  const pdfjs = await import("../../vendor/pdfjs/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../../vendor/pdfjs/pdf.worker.mjs", import.meta.url).href;
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  let pdf;
  try {
    pdf = await loadingTask.promise;
    const pages = [];
    let totalItems = 0, totalLines = 0, pagesWithText = 0;
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      onProgress({ phase: "pdf", current: pageNo, total: pdf.numPages });
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const items = content.items.filter(item => typeof item.str === "string" && item.str.trim());
      totalItems += items.length;
      if (items.length) pagesWithText++;
      // Group by baseline with a tolerance derived from glyph height. PDF coordinates
      // use a bottom-left origin, so lines are sorted from top to bottom afterwards.
      const lines = [];
      for (const item of items) {
        const tr = item.transform || [1, 0, 0, 1, 0, 0];
        const x = Number(tr[4]) || 0, y = Number(tr[5]) || 0;
        const fontSize = Math.max(1, Math.hypot(tr[2] || 0, tr[3] || 0));
        let line = lines.find(candidate => Math.abs(candidate.y - y) <= Math.max(2, Math.min(5, fontSize * 0.28)));
        if (!line) {
          line = { y, items: [], fontSize };
          lines.push(line);
        }
        line.items.push({ x, y, text: item.str, width: Number(item.width) || 0, fontSize, hasEOL: !!item.hasEOL });
      }
      lines.sort((a, b) => b.y - a.y);
      const normalizedLines = lines.map(line => {
        line.items.sort((a, b) => a.x - b.x);
        let text = "", previous = null;
        for (const item of line.items) {
          const value = item.text.replace(/\s+/g, " ").trim();
          if (!value) continue;
          if (previous) {
            const gap = item.x - (previous.x + previous.width);
            const threshold = Math.max(1.5, Math.min(5, Math.min(item.fontSize, previous.fontSize) * 0.22));
            const alreadySpaced = /\\s$/.test(text) || /^\\s/.test(item.text);
            const sentenceBoundary = /[.!?…,:;]$/.test(previous.text.trim()) && /^\\p{Lu}/u.test(value);
            // Preserve a word boundary after punctuation even when PDF glyph geometry
            // reports a gap smaller than the ordinary spacing threshold.
            if (!alreadySpaced && (gap > threshold || sentenceBoundary)) text += " ";
          }
          text += value;
          previous = item;
        }
        return text.trim();
      }).filter(Boolean);
      totalLines += normalizedLines.length;
      pages.push({ page: pageNo, lines: normalizedLines, text: normalizedLines.join("\n") });
      page.cleanup();
    }
    if (!totalItems) throw new Error("PDF tidak memiliki text layer yang bisa dibaca. PDF hasil scan membutuhkan OCR, yang belum termasuk tahap ini.");
    return {
      name: file.name, pageCount: pdf.numPages, pages, totalItems, totalLines,
      pagesWithText, emptyPages: pdf.numPages - pagesWithText,
      sample: pages.filter(p => p.lines.length).slice(0, 3)
    };
  } finally {
    try { await loadingTask.destroy(); } catch {}
  }
}

function resolveZipPath(base, href) {
  const cleanHref = decodeURIComponent(String(href || "").split("#")[0].split("?")[0]).replace(/\\/g, "/");
  const joined = (base ? base + "/" : "") + cleanHref;
  const out = [];
  for (const part of joined.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop(); else out.push(part);
  }
  return out.join("/");
}

function getTextWithoutNoise(element) {
  const clone = element.cloneNode(true);
  clone.querySelectorAll("script,style,svg,math").forEach(node => node.remove());
  return (clone.textContent || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

export async function readEpubTarget(file, onProgress = () => {}) {
  if (!file || !/\.epub$/i.test(file.name)) throw new Error("Pilih file EPUB yang valid.");
  if (!window.JSZip) throw new Error("JSZip tidak tersedia.");
  const sourceBytes = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(sourceBytes);
  const containerFile = zip.file("META-INF/container.xml");
  if (!containerFile) throw new Error("EPUB tidak memiliki META-INF/container.xml.");
  const parser = new DOMParser();
  const container = parser.parseFromString(await containerFile.async("string"), "application/xml");
  if (container.querySelector("parsererror")) throw new Error("META-INF/container.xml tidak valid.");
  const rootfile = container.getElementsByTagNameNS("*", "rootfile")[0];
  const opfPath = rootfile?.getAttribute("full-path");
  if (!opfPath || !zip.file(opfPath)) throw new Error("Package document OPF tidak ditemukan.");
  const opf = parser.parseFromString(await zip.file(opfPath).async("string"), "application/xml");
  if (opf.querySelector("parsererror")) throw new Error("File OPF tidak valid.");
  const opfBase = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";
  const manifest = new Map();
  for (const item of [...opf.getElementsByTagNameNS("*", "item")]) {
    manifest.set(item.getAttribute("id"), {
      href: item.getAttribute("href"),
      mediaType: item.getAttribute("media-type"),
      properties: (item.getAttribute("properties") || "").split(/\s+/)
    });
  }
  const spine = [];
  for (const ref of [...opf.getElementsByTagNameNS("*", "itemref")]) {
    const item = manifest.get(ref.getAttribute("idref"));
    if (!item || !item.href) continue;
    const path = resolveZipPath(opfBase, item.href);
    if (!spine.includes(path)) spine.push(path);
  }
  if (!spine.length) throw new Error("Spine EPUB kosong atau tidak dapat dibaca.");

  const documents = [], paragraphs = [];
  let totalFiles = 0, skippedFiles = 0, totalHeadings = 0;
  const blockTags = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "figcaption", "dt", "dd"]);
  for (let index = 0; index < spine.length; index++) {
    const path = spine[index];
    onProgress({ phase: "epub", current: index + 1, total: spine.length });
    if (!/\.(xhtml|html|htm)$/i.test(path)) { skippedFiles++; continue; }
    const entry = zip.file(path);
    if (!entry) { skippedFiles++; continue; }
    const raw = await entry.async("string");
    let doc = parser.parseFromString(raw, "application/xhtml+xml");
    let validXml = !doc.querySelector("parsererror");
    let recoveredHtml = false;
    if (!validXml) {
      // Recovery is read-only: parse a temporary copy as HTML so malformed XHTML
      // can still be inspected. The original ZIP entry is never rewritten here.
      doc = parser.parseFromString(raw, "text/html");
      recoveredHtml = !!doc && !!doc.body;
      if (!recoveredHtml) {
        documents.push({ path, validXml: false, recoveredHtml: false, paragraphCount: 0, headingCount: 0 });
        skippedFiles++;
        continue;
      }
    }
    const body = doc.getElementsByTagNameNS("*", "body")[0] || doc.body || doc.documentElement;
    const blocks = [...body.getElementsByTagName("*")].filter(el => {
      const tag = (el.localName || el.nodeName.split(":").pop()).toLowerCase();
      return blockTags.has(tag) && !el.closest("nav");
    });
    let localParagraphs = 0, localHeadings = 0;
    for (const el of blocks) {
      const text = getTextWithoutNoise(el);
      if (!text) continue;
      const tag = (el.localName || el.nodeName.split(":").pop()).toLowerCase();
      const record = {
        id: `epub-${String(index + 1).padStart(3, "0")}-${String(localParagraphs + 1).padStart(4, "0")}`,
        file: path, spineIndex: index, blockIndex: localParagraphs,
        tag, className: el.getAttribute("class") || "", text
      };
      paragraphs.push(record);
      localParagraphs++;
      if (/^h[1-6]$/.test(tag)) { localHeadings++; totalHeadings++; }
    }
    documents.push({ path, validXml, recoveredHtml, paragraphCount: localParagraphs, headingCount: localHeadings });
    totalFiles++;
  }
  if (!totalFiles) throw new Error("Tidak ada dokumen XHTML valid yang ditemukan dalam spine EPUB.");
  return {
    name: file.name, zip, sourceBytes, opfPath, spine, documents, paragraphs,
    totalFiles, skippedFiles, recoveredFiles: documents.filter(d => d.recoveredHtml).length,
    totalParagraphs: paragraphs.length, totalHeadings,
    sample: paragraphs.slice(0, 12)
  };
}

/**
 * Export a repaired copy. Only blocks with one non-empty text node are changed;
 * complex inline markup is skipped to avoid flattening or damaging formatting.
 */
export async function writeRepairedEpub(epub, selectedRepairs, onProgress = () => {}) {
  if (!epub?.zip || !epub?.opfPath) throw new Error("Data EPUB belum tersedia. Baca ulang file EPUB.");
  const repairs = Array.isArray(selectedRepairs) ? selectedRepairs : [];
  if (!repairs.length) throw new Error("Pilih minimal satu usulan perbaikan terlebih dahulu.");
  const byFile = new Map();
  for (const repair of repairs) {
    if (!repair?.file || !Number.isInteger(repair.blockIndex) || typeof repair.proposal !== "string") continue;
    if (!byFile.has(repair.file)) byFile.set(repair.file, new Map());
    byFile.get(repair.file).set(repair.blockIndex, repair.proposal);
  }
  if (!byFile.size) throw new Error("Tidak ada usulan perbaikan yang valid untuk diekspor.");

  const workingZip = await JSZip.loadAsync(epub.sourceBytes || await epub.zip.generateAsync({ type: "uint8array" }));
  const parser = new DOMParser(), serializer = new XMLSerializer();
  const blockTags = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "figcaption", "dt", "dd"]);
  let applied = 0, skipped = 0, processed = 0;
  const files = [...byFile.entries()];
  for (const [path, fileRepairs] of files) {
    onProgress({ current: ++processed, total: files.length, path });
    const entry = workingZip.file(path);
    if (!entry) { skipped += fileRepairs.size; continue; }
    const doc = parser.parseFromString(await entry.async("string"), "application/xhtml+xml");
    if (doc.querySelector("parsererror")) { skipped += fileRepairs.size; continue; }
    const body = doc.getElementsByTagNameNS("*", "body")[0] || doc.documentElement;
    const blocks = [...body.getElementsByTagName("*")].filter(el => {
      const tag = (el.localName || el.nodeName.split(":").pop()).toLowerCase();
      return blockTags.has(tag) && !el.closest("nav");
    });
    let changed = false;
    for (const [blockIndex, replacement] of fileRepairs.entries()) {
      const element = blocks[blockIndex];
      if (!element || !replacement.trim()) { skipped++; continue; }
      const walker = doc.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      while (walker.nextNode()) if (walker.currentNode.nodeValue?.trim()) textNodes.push(walker.currentNode);
      if (textNodes.length !== 1) { skipped++; continue; }
      textNodes[0].nodeValue = replacement;
      applied++; changed = true;
    }
    if (changed) workingZip.file(path, serializer.serializeToString(doc));
  }
  if (!applied) throw new Error(`Tidak ada blok yang bisa diterapkan dengan aman. ${skipped} blok dilewati karena struktur XHTML kompleks atau tidak valid.`);
  const mimeEntry = workingZip.file("mimetype");
  if (mimeEntry) {
    const mimeText = await mimeEntry.async("string");
    // Updating the existing entry preserves its original first-entry position.
    workingZip.file("mimetype", mimeText, { compression: "STORE" });
  }
  const blob = await workingZip.generateAsync({
    type: "blob", mimeType: "application/epub+zip",
    compression: "DEFLATE", compressionOptions: { level: 6 }
  });
  return { blob, applied, skipped, requested: repairs.length };
}

