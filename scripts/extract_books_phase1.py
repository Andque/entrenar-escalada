"""Phase 1 extraction for all 8 climbing training books.

Creates work/<book_id>/ with:
  - original_before.md   Exact UTF-8 copy of biblioteca/libros/<book_id>.md
  - toc.json             Book metadata and table of contents
  - raw_pages.json       Per-page extracted text, image/drawing counts, and suspicious flags
  - summary_phase1.json  Book-level extraction summary and suspicious page index

Does NOT modify anything inside biblioteca/libros/.
"""

from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
LIBROS_DIR = ROOT / "biblioteca" / "libros"
WORK_DIR = ROOT / "work"

BOOK_SPECS = [
    ("book_01_climbing_bible_technical", "01_The_Climbing_Bible_Technical"),
    ("book_02_beastmaking", "02_Beastmaking"),
    ("book_03_climbing_bible_practical", "03_The-Climbing-Bible-Practical"),
    ("book_04_science_of_climbing", "04_The-Science-of-Climbing-Training"),
    ("book_05_training_for_climbing", "05_Training for Climbing"),
    ("book_06_rock_warriors_way", "06_The Rock Warriors Way"),
    ("book_07_new_alpinism", "07_Training for the New Alpinism"),
    ("book_08_self_coached_climber", "08_Self-Coached Climber"),
]

# Regex patterns for potential tables, charts, or structured training protocols.
RE_EXPLICIT_VISUAL_REF = re.compile(
    r"\b(?:Table|Figure|Fig\.|Chart|Graph)\s*\d+\b",
    re.IGNORECASE,
)
RE_TABLE_UNIT_CI = re.compile(
    r"(?:"
    r"\d+(?:\.\d+)?\s*(?:%|per\s*cent\b)"
    r"|\b\d+(?:\.\d+)?\s*(?:mm|min|mins|minutes?|sec|secs|seconds?)\b"
    r"|\b(?:Table|Figure|Chart|Graph|Week|Weeks|Set|Sets|Rep|Reps)\b"
    r"|\bZone\s*[1-5]\b"
    r")",
    re.IGNORECASE,
)
RE_TABLE_SIGNAL_CS = re.compile(
    r"\b(?:RPE|HR|Z[1-5])\b"
)


def find_pdf(prefix: str) -> Path:
    matches = [
        p
        for p in ROOT.iterdir()
        if p.is_file() and p.suffix.lower() == ".pdf" and p.name.startswith(prefix)
    ]
    if not matches:
        raise FileNotFoundError(f"No PDF found in {ROOT} starting with {prefix!r}")
    if len(matches) > 1:
        matches.sort(key=lambda p: p.name)
    return matches[0]


def detect_suspicious(
    texto: str,
    densidad_texto: int,
    tiene_imagenes: bool,
    num_drawings: int,
) -> list[str]:
    razones: list[str] = []

    # 1. Low text density combined with visual content (diagrams, scanned pages, full-page figures/tables)
    if densidad_texto < 250 and (tiene_imagenes or num_drawings > 20):
        razones.append("low_text_with_visuals")

    # 2. Broken OCR or shattered table columns / replacement characters
    lines = [ln.strip() for ln in texto.splitlines() if ln.strip()]
    has_replacement = "\ufffd" in texto
    has_short_line_pattern = False
    if len(lines) >= 15:
        short_lines = sum(1 for ln in lines if len(ln) <= 12)
        if (short_lines / len(lines)) > 0.60:
            has_short_line_pattern = True
    if has_replacement or has_short_line_pattern:
        razones.append("broken_ocr_or_table")

    # 3. Potential table or chart: vector drawings or images + numeric/table signals
    if num_drawings > 35 or tiene_imagenes:
        explicit_refs = len(RE_EXPLICIT_VISUAL_REF.findall(texto))
        unit_hits = len(RE_TABLE_UNIT_CI.findall(texto))
        cs_hits = len(RE_TABLE_SIGNAL_CS.findall(texto))
        total_signals = unit_hits + cs_hits
        if explicit_refs >= 1 or total_signals >= 3 or (num_drawings > 35 and total_signals >= 2):
            razones.append("potential_table_or_chart")

    return razones


