#!/usr/bin/env python3
"""Compare PyMuPDF word geometry with Microsoft MarkItDown Markdown output."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import fitz
from markitdown import MarkItDown


def extract_pymupdf(pdf_path: Path) -> dict:
    doc = fitz.open(pdf_path)
    pages = []
    for page_number, page in enumerate(doc, start=1):
        words = page.get_text("words", sort=True)
        pages.append({
            "page": page_number,
            "width": page.rect.width,
            "height": page.rect.height,
            "words": [
                {
                    "x0": word[0],
                    "y0": word[1],
                    "x1": word[2],
                    "y1": word[3],
                    "text": word[4],
                    "block": word[5],
                    "line": word[6],
                    "word": word[7],
                }
                for word in words
            ],
        })
    return {"source": str(pdf_path), "page_count": len(doc), "pages": pages}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("pdf", type=Path)
    parser.add_argument("--output", type=Path, default=Path("pdf-extraction-output"))
    args = parser.parse_args()

    if not args.pdf.is_file() or args.pdf.suffix.lower() != ".pdf":
        raise SystemExit("Input must be an existing PDF file.")

    args.output.mkdir(parents=True, exist_ok=True)

    pymupdf_data = extract_pymupdf(args.pdf)
    (args.output / "pymupdf_words.json").write_text(
        json.dumps(pymupdf_data, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    converter = MarkItDown()
    markdown = converter.convert(str(args.pdf)).markdown
    (args.output / "markitdown.md").write_text(markdown, encoding="utf-8")

    summary = {
        "file": args.pdf.name,
        "pymupdf_pages": pymupdf_data["page_count"],
        "pymupdf_word_count": sum(len(page["words"]) for page in pymupdf_data["pages"]),
        "pymupdf_characters": sum(
            len(word["text"]) for page in pymupdf_data["pages"] for word in page["words"]
        ),
        "markitdown_characters": len(markdown),
        "notes": [
            "MarkItDown output is Markdown and has no per-word bounding boxes.",
            "Use PyMuPDF word coordinates and the rendered PDF to inspect disputed line endings.",
            "This report is diagnostic only; it does not decide EPUB corrections.",
        ],
    }
    (args.output / "summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
