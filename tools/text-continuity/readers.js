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
            const font = Math.max(1, Math.min(item.fontSize, previous.fontSize));
            const threshold = Math.max(0.15, Math.min(1.25, font * 0.075));
            const nearBoundary = gap >= -(font * 0.12);
            const leftChar = text.slice(-1);
            const rightChar = value.charAt(0);
            const lexicalBoundary = /[A-Za-z0-9À-ÖØ-öø-ÿ]/.test(leftChar) && /[A-Za-z0-9À-ÖØ-öø-ÿ]/.test(rightChar);
            // PDF.js can split a sentence-ending punctuation mark and the next
            // capitalized word into separate text items. Their glyph boxes may
            // nearly touch even though the source visibly contains a word space.
            // Infer that space only across a real item boundary and only when
            // punctuation is followed by a capitalized word (not arbitrary dots).
            const sentenceBoundary = /[.!?…]["'”’)]?$/.test(previous.text.trimEnd()) &&
              /^[“"'(\[]*[A-ZÀ-ÖØ-Þ]/.test(value) && gap >= -(font * 0.08);
            const alreadySpaced = /\s$/.test(text) || /^\s/.test(item.text);
            if (!alreadySpaced && !/-$/.test(text) &&
                (gap > threshold || (lexicalBoundary && nearBoundary) || sentenceBoundary)) text += " ";
          }
          text += value;
          previous = item;
        }
        return {
          text: text.trim(),
          hasEOL: !!line.items[line.items.length - 1]?.hasEOL
        };
      }).filter(line => line.text);

      // Keep the unmodified visual line stream as a second hypothesis. The
      // original stream may contain a line-wrap hyphen that the current EOL
      // heuristic misses. Matching can compare both without trusting either.
      const rawLineTexts = normalizedLines.map(line => line.text);
      const lineGeometry = lines.map(line => ({
        y: line.y,
        xStart: Math.min(...line.items.map(item => item.x)),
        xEnd: Math.max(...line.items.map(item => item.x + item.width)),
        hasEOL: !!line.items[line.items.length - 1]?.hasEOL,
        itemCount: line.items.length
      }));

      // Rejoin PDF line-wrap hyphenation only when PDF.js explicitly marks
      // the previous visual line as ended. Preserve Indonesian clitics such
      // as "firman-" + "Nya" => "firman-Nya".
      const preservedHyphenSuffix = /^(?:Nya|Mu|Ku|nya|mu|ku)(?:[.,;:!?)]*)$/;
      for (let i = 0; i < normalizedLines.length - 1; i++) {
        const current = normalizedLines[i];
        const next = normalizedLines[i + 1];
        const left = current.text.match(/([A-Za-zÀ-ÿ]{2,})-$/);
        const right = next.text.match(/^([A-Za-zÀ-ÿ]+)(.*)$/);
        if (!current.hasEOL || !left || !right) continue;
        if (preservedHyphenSuffix.test(right[1] + right[2])) continue;
        // Repeated words split at a visual line ending are lexical hyphenation,
        // not ordinary end-of-line word wrapping: keep the hyphen.
        if (left[1].toLocaleLowerCase("id") === right[1].toLocaleLowerCase("id")) {
          current.text = current.text + next.text;
          normalizedLines.splice(i + 1, 1);
          i--;
          continue;
        }
        current.text = current.text.slice(0, -1) + next.text;
        normalizedLines.splice(i + 1, 1);
        i--;
      }
      const lineTexts = normalizedLines.map(line => line.text);
      totalLines += lineTexts.length;
      pages.push({
        page: pageNo,
        lines: lineTexts,
        rawLines: rawLineTexts,
        lineGeometry,
        text: lineTexts.join("\n")
      });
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
  const zip = await JSZip.loadAsync(file);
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
    name: file.name, zip, opfPath, spine, documents, paragraphs,
    totalFiles, skippedFiles, recoveredFiles: documents.filter(d => d.recoveredHtml).length,
    totalParagraphs: paragraphs.length, totalHeadings,
    sample: paragraphs.slice(0, 12)
  };
}
