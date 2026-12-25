import test from "node:test";
import assert from "node:assert/strict";
import { buildDeconstruction, buildCleanText, buildSourceMap, groupTextItems } from "./pdf-deconstructor.js";

function line(id, page, text, topRatio, bottomRatio, y=100) {
  return { id, page, line: Number(id.match(/l(\d+)/)?.[1] || 1), text, x: 40, y, width: 300,
    height: 10, pageWidth: 600, pageHeight: 800, topRatio, bottomRatio, sourceItems: 1 };
}

test("detects repeated running headers and footers without removing body text", () => {
  const pages = [1,2,3,4].map(page => ({ page, width:600, height:800, lines:[
    line(`p${page}-l1`,page,"Desain Jiwa",0.04,0.96,32),
    line(`p${page}-l2`,page,"Isi paragraf utama yang berbeda pada setiap halaman.",0.3,0.7,240),
    line(`p${page}-l3`,page,"lxxi",0.96,0.04,770)
  ]}));
  const result = buildDeconstruction(pages);
  assert.equal(result.detections.filter(item => item.type === "header").length,1);
  assert.equal(result.detections.filter(item => item.type === "page-number").length,4);
  const clean = buildCleanText({...result,_pages:pages});
  assert.ok(!clean.includes("Desain Jiwa"));
  assert.ok(!clean.includes("lxxi"));
  assert.ok(clean.includes("Isi paragraf utama"));
});

test("lets the user restore a detected element by excluding its detection id", () => {
  const pages = [1,2,3].map(page => ({ page, width:600, height:800, lines:[
    line(`p${page}-l1`,page,"Running title",0.03,0.97,24),
    line(`p${page}-l2`,page,"Body text.",0.4,0.6,320)
  ]}));
  const result = buildDeconstruction(pages);
  const detectionId = result.detections[0].id;
  assert.ok(!buildCleanText({...result,_pages:pages}).includes("Running title"));
  assert.ok(buildCleanText({...result,_pages:pages},[detectionId]).includes("Running title"));
  const map = buildSourceMap({...result,_pages:pages},[detectionId]);
  assert.ok(map.paragraphs.some(paragraph => paragraph.text.includes("Running title")));
});

test("does not classify repeated text in the body as page furniture", () => {
  const pages = [1,2,3,4].map(page => ({ page, width:600, height:800, lines:[
    line(`p${page}-l1`,page,"Judul bab",0.25,0.75,200),
    line(`p${page}-l2`,page,"Isi berbeda.",0.4,0.6,320)
  ]}));
  const result = buildDeconstruction(pages);
  assert.equal(result.detections.length,0);
});

test("detects Arabic and Roman page numbers only near page edges", () => {
  const pages = [{page:1,width:600,height:800,lines:[
    line("p1-l1",1,"12",0.97,0.03,776),
    line("p1-l2",1,"2026",0.4,0.6,320)
  ]}];
  const result = buildDeconstruction(pages);
  assert.equal(result.detections.length,1);
  assert.equal(result.detections[0].type,"page-number");
});


test("detects alternating headers when Roman page numbers change", () => {
  const pages = [1,2,3,4,5,6,7,8].map(page => {
    const header = page % 2 === 0
      ? `lxx${page} Desain Jiwa`
      : `Bersukacitalah: Salam Manusia de Colores lxx${page}`;
    return { page, width:600, height:800, lines:[
      line(`p${page}-l1`,page,header,0.10,0.90,78),
      line(`p${page}-l2`,page,`Isi paragraf halaman ${page} tetap harus ada.`,0.32,0.68,260)
    ]};
  });
  const result = buildDeconstruction(pages);
  const headers = result.detections.filter(item => item.type === "header");
  assert.equal(headers.length, 2);
  assert.ok(headers.every(item => item.count === 4));
  const clean = buildCleanText({...result,_pages:pages});
  assert.ok(!clean.includes("Desain Jiwa"));
  assert.ok(!clean.includes("Bersukacitalah: Salam"));
  assert.ok(clean.includes("Isi paragraf halaman 1"));
});

test("does not turn Roman letters inside normal words into page-number patterns", () => {
  const pages = [1,2,3,4].map(page => ({ page, width:600, height:800, lines:[
    line(`p${page}-l1`,page,"Desain Jiwa",0.08,0.92,64),
    line(`p${page}-l2`,page,"Aktivitas dan motivasi tetap menjadi isi buku.",0.35,0.65,280)
  ]}));
  const result = buildDeconstruction(pages);
  assert.equal(result.detections.filter(item => item.type === "header").length,1);
  assert.ok(buildCleanText({...result,_pages:pages}).includes("Aktivitas dan motivasi"));
});

test("restores spaces between PDF text items with small positive gaps", () => {
  const viewport = { width: 600, height: 800, convertToViewportPoint: (x, y) => [x, y] };
  const items = [
    { str: "Ada", transform: [10,0,0,10,10,100], width: 15, height: 10 },
    { str: "pengganggu", transform: [10,0,0,10,26.2,100], width: 48, height: 10 }
  ];
  const [line] = groupTextItems(items, viewport, 1);
  assert.equal(line.text, "Ada pengganggu");
});

test("does not insert a space inside a word when text items nearly touch", () => {
  const viewport = { width: 600, height: 800, convertToViewportPoint: (x, y) => [x, y] };
  const items = [
    { str: "peng", transform: [10,0,0,10,10,100], width: 20, height: 10 },
    { str: "ganggu", transform: [10,0,0,10,30.2,100], width: 30, height: 10 }
  ];
  const [line] = groupTextItems(items, viewport, 1);
  assert.equal(line.text, "pengganggu");
});

test("joins a soft-hyphen line break without leaving a space", () => {
  const pages = [{ page:1, width:600, height:800, lines:[
    line("p1-l1",1,"perkem\u00ad",0.3,0.7,200),
    line("p1-l2",1,"bangan teknologi",0.32,0.68,212)
  ]}];
  const result = buildDeconstruction(pages);
  const clean = buildCleanText({...result,_pages:pages});
  assert.ok(clean.includes("perkembangan teknologi"));
});

test("preserves Indonesian reduplication hyphens across wrapped lines", () => {
  const pages = [{ page:1, width:600, height:800, lines:[
    line("p1-l1",1,"orang-",0.3,0.7,200),
    line("p1-l2",1,"orang Kristen",0.32,0.68,212)
  ]}];
  const result = buildDeconstruction(pages);
  const clean = buildCleanText({...result,_pages:pages});
  assert.ok(clean.includes("orang-orang Kristen"));
});
