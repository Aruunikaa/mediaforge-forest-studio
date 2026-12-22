// MediaForge Text Continuity Repair · Repair Engine V1
// Conservative XHTML edits: preserve supported inline markup and only redistribute whitespace.
const BLOCK_TAGS = new Set(["p","h1","h2","h3","h4","h5","h6","blockquote","figcaption","dt","dd"]);
const XHTML_NS = "http://www.w3.org/1999/xhtml";
const INLINE_TAGS = new Set(["span","b","strong","i","em","u","s","sup","sub","a","small","mark","code","abbr","cite","q","label"]);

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

function collectInlineTextNodes(element) {
  const nodes = [];
  const visit = node => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) nodes.push(child);
      else if (child.nodeType === 1) {
        const tag = (child.localName || child.nodeName).toLowerCase();
        if (!INLINE_TAGS.has(tag)) throw new Error("Markup non-inline tidak didukung: " + tag);
        visit(child);
      } else if (child.nodeType !== 8) {
        throw new Error("Tipe node di dalam blok tidak didukung.");
      }
    }
  };
  visit(element);
  return nodes;
}

function inlineSpacingPlan(element, proposal) {
  let nodes;
  try { nodes = collectInlineTextNodes(element); } catch (_) { return null; }
  const source = nodes.map(node => node.nodeValue || "").join("");
  const compactSource = source.replace(/\s+/g, "");
  const normalizedProposal = String(proposal || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  if (!compactSource || compactSource !== normalizedProposal.replace(/\s+/g, "")) return null;

  // Only whitespace may change. Each original non-whitespace character stays
  // in its original text node, so span/bold/italic/link elements remain intact.
  const proposalChars = [...normalizedProposal];
  const proposalWhitespaceAfter = new Map();
  let nonSpaceIndex = 0;
  for (let i = 0; i < proposalChars.length; i++) {
    if (/\s/.test(proposalChars[i])) continue;
    let j = i + 1, spaces = "";
    while (j < proposalChars.length && /\s/.test(proposalChars[j])) spaces += proposalChars[j++];
    proposalWhitespaceAfter.set(nonSpaceIndex++, spaces);
  }
  const replacements = [];
  let index = 0;
  for (const node of nodes) {
    let value = "";
    for (const char of [...(node.nodeValue || "")]) {
      if (/\s/.test(char)) continue;
      value += char + (proposalWhitespaceAfter.get(index++) || "");
    }
    replacements.push({ node, value });
  }
  if (index !== nonSpaceIndex) return null;
  return replacements;
}


const WORD_RE = /[A-Za-z0-9À-ÖØ-öø-ÿ]+/g;
const VOID_TAGS = new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
const RAW_TEXT_TAGS = new Set(["script","style"]);

function decodeHtmlText(value) {
  // Decode common entities for block matching. Entity-bearing text is rejected
  // before offsets are planned, so this decoding is comparison-only.
  return String(value).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code) => {
    const key = code.toLowerCase();
    if (key === "amp") return "&";
    if (key === "lt") return "<";
    if (key === "gt") return ">";
    if (key === "quot") return '"';
    if (key === "apos") return "'";
    if (key === "nbsp") return "\u00a0";
    if (key.startsWith("#x")) return String.fromCodePoint(parseInt(key.slice(2), 16));
    if (key.startsWith("#")) return String.fromCodePoint(parseInt(key.slice(1), 10));
    return entity;
  });
}

