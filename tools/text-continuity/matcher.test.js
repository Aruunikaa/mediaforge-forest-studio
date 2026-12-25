import test from "node:test";
import assert from "node:assert/strict";
import { makePdfCandidates, matchPdfToEpub, shouldPreserveEpubLexicalHyphen } from "./matcher.js";

const pdf = (...lines) => ({ pages: [{ page: 1, lines }] });

test("dehyphenates a genuine PDF line-wrap word", () => {
  const candidates = makePdfCandidates(pdf("maksi-", "mum adalah batas paling tinggi."));
  assert.ok(candidates.some(item => item.text.includes("maksimum adalah")));
});

test("preserves Indonesian reduplication across a PDF line wrap", () => {
  const candidates = makePdfCandidates(pdf("kupu-", "kupu adalah serangga yang sering ditemukan."));
  assert.ok(candidates.some(item => item.text.includes("kupu-kupu")));
  assert.ok(candidates.some(item => item.text.includes("kupukupu")));
});

test("preserves Indonesian clitic suffixes across a PDF line wrap", () => {
  const candidates = makePdfCandidates(pdf("firman-", "Nya menjadi pedoman bagi umat manusia."));
  assert.ok(candidates.some(item => item.text.includes("firman-Nya")));
  assert.ok(!candidates.some(item => item.text.includes("firmanNya")));
});

test("does not join words across PDF page boundaries", () => {
  const candidates = makePdfCandidates({ pages: [
    { page: 1, lines: ["maksi-"] },
    { page: 2, lines: ["mum adalah batas paling tinggi."] }
  ]});
  assert.ok(!candidates.some(item => item.text.includes("maksimum")));
});

test("keeps correct EPUB teman-temannya when PDF extraction says temantemannya", () => {
  assert.equal(shouldPreserveEpubLexicalHyphen("ibu teman-temannya.", "ibu temantemannya."), true);
});

test("keeps exact reduplication hyphens when PDF omits them", () => {
  assert.equal(shouldPreserveEpubLexicalHyphen("anak-anak bermain.", "anak-anak bermain."), false);
  assert.equal(shouldPreserveEpubLexicalHyphen("anak-anak bermain.", "anak-anak bermain."), false);
  assert.equal(shouldPreserveEpubLexicalHyphen("anak-anak bermain.", "anakanak bermain."), true);
});

test("does not protect ordinary lexical hyphen differences as reduplication", () => {
  assert.equal(shouldPreserveEpubLexicalHyphen("non-fiksi populer.", "nonfiksi populer."), false);
});

test("uses raw visual lines to recover a hyphenated line-wrap missed by hasEOL", () => {
  const candidates = makePdfCandidates({ pages: [{
    page: 1,
    lines: ["Beliau ada-lah berkat Tuhan yang kelihatan."],
    rawLines: ["Beliau ada-", "lah berkat Tuhan yang kelihatan."]
  }]});
  assert.ok(candidates.some(item => item.text.includes("Beliau adalah berkat")));
});

test("preserves a lexical reduplication hyphen split across visual lines", () => {
  const candidates = makePdfCandidates({ pages: [{
    page: 1,
    lines: ["ibu teman-temannya tinggal di rumah."],
    rawLines: ["ibu teman-", "temannya tinggal di rumah."]
  }]});
  assert.ok(candidates.some(item => item.text.includes("teman-temannya")));
  assert.ok(candidates.some(item => item.text.includes("temantemannya")));
});

test("keeps normalized and raw extraction hypotheses available", () => {
  const candidates = makePdfCandidates({ pages: [{
    page: 1,
    lines: ["Beliau adalah berkat Tuhan yang kelihatan."],
    rawLines: ["Beliau ada-", "lah berkat Tuhan yang kelihatan."]
  }]});
  assert.ok(candidates.some(item => item.extractionMode === "normalized"));
  assert.ok(candidates.some(item => item.extractionMode === "raw-visual-lines"));
});

test("chooses the joined word hypothesis for a visual line-end hyphen", () => {
  const candidates = makePdfCandidates(pdf(
    "Apalagi dalam diri kita bersemayam spirit (roh) yang",
    "menyimpan energi yang besar untuk membangkitkan kecerdasan",
    "jasmani (physical intelligent/PQ) dalam mem-",
    "bentuk kecerdasan emosi-perasaan-kemauan."
  ));
  assert.ok(candidates.some(item => item.text.includes("dalam membentuk kecerdasan")));
  assert.ok(candidates.some(item => item.text.includes("dalam mem-bentuk kecerdasan")));
});

test("offers both lexical and dehyphenated readings for a line-end hyphen", () => {
  const candidates = makePdfCandidates(pdf(
    "Ibu teman-",
    "temannya tinggal bersama keluarga."
  ));
  assert.ok(candidates.some(item => item.text.includes("teman-temannya")));
  assert.ok(candidates.some(item => item.text.includes("temantemannya")));
});

test("does not dehyphenate across page boundaries even in paragraph matching", () => {
  const candidates = makePdfCandidates({ pages: [
    { page: 1, lines: ["kata-"] },
    { page: 2, lines: ["kata berikutnya berada di halaman lain."] }
  ]});
  assert.ok(!candidates.some(item => item.text.includes("katakata")));
});

test("marks an exact EPUB paragraph as already correct regardless of fuzzy context score", async () => {
  const paragraph = "Bersukacitalah senantiasa dalam Tuhan! Sekali lagi kukatakan: bersukacitalah!";
  const result = await matchPdfToEpub(
    pdf("Bersukacitalah senantiasa dalam Tuhan! Sekali lagi", "kukatakan: bersukacitalah!"),
    { paragraphs: [{ id: "p1", text: paragraph }] }
  );
  assert.equal(result.results[0].status, "matched");
  assert.equal(result.results[0].score, 1);
  assert.equal(result.results[0].type, "Sudah cocok");
  assert.equal(result.results[0].proposal, null);
});

test("does not treat a lexical hyphen difference as an exact paragraph match", async () => {
  const result = await matchPdfToEpub(
    pdf("Dalam mem- bentuk kecerdasan emosi."),
    { paragraphs: [{ id: "p1", text: "Dalam membentuk kecerdasan emosi." }] }
  );
  assert.notEqual(result.results[0].type, "Sudah cocok");
});