def extract_book(book_id: str, pdf_prefix: str) -> dict:
    t0 = time.perf_counter()
    pdf_path = find_pdf(pdf_prefix)
    src_md_path = LIBROS_DIR / f"{book_id}.md"
    if not src_md_path.is_file():
        raise FileNotFoundError(f"Missing existing markdown file: {src_md_path}")

    out_dir = WORK_DIR / book_id
    out_dir.mkdir(parents=True, exist_ok=True)

    # Copy existing markdown verbatim (exact UTF-8 bytes) without touching biblioteca/libros/
    original_bytes = src_md_path.read_bytes()
    (out_dir / "original_before.md").write_bytes(original_bytes)
    original_md_bytes = len(original_bytes)
    original_md_lines = len(original_bytes.decode("utf-8").splitlines())

    doc = pymupdf.open(pdf_path)
    try:
        total_pages = len(doc)
        toc_raw = doc.get_toc(simple=True) or []
        metadata = doc.metadata or {}

        toc_data = {
            "book_id": book_id,
            "source_file": pdf_path.name,
            "total_pages": total_pages,
            "metadata": metadata,
            "toc": [
                {"level": int(lvl), "title": str(title), "page": int(page)}
                for lvl, title, page in toc_raw
            ],
        }
        (out_dir / "toc.json").write_text(
            json.dumps(toc_data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        raw_pages: list[dict] = []
        suspicious_pages: list[dict] = []

        for idx in range(total_pages):
            page = doc.load_page(idx)
            texto = page.get_text("text") or ""
            densidad_texto = len(texto.strip())

            images = page.get_images(full=False)
            num_imagenes = len(images)
            tiene_imagenes = num_imagenes > 0

            # get_cdrawings() is significantly faster than get_drawings() with identical path count
            num_drawings = len(page.get_cdrawings())

            razones = detect_suspicious(
                texto=texto,
                densidad_texto=densidad_texto,
                tiene_imagenes=tiene_imagenes,
                num_drawings=num_drawings,
            )
            sospechosa = bool(razones)
            pagina_pdf = idx + 1

            raw_pages.append(
                {
                    "pagina_pdf": pagina_pdf,
                    "texto": texto,
                    "tiene_imagenes": tiene_imagenes,
                    "num_imagenes": num_imagenes,
                    "num_drawings": num_drawings,
                    "densidad_texto": densidad_texto,
                    "sospechosa": sospechosa,
                    "razones_sospecha": razones,
                }
            )

            if sospechosa:
                suspicious_pages.append(
                    {
                        "pagina_pdf": pagina_pdf,
                        "densidad_texto": densidad_texto,
                        "razones_sospecha": razones,
                    }
                )

        (out_dir / "raw_pages.json").write_text(
            json.dumps(raw_pages, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

        summary = {
            "book_id": book_id,
            "source_file": pdf_path.name,
            "total_pages": total_pages,
            "toc_entries": len(toc_data["toc"]),
            "suspicious_count": len(suspicious_pages),
            "suspicious_pages": suspicious_pages,
            "original_md_lines": original_md_lines,
            "original_md_bytes": original_md_bytes,
        }
        (out_dir / "summary_phase1.json").write_text(
            json.dumps(summary, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    finally:
        doc.close()

    elapsed = time.perf_counter() - t0
    print(
        f"[{book_id}] pages={summary['total_pages']} toc={summary['toc_entries']} "
        f"suspicious={summary['suspicious_count']} md_lines={summary['original_md_lines']} "
        f"md_bytes={summary['original_md_bytes']} ({elapsed:.1f}s)"
    )
    return summary


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    WORK_DIR.mkdir(parents=True, exist_ok=True)
    t_start = time.perf_counter()

    summaries = []
    for book_id, pdf_prefix in BOOK_SPECS:
        summaries.append(extract_book(book_id, pdf_prefix))

    total_elapsed = time.perf_counter() - t_start
    total_pages = sum(s["total_pages"] for s in summaries)
    total_suspicious = sum(s["suspicious_count"] for s in summaries)
    print(
        f"\nCompleted {len(summaries)} books ({total_pages} pages, "
        f"{total_suspicious} suspicious) in {total_elapsed:.1f}s."
    )


if __name__ == "__main__":
    main()
