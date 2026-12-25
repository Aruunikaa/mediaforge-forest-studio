// MediaForge Text Continuity Repair · Phase 3 sequence-aware matching
// Analysis only: never edits EPUB entries or source files.
// Legacy WebView-safe token patterns. Avoid Unicode property escapes here.
const wordPattern = /[A-Za-z0-9À-ÖØ-öø-ÿ]+/g;
const nonWordPattern = /[^A-Za-z0-9À-ÖØ-öø-ÿ]+/g;
const compact = value => String(value || "")
  .normalize("NFKC").toLocaleLowerCase("id")
  .replace(/[\u00ad\u2010-\u2015‐‑‒–—-]/g, "")
  .replace(nonWordPattern, "");
const displayNorm = value => String(value || "")
  .normalize("NFKC").toLocaleLowerCase("id")
  .replace(/[“”„]/g, '"').replace(/[‘’]/g, "'")
  .replace(/[\u00ad\u2010-\u2015‐‑‒–—]/g, "")
  .replace(/\s+/g, " ").trim();

// Proposal comparison preserves lexical hyphens while ignoring visual whitespace.
const proposalNorm = value => String(value || "")
  .normalize("NFKC").toLocaleLowerCase("id")
  .replace(/[“”„]/g, '"').replace(/[‘’]/g, "'")
  .replace(/[\u00ad]/g, "")
  .replace(/[\u2010-\u2015‐‑‒–—]/g, "-")
  .replace(/\s+/g, " ").trim();

const STOP = new Set([
  "yang","dan","di","ke","dari","pada","untuk","dengan","atau","ini","itu",
  "dalam","akan","adalah","sebagai","oleh","karena","tidak","dapat","lebih",
  "the","a","an","of","to","in","on","for","and","or","is","are","by","with"
]);

