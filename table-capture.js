/** MediaForge PDF table capture helpers. No third-party dependencies. */
export function validatePdfBounds(bounds, viewBox) {
  if (!bounds || !['left','right','top','bottom'].every(k => Number.isFinite(Number(bounds[k])))) {
    throw new Error('Bounding box harus berisi left, right, top, dan bottom numerik.');
  }
  const b = { left:Number(bounds.left), right:Number(bounds.right), top:Number(bounds.top), bottom:Number(bounds.bottom) };
  if (b.right <= b.left || b.top <= b.bottom) throw new Error('Ukuran bounding box tidak valid.');
  if (viewBox) {
    const [vx0,vy0,vx1,vy1] = viewBox;
    b.left=Math.max(vx0,Math.min(vx1,b.left)); b.right=Math.max(vx0,Math.min(vx1,b.right));
    b.bottom=Math.max(vy0,Math.min(vy1,b.bottom)); b.top=Math.max(vy0,Math.min(vy1,b.top));
    if (b.right-b.left < 2 || b.top-b.bottom < 2) throw new Error('Bounding box berada di luar halaman PDF.');
  }
  return b;
}

/** Capture only the requested PDF rectangle. PDF coordinates use bottom-left origin. */
export async function capturePdfTable({ page, bounds, scale=3, format='image/png', quality=0.95, padding=2 }) {
  if (!page) throw new Error('Halaman PDF tidak tersedia.');
  if (!['image/png','image/jpeg','image/webp'].includes(format)) throw new Error('Format gambar tidak didukung.');
  if (!Number.isFinite(scale) || scale < 3 || scale > 8) throw new Error('Scale harus antara 3 dan 8.');
  const viewBox = page.view || page.getViewport({scale:1}).viewBox;
  const b = validatePdfBounds(bounds, viewBox);
  const viewport = page.getViewport({ scale });
  const p1=viewport.convertToViewportPoint(b.left-padding,b.bottom-padding);
  const p2=viewport.convertToViewportPoint(b.right+padding,b.top+padding);
  const x0=Math.max(0,Math.floor(Math.min(p1[0],p2[0])));
  const y0=Math.max(0,Math.floor(Math.min(p1[1],p2[1])));
  const x1=Math.min(Math.ceil(viewport.width),Math.ceil(Math.max(p1[0],p2[0])));
  const y1=Math.min(Math.ceil(viewport.height),Math.ceil(Math.max(p1[1],p2[1])));
  const width=x1-x0,height=y1-y0;
  if (width<2 || height<2) throw new Error('Area tabel kosong atau berada di luar halaman.');
  const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext('2d',{alpha:false});
  if (!ctx) throw new Error('Canvas 2D tidak tersedia.');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,width,height);
  try {
    // The render target itself is crop-sized. PDF.js clips page drawing to this canvas;
    // transform shifts the requested viewport rectangle into the canvas origin.
    await page.render({ canvasContext:ctx, viewport, transform:[1,0,0,1,-x0,-y0], background:'#ffffff' }).promise;
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(new Error('Canvas gagal menghasilkan Blob.')),format,quality));
    return { blob, width, height, bounds:b, format };
  } finally {
    // Release backing-store memory even if render or toBlob fails.
    canvas.width=1; canvas.height=1;
  }
}

/** Convert a rectangle drawn in viewport pixel coordinates back to PDF coordinates. */
export function viewportRectToPdfBounds(viewport, rect) {
  const a=viewport.convertToPdfPoint(rect.left,rect.top);
  const b=viewport.convertToPdfPoint(rect.right,rect.bottom);
  return { left:Math.min(a[0],b[0]), right:Math.max(a[0],b[0]), bottom:Math.min(a[1],b[1]), top:Math.max(a[1],b[1]) };
}

export function pdfBoundsToViewportRect(viewport,bounds) {
  const a=viewport.convertToViewportPoint(bounds.left,bounds.top);
  const b=viewport.convertToViewportPoint(bounds.right,bounds.bottom);
  return { left:Math.min(a[0],b[0]), top:Math.min(a[1],b[1]), right:Math.max(a[0],b[0]), bottom:Math.max(a[1],b[1]) };
}
