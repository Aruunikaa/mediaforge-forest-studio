const HEADER_ZONE = 0.19;
const FOOTER_ZONE = 0.16;
const MIN_REPEAT_RATIO = 0.18;

// Buang nomor halaman yang menempel di awal/akhir judul.
// Contoh: "lxx Desain Jiwa" dan "Desain Jiwa lxxii"
// akan dianggap punya pola judul yang sama.
function removeEdgePageNumber(value) {
  return String(value || "").trim()
    .replace(/^(?:[ivxlcdm]{1,12}|\\d{1,4})\\s*[|:.-]?\\s+/i, "")
    .replace(/\\s+[|:.-]?\\s*(?:[ivxlcdm]{1,12}|\\d{1,4})$/i, "")
    .trim();
}

const cleanKey = value => removeEdgePageNumber(value)
  .toLocaleLowerCase("id")
  .normalize("NFKC")
  .replace(/[^\\p{L}]+/gu, " ")
  .replace(/\\s+/g, " ")
  .trim();

const isPageNumber = value => /^(?:[ivxlcdm]{1,12}|\\d{1,4}|[-–—]\\s*\\d{1,4}\\s*[-–—])$/i.test(String(value || "").trim());

export function groupTextItems(items, viewport, pageNumber) {
  const rows = [];
  for (const item of items) {
    if (!item || typeof item.str !== "string" || !item.str.trim()) continue;
    const transform = item.transform || [1, 0, 0, 1, 0, 0];
    const point = viewport.convertToViewportPoint(transform[4], transform[5]);
    const height = Math.max(1, Math.hypot(transform[2], transform[3]) || item.height || 1);
    const x = point[0], y = point[1];
    let row = rows.find(entry => Math.abs(entry.y - y) <= Math.max(2.5, height * 0.34));
    if (!row) {
      row = { page: pageNumber, y, height, items: [] };
      rows.push(row);
    }
    row.items.push({ x, y, width: Math.max(0, item.width || 0), text: item.str, hasEOL: !!item.hasEOL });
    row.height = Math.max(row.height, height);
  }
  rows.sort((a, b) => a.y - b.y);
  return rows.map((row, index) => {
    row.items.sort((a, b) => a.x - b.x);
    let text = "";
    let previous = null;
    for (const item of row.items) {
      if (previous) {
        const gap = item.x - (previous.x + previous.width);
        const threshold = Math.max(0.55, Math.min(2.4, row.height * 0.085));
        if (gap > threshold && !/\s$/.test(text) && !/^\s/.test(item.text)) text += " ";
      }
      text += item.text;
      previous = item;
    }
    const first = row.items[0];
    return {
      id: `p${pageNumber}-l${index + 1}`,
      page: pageNumber,
      line: index + 1,
      text: text.replace(/\u00a0/g, " ").trim(),
      x: first?.x || 0,
      y: row.y,
      width: row.items.length ? Math.max(...row.items.map(item => item.x + item.width)) - (first?.x || 0) : 0,
      height: row.height,
      pageWidth: viewport.width,
      pageHeight: viewport.height,
      topRatio: row.y / viewport.height,
      bottomRatio: (viewport.height - row.y) / viewport.height,
      sourceItems: row.items.length
    };
  }).filter(line => line.text);
}

function detectRepeatedFurniture(pages) {
  const occurrences = new Map();
  for (const page of pages) {
    for (const line of page.lines) {
      const zone = line.topRatio <= HEADER_ZONE ? "header" : line.bottomRatio <= FOOTER_ZONE ? "footer" : "";
      if (!zone || line.text.length > 160 || isPageNumber(line.text)) continue;
      const normalized = cleanKey(line.text);
      // Abaikan baris yang hanya berisi nomor halaman setelah nomor dibuang.
      if (normalized.length < 4) continue;
      const key = zone + "|" + normalized;
      if (!occurrences.has(key)) occurrences.set(key, []);
      occurrences.get(key).push(line);
    }
  }

  const threshold = Math.max(2, Math.ceil(pages.length * MIN_REPEAT_RATIO));
  const repeated = [];
  for (const [key, lines] of occurrences) {
    const uniquePages = new Set(lines.map(line => line.page));
    if (uniquePages.size >= threshold) {
      repeated.push({
        id: "repeat-" + repeated.length,
        type: key.split("|")[0],
        text: lines[0].text,
        count: uniquePages.size,
        pageCount: pages.length,
        confidence: Math.min(0.99, 0.58 + uniquePages.size / pages.length * 0.4),
        lineIds: lines.map(line => line.id),
        selected: true,
        reason: `Pola judul/nomor halaman yang sama muncul di area ${key.startsWith("header|") ? "atas" : "bawah"} pada ${uniquePages.size} halaman.`
      });
    }
  }
  return repeated;
}

function detectPageNumbers(pages) {
  const results = [];
  for (const page of pages) {
    for (const line of page.lines) {
      if (!isPageNumber(line.text)) continue;
      const nearEdge = line.topRatio < 0.18 || line.bottomRatio < 0.18;
      if (!nearEdge) continue;
      results.push({
        id: "number-" + line.id,
        type: "page-number",
        text: line.text,
        count: 1,
        pageCount: pages.length,
        confidence: 0.96,
        lineIds: [line.id],
        selected: true,
        reason: "Nomor Romawi/angka berada di area tepi halaman."
      });
    }
  }
  return results;
}

