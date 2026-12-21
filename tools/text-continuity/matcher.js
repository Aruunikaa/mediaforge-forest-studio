// MediaForge Text Continuity Repair · Phase 2 matching and proposal engine
// Analysis only: never edits EPUB entries or source files.
const compact = value => String(value || "")
  .normalize("NFKC").toLocaleLowerCase("id")
  .replace(/[\u00ad\u2010-\u2015-]/g, "")
  .replace(/[^\p{L}\p{N}]+/gu, "");

const displayNorm = value => String(value || "")
  .normalize("NFKC").toLocaleLowerCase("id")
  .replace(/[“”„]/g, '"').replace(/[‘’]/g, "'")
  .replace(/\s+/g, " ").trim();

function bigrams(value) {
  const s = compact(value);
  const set = new Set();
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
function makePdfCandidates(pdf) {
  const candidates = [];
  for (const page of pdf.pages || []) {
    const lines = (page.lines || []).filter(Boolean);
    for (let start = 0; start < lines.length; start++) {
      let text = "";
      for (let count = 1; count <= 10 && start + count <= lines.length; count++) {
        text = text ? `${text} ${lines[start + count - 1]}` : lines[start];
        const key = compact(text);
        if (key.length < 24) continue;
        if (key.length > 1800) break;
        candidates.push({
          page: page.page, startLine: start + 1, endLine: start + count,
          text, key, grams: bigrams(text), length: key.length
        });
      }
    }
  }
  return candidates;
}
function classify(epubText, pdfText, score) {
  const a = displayNorm(epubText), b = displayNorm(pdfText);
  const ca = compact(a), cb = compact(b);
  if (ca && ca === cb && a !== b) return {
    type: "Spasi / tanda hubung", detail: "Urutan karakter sama setelah spasi dan tanda hubung diabaikan. Periksa pemenggalan kata."
  };
  if (score >= 0.72 && a !== b) return {
    type: "Perbedaan teks ringan", detail: "Teks cukup mirip, tetapi ada karakter atau kata yang berbeda. Perlu pemeriksaan."
  };
  if (score >= 0.48) return {
    type: "Kemiripan sedang", detail: "Pasangan mungkin benar, tetapi keyakinan belum cukup untuk usulan otomatis."
  };
  return { type: "Belum cocok", detail: "Tidak ditemukan pasangan PDF yang cukup meyakinkan." };
}
export function matchPdfToEpub(pdf, epub, onProgress = () => {}) {
  const candidates = makePdfCandidates(pdf);
  if (!candidates.length) throw new Error("Tidak ada kandidat teks PDF yang cukup panjang untuk dicocokkan.");
  const results = [];
  const blocks = epub.paragraphs || [];
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    const key = compact(block.text);
    if (key.length < 12) {
      results.push({ block, score: 0, candidate: null, status: "unmatched", ...classify(block.text, "", 0) });
      continue;
    }
    const grams = bigrams(block.text);
    let best = null, bestScore = 0;
    for (const candidate of candidates) {
      const ratio = Math.min(key.length, candidate.length) / Math.max(key.length, candidate.length);
      if (ratio < 0.56) continue;
      // Length penalty prevents a short phrase from matching a much larger paragraph.
      const score = dice(grams, candidate.grams) * (0.72 + 0.28 * ratio);
      if (score > bestScore) { bestScore = score; best = candidate; }
    }
    const classification = classify(block.text, best?.text || "", bestScore);
    const status = bestScore >= 0.72 ? "matched" : bestScore >= 0.48 ? "review" : "unmatched";
    results.push({
      block, score: bestScore, candidate: best, status,
      ...classification,
      proposal: status === "matched" && displayNorm(block.text) !== displayNorm(best?.text || "")
        ? best?.text || null : null
    });
    if (index % 20 === 0 || index === blocks.length - 1) onProgress({ current: index + 1, total: blocks.length });
  }
  const counts = {
    total: results.length,
    matched: results.filter(x => x.status === "matched").length,
    review: results.filter(x => x.status === "review").length,
    unmatched: results.filter(x => x.status === "unmatched").length,
    proposals: results.filter(x => x.proposal).length
  };
  return { results, counts, candidateCount: candidates.length };
}