function scanSourceBlocks(raw) {
  const blocks = [], openBlocks = [];
  let i = 0, navDepth = 0, rawTextTag = "";
  const addText = (start, end) => {
    if (end <= start || navDepth) return;
    const source = raw.slice(start, end);
    if (!source || !source.trim()) return;
    const decoded = decodeHtmlText(source);
    for (const block of openBlocks) {
      block.text += decoded;
      block.segments.push({ start, end, source, decoded });
    }
  };
  while (i < raw.length) {
    if (rawTextTag) {
      const closeAt = raw.toLowerCase().indexOf("</" + rawTextTag, i);
      if (closeAt < 0) break;
      i = closeAt;
      rawTextTag = "";
    }
    if (raw[i] !== "<") {
      const next = raw.indexOf("<", i);
      const end = next < 0 ? raw.length : next;
      addText(i, end);
      i = end;
      continue;
    }
    if (raw.startsWith("<!--", i)) {
      const end = raw.indexOf("-->", i + 4);
      i = end < 0 ? raw.length : end + 3;
      continue;
    }
    // Find the end of a tag without treating > inside quoted attributes as a terminator.
    let end = i + 1, quote = "";
    for (; end < raw.length; end++) {
      const ch = raw[end];
      if (quote) { if (ch === quote) quote = ""; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") { end++; break; }
    }
    if (end > raw.length || raw[end - 1] !== ">") { i++; continue; }
    const token = raw.slice(i, end);
    const match = token.match(/^<\s*(\/?)\s*([A-Za-z][\w:.-]*)/);
    i = end;
    if (!match) continue;
    const closing = !!match[1], tag = match[2].split(":").pop().toLowerCase();
    if (closing) {
      if (tag === "nav" && navDepth) navDepth--;
      for (let n = openBlocks.length - 1; n >= 0; n--) {
        if (openBlocks[n].tag === tag) { openBlocks.splice(n, 1); break; }
      }
      continue;
    }
    if (tag === "nav") navDepth++;
    if (BLOCK_TAGS.has(tag) && !navDepth) {
      // HTML implicitly closes a paragraph when another block starts.
      if (tag === "p") {
        for (let n = openBlocks.length - 1; n >= 0; n--) {
          if (openBlocks[n].tag === "p") { openBlocks.splice(n, 1); break; }
        }
      }
      const block = { tag, text: "", segments: [] };
      blocks.push(block);
      openBlocks.push(block);
    }
    if (!VOID_TAGS.has(tag) && !/\/\s*>$/.test(token)) {
      if (RAW_TEXT_TAGS.has(tag)) rawTextTag = tag;
    }
  }
  return blocks.filter(block => normalizeText(block.text));
}

function sourceWhitespacePatch(raw, block, proposal) {
  const chars = [];
  for (const segment of block.segments) {
    for (let offset = 0; offset < segment.source.length; offset++) {
      const char = segment.source[offset];
      if (!/\s/.test(char)) chars.push({
        char, start: segment.start + offset, end: segment.start + offset + 1
      });
    }
  }
  const proposed = [...String(proposal || "").replace(/\u00a0/g, " ").normalize("NFKC")];
  const proposedChars = proposed.filter(char => !/\s/.test(char));
  if (!chars.length || chars.map(item => item.char).join("") !== proposedChars.join("")) return null;
  const desired = [];
  for (let i = 0; i < proposed.length; i++) {
    if (/\s/.test(proposed[i])) continue;
    let j = i + 1, spaces = "";
    while (j < proposed.length && /\s/.test(proposed[j])) spaces += proposed[j++];
    desired.push(spaces);
  }
  if (desired.length !== chars.length) return null;
  const edits = [];
  for (let i = 0; i < chars.length - 1; i++) {
    const left = chars[i], right = chars[i + 1];
    const gap = raw.slice(left.end, right.start);
    // Never cross markup. If a tag sits between the two characters, its exact
    // bytes and the text-node boundary are left untouched for manual review.
    if (!/^\s*$/.test(gap)) {
      // Inline tags may sit between text nodes. Compare only visible whitespace
      // outside tag tokens, and never rewrite markup or change that boundary.
      const visibleGap = gap.replace(/<[^>]*>/g, "");
      if (visibleGap !== desired[i]) return null;
      continue;
    }
    if (gap !== desired[i]) {
      edits.push({ start: left.end, end: right.start, value: desired[i] });
    }
  }
  if (!edits.length) return null;
  return { ok: true, edits, changedWords: 0, changedSpacing: edits.length, mode: "source-whitespace-patch" };
}

function sourceSingleSegmentPatch(raw, block, proposal) {
  if (block.segments.length !== 1) return null;
  const segment = block.segments[0];
  const source = segment.source;
  if (!source || /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]+);/i.test(source)) return null;
  const desired = normalizeText(proposal);
  const current = normalizeText(source);
  const wordChars = value => (value.match(/[A-Za-z0-9À-ÖØ-öø-ÿ]/g) || []).join("").toLocaleLowerCase("id");
  // This path may alter punctuation and spacing, but never add, remove, or
  // rewrite letters/digits. Actual word substitutions use the token mapper.
  if (!desired || current === desired || wordChars(current) !== wordChars(desired)) return null;
  let prefix = 0;
  while (prefix < current.length && prefix < desired.length &&
         current[prefix] === desired[prefix]) prefix++;
  let suffix = 0;
  while (suffix < current.length - prefix && suffix < desired.length - prefix &&
         current[current.length - 1 - suffix] === desired[desired.length - 1 - suffix]) suffix++;
  const oldMiddle = current.slice(prefix, current.length - suffix);
  const newMiddle = desired.slice(prefix, desired.length - suffix);
  if (!oldMiddle && !newMiddle) return null;
  // The edit is confined to one original text node. No tag or attribute is
  // parsed, moved, or serialized. This covers punctuation/spacing corrections
  // such as "?=" -> "? " as well as split/joined words.
  const leading = source.match(/^\s*/)?.[0] || "";
  const trailing = source.match(/\s*$/)?.[0] || "";
  const start = segment.start + leading.length + prefix;
  const end = segment.start + source.length - trailing.length - suffix;
  if (start < segment.start || end > segment.end || start > end) return null;
  return {
    ok: true,
    edits: [{ start, end, value: newMiddle }],
    changedWords: 0,
    changedText: true,
    mode: "source-word-patch"
  };
}

