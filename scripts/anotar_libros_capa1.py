#!/usr/bin/env python3
"""
Capa 1 Indexer & Non-Destructive Annotator for biblioteca/libros/book_01..08.md.

Idempotent script that:
1. Preserves all 6 original YAML frontmatter keys verbatim and adds/updates:
   - book_id: "<book_id>"
   - capa1_anotada: true
   - total_fichas_indexadas: <N>
2. Inserts ONE HTML comment anchor immediately after each actionable ### ficha heading:
   <!-- kb: id=<canonicalId> | domain=<domain> | category=<category> | tier=<minTier> | high_tendon=<true|false> | pages=<pages> -->
   (leaving a blank line after the comment if the next line is non-empty so GFM tables/lists render cleanly).
3. Generates biblioteca/motor/indice_protocolos.json (schemaVersion: 2) with FINAL post-annotation lineStart/lineEnd.
4. Never alters any audited prose, numbers, citations (p. X), or Markdown table cells.
"""

from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
BOOKS_DIR = REPO_ROOT / "biblioteca" / "libros"
MOTOR_DIR = REPO_ROOT / "biblioteca" / "motor"
INDEX_JSON_PATH = MOTOR_DIR / "indice_protocolos.json"

BOOK_CONFIGS = [
    ("book_01_climbing_bible_technical", "b01", "book_01_climbing_bible_technical.md"),
    ("book_02_beastmaking", "b02", "book_02_beastmaking.md"),
    ("book_03_climbing_bible_practical", "b03", "book_03_climbing_bible_practical.md"),
    ("book_04_science_of_climbing", "b04", "book_04_science_of_climbing.md"),
    ("book_05_training_for_climbing", "b05", "book_05_training_for_climbing.md"),
    ("book_06_rock_warriors_way", "b06", "book_06_rock_warriors_way.md"),
    ("book_07_new_alpinism", "b07", "book_07_new_alpinism.md"),
    ("book_08_self_coached_climber", "b08", "book_08_self_coached_climber.md"),
]

VALID_DOMAINS = {
    "climbing",
    "strength",
    "mobility",
    "prehab_mental",
    "tactics",
    "endurance_general",
}

VALID_CATEGORIES = {
    "warmup",
    "finger_max",
    "finger_pe",
    "power_boulder",
    "campus",
    "aerobic_climbing",
    "anaerobic_pe",
    "technique",
    "pull_max",
    "general_strength",
    "core",
    "mobility",
    "prehab_rehab",
    "mental",
    "tactics",
    "aerobic_general",
    "muscular_endurance",
    "alpine_compact",
    "periodization",
    "assessment",
}

CATEGORY_TO_DOMAIN = {
    "warmup": "climbing",
    "finger_max": "climbing",
    "finger_pe": "climbing",
    "power_boulder": "climbing",
    "campus": "climbing",
    "aerobic_climbing": "climbing",
    "anaerobic_pe": "climbing",
    "technique": "climbing",
    "pull_max": "strength",
    "general_strength": "strength",
    "core": "strength",
    "mobility": "mobility",
    "prehab_rehab": "prehab_mental",
    "mental": "prehab_mental",
    "tactics": "tactics",
    "periodization": "tactics",
    "assessment": "tactics",
    "aerobic_general": "endurance_general",
    "muscular_endurance": "endurance_general",
    "alpine_compact": "endurance_general",
}

VALID_TIERS = {"novice", "intermediate", "advanced", "elite"}

KB_COMMENT_RE = re.compile(r"^<!--\s*kb:\s*id=.*?-->$")
YAML_MANAGED_KEYS_RE = re.compile(
    r"^(book_id|capa1_anotada|total_fichas_indexadas)\s*:"
)

FICHA_BULLET_RE = re.compile(
    r"^-\s+\*\*(Objetivo|Criterios de aplicaci|Aplicaci[óo]n|Prerrequisitos|"
    r"Reglas de progresi|Contraindicaci|Ejecuci[óo]n|Duraci[óo]n|M[ée]trica|"
    r"Cualidad|Tipo|Perfil|Material|Par[áa]metros)",
    re.I,
)

# Extra actionable headings that lack the standard b1t1 bullet+table pair
EXTRA_ACTIONABLE_PATTERNS: dict[str, list[re.Pattern[str]]] = {
    "book_04_science_of_climbing": [
        re.compile(r"^Prerrequisitos y Evaluaci[óo]n Diagn[óo]stica para Multipresa", re.I),
    ],
    "book_07_new_alpinism": [
        re.compile(r"^Progresi[óo]n de Volumen y Cargas en Base", re.I),
        re.compile(r"^Plantilla de 4 Semanas", re.I),
        re.compile(r"^Macronutrientes y Requerimientos Cuantitativos", re.I),
        re.compile(r"^Hidrataci[óo]n, Alcohol, Suplementos", re.I),
        re.compile(r"^Fisiolog[íi]a Hip[óo]xica", re.I),
        re.compile(r"^Estrategias de Aclimataci[óo]n", re.I),
        re.compile(r"^Patolog[íi]as de Altitud", re.I),
    ],
}


