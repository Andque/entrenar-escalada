"""Render one or more PDF pages of a book to PNG images.

CLI:
    .\\.venv\\Scripts\\python.exe scripts/render_pdf_page.py <book_id> <page1> [page2 ...] [--dpi 150]

Page arguments support single 1-based integers (e.g. 42) and inclusive ranges (e.g. 45-48).
Saves PNGs to work/<book_id>/pages/p_<04d>.png and prints each saved path.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
WORK_DIR = ROOT / "work"

BOOK_PREFIXES = {
    "book_01_climbing_bible_technical": "01_The_Climbing_Bible_Technical",
    "book_02_beastmaking": "02_Beastmaking",
    "book_03_climbing_bible_practical": "03_The-Climbing-Bible-Practical",
    "book_04_science_of_climbing": "04_The-Science-of-Climbing-Training",
    "book_05_training_for_climbing": "05_Training for Climbing",
    "book_06_rock_warriors_way": "06_The Rock Warriors Way",
    "book_07_new_alpinism": "07_Training for the New Alpinism",
    "book_08_self_coached_climber": "08_Self-Coached Climber",
}


def resolve_pdf_path(book_id: str) -> Path:
    toc_path = WORK_DIR / book_id / "toc.json"
    if toc_path.is_file():
        data = json.loads(toc_path.read_text(encoding="utf-8"))
        source_file = data.get("source_file")
        if source_file:
            candidate = ROOT / source_file
            if candidate.is_file():
                return candidate

    prefix = BOOK_PREFIXES.get(book_id)
    if not prefix:
        valid = ", ".join(sorted(BOOK_PREFIXES))
        raise SystemExit(f"Unknown book_id {book_id!r}. Valid book_ids: {valid}")

    matches = sorted(
        p
        for p in ROOT.iterdir()
        if p.is_file() and p.suffix.lower() == ".pdf" and p.name.startswith(prefix)
    )
    if not matches:
        raise SystemExit(f"No PDF found in {ROOT} starting with {prefix!r}")
    return matches[0]


def parse_page_specs(specs: list[str], total_pages: int) -> list[int]:
    pages: list[int] = []
    seen: set[int] = set()

    for raw in specs:
        for token in raw.split(","):
            token = token.strip()
            if not token:
                continue
            if "-" in token:
                parts = token.split("-", 1)
                try:
                    start = int(parts[0].strip())
                    end = int(parts[1].strip())
                except ValueError as exc:
                    raise SystemExit(f"Invalid page range {token!r}") from exc
                if start > end:
                    raise SystemExit(f"Invalid page range {token!r}: start > end")
                rng = range(start, end + 1)
            else:
                try:
                    val = int(token)
                except ValueError as exc:
                    raise SystemExit(f"Invalid page number {token!r}") from exc
                rng = range(val, val + 1)

            for p in rng:
                if p < 1 or p > total_pages:
                    raise SystemExit(
                        f"Page {p} out of bounds (valid: 1..{total_pages})"
                    )
                if p not in seen:
                    seen.add(p)
                    pages.append(p)

    if not pages:
        raise SystemExit("No pages specified.")
    return pages


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(
        description="Render PDF pages for a book to work/<book_id>/pages/p_<04d>.png"
    )
    parser.add_argument("book_id", help="Book identifier (e.g. book_01_climbing_bible_technical)")
    parser.add_argument(
        "pages",
        nargs="+",
        help="1-based page numbers or inclusive ranges (e.g. 12 45-48)",
    )
    parser.add_argument("--dpi", type=int, default=150, help="Render DPI (default: 150)")
    args = parser.parse_args()

    if args.dpi <= 0:
        raise SystemExit("--dpi must be a positive integer.")

    pdf_path = resolve_pdf_path(args.book_id)
    out_dir = WORK_DIR / args.book_id / "pages"
    out_dir.mkdir(parents=True, exist_ok=True)

    doc = pymupdf.open(pdf_path)
    try:
        total_pages = len(doc)
        page_nums = parse_page_specs(args.pages, total_pages)
        for pno in page_nums:
            page = doc.load_page(pno - 1)
            pix = page.get_pixmap(dpi=args.dpi)
            out_path = out_dir / f"p_{pno:04d}.png"
            pix.save(out_path)
            rel_path = out_path.relative_to(ROOT).as_posix()
            print(rel_path)
    finally:
        doc.close()


if __name__ == "__main__":
    main()
