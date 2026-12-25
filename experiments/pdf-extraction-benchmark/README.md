# PDF extraction benchmark (experimental)

This folder is an offline comparison harness. It does not add Python or server dependencies to the MediaForge browser app.

## Why compare these tools?

- **PDF.js** remains the in-browser extractor. This branch retains both its normalized line stream and the raw visual line stream so matching can evaluate competing word-boundary hypotheses.
- **PyMuPDF** is the coordinate-aware external comparison. Its `get_text("words", sort=True)` output includes word bounding boxes and block/line/word identifiers.
- **Microsoft MarkItDown** is a Markdown conversion comparison. It is useful for checking reading order and paragraph extraction, but it does not provide the word bounding boxes needed to decide whether a hyphen is a visual line-wrap artifact.

MarkItDown is not bundled into MediaForge. Its PDF support is a Python extra. Its OCR plugin is optional and uses an LLM vision client/model, so it is not a free local OCR engine.

## Run the benchmark on the same PDF

Use Python 3.10+ in a separate virtual environment:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install pymupdf "markitdown[pdf]"
python .\compare_extractors.py "C:\path\to\reference.pdf" --output ".\output"
```

The script creates:

- `pymupdf_words.json`: per-page words, coordinates, and line grouping.
- `markitdown.md`: MarkItDown's Markdown conversion.
- `summary.json`: page counts and extracted character counts.

Do not compare only total character counts. Inspect the exact page and line containing the disputed word, including its coordinates and neighboring lines.

## Interpretation

1. If PDF.js and PyMuPDF agree on the word but MarkItDown differs, do not let MarkItDown override the coordinate-aware extractors.
2. If PDF.js differs from PyMuPDF, inspect the page visually and compare both word boxes.
3. If all extractors agree but the PDF visibly uses a line-end hyphen, the issue is likely the PDF's actual typesetting or a ligature/encoding problem; retain both hypotheses for manual review.
4. Never automatically replace a correct EPUB form (for example `teman-temannya`) just because one PDF extractor omitted a lexical hyphen.

The benchmark is diagnostic only. It does not edit PDFs or EPUBs.
