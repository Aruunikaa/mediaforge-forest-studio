# MediaForge Toolkit · Forest Studio

**Private Tools for EPUB Production**

MediaForge adalah toolkit berbasis web untuk membantu pekerjaan pengolahan EPUB dan gambar dengan pemrosesan lokal di perangkat pengguna.

## Fitur

- **Smart Regex:** Membuat dan menguji pola Regex untuk HTML.
- **Poetry Line Restorer:** Membantu menyelaraskan baris puisi dari PDF ke EPUB.
- **CMYK to RGB:** Mengolah gambar untuk kebutuhan tampilan layar.
- **Image Rotator:** Memutar gambar secara lokal.
- **Footnote Manager:** Memindai dan mengelola kandidat footnote EPUB.
- **TOC Manager:** Memeriksa, mengedit, menyusun ulang, dan membuat daftar isi EPUB.

## Cara Menggunakan

1. Buka alamat aplikasi MediaForge.
2. Tunggu aplikasi selesai dimuat.
3. Pilih fitur yang ingin digunakan.
4. Masukkan file atau konten sesuai kebutuhan fitur.
5. Jalankan proses dan periksa hasilnya.
6. Simpan hasil melalui tombol ekspor atau unduh.

## Instalasi

MediaForge dapat dipasang sebagai aplikasi melalui browser yang mendukung PWA.

1. Buka aplikasi menggunakan Chrome atau browser yang kompatibel.
2. Pilih menu Install App.
3. Ikuti instruksi instalasi.
4. Jalankan MediaForge dari perangkat.

## Offline Mode

Setelah aplikasi berhasil dimuat dan asetnya tersimpan di cache, MediaForge dapat digunakan secara offline untuk fitur yang tidak membutuhkan koneksi internet.

Koneksi internet diperlukan untuk memperoleh pembaruan aplikasi.

## Analytics

Cloudflare Web Analytics beacon digunakan untuk mengukur kunjungan dan page views. Beacon mengirim data analitik kunjungan ke Cloudflare; file EPUB/PDF tetap diproses lokal dan tidak diunggah untuk diproses.

## Privasi

- Dokumen diproses di perangkat pengguna.
- Tidak ada pemrosesan dokumen menggunakan AI.
- File EPUB dan PDF tidak diunggah ke server untuk diproses.
- Aset aplikasi disediakan melalui hosting.

## Pembaruan

MediaForge menggunakan mekanisme Service Worker untuk mendeteksi pembaruan aplikasi.

Jika pembaruan tersedia, tombol **Update ready · Reload** akan muncul. Klik tombol tersebut untuk menggunakan versi terbaru.

## Tutorial

Pada kunjungan pertama, MediaForge menampilkan tutorial onboarding berbentuk slide. Tutorial hanya ditandai selesai setelah pengguna menyelesaikan, melewati, atau menutupnya. Pengguna dapat membukanya kembali kapan saja melalui tombol **Tutorial** di bagian header. Status selesai disimpan di `localStorage` browser/perangkat tersebut. Jika data situs dihapus atau aplikasi dibuka di browser/perangkat lain, tutorial dapat muncul kembali.

Panduan mencakup Dashboard, Smart Regex, Poetry Line Restorer, CMYK to RGB, Image Rotator, Footnote Manager, TOC Manager, dan catatan privasi.

## Versi

Current release: v0.8.3

## Project

MediaForge Toolkit · Forest Studio


## v0.8.0 - TOC Manager

Added a local TOC Manager for EPUB 3 navigation (`nav.xhtml`) and legacy NCX when present. It can inspect, edit, reorder, add/remove entries, generate entries from H1-H3 headings, and export a new EPUB while preserving the original file. Validate output with EPUBCheck and test links in an e-reader before production use.

## v0.8.6 additions
- EPUB QC Checker UI connected to a local loopback bridge running official EPUBCheck 5.3.0.
- Universal drag-and-drop for file input workflows, while retaining the native Choose File control.
- Smart Regex now has Copy Find and Copy Replace buttons.
- The Windows local engine package and build notes are distributed separately in `MediaForge_EPUB_QC_Engine_Windows_v1.0.0.zip`.
- The Windows engine EXE must be built on Windows; include a Windows x64 Java 21 JRE under `runtime/` to make the distributed engine independent of a system Java installation.