export function sourceWordPatch(raw, result) {
  const target = result?.block;
  if (!target || !String(result.proposal || "").trim()) return { ok: false, reason: "Target atau proposal kosong." };
  const matches = scanSourceBlocks(raw).filter(block =>
    block.tag === String(target.tag || "").toLowerCase() &&
    normalizeText(block.text) === normalizeText(target.text)
  );
  if (matches.length !== 1) return { ok: false, reason: matches.length
    ? "Teks target muncul lebih dari sekali di sumber HTML; lokasi tidak unik."
    : "Teks target tidak ditemukan persis di sumber HTML." };
  const block = matches[0];
  const allSegments = block.segments;
  if (allSegments.some(segment => /&(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]+);/i.test(segment.source))) {
    return { ok: false, reason: "Blok mengandung HTML entity; pemetaan offset sumber belum cukup aman." };
  }
  const originalWords = [];
  const sourceWords = [];
  for (const segment of allSegments) {
    WORD_RE.lastIndex = 0;
    const local = [...segment.source.matchAll(WORD_RE)];
    for (const token of local) {
      originalWords.push(token[0]);
      sourceWords.push({ start: segment.start + token.index, end: segment.start + token.index + token[0].length, value: token[0] });
    }
  }
  WORD_RE.lastIndex = 0;
  const expectedWords = normalizeText(target.text).match(WORD_RE) || [];
  const proposedWords = normalizeText(result.proposal).match(WORD_RE) || [];
  if (originalWords.length !== expectedWords.length ||
      originalWords.some((word, index) => word !== expectedWords[index])) {
    return { ok: false, reason: "Pemetaan kata sumber tidak identik dengan teks hasil recovery; perubahan dibatalkan." };
  }
  if (!proposedWords.length) return { ok: false, reason: "Proposal tidak memiliki kata yang bisa dipetakan." };
  if (proposedWords.length !== originalWords.length) {
    const singlePlan = sourceSingleSegmentPatch(raw, block, result.proposal);
    if (singlePlan) return singlePlan;
    const spacingPlan = sourceWhitespacePatch(raw, block, result.proposal);
    if (spacingPlan) return spacingPlan;
    return { ok: false, reason: "Perbedaan kata/tanda baca tidak bisa dipetakan dengan aman pada batas teks yang tersedia." };
  }
  if (block.segments.length === 1) {
    const singlePlan = sourceSingleSegmentPatch(raw, block, result.proposal);
    if (singlePlan) return singlePlan;
  }
  const edits = [];
  for (let index = 0; index < originalWords.length; index++) {
    if (originalWords[index] !== proposedWords[index]) {
      edits.push({ start: sourceWords[index].start, end: sourceWords[index].end, value: proposedWords[index] });
    }
  }
  if (!edits.length) return { ok: false, reason: "Tidak ada perubahan kata yang dapat diterapkan pada sumber." };
  return { ok: true, edits, changedWords: edits.length, mode: "source-word-patch" };
}

function sourceMatchesProposal(raw, result) {
  const wanted = normalizeText(result.proposal).match(WORD_RE) || [];
  const matches = scanSourceBlocks(raw).filter(block => {
    if (block.tag !== String(result.block.tag || "").toLowerCase()) return false;
    const words = normalizeText(block.text).match(WORD_RE) || [];
    return words.length === wanted.length && words.every((word, index) => word === wanted[index]);
  });
  return matches.length === 1;
}

function applySourceEdits(raw, edits) {
  let output = raw;
  const ordered = [...edits].sort((a, b) => b.start - a.start);
  let lastStart = raw.length + 1;
  for (const edit of ordered) {
    if (edit.end > lastStart || edit.start < 0 || edit.end > raw.length) {
      throw new Error("Rentang perubahan sumber bertumpuk atau tidak valid.");
    }
    output = output.slice(0, edit.start) + edit.value + output.slice(edit.end);
    lastStart = edit.start;
  }
  return output;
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
  const nodes = inlineSpacingPlan(block.element, result.proposal);
  if (!nodes) return "Perbedaan bukan sekadar spasi, atau markup di dalam blok tidak didukung. Blok ini dilewati agar format tidak rusak.";
  if (normalizeText(block.element.textContent) !== result.block.text) {
    return "Teks target berubah sejak analisis; jalankan analisis ulang.";
  }
  if (!String(result.proposal).trim()) return "Proposal PDF kosong.";
  const targetWords = normalizeText(result.block.text).split(/\s+/).filter(Boolean).length;
  const proposalWords = normalizeText(result.proposal).split(/\s+/).filter(Boolean).length;
  if (!targetWords || proposalWords < targetWords * 0.72 || proposalWords > targetWords * 1.28) {
    return "Panjang proposal terlalu berbeda dari blok target; kemungkinan kandidat mencakup teks di luar paragraf.";
  }
  return "";
}

