// MediaForge Text Continuity Repair · Repair Engine V1
// Conservative XHTML edits: only a single plain text node inside a valid XML block.
const BLOCK_TAGS = new Set(["p","h1","h2","h3","h4","h5","h6","blockquote","figcaption","dt","dd"]);
const XHTML_NS = "http://www.w3.org/1999/xhtml";

const normalizeText = value => String(value || "")
  .replace(/\u00a0/g, " ")
  .replace(/\s+/g, " ")
  .trim();

function parseXml(raw, path) {
  const doc = new DOMParser().parseFromString(raw, "application/xhtml+xml");
  if (doc.querySelector("parsererror")) {
    throw new Error("XHTML berubah atau tidak valid: " + path);
  }
  return doc;
}

function collectBlocks(doc) {
  const body = doc.getElementsByTagNameNS("*", "body")[0] || doc.documentElement;
  const elements = [...body.getElementsByTagName("*")].filter(el => {
    const tag = (el.localName || el.nodeName.split(":").pop()).toLowerCase();
    return BLOCK_TAGS.has(tag) && !el.closest("nav");
  });
  const blocks = [];
  for (const el of elements) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll("script,style,svg,math").forEach(node => node.remove());
    const text = normalizeText(clone.textContent || "");
    if (text) blocks.push({ element: el, text, blockIndex: blocks.length });
  }
  return blocks;
}

function reasonFor(result, documentInfo, block) {
  if (!result || result.status !== "matched" || !result.candidate || !result.proposal) {
    return "Tidak ada proposal dengan status matched.";
  }
  if (result.score < 0.78) return "Skor kecocokan di bawah batas aman.";
  if (result.candidate.spansPages) return "Kandidat PDF melewati batas halaman; tidak boleh diterapkan otomatis.";
  if (!documentInfo || !documentInfo.validXml || documentInfo.recoveredHtml) {
    return "Dokumen XHTML memakai fallback/recovery atau bukan XML valid.";
  }
  if (!block) return "Blok EPUB tidak ditemukan pada posisi aslinya.";
  if (block.element.childNodes.length !== 1 || block.element.firstChild.nodeType !== 3) {
    return "Blok memiliki markup/lebih dari satu node; format inline tidak akan disentuh.";
  }
  if (normalizeText(block.element.firstChild.nodeValue) !== result.block.text) {
    return "Teks target berubah sejak analisis; jalankan analisis ulang.";
  }
  if (!String(result.proposal).trim()) return "Proposal PDF kosong.";
  const targetWords = normalizeText(result.block.text).split(/\\s+/).filter(Boolean).length;
  const proposalWords = normalizeText(result.proposal).split(/\\s+/).filter(Boolean).length;
  if (!targetWords || proposalWords < targetWords * 0.72 || proposalWords > targetWords * 1.28) {
    return "Panjang proposal terlalu berbeda dari blok target; kemungkinan kandidat mencakup teks di luar paragraf.";
  }
  return "";
}

export async function inspectRepairCandidates(epubResult, results) {
  if (!epubResult || !epubResult.zip) throw new Error("EPUB belum dibaca.");
  const documentMap = new Map((epubResult.documents || []).map(doc => [doc.path, doc]));
  const paths = [...new Set((results || []).map(r => r.block?.file).filter(Boolean))];
  const parsed = new Map();
  for (const path of paths) {
    const info = documentMap.get(path);
    if (!info || !info.validXml || info.recoveredHtml) continue;
    const entry = epubResult.zip.file(path);
    if (!entry) continue;
    try {
      const doc = parseXml(await entry.async("string"), path);
      parsed.set(path, collectBlocks(doc));
    } catch (_) {
      // A failed parse is a hard stop for that document, not a recovery opportunity.
    }
  }

  const eligible = {};
  const summary = { eligible: 0, skipped: 0, reasons: {} };
  for (const result of results || []) {
    const path = result.block?.file;
    const blocks = parsed.get(path);
    const block = blocks?.[result.block.blockIndex];
    const reason = reasonFor(result, documentMap.get(path), block);
    eligible[result.block.id] = reason ? { ok: false, reason } : { ok: true, reason: "" };
    if (result.proposal) {
      if (reason) {
        summary.skipped++;
        summary.reasons[reason] = (summary.reasons[reason] || 0) + 1;
      } else summary.eligible++;
    }
  }
  return { eligible, summary };
}

export async function buildRepairedEpub(epubResult, results, selectedIds, inspection) {
  if (!epubResult || !epubResult.zip) throw new Error("EPUB belum dibaca.");
  const selected = new Set(selectedIds || []);
  if (!selected.size) throw new Error("Pilih minimal satu blok yang eligible.");
  const resultMap = new Map((results || []).map(result => [result.block?.id, result]));
  const documentMap = new Map((epubResult.documents || []).map(doc => [doc.path, doc]));
  const byFile = new Map();

  for (const id of selected) {
    const result = resultMap.get(id);
    if (!result) throw new Error("Pilihan tidak ditemukan. Jalankan analisis ulang.");
    if (!inspection?.eligible?.[id]?.ok) {
      throw new Error("Blok " + id + " tidak eligible: " + (inspection?.eligible?.[id]?.reason || "status tidak diketahui"));
    }
    const path = result.block.file;
    if (!byFile.has(path)) byFile.set(path, []);
    byFile.get(path).push(result);
  }

  const replacements = new Map();
  for (const [path, fileResults] of byFile) {
    const info = documentMap.get(path);
    if (!info?.validXml || info.recoveredHtml) throw new Error("Dokumen tidak aman untuk diedit: " + path);
    const entry = epubResult.zip.file(path);
    if (!entry) throw new Error("File XHTML hilang: " + path);
    const raw = await entry.async("string");
    const doc = parseXml(raw, path);
    const blocks = collectBlocks(doc);
    for (const result of fileResults) {
      const block = blocks[result.block.blockIndex];
      const reason = reasonFor(result, info, block);
      if (reason) throw new Error("Validasi ulang gagal untuk " + result.block.id + ": " + reason);
      block.element.firstChild.nodeValue = String(result.proposal);
    }
    const serializedBody = new XMLSerializer().serializeToString(doc);
    const declaration = raw.match(/^\s*(<\?xml[^?]*\?>)/i)?.[1] || "";
    const serialized = declaration
      ? declaration + "\n" + serializedBody.replace(/^\s*<\?xml[^?]*\?>\s*/i, "")
      : serializedBody;
    parseXml(serialized, path);
    replacements.set(path, serialized);
  }

  // Rebuild in original entry order, with the EPUB mimetype entry first and uncompressed.
  const original = epubResult.zip;
  const mimeEntry = original.file("mimetype");
  if (!mimeEntry) throw new Error("EPUB tidak memiliki entri mimetype.");
  const mime = await mimeEntry.async("string");
  if (mime.trim() !== "application/epub+zip") throw new Error("Isi entri mimetype EPUB tidak valid.");
  const output = new JSZip();
  output.file("mimetype", mime, { compression: "STORE", createFolders: false });
  for (const name of Object.keys(original.files)) {
    if (name === "mimetype") continue;
    const entry = original.files[name];
    if (entry.dir) {
      output.folder(name);
      continue;
    }
    const data = replacements.has(name)
      ? replacements.get(name)
      : await original.file(name).async("uint8array");
    output.file(name, data, { createFolders: false, compression: "DEFLATE" });
  }
  const blob = await output.generateAsync({
    type: "blob",
    mimeType: "application/epub+zip",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
  return { blob, repairedCount: selected.size, changedFiles: replacements.size };
}
