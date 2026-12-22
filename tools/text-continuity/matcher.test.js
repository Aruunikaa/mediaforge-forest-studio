import test from "node:test";
import assert from "node:assert/strict";
import { makePdfCandidates } from "./matcher.js";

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