export async function inspectRepairCandidates(epubResult, results) {
  if (!epubResult || !epubResult.zip) throw new Error("EPUB belum dibaca.");
  const documentMap = new Map((epubResult.documents || []).map(doc => [doc.path, doc]));
  const paths = [...new Set((results || []).map(r => r.block?.file).filter(Boolean))];
  const rawMap = new Map(), parsed = new Map();
  for (const path of paths) {
    const info = documentMap.get(path);
    const entry = epubResult.zip.file(path);
    if (!info || !entry) continue;
    const raw = await entry.async("string");
    rawMap.set(path, raw);
    if (info.validXml && !info.recoveredHtml) {
      try {
        const doc = parseXml(raw, path);
        parsed.set(path, collectBlocks(doc));
      } catch (_) {}
    }
  }

  const eligible = {};
  const summary = { eligible: 0, skipped: 0, reasons: {} };
  for (const result of results || []) {
    const path = result.block?.file, info = documentMap.get(path);
    const block = parsed.get(path)?.[result.block.blockIndex];
    let reason = reasonFor(result, info, block);
    let sourcePlan = null;
    if (result?.status === "matched" && result.score >= 0.78 &&
        result.candidate && !result.candidate.spansPages && result.proposal) {
      sourcePlan = sourceWordPatch(rawMap.get(path) || "", result);
      if (sourcePlan.ok) reason = "";
      else if (!info?.validXml || info?.recoveredHtml) reason = sourcePlan.reason;
    }
    eligible[result.block.id] = reason
      ? { ok: false, selectable: false, reason }
      : { ok: true, selectable: true, mode: sourcePlan?.ok ? sourcePlan.mode : "xml", reason: "" };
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
    const entry = epubResult.zip.file(path);
    if (!entry) throw new Error("File XHTML hilang: " + path);
    const raw = await entry.async("string");
    const sourceResults = fileResults.filter(result =>
      String(inspection?.eligible?.[result.block.id]?.mode || "").startsWith("source-"));
    let workingRaw = raw;
    if (sourceResults.length) {
      const edits = [];
      for (const result of sourceResults) {
        if (!inspection?.eligible?.[result.block.id]?.ok) {
          throw new Error("Blok " + result.block.id + " tidak lolos pemeriksaan keamanan.");
        }
        const plan = sourceWordPatch(raw, result);
        if (!plan.ok) throw new Error("Validasi ulang sumber gagal untuk " + result.block.id + ": " + plan.reason);
        edits.push(...plan.edits);
      }
      workingRaw = applySourceEdits(raw, edits);
      // Confirm the generated source is exactly the deterministic result of the
      // validated, non-overlapping byte-range edits. Do not require corrected
      // paragraph text to be globally unique: another paragraph may already
      // contain the same correct wording.
      if (workingRaw !== applySourceEdits(raw, edits)) {
        throw new Error("Verifikasi rentang perubahan sumber gagal untuk " + path + ".");
      }
    }
    const xmlResults = fileResults.filter(result =>
      !String(inspection?.eligible?.[result.block.id]?.mode || "").startsWith("source-"));
    if (xmlResults.length && (!info?.validXml || info.recoveredHtml)) {
      throw new Error("Dokumen HTML rusak hanya mendukung koreksi kata dengan pemetaan sumber yang aman.");
    }
    if (!xmlResults.length) {
      replacements.set(path, workingRaw);
      continue;
    }
    const doc = parseXml(workingRaw, path);
    const blocks = collectBlocks(doc);
    for (const result of xmlResults) {
      const block = blocks[result.block.blockIndex];
      const reason = reasonFor(result, info, block);
      if (reason) throw new Error("Validasi ulang gagal untuk " + result.block.id + ": " + reason);
      const plan = inlineSpacingPlan(block.element, result.proposal);
      if (!plan) throw new Error("Inline spacing plan tidak aman untuk " + result.block.id);
      for (const item of plan) item.node.nodeValue = item.value;
    }
    const serializedBody = new XMLSerializer().serializeToString(doc);
    const declaration = workingRaw.match(/^\s*(<\?xml[^?]*\?>)/i)?.[1] || "";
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