def strip_accents(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def clean_markdown(text: str) -> str:
    text = re.sub(r"`([^`]*)`", r"\1", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    text = re.sub(r"\*([^*]+)\*", r"\1", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def extract_pages(heading: str, body: str) -> str:
    # First check parentheticals in heading containing p. or pp.
    parens = re.findall(r"\(([^()]*)\)", heading)
    page_parts: list[str] = []
    for p in parens:
        m = re.search(
            r"\b(pp?\.\s*[\d]+(?:[\s–—\-,\s]*[\d]+)*)",
            p,
            re.I,
        )
        if m:
            raw = m.group(1)
            raw = raw.replace("–", "-").replace("—", "-")
            raw = re.sub(r"\s+", " ", raw).strip(" ,.;:")
            page_parts.append(raw)
    if page_parts:
        # Deduplicate while keeping order
        seen: set[str] = set()
        uniq = []
        for x in page_parts:
            if x not in seen:
                seen.add(x)
                uniq.append(x)
        return "; ".join(uniq)

    # Fallback: extract page references from body
    nums: list[int] = []
    for m in re.finditer(r"\bpp?\.\s*(\d+)(?:\s*[–—\-]\s*(\d+))?", body):
        a = int(m.group(1))
        nums.append(a)
        if m.group(2):
            nums.append(int(m.group(2)))
    if nums:
        lo, hi = min(nums), max(nums)
        return f"p. {lo}" if lo == hi else f"pp. {lo}-{hi}"
    return "n/a"


def clean_title_for_display(raw_heading: str) -> str:
    t = raw_heading.lstrip("#").strip()
    t = clean_markdown(t)
    # Strip trailing pure page/verification parentheticals for cleaner title
    t = re.sub(
        r"\s*\((?:(?:Table|Tables|Cap\.|Ch\.)[^()]*,\s*)?(?:pp?\.\s*\d[^()]*|verificad[oa][^()]*|PNG[^()]*)\)\s*$",
        "",
        t,
        flags=re.I,
    ).strip()
    return t


def make_canonical_id(prefix: str, raw_heading: str, used_ids: set[str]) -> str:
    t = raw_heading.lstrip("#").strip()
    t = clean_markdown(t)
    # Strip leading "1. ", "2. ", etc. (not "4x4" or "2 × 4")
    t = re.sub(r"^\d+\.\s+", "", t)

    # Remove parentheticals that are page/table/PNG/chapter verification references
    def _filter_paren(m: re.Match[str]) -> str:
        inner = m.group(1).strip()
        if re.search(r"\b(pp?\.|png|verificad|table\s*\d|cap\.|ch\.)", inner, re.I):
            # Keep only a meaningful non-page prefix before the first page/table/verif token
            cleaned_inner = re.split(
                r"\b(?:pp?\.|tabla\s+verificad|verificad|png|tables?\s*\d|cap\.|ch\.)",
                inner,
                maxsplit=1,
                flags=re.I,
            )[0].strip(" ,;:-—–+")
            if cleaned_inner and len(cleaned_inner) >= 3 and not re.fullmatch(r"[\d\s\-–,]+", cleaned_inner):
                return f" ({cleaned_inner})"
            return ""
        return m.group(0)

    t = re.sub(r"\(([^()]*)\)", _filter_paren, t)

    # Remove verbose Spanish prefixes to keep slugs crisp and under 55 chars
    t = re.sub(
        r"^(?:Protocolos?\s+(?:T[áa]cticos?\s+)?de\s+|Rutina\s+de\s+|Entrenamiento\s+(?:de\s+|en\s+|con\s+)?|"
        r"Suspensiones\s+Intermitentes\s+\(Repeaters\)\s*[—\-–]\s*Protocolo\s+|"
        r"Suspensiones\s+Intermitentes\s+Mixtas\s+)",
        lambda m: "Repeaters " if "Suspensiones Intermitentes" in m.group(0) else "",
        t,
        flags=re.I,
    )

    # Normalize special tokens
    t = t.replace("×", "x").replace("–", "-").replace("—", "-")
    t = t.replace("'", "").replace("’", "").replace('"', "")
    t = strip_accents(t).lower()
    # Replace non-alphanumeric with underscores
    slug = re.sub(r"[^a-z0-9]+", "_", t).strip("_")
    slug = re.sub(r"_+", "_", slug)

    # Drop filler Spanish/English stop words ONLY if slug is too long
    max_slug_len = 55 - len(prefix) - 2
    if len(slug) > max_slug_len:
        stop_words = {
            "de", "del", "la", "las", "el", "los", "y", "en", "con", "para",
            "por", "sin", "al", "a", "o", "un", "una", "the", "of", "and",
            "for", "with", "to", "in", "on", "your",
        }
        tokens = slug.split("_")
        filtered = [w for i, w in enumerate(tokens) if w not in stop_words or i == 0]
        if filtered:
            slug = "_".join(filtered)

    if len(slug) > max_slug_len:
        parts = slug.split("_")
        acc: list[str] = []
        cur_len = 0
        for p in parts:
            add_len = len(p) + (1 if acc else 0)
            if cur_len + add_len <= max_slug_len:
                acc.append(p)
                cur_len += add_len
            else:
                break
        slug = "_".join(acc) if acc else slug[:max_slug_len].rstrip("_")

    if not slug:
        slug = "protocol"

    candidate = f"{prefix}__{slug}"
    if candidate not in used_ids:
        used_ids.add(candidate)
        return candidate

    suffix = 2
    while True:
        suf_str = f"_{suffix}"
        base = slug[: max_slug_len - len(suf_str)].rstrip("_")
        candidate = f"{prefix}__{base}{suf_str}"
        if candidate not in used_ids:
            used_ids.add(candidate)
            return candidate
        suffix += 1


def classify_category(book_id: str, section: str, title: str, body: str) -> str:
    tl = strip_accents(title).lower()
    sl = strip_accents(section).lower()
    bl = strip_accents(body[:1200]).lower()

    # 1. Book-specific high-precision rules first
    if book_id == "book_07_new_alpinism":
        if "bloque alpino compacto" in sl or any(
            k in tl
            for k in (
                "macronutrientes",
                "hidratacion",
                "fisiologia hipoxica",
                "aclimatacion",
                "patologias de altitud",
            )
        ):
            return "alpine_compact"
        if "plantilla de 4 semanas" in tl or "progresion de volumen y cargas en base" in tl:
            return "periodization"
        if "max hr hill test" in tl or "frecuencia cardiaca maxima real" in tl:
            return "assessment"
        if "water jug" in tl or "weighted laps" in tl or "hand walking" in tl or "(me " in tl or "muscular endurance" in sl:
            return "muscular_endurance"
        if "campus" in tl or "upper-body power" in tl:
            return "campus"
        if "pull-up" in tl or "dominadas" in tl or "traccion y agarre" in tl:
            return "pull_max"
        if "killer core" in tl:
            return "core"
        if "general strength" in tl or "max strength" in tl or "hill sprint" in tl:
            return "general_strength"
        if "recovery workout" in tl or "zona 1" in tl or "zona 3" in tl or "zona 4" in tl:
            return "aerobic_general"

    if book_id == "book_06_rock_warriors_way":
        if "risk assessment" in tl or "evaluacion objetiva del riesgo" in tl:
            return "tactics"
        return "mental"

    if book_id == "book_03_climbing_bible_practical":
        if "parte a: programa de calentamiento" in sl or "warming up for children" in tl:
            return "warmup"
        if "5 problems in 5 minutes" in tl or tl == "4x4":
            return "anaerobic_pe"
        if "trad & alpine" in tl:
            return "tactics"
        if "parte b: juegos" in sl or "parte c: ejercicios tecnicos" in sl or "parte d: travesias" in sl:
            return "technique"
        if "parte b: tecnica de pies" in sl or "parte c: posiciones de agarre" in sl:
            return "technique"
        if any(
            k in sl
            for k in (
                "parte a: equilibrio",
                "parte b: tension y direccion",
                "parte c: dinamicos",
                "parte d: trucos de coordinacion",
                "parte e: ejercicios combinados",
            )
        ):
            return "technique"
        if "campus" in tl:
            return "campus"
        if "parte a: multipresa" in sl or "portable fingerboard" in tl or "finger curls" in tl or "youth isolated strength — deadhangs" in tl or "deadhangs" in tl:
            if "repeater" in tl:
                return "finger_pe"
            return "finger_max"
        if "parte f: core" in sl or "front lever" in tl:
            return "core"
        if "lock-off" in tl or "pull-up" in tl or "parte c: fuerza de brazos" in sl or "parte d: dominadas" in sl or "offset pull-ups" in tl:
            return "pull_max"
        if "youth strength" in tl:
            return "general_strength"
        if "parte a: ejercicios de fuerza en muro" in sl or "parte b: ejercicios de posicionamiento" in sl or "parte c: ejercicios de potencia" in sl:
            return "power_boulder"

    if book_id == "book_08_self_coached_climber":
        if "calentamiento" in tl or "warm-up" in tl:
            return "warmup"
        if "enfriamiento" in tl or "cool-down" in tl:
            return "mobility"
        if "redpoint" in tl or "on-sight" in tl:
            return "tactics"
        if "mental" in sl or any(f"activity {n}:" in tl for n in (49, 50, 51, 52)):
            return "mental"
        if "campus board" in tl:
            return "campus"
        if "resistencia aerobica" in sl or "(arc)" in tl:
            return "aerobic_climbing"
        if "resistencia anaerobica" in sl or any(f"activity {n}:" in tl for n in (34, 35, 36, 37, 38, 39)):
            return "anaerobic_pe"
        if any(f"activity {n}:" in tl for n in (40, 41, 43, 44, 46)):
            return "power_boulder"
        return "technique"

    if book_id == "book_02_beastmaking":
        if "warm-up" in tl or "calentamiento" in tl:
            return "warmup"
        if "base phase + peak phase" in tl:
            return "periodization"
        if "bloque 04" in sl or "estiramientos" in tl:
            return "mobility"
        if "bloque 05" in sl or "mantenimiento" in sl:
            return "prehab_rehab"
        if "long endurance fingerboard" in tl or "short endurance fingerboard" in tl or tl == "repeaters":
            return "finger_pe"
        if "long endurance climbing" in tl:
            return "aerobic_climbing"
        if "short endurance climbing" in tl or "4x4" in tl:
            return "anaerobic_pe"
        if "footless" in tl or "speed campusing" in tl or "double dynos" in tl:
            return "campus"
        if "on the minutes" in tl or "pull-up" in tl or "pyramids" in tl or "one-armers" in tl or "negatives" in tl:
            return "pull_max"
        if "core" in tl or "core" in sl:
            return "core"
        if "board" in sl and "pinching" not in tl:
            return "power_boulder"
        if "bloque 01" in sl or "finger" in tl or "hang" in tl or "crimp" in tl or "pinch" in tl or "grip" in tl:
            return "finger_max"

    if book_id == "book_01_climbing_bible_technical":
        if "bloque 01" in sl:
            if "lectura de vias" in tl or "chapaje" in tl:
                return "tactics"
            return "technique"
        if "bloque 02" in sl:
            if "parametros de referencia" in tl:
                return "periodization"
            if "campus" in tl or "going footless" in tl:
                return "campus"
            if "core" in tl or "front lever" in tl:
                return "core"
            if "pull-up" in tl or "lock-off" in tl:
                return "pull_max"
            if "bouldering" in tl or "moonboard" in tl:
                return "power_boulder"
            return "finger_max"
        if "bloque 03" in sl:
            if "movilidad" in tl:
                return "mobility"
            if "deadhangs de fuerza-resistencia" in tl or "repeaters" in tl:
                return "finger_pe"
            if any(k in tl for k in ("fuerza-resistencia", "4 x 4", "4x4", "mcclure", "1 x 4", "1x4")):
                return "anaerobic_pe"
            return "aerobic_climbing"
        if "bloque 04" in sl:
            if "tactico" in tl or "tacticos" in tl or "condiciones" in tl or "encadenamiento" in tl:
                return "tactics"
            return "mental"
        if "bloque 05" in sl:
            if "lesion" in tl or "dolor" in tl or "gestion de carga" in tl:
                return "prehab_rehab"
            return "general_strength"
        if "bloque 06" in sl:
            if "diagnostico" in tl:
                return "assessment"
            return "periodization"

    if book_id == "book_04_science_of_climbing":
        if "evaluacion diagnostica" in tl or "benchmarks de vo2max" in tl:
            return "assessment"
        if "calentamiento" in tl or "pap" in tl:
            return "warmup"
        if "movilidad" in tl or "pnf" in tl:
            return "mobility"
        if "campus" in tl:
            return "campus"
        if "bloque integrado" in tl:
            return "power_boulder"
        if "repeaters" in tl or "intermitentes" in tl:
            return "finger_pe"
        if "deadhang" in tl or "rfd200ms" in tl:
            return "finger_max"
        if "dominada" in tl or "intensidad maxima" in tl or "excentrico" in tl or "rm isometrico" in tl:
            return "pull_max"
        if "flujo sanguineo" in tl and "restriccion" not in tl:
            return "aerobic_climbing"
        if "bfr" in tl or "recuperacion activa en pared" in tl:
            return "anaerobic_pe"
        if "hiit" in tl or "sit (" in tl or "vo2max" in tl:
            return "aerobic_general"
        if "core" in tl:
            return "core"
        if "espalda del escalador" in tl or "epicondilitis" in tl:
            return "prehab_rehab"
        if "fuerza general" in tl:
            return "general_strength"
        if "tapering" in tl or "atr" in tl or "sesion ejemplo" in tl:
            return "periodization"

    if book_id == "book_05_training_for_climbing":
        if "self-assessment" in tl:
            return "assessment"
        if "goal setting" in tl:
            return "tactics"
        if "parte b. entrenamiento mental" in sl:
            return "mental"
        if "parte c. entrenamiento tecnico" in sl:
            return "technique"
        if "smr" in tl or "pre-stretching" in tl or "lower-torso and leg stretches" in tl:
            return "mobility"
        if "voodoo floss" in tl or "wrist stabilizers" in tl or "rotator cuff" in tl:
            return "prehab_rehab"
        if "antagonist push" in tl or "posterior chain leg" in tl:
            return "general_strength"
        if "anterior core" in tl or "posterior core" in tl:
            return "core"
        if "body composition" in tl or "generalized aerobic" in tl or "concept 2 rower" in tl:
            return "aerobic_general"
        if "campus" in tl:
            return "campus"
        if "fingerboard repeaters" in tl:
            return "finger_pe"
        if "fingerboard" in tl or "hypergravity isolation training (hit) — maximum" in tl or "maximum-strength protocol" in tl:
            return "finger_max"
        if "4x4" in tl or "hit system (strength-endurance" in tl or "pull-up intervals" in tl:
            return "anaerobic_pe"
        if "arc traverses" in tl or "local aerobic capacity" in tl:
            return "aerobic_climbing"
        if "bouldering" in tl or "lunging" in tl or "complex training" in tl or "big-move" in tl:
            return "power_boulder"
        if "pull-up" in tl or "lock-off" in tl:
            return "pull_max"
        if "rehab" in tl or "recovery" in tl or "macronutrient" in tl or "micronutrient" in tl:
            return "prehab_rehab"

    # Generic fallback
    if "warmup" in tl or "calentamiento" in tl:
        return "warmup"
    if "campus" in tl:
        return "campus"
    if "core" in tl:
        return "core"
    if "movilidad" in tl or "stretch" in tl:
        return "mobility"
    return "technique"


def classify_min_tier(book_id: str, category: str, section: str, title: str, body: str) -> str:
    tl = strip_accents(title).lower()
    sl = strip_accents(section).lower()
    bl = strip_accents(body).lower()

    # Explicit elite-only protocols
    if any(
        k in tl
        for k in (
            "one-arm pull-up",
            "one-arm fingerboarding",
            "one-armers",
            "fewer fingers hangs",
            "rfd200ms",
            "double dynos",
            "front lever pull-up",
            "campusing (power) — go big",
            "campusing (power) — go fast",
            "explosive campus",
            "plyometric approach",
            "ballistic approach",
        )
    ):
        return "elite"

    # Explicit advanced protocols
    if category == "campus":
        return "advanced"
    if any(
        k in tl
        for k in (
            "eva lopez",
            "minimum-edge",
            "minimum edge",
            "shallow edge",
            "short and hard",
            "full crimp",
            "kaatsu",
            "potenciacion post-activacion",
            "complex training",
            "hypergravity",
            "one-handed lock-off",
            "one-arm lock-off",
            "one-arm lunging",
            "weighted / ankle weights",
            "moonboard",
            "on the limit",
            "mcclure",
            "threshold bouldering",
            "recruitment",
            "front lever",
            "jump to lock-off",
            "clap pull-ups",
            "pull-ups — clap",
        )
    ) or re.search(r"\b(maw|bfr|pap|atr)\b", tl):
        return "advanced"

    # Check body cues for explicit tier mentions (only for strength/climbing intensity categories)
    if category in ("finger_max", "finger_pe", "power_boulder", "campus", "pull_max", "anaerobic_pe", "periodization"):
        if re.search(r"exclusivamente\s+escaladores\s+(?:muy\s+)?avanzados|solo\s+avanzados|nivel\s+avanzado\s*/\s*elite|f8a|5\.13|v8\+", bl):
            return "advanced"
        if re.search(r"solo\s+intermedios|intermedios?\s*/\s*avanzados?|prerrequisito.*(2\s*anos|18\s*meses|1\s*ano)|>=?\s*2\s*anos", bl):
            return "intermediate"
    if "fewer fingers" in tl and category == "technique":
        return "intermediate"

    # Youth/children/beginner drills are novice
    if any(k in sl for k in ("ninos", "children", "juegos", "calentamiento", "warm-up")):
        return "novice"
    if category in ("warmup", "technique", "mobility", "prehab_rehab", "mental", "tactics", "assessment", "aerobic_climbing", "aerobic_general", "alpine_compact"):
        return "novice"
    if category in ("core", "general_strength"):
        if "max strength" in tl or "weighted" in tl or "lastrad" in tl:
            return "intermediate"
        return "novice"
    if category in ("finger_max", "finger_pe"):
        if any(k in tl for k in ("hang on", "tendon hangs", "torture hangs", "stage 1")):
            return "novice"
        return "intermediate"
    if category in ("power_boulder", "pull_max", "anaerobic_pe", "muscular_endurance"):
        if "assisted" in tl or "regular" in tl or "mouse moves" in tl or "themed bouldering" in tl:
            return "novice"
        return "intermediate"
    if category == "periodization":
        return "intermediate"
    return "novice"


def classify_high_tendon(category: str, title: str, body: str) -> bool:
    tl = strip_accents(title).lower()
    bl = strip_accents(body[:1400]).lower()

    if category == "campus":
        return True
    if category == "finger_max":
        # Low-load tendon/familiarization exceptions
        if any(k in tl for k in ("tendon hangs", "stage 1", "hang on", "finger curls", "youth isolated strength")):
            return False
        return True
    if category == "finger_pe":
        if "long endurance fingerboard" in tl:
            return False
        return True
    if category == "power_boulder":
        if any(k in tl for k in ("mouse moves", "themed bouldering", "mileage", "feet on the wall")):
            return False
        return True
    if category == "pull_max":
        if any(
            k in tl
            for k in (
                "one-arm",
                "one-handed",
                "fingerboard pull-up",
                "jump to lock-off",
                "clap",
                "weighted",
                "max pull-up",
                "lastrad",
            )
        ):
            return True
        return False
    if category == "warmup":
        if "pap" in tl or "potenciacion post-activacion" in tl or "jump to edge" in tl:
            return True
        return False
    if category == "anaerobic_pe":
        if any(k in tl for k in ("4x4", "4 x 4", "hit system", "mcclure", "6x8")):
            return True
        return False
    if "alto estres tendinoso" in bl or "full crimp" in tl:
        return True
    return False


def classify_disciplines(book_id: str, category: str, section: str, title: str, body: str) -> list[str]:
    tl = strip_accents(title).lower()
    sl = strip_accents(section).lower()
    bl = strip_accents(body).lower()

    if book_id == "book_07_new_alpinism":
        if category == "alpine_compact":
            return ["alpine", "trad_multipitch"]
        if category in ("muscular_endurance", "aerobic_general", "periodization", "assessment"):
            return ["alpine", "trad_multipitch", "sport_lead"]
        return ["alpine", "trad_multipitch", "sport_lead", "boulder"]

    if book_id == "book_06_rock_warriors_way":
        return ["sport_lead", "trad_multipitch", "boulder", "alpine"]

    discs: list[str] = []
    if any(k in tl or k in sl for k in ("boulder", "bloque", "board", "moonboard", "campus", "dyno", "4x4", "4 x 4")):
        discs.append("boulder")
    if any(k in tl or k in sl for k in ("lead", "rope", "cuerda", "via", "redpoint", "on-sight", "chapaje", "clipping", "arc", "endurance", "resistencia", "laps", "yo-yo", "routes")):
        discs.append("sport_lead")
    if any(k in tl or k in sl for k in ("trad", "alpine", "alpino", "multipitch", "big-wall")):
        discs.append("trad_multipitch")
        if "alpin" in tl or "alpin" in sl:
            discs.append("alpine")
    if "competicion" in tl or "competition" in tl:
        discs.append("competition")

    if not discs:
        if category in ("finger_max", "finger_pe", "pull_max", "technique", "warmup", "mobility", "prehab_rehab", "core", "general_strength", "mental", "tactics", "periodization", "assessment"):
            discs = ["sport_lead", "boulder"]
        elif category in ("aerobic_climbing", "anaerobic_pe"):
            discs = ["sport_lead", "boulder"]
        elif category in ("aerobic_general", "muscular_endurance"):
            discs = ["sport_lead", "trad_multipitch", "alpine"]
        else:
            discs = ["boulder", "sport_lead"]

    # Deduplicate preserving order
    return list(dict.fromkeys(discs))


def extract_equipment(book_id: str, category: str, section: str, title: str, body: str) -> list[str]:
    text = strip_accents(f"{section} {title} {body}").lower()
    eq: list[str] = []

    def add(item: str) -> None:
        if item not in eq:
            eq.append(item)

    if any(k in text for k in ("multipresa", "fingerboard", "hangboard", "beastmaker", "regleta de 18", "regleta de 20", "deadhang", "repeater")):
        if "portable" in text or "portatil" in text or "pickup edge" in text or "tindeq" in text:
            add("portable_edge")
        else:
            add("hangboard")
    if any(k in text for k in ("campus board", "campus", "liston de campus", "rungs")) and "boulder campusing" not in text:
        add("campus_board")
    if any(k in text for k in ("moonboard", "system wall", "system board", "plafon", "board training", "hit system", "kilter")):
        add("system_board")
    if any(k in text for k in ("pinch block", "bloque de pinza")):
        add("pinch_block")
    if any(k in text for k in ("boulder", "bloque", "travesia", "muro", "pared", "desplome", "wall")):
        if category not in ("mobility", "alpine_compact", "aerobic_general"):
            add("boulder_gym")
    if any(k in text for k in ("top-rope", "toprope", "lead", "cuerda", "chapaje", "clipping", "roped", "vias", "route", "caida", "falling")):
        add("lead_wall")
    if any(k in text for k in ("dominada", "pull-up", "barra", "bar-based", "front lever", "lock-off", "anillas", "trx", "suspension training")):
        add("pullup_bar")
    if any(k in text for k in ("lastre", "mancuerna", "kettlebell", "pesa", "weight", "barbell", "trx", "anillas", "gym", "deadlift", "squat", "chaleco", "mochila")):
        add("weights_rings")
    if any(k in text for k in ("banda elastica", "goma elastica", "resistance band", "theraband", "voodoo floss", "flossing")):
        add("resistance_band")
    if any(k in text for k in ("foam roller", "armaid", "pelota de lacrosse", "pelota de masaje", "smr")):
        add("foam_roller")
    if any(k in text for k in ("bfr", "kaatsu", "manguito de restriccion")):
        add("bfr_cuffs")
    if any(k in text for k in ("concept 2", "rower", "endless rope", "comba", "bici", "cinta", "treadmill", "treadwall")):
        add("rower_cardio")
    if any(k in text for k in ("cuesta", "hill", "water jug", "montana", "expedicion")):
        add("outdoor_hill")

    if not eq:
        eq.append("none")
    return eq


def extract_age_restrictions(book_id: str, category: str, section: str, title: str, body: str) -> dict[str, Any]:
    tl = strip_accents(title).lower()
    sl = strip_accents(section).lower()
    bl = strip_accents(body).lower()

    youth_only = False
    if any(k in sl for k in ("para ninos", "ninos y jovenes", "children")) or any(
        k in tl for k in ("for children", "— youth", "youth strength", "youth isolated")
    ):
        youth_only = True

    youth_forbidden = False
    min_age: int | None = None
    notes: str | None = None

    m_age = re.search(r"menores\s+de\s+(\d{2})\s*anos|<\s*(\d{2})\s*anos|under\s+(\d{2})", bl)
    if m_age and not youth_only:
        age_val = int(next(g for g in m_age.groups() if g))
        if 12 <= age_val <= 20:
            min_age = age_val
            youth_forbidden = True
            notes = f"Contraindicado o restringido en menores de {age_val} años (epífisis/esqueleto en desarrollo)."

    if not youth_only and not youth_forbidden:
        if category == "campus" or any(k in tl for k in ("full crimp", "one-arm", "rfd200ms", "hypergravity", "maximum weight", "max-weight", "minimum-edge", "minimum edge", "shallow edge", "short and hard", "eva lopez")):
            if re.search(r"joven|menor|esqueleto|epifis|crecimiento|growth plate|pubertad", bl) or category == "campus":
                min_age = 16
                youth_forbidden = True
                notes = "Evitar cargas máximas aisladas de dedos/campus en jóvenes (<16 años / placas de crecimiento abiertas)."

    if youth_only:
        notes = "Diseñado específicamente para niños y jóvenes (respetar límites epifisarios y supervisión)."

    return {
        "minAge": min_age,
        "youthForbidden": youth_forbidden,
        "youthOnly": youth_only,
        "notes": notes,
    }


def extract_keywords(book_id: str, category: str, section: str, title: str, body: str) -> list[str]:
    text = strip_accents(f"{title} {section} {body[:1600]}").lower()
    kws: list[str] = []

    def add(k: str) -> None:
        if k not in kws:
            kws.append(k)

    # Canonical domain/author/method terms to detect
    vocab = [
        "maw", "med", "lopez-rivera", "eva lopez", "horst", "feehally", "ilgner",
        "consuegra", "house", "johnston", "hague", "hunter", "mobraten",
        "deadhang", "hangboard", "multipresa", "repeaters", "max hangs", "min edge",
        "half crimp", "open hand", "full crimp", "pinch", "sloper", "drag",
        "campus", "moonboard", "system wall", "board", "bouldering", "limit boulder",
        "arc", "4x4", "6x8", "pyramid", "cir", "vir", "bfr", "kaatsu", "hiit", "sit",
        "vbt", "vl20", "mpv", "1rm", "rfd", "pap", "pnf", "smr", "voodoo floss",
        "pull-up", "dominadas", "lock-off", "frenchies", "front lever", "core",
        "killer core", "water jug", "hill sprint", "zone 1", "zona 1", "zona 3", "zona 4",
        "aet", "ant", "vo2max", "muscular endurance", "tapering", "atr", "dup", "4-3-2-1",
        "pulley", "polea", "a2", "a4", "epicondilitis", "hombro", "lumbricales", "tendon glides",
        "climbers back", "espalda del escalador", "antagonistas",
        "fear of falling", "miedo a caer", "falling practice", "caidas", "visualization",
        "visualizacion", "soft-eyes", "breathing", "respiracion", "thinkbox", "playbox",
        "redpoint", "on-sight", "flash", "footwork", "silent feet", "glue hands",
        "drop knee", "flagging", "straight-arm", "dyno", "compression", "sidepull",
        "aclimatacion", "altitud", "nutricion", "hidratacion", "recuperacion", "youth",
    ]
    for term in vocab:
        if re.search(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])", text):
            add(term)

    # Also add significant words from title
    title_clean = strip_accents(clean_title_for_display(title)).lower()
    stop = {
        "de", "del", "la", "las", "el", "los", "y", "en", "con", "para", "por",
        "sin", "al", "un", "una", "the", "of", "and", "for", "with", "to", "in",
        "on", "your", "activity", "protocolo", "protocolos", "protocol", "parte",
        "rutina", "metodo", "metodos", "entrenamiento", "training", "exercise",
        "exercises", "ejercicios", "ejercicio", "session", "sesion",
    }
    for word in re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)?", title_clean):
        if len(word) >= 3 and word not in stop and not word.isdigit():
            add(word)
        if len(kws) >= 14:
            break

    return kws[:14]


def extract_table_preview(body_lines: list[str]) -> str:
    table_rows = [l.strip() for l in body_lines if l.strip().startswith("|")]
    data_rows: list[list[str]] = []
    headers: list[str] = []
    for row in table_rows:
        cells = [clean_markdown(c) for c in row.strip("|").split("|")]
        if all(re.fullmatch(r"[:\-\s]+", c) for c in cells if c):
            continue
        if not headers:
            headers = cells
        else:
            data_rows.append(cells)

    if data_rows:
        first = data_rows[0]
        parts = []
        for idx, val in enumerate(first[:5]):
            val_clean = val.strip()
            if not val_clean or val_clean == "[NO ESPECIFICADO]":
                continue
            hdr = headers[idx].split("(")[0].split("/")[0].strip() if idx < len(headers) else ""
            if hdr and len(hdr) <= 24:
                parts.append(f"{hdr}: {val_clean}")
            else:
                parts.append(val_clean)
        preview = " | ".join(parts)
    else:
        # Fallback to first bullet line
        bullets = [clean_markdown(l.lstrip("- ").strip()) for l in body_lines if l.strip().startswith("- ")]
        preview = bullets[0] if bullets else ""

    preview = re.sub(r"\s+", " ", preview).strip()
    if len(preview) > 240:
        preview = preview[:237].rstrip(" ,;:|") + "..."
    return preview


def is_actionable_h3(
    book_id: str,
    raw_heading: str,
    in_glossary: bool,
    in_decision: bool,
    body_lines: list[str],
) -> bool:
    if in_glossary or in_decision:
        return False

    has_bullet = any(FICHA_BULLET_RE.match(b) for b in body_lines)
    has_table = any(b.strip().startswith("|") for b in body_lines) and any(
        b.strip().startswith("|") and "---" in b for b in body_lines
    )
    if has_bullet and has_table:
        return True

    title_no_hash = raw_heading.lstrip("#").strip()
    for pat in EXTRA_ACTIONABLE_PATTERNS.get(book_id, []):
        if pat.search(title_no_hash):
            return True

    return False


def process_book(
    book_id: str,
    prefix: str,
    filename: str,
    used_ids: set[str],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    path = BOOKS_DIR / filename
    raw_bytes = path.read_bytes()
    eol = "\r\n" if b"\r\n" in raw_bytes else "\n"
    text = raw_bytes.decode("utf-8")
    orig_lines = text.splitlines()

    if not orig_lines or orig_lines[0].strip() != "---":
        raise ValueError(f"{filename}: missing opening YAML frontmatter ---")

    yaml_end_idx = None
    for i in range(1, len(orig_lines)):
        if orig_lines[i].strip() == "---":
            yaml_end_idx = i
            break
    if yaml_end_idx is None:
        raise ValueError(f"{filename}: missing closing YAML frontmatter ---")

    # First pass: locate all ### sections and decide which are actionable
    body_start_idx = yaml_end_idx + 1
    in_glossary = False
    in_decision = False
    current_bloque = ""
    current_h2 = ""

    # Identify all H3 spans first
    h3_entries: list[dict[str, Any]] = []
    n_lines = len(orig_lines)
    for i in range(body_start_idx, n_lines):
        line = orig_lines[i]
        if line.startswith("# ") and not line.startswith("## "):
            if re.search(r"Bloque de Decisi[óo]n|Fase 4", line, re.I):
                in_decision = True
        elif line.startswith("## ") and not line.startswith("### "):
            h2_clean = clean_markdown(line[3:].strip())
            current_h2 = h2_clean
            if re.search(r"Glosario", line, re.I):
                in_glossary = True
            elif re.search(r"Bloque de Decisi[óo]n|Fase 4", line, re.I) or (
                re.search(r"^## 1\.\s*(Tabla|Pruebas|Matriz)", line, re.I)
                and i > n_lines * 0.75
            ):
                in_decision = True
            elif not in_decision and re.search(
                r"Bloque|Parte |Protocolos|Fundamentos|Principios|Entrenamiento|Aprendizaje|T[áa]ctica",
                line,
                re.I,
            ):
                in_glossary = False

            if re.search(r"^Bloque\b", h2_clean, re.I):
                current_bloque = h2_clean
        elif line.startswith("### "):
            # Find end of this H3 section (next H1/H2/H3)
            end = n_lines
            for j in range(i + 1, n_lines):
                if re.match(r"^#{1,3} ", orig_lines[j]):
                    end = j
                    break
            # Exclude existing kb comment line from body analysis for pure idempotency
            sec_body = [
                orig_lines[k]
                for k in range(i + 1, end)
                if not KB_COMMENT_RE.match(orig_lines[k].strip())
            ]
            if is_actionable_h3(book_id, line, in_glossary, in_decision, sec_body):
                section_heading = (
                    f"{current_bloque} > {current_h2}"
                    if current_bloque and current_h2 and current_bloque != current_h2
                    else (current_h2 or current_bloque)
                )
                body_str = "\n".join(sec_body)
                canonical_id = make_canonical_id(prefix, line, used_ids)
                category = classify_category(book_id, section_heading, line, body_str)
                domain = CATEGORY_TO_DOMAIN[category]
                min_tier = classify_min_tier(book_id, category, section_heading, line, body_str)
                high_tendon = classify_high_tendon(category, line, body_str)
                pages = extract_pages(line, body_str)
                disciplines = classify_disciplines(book_id, category, section_heading, line, body_str)
                equipment = extract_equipment(book_id, category, section_heading, line, body_str)
                age_restrictions = extract_age_restrictions(book_id, category, section_heading, line, body_str)
                keywords = extract_keywords(book_id, category, section_heading, line, body_str)
                table_preview = extract_table_preview(sec_body)
                title = clean_title_for_display(line)

                assert domain in VALID_DOMAINS, f"Invalid domain {domain}"
                assert category in VALID_CATEGORIES, f"Invalid category {category}"
                assert min_tier in VALID_TIERS, f"Invalid tier {min_tier}"

                anchor_line = (
                    f"<!-- kb: id={canonical_id} | domain={domain} | category={category} "
                    f"| tier={min_tier} | high_tendon={'true' if high_tendon else 'false'} "
                    f"| pages={pages} -->"
                )
                h3_entries.append(
                    {
                        "orig_idx": i,
                        "anchor_line": anchor_line,
                        "meta": {
                            "canonicalId": canonical_id,
                            "bookId": book_id,
                            "bookFile": f"biblioteca/libros/{filename}",
                            "title": title,
                            "sectionHeading": section_heading,
                            "lineStart": 0,  # filled after final write layout
                            "lineEnd": 0,    # filled after final write layout
                            "pages": pages,
                            "domain": domain,
                            "category": category,
                            "minTier": min_tier,
                            "disciplines": disciplines,
                            "equipment": equipment,
                            "highTendonLoad": high_tendon,
                            "ageRestrictions": age_restrictions,
                            "keywords": keywords,
                            "tablePreview": table_preview,
                        },
                    }
                )

    total_fichas = len(h3_entries)
    entries_by_orig_idx = {e["orig_idx"]: e for e in h3_entries}

    # Build updated YAML frontmatter preserving all existing lines verbatim
    new_lines: list[str] = ["---"]
    for i in range(1, yaml_end_idx):
        if YAML_MANAGED_KEYS_RE.match(orig_lines[i]):
            continue
        new_lines.append(orig_lines[i])
    new_lines.append(f'book_id: "{book_id}"')
    new_lines.append("capa1_anotada: true")
    new_lines.append(f"total_fichas_indexadas: {total_fichas}")
    new_lines.append("---")

    # Validate YAML before continuing
    yaml_text = "\n".join(new_lines[1:-1])
    parsed_yaml = yaml.safe_load(yaml_text)
    for required_key in (
        "titulo",
        "autor",
        "edicion",
        "escuela_metodologica",
        "ambito_aplicacion",
        "puntos_fuertes",
        "book_id",
        "capa1_anotada",
        "total_fichas_indexadas",
    ):
        if required_key not in parsed_yaml:
            raise ValueError(f"{filename}: YAML missing required key {required_key}")

    # Rebuild body with idempotent inline anchors and track final 1-based lineStart
    i = body_start_idx
    final_starts: list[tuple[int, dict[str, Any]]] = []
    while i < n_lines:
        line = orig_lines[i]
        if i in entries_by_orig_idx:
            entry = entries_by_orig_idx[i]
            final_line_start = len(new_lines) + 1  # 1-based
            entry["meta"]["lineStart"] = final_line_start
            final_starts.append((final_line_start, entry))
            new_lines.append(line)
            new_lines.append(entry["anchor_line"])

            # Check what currently follows this heading
            if i + 1 < n_lines and KB_COMMENT_RE.match(orig_lines[i + 1].strip()):
                # Already annotated: skip old anchor line; preserve whatever follows it verbatim
                i += 2
                continue
            else:
                # Fresh annotation: add a blank line ONLY if next line is non-empty
                if i + 1 < n_lines and orig_lines[i + 1].strip() != "":
                    new_lines.append("")
                i += 1
                continue
        else:
            new_lines.append(line)
            i += 1

    # Compute final 1-based inclusive lineEnd for each indexed ficha (trimming trailing blanks/---)
    total_final = len(new_lines)
    for idx_e, (start_1, entry) in enumerate(final_starts):
        # Scan from start_1 (0-based index = start_1 - 1) forward until next H1/H2/H3
        end_excl_0 = total_final
        for k in range(start_1, total_final):
            if re.match(r"^#{1,3} ", new_lines[k]):
                end_excl_0 = k
                break
        # Trim trailing blank lines and horizontal rule separators '---'
        last_0 = end_excl_0 - 1
        while last_0 >= start_1 and (
            new_lines[last_0].strip() == "" or new_lines[last_0].strip() == "---"
        ):
            last_0 -= 1
        entry["meta"]["lineEnd"] = last_0 + 1  # 1-based inclusive

    # Write updated markdown preserving original line endings and trailing newline
    final_content = eol.join(new_lines) + eol
    if final_content.encode("utf-8") != raw_bytes:
        path.write_bytes(final_content.encode("utf-8"))

    protocols_out = [e["meta"] for e in h3_entries]
    stats = {
        "bookId": book_id,
        "count": total_fichas,
        "finalLines": total_final,
    }
    return protocols_out, stats


def main() -> int:
    MOTOR_DIR.mkdir(parents=True, exist_ok=True)
    used_ids: set[str] = set()
    all_protocols: list[dict[str, Any]] = []
    by_book: dict[str, int] = {}

    for book_id, prefix, filename in BOOK_CONFIGS:
        protocols, stats = process_book(book_id, prefix, filename, used_ids)
        all_protocols.extend(protocols)
        by_book[book_id] = stats["count"]

    generated_at = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    # Preserve generatedAt if payload content is 100% identical (ensures byte-exact idempotency)
    if INDEX_JSON_PATH.exists():
        try:
            existing = json.loads(INDEX_JSON_PATH.read_text(encoding="utf-8"))
            if (
                existing.get("schemaVersion") == 2
                and existing.get("totalProtocols") == len(all_protocols)
                and existing.get("byBook") == by_book
                and existing.get("protocols") == all_protocols
                and isinstance(existing.get("generatedAt"), str)
            ):
                generated_at = existing["generatedAt"]
        except Exception:
            pass

    payload = {
        "schemaVersion": 2,
        "generatedAt": generated_at,
        "totalProtocols": len(all_protocols),
        "byBook": by_book,
        "protocols": all_protocols,
    }
    json_str = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    if not INDEX_JSON_PATH.exists() or INDEX_JSON_PATH.read_text(encoding="utf-8") != json_str:
        INDEX_JSON_PATH.write_text(json_str, encoding="utf-8", newline="\n")

    print(f"Indexed {len(all_protocols)} protocols across {len(BOOK_CONFIGS)} books:")
    for bid, cnt in by_book.items():
        print(f"  - {bid}: {cnt}")
    print(f"Wrote: {INDEX_JSON_PATH}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
