# MediaForge Toolkit Web · v0.4.1

Local-first PWA migration milestone based on the supplied desktop archives v2.1.0 and v2.3.0.

## Run locally
From this folder:
```bash
python -m http.server 8000
```
Open `http://localhost:8000`. Service workers require localhost or HTTPS.

## Deploy
Push the contents of this folder to a GitHub repository and connect it to Cloudflare Pages as a static site. Build command: empty. Output directory: `/`.

## Update workflow
1. Developer updates source files and increments `version.json` and the cache name in `service-worker.js`.
2. Push to GitHub; Cloudflare Pages deploys the new static files.
3. Installed users must be online at least once to download the new app shell.
4. The app detects a waiting service worker and shows `Update ready · Reload`.
5. User clicks the button; the new shell activates and the page reloads.

The update mechanism never uploads document contents. If users are offline, they keep using the last cached version.

## Privacy
- No AI integration.
- No document-upload endpoint.
- Regex, Canvas image processing and EPUB operations run in the browser.
- JSZip is bundled locally; no CDN is required.
- Service worker caches the app shell and JSZip for offline use after first successful load.
- Only static app files and version metadata are requested from hosting.

## Feature status
- **Smart Regex:** local JavaScript regex find/replace preview. The desktop Python suggestion engine is not yet ported.
- **Image Rotator:** local Canvas processing; exports PNG copies.
- **CMYK to RGB:** browser Canvas re-encoding. Not colorimetrically equivalent to a professional ICC-managed CMYK conversion.
- **Footnote Manager:** local EPUB scan, class grouping, candidate selection and export. Selected numbered first-child-span paragraphs are moved to a `mf-footnotes` section at the end of their original XHTML document. Original EPUB is not overwritten. Test output with EPUBCheck and an e-reader.
- **Poetry Line Restorer:** not yet functional in the browser build. The original desktop engine uses PyMuPDF to extract PDF text and align it to EPUB paragraph text. This build does not include a browser-compatible PDF text engine, so it deliberately does not pretend to restore line breaks.

## Important
This is not feature parity with the desktop application. Keep the desktop build for production work until Poetry Line Restorer and the remaining legacy behavior are ported and regression-tested against real books.


## v0.4.1 hotfix

- Fixed a Footnote Manager scan condition that accidentally skipped paragraphs containing text. This hotfix restores detection of non-empty numbered footnote paragraphs.
- This is a targeted bug fix, not a claim of full feature parity or completed regression testing against production books.


## v0.4.1 PDF.js developer setup

The archive now includes `tools/vendor-pdfjs.ps1`. On a Windows developer machine with internet access, run PowerShell from the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\vendor-pdfjs.ps1
```

The script downloads the official Mozilla PDF.js generic distribution, verifies that `pdf.mjs` and `pdf.worker.mjs` exist, and copies the distribution into `vendor/pdfjs`. The deployed application is intended to use those local files, not a CDN.

**Important:** PDF.js is not bundled in this archive, and the Poetry Line Restorer is still not functional. The vendor helper only prepares the dependency. The PDF-to-EPUB alignment engine and its regression tests still need to be integrated before production use.


## v0.4.1 Poetry Line Restorer

- Bundles the PDF.js distribution supplied for this build under `vendor/pdfjs/`; PDF.js is loaded from local files and is precached by the service worker.
- Extracts selectable PDF text locally, follows the EPUB OPF spine, applies the required paragraph class filter, aligns normalized text and inserts XHTML `<br>` elements at PDF line boundaries.
- Exports a new EPUB with `mimetype` first and stored uncompressed. The input PDF and source EPUB are not modified.
- Scanned/image-only PDFs are not supported because OCR is not included.
- The alignment is heuristic. Always review the output in an e-reader and validate it with EPUBCheck before production use.

## Known limitations

- Smart Regex is the local JavaScript implementation; the desktop Python suggestion engine is not ported.
- CMYK to RGB still uses browser Canvas decoding/re-encoding and is not a professional ICC-profile color conversion.
- Footnote Manager and Poetry Line Restorer need regression testing against representative real books. Keep the desktop app for production until those tests pass.

- v0.4.1 fixes the filtered paragraph index used when inserting line breaks, ensuring analysis and export target the same class-filtered paragraph sequence.


## v0.6.1 CMYK to RGB update

- Uses browser image decoding with default color-space conversion and an explicitly sRGB Canvas 2D context.
- Re-encodes the decoded image as PNG, preserving alpha where the decoder provides it.
- Batch processing now reports individual failures rather than silently swallowing them.
- This is browser-managed conversion, not a professional ICC transform. The browser may honor embedded source profiles, but exact behavior depends on its decoder and color-management implementation. For print-critical work, use a dedicated ICC-aware desktop workflow.


## v0.6.1 hotfix

- Fixed a runtime error in Poetry Line Restorer. PDF.js exposes document cleanup through the loading task lifecycle; the previous build incorrectly called `pdf.destroy()` on the document proxy.
- Updated the visible app version labels and service-worker cache key.


## v0.6.1 Smart Regex migration

- Restores the desktop workflow: paste HTML samples, click Analyze HTML & Generate Regex, receive an inferred Find Regex, category, heuristic confidence and warnings, then preview replacement.
- Ports token-based HTML structure comparison and conservative generalization of differing attributes/classes/numbers.
- Supports multiple self-contained HTML fragments on separate lines; pretty-printed multi-line HTML is treated as one sample.
- Uses JavaScript regular expressions in the browser. This is a client-side port of the desktop heuristic engine, not a byte-for-byte Python regex engine replacement. Review every generated pattern before using it on a production EPUB.


## v0.6.1 image preview update

- Image Rotator and CMYK to RGB now generate before/after previews for every selected image.
- Results are not downloaded automatically. Each preview card includes its own Download result link.
- Cards show original and output dimensions plus output PNG size.
- Changing the selected files clears old previews and releases temporary object URLs.


## v0.7.0 release candidate

This build consolidates the five browser-side tools. It is a release candidate, not proof of production-grade compatibility with every EPUB/PDF/image variant.

### Deploy to Cloudflare Pages

1. Extract this archive.
2. Create a GitHub repository and upload the **contents** of this folder (so `index.html` is at the repository root).
3. In Cloudflare Dashboard, open **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
4. Select the repository.
5. For a plain static site, set the framework preset to **None**, leave the build command empty, and set the build output directory to `/` (repository root).
6. Deploy. Cloudflare Pages should serve `index.html` and the local assets as static files.
7. Test the deployed URL in a private/incognito window. Verify all five tools, then install the PWA and test offline after the first successful online load.
8. To publish updates, commit and push changed files to the connected branch. Cloudflare Pages will create a new deployment; the service worker will pick up the new app shell and offer the update.

### Before public use

- Keep a backup of the previous release.
- Test representative production EPUB/PDF files and run EPUBCheck on exported EPUBs.
- Test image color output in the target browsers. CMYK conversion is browser-managed, not ICC proofing.
- Test the app on a second computer and on a clean browser profile.
- Confirm offline startup after a complete online load and service-worker installation.
- Do not assume every scanned PDF is supported; Poetry currently requires selectable PDF text (no OCR).
- All document processing is intended to remain client-side. Hosting serves app assets only.

### Validation performed for this package

- JavaScript syntax checks for `app.js` and `service-worker.js`.
- JSON parsing for `manifest.webmanifest` and `version.json`.
- Required local vendor files and service-worker precache references.
- ZIP integrity.

These checks do not replace browser-based regression tests with representative real documents.
Automated deployment connected to Cloudflare Workers.
