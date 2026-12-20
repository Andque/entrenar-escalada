import json
from pathlib import Path
import pymupdf

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "biblioteca" / "raw"

BOOK_PATTERNS = [
    ("book_01_climbing_bible_technical", "01_The_Climbing_Bible_Technical"),
    ("book_02_beastmaking", "02_Beastmaking"),
    ("book_03_climbing_bible_practical", "03_The-Climbing-Bible-Practical"),
    ("book_04_science_of_climbing", "04_The-Science-of-Climbing-Training"),
    ("book_05_training_for_climbing", "05_Training for Climbing"),
    ("book_06_rock_warriors_way", "06_The Rock Warriors Way"),
    ("book_07_new_alpinism", "07_Training for the New Alpinism"),
    ("book_08_self_coached_climber", "08_Self-Coached Climber"),
]


def find_pdf(prefix: str) -> Path:
    for p in ROOT.iterdir():
        if p.is_file() and p.suffix.lower() == ".pdf" and p.name.startswith(prefix):
            return p
    raise FileNotFoundError(f"No PDF found starting with {prefix}")


def extract_book(book_id: str, pdf_path: Path) -> dict:
    out_dir = RAW_DIR / book_id
    out_dir.mkdir(parents=True, exist_ok=True)

    doc = pymupdf.open(pdf_path)
    total_pages = len(doc)
    toc = doc.get_toc(simple=True)
    metadata = doc.metadata or {}

    toc_data = {
        "book_id": book_id,
        "source_file": pdf_path.name,
        "total_pages": total_pages,
        "metadata": metadata,
        "toc": [{"level": lvl, "title": title, "page": page} for lvl, title, page in toc],
    }
    (out_dir / "toc.json").write_text(json.dumps(toc_data, ensure_ascii=False, indent=2), encoding="utf-8")

    total_chars = 0
    non_empty_pages = 0
    full_txt_path = out_dir / "full.txt"

    with full_txt_path.open("w", encoding="utf-8") as f:
        for idx in range(total_pages):
            page = doc.load_page(idx)
            text = page.get_text("text") or ""
            stripped = text.strip()
            if stripped:
                non_empty_pages += 1
            total_chars += len(stripped)
            f.write(f"\n=== PAGE {idx + 1} ===\n")
            f.write(text)
            if not text.endswith("\n"):
                f.write("\n")

    avg_chars = round(total_chars / total_pages, 1) if total_pages else 0.0
    summary = {
        "book_id": book_id,
        "source_file": pdf_path.name,
        "total_pages": total_pages,
        "non_empty_pages": non_empty_pages,
        "total_chars": total_chars,
        "avg_chars_per_page": avg_chars,
        "toc_entries": len(toc),
        "likely_scanned": avg_chars < 100,
    }
    (out_dir / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    doc.close()
    return summary


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    summaries = []
    for book_id, prefix in BOOK_PATTERNS:
        pdf_path = find_pdf(prefix)
        print(f"Extracting {book_id} from {pdf_path.name}...")
        summary = extract_book(book_id, pdf_path)
        summaries.append(summary)
        print(
            f"  -> {summary['total_pages']} pages, {summary['total_chars']} chars "
            f"(avg {summary['avg_chars_per_page']}/page), toc={summary['toc_entries']}, "
            f"likely_scanned={summary['likely_scanned']}"
        )

    (RAW_DIR / "index.json").write_text(json.dumps(summaries, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Done. Summary written to biblioteca/raw/index.json")


if __name__ == "__main__":
    main()