function tokenize(value) {
  wordPattern.lastIndex = 0;
  return (displayNorm(value).match(wordPattern) || []).filter(t => t.length > 1);
}
function bigrams(value) {
  const s = compact(value), set = new Set();
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}
function dice(a, b) {
  if (!a.size || !b.size) return 0;
  let common = 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const item of small) if (large.has(item)) common++;
  return (2 * common) / (a.size + b.size);
}
function tokenSimilarity(a, b) {
  const aa = new Map(), bb = new Map();
  for (const t of tokenize(a)) aa.set(t, (aa.get(t) || 0) + 1);
  for (const t of tokenize(b)) bb.set(t, (bb.get(t) || 0) + 1);
  if (!aa.size || !bb.size) return 0;
  let hit = 0, totalA = 0, totalB = 0;
  for (const [t, n] of aa) {
    const weight = STOP.has(t) ? 0.35 : Math.min(3, 1 + Math.log2(t.length));
    totalA += n * weight;
    hit += Math.min(n, bb.get(t) || 0) * weight;
  }
  for (const [t, n] of bb) {
    totalB += n * (STOP.has(t) ? 0.35 : Math.min(3, 1 + Math.log2(t.length)));
  }
  const precision = hit / Math.max(1, totalA);
  const recall = hit / Math.max(1, totalB);
  return precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
}
function similarity(a, b, candidate) {
  const ca = compact(a), cb = candidate.key;
  if (!ca || !cb) return 0;
  const ratio = Math.min(ca.length, cb.length) / Math.max(ca.length, cb.length);
  if (ratio < 0.34) return 0;
  const chars = dice(bigrams(a), candidate.grams);
  const words = tokenSimilarity(a, b);
  const containment = (ca.includes(cb) || cb.includes(ca)) ? 1 : 0;
  const lengthFit = Math.pow(ratio, 0.45);
  return Math.min(1, (0.56 * words + 0.29 * chars + 0.15 * containment) * lengthFit);
}
// Detect recurring text at the very top/bottom of PDF pages.
// This only excludes likely page furniture from matching candidates; it never edits PDF/EPUB text.
const furnitureKey = value => String(value || "").toLocaleLowerCase("id")
  .normalize("NFKC")
  .replace(/^(?:[ivxlcdm]{1,12}|\d{1,4})\s*[|:.-]?\s+/i, "")
  .replace(/\s+[|:.-]?\s*(?:[ivxlcdm]{1,12}|\d{1,4})$/i, "")
  .replace(/\d+/g, "#")
  .replace(/[^a-zà-öø-ÿ#]+/gi, " ")
  .replace(/\s+/g, " ").trim();

export function detectRepeatedPdfFurniture(pdf) {
  const occurrences = new Map();
  const pages = pdf.pages || [];
  for (const page of pages) {
    const positionedLines = page.lineMeta || page.lines || [];
    for (let index = 0; index < positionedLines.length; index++) {
      const line = positionedLines[index];
      const topRatio = Number(line.topRatio);
      const bottomRatio = Number(line.bottomRatio);
      const zone = Number.isFinite(topRatio) && topRatio <= 0.19 ? "header" :
        Number.isFinite(bottomRatio) && bottomRatio <= 0.16 ? "footer" : "";
      if (!zone || !line.text || line.text.length > 160) continue;
      const keyText = furnitureKey(line.text);
      if (keyText.length < 4 || /^(?:[ivxlcdm]{1,12}|#)$/i.test(keyText)) continue;
      const key = zone + "|" + keyText;
      if (!occurrences.has(key)) occurrences.set(key, []);
      occurrences.get(key).push({ page: page.page, line: index, text: line.text, zone });
    }
  }
  const threshold = Math.max(2, Math.ceil(pages.length * 0.18));
  const detected = [];
  for (const [key, rows] of occurrences) {
    const uniquePages = new Set(rows.map(row => row.page));
    if (uniquePages.size < threshold) continue;
    detected.push({
      id: "pdf-furniture-" + detected.length,
      type: key.split("|")[0],
      text: rows[0].text,
      count: uniquePages.size,
      pageCount: pages.length,
      lines: rows
    });
  }
  return detected;
}

export function makePdfCandidates(pdf) {
  const candidates = [];
  // Flatten lines in reading order while retaining page identity. Windows may
  // cross one page boundary for matching, but the boundary remains explicit metadata.
  const flat = [];
  const furniture = detectRepeatedPdfFurniture(pdf);
  const excluded = new Set(furniture.flatMap(group =>
    group.lines.map(row => `${row.page}:${row.line + 1}`)
  ));
  for (const page of pdf.pages || []) {
    const lines = (page.lines || []).filter(Boolean);
    lines.forEach((line, index) => {
      if (excluded.has(`${page.page}:${index + 1}`)) return;
      flat.push({ page: page.page, line: index + 1, text: typeof line === "string" ? line : line.text });
    });
  }
  const addCandidate = (records, text, position) => {
    const key = compact(text);
    if (key.length < 18 || key.length > 2400) return;
    const first = records[0], last = records[records.length - 1];
    candidates.push({
      page: first.page,
      pageStart: first.page,
      pageEnd: last.page,
      startLine: first.line,
      endLine: last.line,
      spansPages: first.page !== last.page,
      text, key, grams: bigrams(text), length: key.length,
      tokens: [...new Set(tokenize(text).filter(t => !STOP.has(t)))],
      position
    });
  };
  for (let start = 0; start < flat.length; start++) {
    let rawText = "";
    const records = [];
    for (let count = 1; count <= 16 && start + count <= flat.length; count++) {
      const record = flat[start + count - 1];
      // Do not create giant candidates across multiple page breaks. One adjacent
      // page transition is enough to match a paragraph continuing on the next page.
      if (records.length && record.page !== records[records.length - 1].page &&
          (record.page !== records[0].page + 1 || records.some(r => r.page !== records[0].page))) break;
      records.push(record);
      rawText = rawText ? `${rawText} ${record.text}` : record.text;
      if (compact(rawText).length > 2400) break;
      const position = candidates.length;
      addCandidate(records, rawText, position);

      // Dehyphenation is permitted only between consecutive lines on the SAME
      // PDF page. A page break is a structural boundary, never a word-wrap hint.
      if (count > 1 && record.page === records[records.length - 2].page) {
        const previousLine = records[records.length - 2].text.trimEnd();
        const currentLine = record.text.trimStart();
        const leftWord = previousLine.match(/([A-Za-zÀ-ÿ]{2,})[-\u00ad\u2010\u2011\u2012\u2013\u2014]$/)?.[1] || "";
        const rightWord = currentLine.match(/^([A-Za-zÀ-ÿ]+)/)?.[1] || "";
        const preservedSuffix = /^(?:Nya|Mu|Ku|nya|mu|ku)$/i.test(rightWord);
        const repeatedWord = leftWord && rightWord &&
          leftWord.toLocaleLowerCase("id") === rightWord.toLocaleLowerCase("id");
        if (/[-\u00ad\u2010\u2011\u2012\u2013\u2014]$/.test(previousLine) &&
            /^[a-zà-öø-ÿ]/u.test(currentLine) && !preservedSuffix && !repeatedWord) {
          // Remove only the hyphen at this exact line boundary.
          const prefix = rawText.slice(0, rawText.length - record.text.length);
          const dehyphenated = prefix.replace(/[-\u00ad\u2010\u2011\u2012\u2013\u2014]\s*$/, "") + currentLine;
          if (dehyphenated !== rawText) addCandidate(records, dehyphenated, position);
        }
      }
    }
  }
  return candidates;
}
function locationPenalty(candidate, cursor, totalCandidates) {
  if (cursor < 0) return 0;
  const delta = candidate.position - cursor;
  // PDF/EPUB order should be broadly monotonic. Backtracking is allowed for
  // split blocks, but strongly discouraged so unrelated repeated phrases do not win.
  if (delta < -18) return Math.min(0.30, 0.12 + Math.abs(delta) / Math.max(1, totalCandidates) * 0.8);
  if (delta < -4) return 0.055;
  if (delta > totalCandidates * 0.22) return Math.min(0.12, (delta / totalCandidates) * 0.25);
  return 0;
}
function hasIndonesianReduplication(text) {
  const value = displayNorm(text);
  const parts = value.match(/[a-zà-öø-ÿ]+(?:-[a-zà-öø-ÿ]+)+/gi) || [];
  return parts.some(part => {
    const pieces = part.split("-");
    if (pieces.length !== 2) return false;
    const [first, second] = pieces;
    if (first === second) return true;
    // Partial reduplication with common Indonesian clitics/possessive endings:
    // teman-temannya, rumah-rumahnya, buku-bukuku, anak-anaknya.
    return second.startsWith(first) &&
      /^(?:nya|mu|ku|lah|kah|pun)?$/i.test(second.slice(first.length));
  });
}

export function shouldPreserveEpubLexicalHyphen(epubText, pdfText) {
  if (!epubText || !pdfText || !hasIndonesianReduplication(epubText)) return false;
  if (compact(epubText) !== compact(pdfText)) return false;
  const epubHyphens = (String(epubText).match(/[-\u2010-\u2015]/g) || []).length;
  const pdfHyphens = (String(pdfText).match(/[-\u2010-\u2015]/g) || []).length;
  return epubHyphens > pdfHyphens;
}

function classify(epubText, pdfText, score, contextScore = 0) {
  const a = displayNorm(epubText), b = displayNorm(pdfText);
  const ca = compact(a), cb = compact(b);
  if (ca && ca === cb && a !== b) return {
    type: "Spasi / tanda hubung",
    detail: "Urutan karakter sama setelah normalisasi spasi dan tanda hubung. Periksa pemenggalan kata."
  };
  if (score >= 0.84 && a !== b) return {
    type: "Perbedaan teks ringan",
    detail: "Urutan dan sebagian besar kata cocok. Periksa karakter, tanda baca, atau pemenggalan."
  };
  if (score >= 0.70 && contextScore >= 0.48) return {
    type: "Kandidat kuat · konteks berurutan",
    detail: "Kemiripan teks didukung kecocokan urutan blok di sekitar pasangan ini."
  };
  if (score >= 0.56) return {
    type: "Kemiripan sedang",
    detail: "Ada kemiripan, tetapi teks atau konteks belum cukup kuat untuk usulan otomatis."
  };
  return { type: "Belum cocok", detail: "Tidak ditemukan pasangan PDF dengan kemiripan dan urutan yang cukup meyakinkan." };
}

export async function matchPdfToEpub(pdf, epub, onProgress = () => {}) {
  const candidates = makePdfCandidates(pdf);
  if (!candidates.length) throw new Error("Tidak ada kandidat teks PDF yang cukup panjang untuk dicocokkan.");
  const results = [];
  const blocks = epub.paragraphs || [];
  const pageLineMap = new Map((pdf.pages || []).map(page => [page.page, page.lines || []]));
  // Inverted index avoids comparing every EPUB block with every PDF window.
  const tokenIndex = new Map();
  for (const candidate of candidates) {
    for (const token of candidate.tokens) {
      if (!tokenIndex.has(token)) tokenIndex.set(token, []);
      tokenIndex.get(token).push(candidate);
    }
  }
  let cursor = -1;
  for (let index = 0; index < blocks.length; index++) {
    // Yield to the browser regularly so the UI remains responsive during long books.
    if (index % 2 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    const block = blocks[index], key = compact(block.text);
    if (key.length < 12) {
      results.push({ block, score: 0, candidate: null, status: "unmatched",
        type: "Teks terlalu pendek", detail: "Blok terlalu pendek untuk dicocokkan secara andal.", proposal: null });
      continue;
    }
    const blockTokens = [...new Set(tokenize(block.text).filter(t => !STOP.has(t)))];
    const hitCounts = new Map();
    for (const token of blockTokens) {
      for (const candidate of tokenIndex.get(token) || []) {
        hitCounts.set(candidate, (hitCounts.get(candidate) || 0) + 1);
      }
    }
    // Keep the shortlist deliberately small. A huge candidate pool locks the UI
    // and adds little accuracy after the strongest lexical anchors are selected.
    let pool = [...hitCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 420)
      .map(entry => entry[0]);
    if (!pool.length) {
      const center = Math.max(0, cursor);
      pool = candidates.slice(Math.max(0, center - 24), Math.min(candidates.length, center + 96));
    } else if (cursor >= 0) {
      const nearby = candidates.slice(Math.max(0, cursor - 16), Math.min(candidates.length, cursor + 64));
      const seen = new Set(pool);
      for (const candidate of nearby) {
        if (!seen.has(candidate)) { pool.push(candidate); seen.add(candidate); }
      }
      if (pool.length > 520) pool.length = 520;
    }
    let best = null, bestRaw = 0, bestAdjusted = 0;
    for (const candidate of pool) {
      const raw = similarity(block.text, candidate.text, candidate);
      if (raw < 0.24) continue;
      const penalty = locationPenalty(candidate, cursor, candidates.length);
      const adjusted = raw - penalty;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted; bestRaw = raw; best = candidate;
      }
    }

    // Context support: compare neighboring EPUB blocks against text immediately
    // before/after the proposed PDF window. This helps disambiguate repeated phrases.
    let contextScore = 0;
    if (best) {
      const prev = blocks[index - 1]?.text || "";
      const next = blocks[index + 1]?.text || "";
      const before = candidates
        .filter(c => c.position < best.position && best.position - c.position <= 2)
        .sort((a, b) => a.position - b.position).map(c => c.text).join(" ").slice(-520);
      const after = candidates
        .filter(c => c.position > best.position && c.position - best.position <= 2)
        .sort((a, b) => a.position - b.position).map(c => c.text).join(" ").slice(0, 520);
      const ctx = [];
      if (prev && before) ctx.push(tokenSimilarity(prev.slice(-260), before.slice(-260)));
      if (next && after) ctx.push(tokenSimilarity(next.slice(0, 260), after.slice(0, 260)));
      contextScore = ctx.length ? ctx.reduce((a, b) => a + b, 0) / ctx.length : 0;
    }
    // Position-aware score remains transparent in the UI as the confidence score.
    const score = best ? Math.max(0, Math.min(1, bestAdjusted * (0.94 + 0.06 * contextScore))) : 0;
    const classification = classify(block.text, best?.text || "", score, contextScore);
    const status = score >= 0.78 && (contextScore >= 0.18 || bestRaw >= 0.91)
      ? "matched" : score >= 0.50 ? "review" : "unmatched";
    const proposal = status === "matched" &&
      compact(block.text) !== compact(best?.text || "") &&
      !shouldPreserveEpubLexicalHyphen(block.text, best?.text || "")
      ? best?.text || null : null;
    results.push({
      block, score, rawScore: bestRaw, contextScore, candidate: best, status,
      ...classification, proposal
    });
    if (best && score >= 0.42) {
      cursor = Math.max(cursor, best.position);
    }
    if (index % 10 === 0 || index === blocks.length - 1) onProgress({ current: index + 1, total: blocks.length });
  }
  const counts = {
    total: results.length,
    matched: results.filter(x => x.status === "matched").length,
    review: results.filter(x => x.status === "review").length,
    unmatched: results.filter(x => x.status === "unmatched").length,
    proposals: results.filter(x => x.proposal).length
  };
  return { results, counts, candidateCount: candidates.length, ignoredFurniture: detectRepeatedPdfFurniture(pdf), method: "sequence-aware-hybrid-v5-repeated-page-furniture-filter" };
}