function paragraphize(pages, removedIds) {
  const paragraphs = [];
  for (const page of pages) {
    const lines = page.lines.filter(line => !removedIds.has(line.id));
    let current = [];
    let previous = null;
    const flush = () => {
      if (!current.length) return;
      const text = current.reduce((joined, line, index) => {
        if (index === 0) return line.text;
        const previousLine = current[index - 1].text;
        const softHyphen = /\u00ad$/.test(previousLine);
        const repeatedPrefix = previousLine.endsWith("-") ? previousLine.slice(0, -1) : "";
        const isReduplication = Boolean(repeatedPrefix) &&
          line.text.toLocaleLowerCase("id").startsWith(repeatedPrefix.toLocaleLowerCase("id") + " ");
        if (softHyphen) return joined.replace(/\u00ad$/, "") + line.text;
        if (isReduplication) return joined + "-" + line.text;
        if (/[-\u2010-\u2014]$/.test(previousLine)) {
          return joined.replace(/[-\u2010-\u2014]$/, "") + line.text;
        }
        return joined + " " + line.text;
      }, "").replace(/\s+/g, " ").trim();
      if (text) paragraphs.push({
        id: `page-${page.page}-paragraph-${paragraphs.length + 1}`,
        page: page.page,
        text,
        lineIds: current.map(line => line.id),
        lineStart: current[0].line,
        lineEnd: current[current.length - 1].line,
        hyphenReview: current.slice(0, -1).flatMap((line, index) => {
          const next = current[index + 1];
          return /[-\u00ad\u2010\u2011\u2012\u2013\u2014]$/.test(line.text) && /^[a-zà-öø-ÿ]/i.test(next.text)
            ? [{ before: line.text, after: next.text, keep: line.text + " " + next.text, join: line.text.replace(/[-\u00ad\u2010-\u2014]$/, "") + next.text }]
            : [];
        })
      });
      current = [];
    };
    for (const line of lines) {
      const gap = previous ? line.y - previous.y : 0;
      const typical = Math.max(8, (previous?.height || line.height) * 1.35);
      const indentShift = previous && Math.abs(line.x - previous.x) > Math.max(18, line.height * 1.8);
      const pageGap = previous && line.page !== previous.page;
      if (current.length && (pageGap || gap > typical * 1.55 || indentShift)) flush();
      current.push(line);
      previous = line;
    }
    flush();
  }
  return paragraphs;
}

export function buildDeconstruction(pages) {
  const repeated = detectRepeatedFurniture(pages);
  const pageNumbers = detectPageNumbers(pages);
  const detections = [...repeated, ...pageNumbers];
  const removedIds = new Set(detections.filter(item => item.selected).flatMap(item => item.lineIds));
  const paragraphs = paragraphize(pages, removedIds);
  return {
    pageCount: pages.length,
    lineCount: pages.reduce((sum, page) => sum + page.lines.length, 0),
    detections,
    paragraphs,
    removedLineCount: removedIds.size
  };
}

export function buildCleanText(result, excludedIds = []) {
  const excluded = new Set(excludedIds);
  const removedIds = new Set(result.detections.filter(item => item.selected && !excluded.has(item.id)).flatMap(item => item.lineIds));
  const pages = result._pages || [];
  return paragraphize(pages, removedIds).map(item => item.text).join("\n\n");
}

export function buildSourceMap(result, excludedIds = []) {
  const excluded = new Set(excludedIds);
  const removed = result.detections.filter(item => item.selected && !excluded.has(item.id));
  const removedLineIds = new Set(removed.flatMap(item => item.lineIds));
  return {
    schema: "mediaforge-pdf-deconstructor-v1",
    pageCount: result.pageCount,
    removedElements: removed,
    paragraphs: paragraphize(result._pages, removedLineIds),
    sourceLines: result._pages.flatMap(page => page.lines).map(line => ({
      id: line.id, page: line.page, line: line.line, text: line.text,
      x: Math.round(line.x * 100) / 100, y: Math.round(line.y * 100) / 100,
      pageWidth: line.pageWidth, pageHeight: line.pageHeight
    }))
  };
}

export async function analyzePdfFile(file, onProgress = () => {}) {
  const pdfjs = await import("../vendor/pdfjs/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.mjs", import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await task.promise;
  const pages = [];
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      pages.push({ page: pageNumber, width: viewport.width, height: viewport.height, lines: groupTextItems(content.items, viewport, pageNumber) });
      onProgress({ current: pageNumber, total: pdf.numPages });
    }
  } finally {
    await task.destroy();
  }
  if (!pages.some(page => page.lines.length)) {
    throw new Error("PDF tidak memiliki teks yang bisa diekstrak. PDF hasil scan memerlukan OCR, yang belum termasuk versi ini.");
  }
  const result = buildDeconstruction(pages);
  result._pages = pages;
  result.paragraphs = paragraphize(pages, new Set(result.detections.filter(item => item.selected).flatMap(item => item.lineIds)));
  return result;
}
