import test from "node:test";
import assert from "node:assert/strict";
import { makePdfCandidates, shouldPreserveEpubLexicalHyphen, detectRepeatedPdfFurniture, matchPdfToEpub } from "./matcher.js";

const pdf = (...lines) => ({ pages: [{ page: 1, lines }] });

test("dehyphenates a genuine PDF line-wrap word", () => {
  const candidates = makePdfCandidates(pdf("maksi-", "mum adalah batas paling tinggi."));
  assert.ok(candidates.some(item => item.text.includes("maksimum adalah")));
});

test("preserves Indonesian reduplication across a PDF line wrap", () => {
  const candidates = makePdfCandidates(pdf("kupu-", "kupu adalah serangga yang sering ditemukan."));
  assert.ok(candidates.some(item => item.text.includes("kupu- kupu")));
  assert.ok(!candidates.some(item => item.text.includes("kupukupu")));
});

test("preserves Indonesian clitic suffixes across a PDF line wrap", () => {
  const candidates = makePdfCandidates(pdf("firman-", "Nya menjadi pedoman bagi umat manusia."));
  assert.ok(candidates.some(item => item.text.includes("firman- Nya")));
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

test("detects recurring headers with changing Roman page numbers", () => {
  const pages = Array.from({ length: 8 }, (_, index) => ({
    page: index + 1,
    lines: [
      { text: index % 2 ? `lxx${["i","ii","iii","iv","v","vi","vii","viii"][index]} Desain Jiwa` : `Desain Jiwa lxx${["i","ii","iii","iv","v","vi","vii","viii"][index]}`, topRatio: 0.08, bottomRatio: 0.92 },
      { text: `Isi paragraf halaman ${index + 1} berisi pembahasan yang cukup panjang untuk dicocokkan.`, topRatio: 0.32, bottomRatio: 0.68 }
    ]
  }));
  const detected = detectRepeatedPdfFurniture({ pages });
  assert.equal(detected.length, 1);
  assert.equal(detected[0].count, 8);
  const candidates = makePdfCandidates({ pages });
  assert.ok(candidates.every(item => !item.text.includes("Desain Jiwa")));
  assert.ok(candidates.some(item => item.text.includes("Isi paragraf halaman 1")));
});

test("does not filter repeated body text outside page edges", () => {
  const pages = Array.from({ length: 6 }, (_, index) => ({
    page: index + 1,
    lines: [
      { text: "Kalimat isi buku yang kebetulan berulang pada setiap halaman.", topRatio: 0.35, bottomRatio: 0.65 }
    ]
  }));
  assert.equal(detectRepeatedPdfFurniture({ pages }).length, 0);
  assert.ok(makePdfCandidates({ pages }).length > 0);
});

test("does not classify a one-off chapter heading as recurring page furniture", () => {
  const pages = [
    { page: 1, lines: [{ text: "Bab Pertama", topRatio: 0.08, bottomRatio: 0.92 }] },
    { page: 2, lines: [{ text: "Bab Kedua", topRatio: 0.08, bottomRatio: 0.92 }] },
    { page: 3, lines: [{ text: "Bab Ketiga", topRatio: 0.08, bottomRatio: 0.92 }] }
  ];
  assert.equal(detectRepeatedPdfFurniture({ pages }).length, 0);
});

test("detects recurring headers from the real reader shape: string lines plus lineMeta", () => {
  const pages = Array.from({ length: 8 }, (_, index) => {
    const header = index % 2 ? `lxx${index + 1} Desain Jiwa` : `Desain Jiwa lxx${index + 1}`;
    const body = `Isi paragraf halaman ${index + 1} berisi pembahasan yang cukup panjang untuk dicocokkan.`;
    return {
      page: index + 1,
      lines: [header, body],
      lineMeta: [
        { text: header, topRatio: 0.08, bottomRatio: 0.92 },
        { text: body, topRatio: 0.32, bottomRatio: 0.68 }
      ]
    };
  });
  const detected = detectRepeatedPdfFurniture({ pages });
  assert.equal(detected.length, 1);
  assert.equal(detected[0].count, 8);
  const candidates = makePdfCandidates({ pages });
  assert.ok(candidates.every(item => !item.text.includes("Desain Jiwa")));
  assert.ok(candidates.some(item => item.text.includes("Isi paragraf halaman 1")));
});

test("does not propose a word correction for punctuation or whitespace-only differences", async () => {
  const body = "St. Paulus pelindung jiwa dalam salam de colores menyatakan bahwa ia telah menemukan rahasia mendapatkan sukacita dalam segala keadaan.";
  const pdf = { pages: [{ page: 1, lines: [body] }] };
  const epub = { paragraphs: [{ id: "p1", blockIndex: 0, text: body.replace("St. Paulus", "St. Paulus,").replace("dalam salam", "dalam  salam") }] };
  const result = await matchPdfToEpub(pdf, epub);
  assert.equal(result.results[0].proposal, null);
});