## v0.8.7 - PDF Table Capture
- Added a PDF Table Capture workspace.
- Scans PDF text positions locally and looks for repeated multi-column text rows.
- Skips image-only/scanned tables because they do not expose selectable PDF text.
- Shows PNG previews and supports individual downloads or one ZIP export.
- Detection is layout-based; inspect previews before using the captures in production.


## v0.8.8 - PDF Table Capture fix
- Fixed PDF.js viewport coordinate conversion for table cropping.


## v0.8.9 - Table detection refinement
- Requires repeated stable text-column anchors across at least three rows to reduce paragraph/list false positives.
- Adds crop padding to better retain table borders and cell edges.


## v0.9.0 - Grid-based PDF Table Capture
- Detects horizontal and vertical vector rules from the PDF drawing operator list.
- Captures only ruled boxes that contain selectable PDF text.
- Skips image-only tables and text blocks without a detected grid.
- Uses local PDF.js processing; no PDF upload.


### v0.9.0 hotfix 1 (same version)
- Normalizes PDF.js 6 constructPath operator payloads whether supplied as arrays, typed arrays, or structured objects. The app version remains v0.9.0 as requested.


### v0.9.0 hotfix 2 (same version)
- Corrected PDF.js constructPath argument parsing: paint operator is args[0], path drawing operators and coordinates are in args[1]. Version remains v0.9.0.


### v0.9.0 hotfix 3 (same version)
- Parses PDF.js 6 constructPath interleaved Float32Array path commands and applies the active PDF transformation matrix. Version remains v0.9.0.

- Hotfix 3 also corrects horizontal/vertical segment intersection grouping so grid lines can form a table candidate.


### v0.9.0 hotfix 4 (same version)
- Separates connected vector-grid components before building cells, so separate tables on the same page are not cross-merged.
- Requires at least a 2×2 connected mesh of closed cells and selectable text in multiple cells.
- Skips image-only grids, paragraph frames, and isolated checkbox shapes.
- Verified with a synthetic selectable-text grid fixture, two separate tables on one page, and negative controls.


### v0.9.0 hotfix 5 (same version)
- Added PDF.js rectangle path (op=5) support in vector-line extraction. Tables whose cell borders are emitted as rectangle drawing commands can now contribute their four border segments to grid detection.
- Verified with a synthetic 3×3 table built only from rectangle path commands, and re-ran the existing line-based fixture regression. Browser/Windows testing with the user's original PDF remains outstanding.


### v0.9.0 hotfix 6 (same version)
- Added conservative vertical fragment merging for detected table components with matching left/right boundaries, a small vertical gap, and no intervening selectable text (to avoid combining separate tables around headings).
- Increased crop padding from 2.5 to 6 PDF points on each side to reduce clipped outer borders.
- Regression checks: JavaScript syntax, merging two adjacent fragments, preserving two tables separated by a heading. Original user PDFs still require local retesting.


### v0.9.0 hotfix 7 (same version)
- Allows vertically adjacent table fragments to merge when a full-width horizontal border spans the gap, even if the gap contains selectable text. This supports spanning section headers inside one table (e.g. a full-width 'Pajak spesifik' row).
- Still keeps fragments separate when intervening text has no matching full-width horizontal border.
- Verified with a synthetic bridge-border regression and JavaScript syntax check. Original PDF retest is still required.


### v0.9.0 hotfix 8 - Manual table bounds and high-resolution crop
- Added `table-capture.js` with validated PDF-coordinate bounds, viewport/PDF coordinate conversion helpers, and scale-3+ PNG/WebP/JPEG capture.
- PDF.js renders directly into a crop-sized canvas using a viewport translation; the exported bitmap contains only the requested table region rather than a full-page bitmap.
- Added **Correct bounds** to each detected table. Draw a rectangle over the table in the page preview and apply it to recapture.
- White background, safe padding, page-bound clamping, Blob error handling, and canvas backing-store cleanup are included.
- JSZip remains the existing bundled dependency and continues to export all captured tables as PNG in one ZIP.
- Limitation: image-only/scanned tables are still not detected by the vector-grid/selectable-text detector. Tables continuing across PDF pages are not automatically stitched.

## Cloudflare branch previews

`wrangler.jsonc` includes a top-level `"previews": {}` block so the Cloudflare Workers Preview command can run for non-production branches. Keep the dashboard Production branch set to `main`; push testing changes to a separate branch to generate a preview deployment.
