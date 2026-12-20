"""Slice a range of extracted pages from work/<book_id>/raw_pages.json.

CLI:
    .\\.venv\\Scripts\\python.exe scripts/slice_pages.py <book_id> <start_page> <end_page> [--out <path>]

Outputs formatted page text with headers:
    [PAGE X | chars=... | img=... | sospechosa=...]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK_DIR = ROOT / "work"


def format_page(page: dict) -> str:
    pagina = page["pagina_pdf"]
    chars = page["densidad_texto"]
    img = page["num_imagenes"]
    sospechosa = page["sospechosa"]
    razones = page.get("razones_sospecha") or []
    extra = f" | razones={','.join(razones)}" if sospechosa and razones else ""
    header = f"[PAGE {pagina} | chars={chars} | img={img} | sospechosa={sospechosa}{extra}]"
    texto = page.get("texto") or ""
    if texto and not texto.endswith("\n"):
        texto += "\n"
    return f"{header}\n{texto}\n"


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(
        description="Slice formatted page text from work/<book_id>/raw_pages.json"
    )
    parser.add_argument("book_id", help="Book identifier (e.g. book_01_climbing_bible_technical)")
    parser.add_argument("start_page", type=int, help="1-based start page (inclusive)")
    parser.add_argument("end_page", type=int, help="1-based end page (inclusive)")
    parser.add_argument("--out", type=str, default=None, help="Optional output file path (UTF-8)")
    args = parser.parse_args()

    raw_pages_path = WORK_DIR / args.book_id / "raw_pages.json"
    if not raw_pages_path.is_file():
        raise SystemExit(f"Missing {raw_pages_path}. Run scripts/extract_books_phase1.py first.")

    pages = json.loads(raw_pages_path.read_text(encoding="utf-8"))
    total_pages = len(pages)

    if args.start_page < 1 or args.end_page < args.start_page or args.end_page > total_pages:
        raise SystemExit(
            f"Invalid page range {args.start_page}..{args.end_page} (valid: 1..{total_pages})"
        )

    selected = pages[args.start_page - 1 : args.end_page]
    output = "".join(format_page(p) for p in selected)

    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(output, encoding="utf-8")
        print(f"Wrote pages {args.start_page}-{args.end_page} ({len(selected)} pages) to {out_path}")
    else:
        sys.stdout.write(output)


if __name__ == "__main__":
    main()
