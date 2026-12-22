import test from "node:test";
import assert from "node:assert/strict";
import { sourceWordPatch } from "./repair.js";

const result = (text, proposal, tag = "p") => ({
  status: "matched",
  score: 0.93,
  candidate: { spansPages: false },
  proposal,
  block: { tag, text }
});

function apply(raw, edits) {
  let out = raw;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, edit.start) + edit.value + out.slice(edit.end);
  }
  return out;
}

test("patches only words while retaining malformed tags and attributes byte-for-byte", () => {
  const raw = '<p class="calibre1"><b class="calibre10">Halo</b></span> dunia.</p>';
  const plan = sourceWordPatch(raw, result("Halo dunia.", "Hai dunia."));
  assert.equal(plan.ok, true);
  assert.equal(plan.changedWords, 1);
  assert.equal(apply(raw, plan.edits), '<p class="calibre1"><b class="calibre10">Hai</b></span> dunia.</p>');
});

test("tolerates unmatched closing inline tags without rewriting them", () => {
  const raw = '<p class="x">Satu</span> dua.</p>';
  const plan = sourceWordPatch(raw, result("Satu dua.", "Satu tiga."));
  assert.equal(plan.ok, true);
  assert.equal(apply(raw, plan.edits), '<p class="x">Satu</span> tiga.</p>');
});

test("allows a corrected phrase that already exists in another paragraph", () => {
  const raw = "<p>Satu dua.</p><p>Satu tiga.</p>";
  const plan = sourceWordPatch(raw, result("Satu dua.", "Satu tiga."));
  assert.equal(plan.ok, true);
});

test("rejects duplicate target blocks", () => {
  const raw = "<p>Satu dua.</p><p>Satu dua.</p>";
  const plan = sourceWordPatch(raw, result("Satu dua.", "Satu tiga."));
  assert.equal(plan.ok, false);
  assert.match(plan.reason, /lebih dari sekali/);
});

test("rejects changed word counts rather than shifting later words", () => {
  const raw = "<p>Satu dua tiga.</p>";
  const plan = sourceWordPatch(raw, result("Satu dua tiga.", "Satu sangat dua tiga."));
  assert.equal(plan.ok, false);
  assert.match(plan.reason, /Perbedaan kata\/tanda baca/);
});

test("rejects a word split across inline tag boundaries", () => {
  const raw = "<p>MAK<b>SIMUM</b> lainnya.</p>";
  const plan = sourceWordPatch(raw, result("MAKSIMUM lainnya.", "MAKSIMUM lainnya."));
  assert.equal(plan.ok, false);
});

test("rejects entity-containing text instead of changing encoded source offsets", () => {
  const raw = "<p>Satu &amp; dua.</p>";
  const plan = sourceWordPatch(raw, result("Satu & dua.", "Satu dan dua."));
  assert.equal(plan.ok, false);
});

test("inserts a word space without changing the character sequence", () => {
  const raw = '<p class="calibre1">KEARAH SALSA.</p>';
  const plan = sourceWordPatch(raw, result("KEARAH SALSA.", "KE ARAH SALSA."));
  assert.equal(plan.ok, true);
  assert.equal(plan.mode, "source-word-patch");
  assert.equal(apply(raw, plan.edits), '<p class="calibre1">KE ARAH SALSA.</p>');
});

test("changes only source text spacing while preserving inline tags", () => {
  const raw = '<p class="calibre1"><b class="calibre10">Judul</b> KEARAH SALSA.</p>';
  const plan = sourceWordPatch(raw, result("Judul KEARAH SALSA.", "Judul KE ARAH SALSA."));
  assert.equal(plan.ok, true);
  assert.equal(apply(raw, plan.edits), '<p class="calibre1"><b class="calibre10">Judul</b> KE ARAH SALSA.</p>');
});

test("corrects punctuation and spacing while retaining the original HTML wrapper", () => {
  const raw = '<p class="calibre1">TELAH ANDA PERSEMBAHKAN PADA BUAH HATI?=SUDAHKAH ANDA</p>';
  const plan = sourceWordPatch(raw, result(
    "TELAH ANDA PERSEMBAHKAN PADA BUAH HATI?=SUDAHKAH ANDA",
    "TELAH ANDA PERSEMBAHKAN PADA BUAH HATI? SUDAHKAH ANDA"
  ));
  assert.equal(plan.ok, true);
  assert.equal(apply(raw, plan.edits),
    '<p class="calibre1">TELAH ANDA PERSEMBAHKAN PADA BUAH HATI? SUDAHKAH ANDA</p>');
});

test("does not allow generic patch to insert or delete lexical words", () => {
  const raw = "<p>Satu dua tiga.</p>";
  const plan = sourceWordPatch(raw, result("Satu dua tiga.", "Satu sangat dua tiga."));
  assert.equal(plan.ok, false);
});

test("repairs punctuation spacing in malformed source without changing tags", () => {
  const raw = '<p class="calibre1">TELAH ANDA PERSEMBAHKAN PADA BUAH HATI?=SUDAHKAH ANDA</p></span>';
  const plan = sourceWordPatch(raw, result(
    "TELAH ANDA PERSEMBAHKAN PADA BUAH HATI?=SUDAHKAH ANDA",
    "TELAH ANDA PERSEMBAHKAN PADA BUAH HATI? SUDAHKAH ANDA"
  ));
  assert.equal(plan.ok, true);
  assert.equal(apply(raw, plan.edits),
    '<p class="calibre1">TELAH ANDA PERSEMBAHKAN PADA BUAH HATI? SUDAHKAH ANDA</p></span>');
});
