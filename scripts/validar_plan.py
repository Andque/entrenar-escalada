#!/usr/bin/env python3
"""
Deterministic physiological, clinical, and schema validator for climbing training plans.

Validates any climber plan (`training/plan.json`) against:
  - `biblioteca/protocolos.json` (v2 executable protocols)
  - `biblioteca/fuentes.json` (verified books & peer-reviewed papers)
  - `biblioteca/reglas_lesiones.json` (8 clinical injury rules)
  - `training/profile.json` (age, equipment, injuries, discipline)
  - `training/logs.json` (live clinical pain, 24h rule, A-F grade, RHR, ACWR triggers)
  - `training/plan.md` (Markdown synchronization)

Checks enforced:
  a) Referential integrity (protocolId -> protocolos.json; citation.sourceId -> fuentes.json)
  b) >=48h separation between highTendonLoad sessions (including Sun->Mon week wrap)
  c) Mandatory progressive warmup gate (>=100 moves) before intense finger/campus/power/dynamic work
  d) No pre-session static/PNF mobility before main climbing/strength blocks
  e) Intra-session mTOR/AMPK, fresh max-fingers/campus & technical order (no endurance/PE or >=25 min fatiguing climb before max strength/fingers/campus)
  f) Injury contraindications (active & recovering forbidden categories/protocols + required prehab)
  g) Age <16 / youth growth-plate gate (and protocol minAge checks)
  h) Anaerobic / PE peak phase cap (>3 consecutive peak lactic weeks without deload) & weekly load ramp guard (>+35% warn, >+65% hard error)
  i) Equipment availability (requiredEquipment subset of profile.equipment) & session durationMinutes sync
  j) Deload / tapering (>=30% taper load drop & progressive multi-week cut) / live logs.json clinical triggers (fingerPain == 3 warn, pain >=4 critical warn, 24h >=3/no baseline, grade D/F, RHR, ACWR)
  k) Markdown sync check (plan.md exists and is >= plan.json mtime)
  l) Consecutive climbing & hard-day spacing guard (HARD ERROR >=3 consecutive climbing days including Sun->Mon->Tue wrap; WARNING >=4 consecutive hard days RPE>=6 without rest/mobility_recovery)
  m) Four-pillar balance check in plans >=4 weeks (technique_drill, mobility_flexibility/antagonist_prehab, mental_drill)
  n) Real session duration budget check against profile.minutesPerSession (>+10 min warn, >+30 min weekday error)
  o) A2 pulley clinical safeguard (forbids full_crimp/arqueo cerrado [ERROR]; warns if H-taping/lumbricals missing [WARNING])
  p) Travel trip equipment coherence (forbids gym/fixed equipment during tripType=='travel' dates [ERROR])

Exit codes:
  0 -> 0 hard errors (warnings may be present and are clearly reported)
  1 -> >=1 hard errors (or unreadable/invalid input files)
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

# Ensure clean UTF-8 output on Windows consoles / PowerShell
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = Path(__file__).resolve().parent.parent
BIB_DIR = REPO_ROOT / "biblioteca"

PROTOCOLOS_PATH = BIB_DIR / "protocolos.json"
FUENTES_PATH = BIB_DIR / "fuentes.json"
LESIONES_PATH = BIB_DIR / "reglas_lesiones.json"

INTENSE_WARMUP_REQUIRED_CATEGORIES = {
    "finger_max",
    "finger_pe",
    "campus",
    "power_boulder",
}

NEURAL_FRESH_CATEGORIES = {
    "finger_max",
    "power_boulder",
    "campus",
    "technique_drill",
    "technique",
    "pull_max",
}

ENDURANCE_AMPK_CATEGORIES = {
    "endurance_aerobic",
    "aerobic_climbing",
    "power_endurance",
    "anaerobic_pe",
    "finger_aerobic",
    "aerobic_general",
    "muscular_endurance",
    "finger_pe",
}

MAIN_WORK_CATEGORIES = {
    "finger_max",
    "finger_pe",
    "finger_aerobic",
    "power_boulder",
    "campus",
    "endurance_aerobic",
    "aerobic_climbing",
    "power_endurance",
    "anaerobic_pe",
    "technique_drill",
    "technique",
    "pull_max",
    "general_strength",
}

LACTIC_PE_CATEGORIES = {"power_endurance", "anaerobic_pe", "finger_pe"}

HEAVY_ANAEROBIC_PE_PROTOCOLS = {"lead_route_intervals", "boulder_4x4_pe"}

FINGER_MAX_EQUIPMENT = {"hangboard", "weights_rings", "system_board"}

FINGER_MAX_SENSITIVE_INJURIES = {
    "pulley_a2_a4",
    "finger_synovitis",
    "elbow_tendinopathy",
    "wrist_strain",
    "youth_epiphysis_growth_plate",
}

STATIC_MOBILITY_CATEGORIES = {"mobility_flexibility", "mobility", "mobility_static", "stretching"}

MAX_FINGERS_POWER_CATEGORIES = {"finger_max", "campus"}

FATIGUING_CLIMBING_CATEGORIES = {
    "power_boulder",
    "bouldering",
    "endurance_aerobic",
    "aerobic_climbing",
    "power_endurance",
    "anaerobic_pe",
    "muscular_endurance",
    "technique_drill",
    "technique",
    "finger_pe",
    "finger_aerobic",
    "finger_max",
    "campus",
}

TRAVEL_FORBIDDEN_EQUIPMENT = {
    "hangboard",
    "campus_board",
    "system_board",
    "lead_wall",
    "boulder_gym",
}

FULL_CRIMP_TOKENS = (
    "full_crimp",
    "full crimp",
    "arqueo cerrado",
    "closed crimp",
)

NEGATION_TOKENS = (
    "prohib",
    "veto",
    "evitar",
    "avoid",
    "forbid",
    "nunca",
    "never",
    "cero ",
    "0 ",
    "sin arqueo",
    "sin full",
    "no arqueo",
    "no full",
    "no closed",
    "sin closed",
)

TIER_ORDER: dict[str, int] = {
    "novice": 0,
    "intermediate": 1,
    "advanced": 2,
    "elite": 3,
}

FINGER_LOAD_CATEGORIES = {"finger_max", "finger_pe", "finger_aerobic"}
PULL_LOAD_CATEGORIES = {"pull_max"}
WEIGHTED_STRENGTH_CATEGORIES = {"pull_max", "general_strength", "core"}
EXPLICIT_WEIGHTED_PROTOCOL_IDS = {
    "max_hang_7_10s",
    "short_hard_hangs_5s",
    "horst_max_weight_7_53",
    "long_max_hangs_20s",
    "hit_max_strength_wall",
    "weighted_pullups_max",
}

FRENCH_GRADE_RANK: dict[str, int] = {
    "4a": 1, "4b": 1, "4c": 1,
    "5a": 2, "5b": 2, "5c": 3, "5+": 3,
    "6a": 4, "6a+": 5, "6b": 6, "6b+": 7, "6c": 7, "6c+": 8,
    "7a": 8, "7a+": 9, "7b": 10, "7b+": 11, "7c": 12, "7c+": 13,
    "8a": 14, "8a+": 16, "8b": 17, "8b+": 18, "8c": 19, "8c+": 20,
    "9a": 21, "9a+": 22, "9b": 23, "9b+": 24, "9c": 25,
}

FONT_GRADE_RANK: dict[str, int] = {
    "4": 1, "4+": 1, "5": 2, "5+": 3,
    "6a": 4, "6a+": 5, "6b": 5, "6b+": 6, "6c": 7, "6c+": 8,
    "7a": 9, "7a+": 10, "7b": 11, "7b+": 12, "7c": 14, "7c+": 16,
    "8a": 17, "8a+": 18, "8b": 19, "8b+": 20, "8c": 21, "8c+": 22, "9a": 23,
}

VSCALE_GRADE_RANK: dict[str, int] = {
    "v0": 2, "v1": 3, "v2": 4, "v3": 5, "v4": 6, "v5": 8, "v6": 9,
    "v7": 10, "v8": 11, "v9": 13, "v10": 16, "v11": 17, "v12": 18,
    "v13": 19, "v14": 20, "v15": 21, "v16": 22, "v17": 23,
}

YDS_GRADE_RANK: dict[str, int] = {
    "5.7": 2, "5.8": 2, "5.9": 3, "5.10a": 4, "5.10b": 4, "5.10c": 5, "5.10d": 6,
    "5.11a": 6, "5.11b": 7, "5.11c": 7, "5.11d": 8, "5.12a": 9, "5.12b": 10,
    "5.12c": 11, "5.12d": 12, "5.13a": 13, "5.13b": 14, "5.13c": 16, "5.13d": 17,
    "5.14a": 18, "5.14b": 19, "5.14c": 20, "5.14d": 21, "5.15a": 22, "5.15b": 23,
}


@dataclass
class Finding:
    severity: str  # "ERROR" | "WARNING"
    code: str
    location: str
    message: str
    citation: str = ""


def norm(text: str | None) -> str:
    if not text:
        return ""
    nfkd = unicodedata.normalize("NFKD", str(text))
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).lower().strip()


def load_json_file(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def parse_date(raw: str | None) -> datetime | None:
    if not raw or not isinstance(raw, str):
        return None
    s = raw.strip()
    for fmt in ("%Y-%m-%d", "%Y-%m-%dT%H:%M:%S.%fZ", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S"):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return None


def get_grade_rank(raw_grade: Any, is_boulder: bool = False) -> int:
    if not raw_grade or not isinstance(raw_grade, str):
        return 0
    g = norm(raw_grade).split()[0]
    if is_boulder:
        return FONT_GRADE_RANK.get(g, VSCALE_GRADE_RANK.get(g, 0))
    return FRENCH_GRADE_RANK.get(g, YDS_GRADE_RANK.get(g, 0))


def infer_effective_climber_tier(profile: dict[str, Any], plan: dict[str, Any]) -> str | None:
    explicit = norm(profile.get("climberTier"))
    if explicit in TIER_ORDER:
        return explicit

    years_raw = profile.get("yearsClimbing")
    years = float(years_raw) if isinstance(years_raw, (int, float)) else None
    route_rank = get_grade_rank(profile.get("currentRouteGrade"), is_boulder=False)
    boulder_rank = get_grade_rank(profile.get("currentBoulderGrade"), is_boulder=True)
    peak_rank = max(route_rank, boulder_rank)

    if years is None and peak_rank == 0:
        plan_tier = norm(plan.get("climberTier"))
        return plan_tier if plan_tier in TIER_ORDER else None

    if years is not None and years < 1.0:
        return "novice"
    if peak_rank >= 16 or (years is not None and years >= 8.0 and peak_rank >= 14):
        return "elite"
    if peak_rank >= 10 or (years is not None and years >= 4.0 and peak_rank >= 8):
        return "advanced"
    if (years is not None and years >= 1.5) or peak_rank >= 6:
        return "intermediate"
    return "novice"


def get_load_ceiling_kg(category: str, body_weight_kg: float | None) -> tuple[float | None, str]:
    """Matches dashboard/server/progression.ts physiological ceilings (criterio operativo de seguridad)."""
    bw = float(body_weight_kg) if isinstance(body_weight_kg, (int, float)) and body_weight_kg > 0 else 70.0
    bw = max(40.0, min(120.0, bw))
    if category in FINGER_LOAD_CATEGORIES:
        return min(50.0, round(bw * 0.60, 1)), f"+60% PC ({round(bw * 0.60, 1):g} kg) / tope 50 kg"
    if category in PULL_LOAD_CATEGORIES:
        return min(60.0, round(bw * 0.75, 1)), f"+75% PC ({round(bw * 0.75, 1):g} kg) / tope 60 kg"
    if category in WEIGHTED_STRENGTH_CATEGORIES:
        return min(80.0, round(bw * 1.00, 1)), f"+100% PC ({round(bw * 1.00, 1):g} kg) / tope 80 kg"
    return None, ""


_KG_RANGE_RE = re.compile(
    r"(?<![/\w])([+-]?\d+(?:[.,]\d+)?)\s*(?:-|–|a)\s*([+-]?\d+(?:[.,]\d+)?)\s*kg\b",
    re.IGNORECASE,
)
_KG_SINGLE_RE = re.compile(r"(?<![/\w])([+-]?\d+(?:[.,]\d+)?)\s*kg\b", re.IGNORECASE)
_BW_PREFIX_RE = re.compile(r"(?:peso\s+corporal|body\s*weight|\bbw\b|\bpc\b)\s*[:=~]?\s*$", re.IGNORECASE)


def extract_kg_from_text(text: str | None) -> float | None:
    if not text or not isinstance(text, str):
        return None
    candidates: list[float] = []

    for m in _KG_RANGE_RE.finditer(text):
        prefix = text[max(0, m.start() - 24) : m.start()]
        if _BW_PREFIX_RE.search(prefix):
            continue
        raw_a, raw_b = m.group(1).replace(",", "."), m.group(2).replace(",", ".")
        try:
            a = float(raw_a)
            b = float(raw_b)
            # If the range started with '-' (e.g. "-10-5 kg" or "-10 a -5 kg"), keep sign on b if unsigned
            if raw_a.startswith("-") and not raw_b.startswith(("+", "-")):
                b = -abs(b)
            candidates.append(max(a, b))
        except ValueError:
            continue

    if candidates:
        return max(candidates)

    for m in _KG_SINGLE_RE.finditer(text):
        prefix = text[max(0, m.start() - 24) : m.start()]
        if _BW_PREFIX_RE.search(prefix):
            continue
        try:
            candidates.append(float(m.group(1).replace(",", ".")))
        except ValueError:
            continue

    return max(candidates) if candidates else None


def resolve_block_load_kg(blk: dict[str, Any]) -> tuple[float | None, bool]:
    """
    Returns (load_kg, extracted_from_legacy_text).
    Prefers explicit numeric field (`addedWeightKg`, `targetLoadKg`, `externalLoadKg`).
    Falls back to parsing text (`intensityPrescription`, `reps`, `name`) for legacy plans.
    """
    for field in ("addedWeightKg", "targetLoadKg", "externalLoadKg"):
        val = blk.get(field)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return float(val), False

    for field in ("intensityPrescription", "reps", "name"):
        parsed = extract_kg_from_text(blk.get(field))
        if parsed is not None:
            return parsed, True

    return None, False


def is_dynamic_block(block: dict[str, Any], proto: dict[str, Any] | None) -> bool:
    text = norm(
        " ".join(
            [
                str(block.get("protocolId", "")),
                str(block.get("name", "")),
                str((proto or {}).get("name", "")),
            ]
        )
    )
    return any(tok in text for tok in ("dyno", "dinamic", "lunge", "ballistic", "balistic", "campus", "rfd", "pap"))


def is_static_or_pnf_mobility_block(block: dict[str, Any], proto: dict[str, Any] | None) -> bool:
    cat = norm(block.get("category") or (proto or {}).get("category"))
    if cat == "warmup":
        return False
    placement = norm(block.get("sessionPlacement") or (proto or {}).get("sessionPlacement"))
    if cat in STATIC_MOBILITY_CATEGORIES:
        # Warmup-placement dynamic mobility would have category warmup or placement warmup
        if placement == "warmup":
            return False
        return True
    text = norm(f"{block.get('protocolId', '')} {block.get('name', '')}")
    if any(tok in text for tok in ("pnf", "static_stretch", "estiramiento", "flexibility")):
        return True
    return False


def is_pnf_block(block: dict[str, Any], proto: dict[str, Any] | None) -> bool:
    text = norm(f"{block.get('protocolId', '')} {block.get('name', '')} {(proto or {}).get('name', '')}")
    return "pnf" in text or "crac" in text


def text_prescribes_full_crimp(raw: str | None) -> bool:
    ntext = norm(raw)
    if not ntext:
        return False
    if not any(tok in ntext for tok in FULL_CRIMP_TOKENS):
        return False
    if any(neg in ntext for neg in NEGATION_TOKENS):
        return False
    return True


def block_prescribes_full_crimp(block: dict[str, Any]) -> bool:
    pid = norm(block.get("protocolId"))
    if "full_crimp" in pid or "arqueo_cerrado" in pid:
        return True
    for g in block.get("gripTypes") or []:
        if text_prescribes_full_crimp(str(g)):
            return True
    for field in ("name", "intensityPrescription"):
        if text_prescribes_full_crimp(block.get(field)):
            return True
    for cue in block.get("coachingCues") or []:
        if text_prescribes_full_crimp(str(cue)):
            return True
    return False


def plan_mentions_htaping_or_lumbricals(plan: dict[str, Any]) -> bool:
    chunks: list[str] = []
    chunks.append(str(plan.get("periodizationRationale") or ""))
    chunks.extend(str(x) for x in (plan.get("safetyConstraintsApplied") or []))
    for meso in plan.get("mesocycles") or []:
        if isinstance(meso, dict):
            chunks.append(str(meso.get("name") or ""))
            chunks.append(str(meso.get("primaryFocus") or ""))
            chunks.append(str(meso.get("description") or ""))
    for micro in plan.get("microcycles") or []:
        if not isinstance(micro, dict):
            continue
        for sess in micro.get("sessions") or []:
            if not isinstance(sess, dict):
                continue
            chunks.append(str(sess.get("title") or ""))
            chunks.append(str(sess.get("focus") or ""))
            chunks.extend(str(x) for x in (sess.get("warmupCues") or []))
            for blk in sess.get("blocks") or []:
                if not isinstance(blk, dict):
                    continue
                chunks.append(str(blk.get("protocolId") or ""))
                chunks.append(str(blk.get("name") or ""))
                chunks.append(str(blk.get("intensityPrescription") or ""))
                chunks.append(str(blk.get("stopCriterion") or ""))
                chunks.extend(str(x) for x in (blk.get("coachingCues") or []))
    combined = norm(" ".join(chunks))
    return any(tok in combined for tok in ("h-taping", "h taping", "htaping", "lumbrical"))


def warmup_mentions_progressive_or_100(session: dict[str, Any], warmup_block: dict[str, Any], proto: dict[str, Any] | None) -> bool:
    texts: list[str] = []
    texts.extend(str(x) for x in (session.get("warmupCues") or []))
    texts.extend(str(x) for x in (warmup_block.get("coachingCues") or []))
    texts.append(str(warmup_block.get("name") or ""))
    texts.append(str(warmup_block.get("intensityPrescription") or ""))
    if proto:
        texts.append(str(proto.get("name") or ""))
        texts.append(str(proto.get("progressionRule") or ""))
        texts.append(str(proto.get("stopCriterion") or ""))
        texts.extend(str(x) for x in (proto.get("coachingCues") or []))
    combined = norm(" ".join(texts))
    if "100" in combined or "progresiv" in combined or "progressive" in combined or "rampa" in combined or "circuito" in combined:
        return True
    return False


def compute_week_target_load(micro: dict[str, Any]) -> float:
    raw = micro.get("targetLoad")
    if isinstance(raw, (int, float)) and raw > 0:
        return float(raw)
    total = 0.0
    for sess in micro.get("sessions") or []:
        if isinstance(sess, dict):
            dur = sess.get("durationMinutes") or 0
            rpe = sess.get("targetRpe") or 0
            if isinstance(dur, (int, float)) and isinstance(rpe, (int, float)):
                total += float(dur) * float(rpe)
    return total


def validate_plan(
    plan_path: Path,
    profile_path: Path | None,
    logs_path: Path | None,
    as_of: datetime | None = None,
) -> tuple[list[Finding], dict[str, Any]]:
    findings: list[Finding] = []
    stats: dict[str, Any] = {
        "planPath": str(plan_path),
        "profilePath": str(profile_path) if profile_path else None,
        "logsPath": str(logs_path) if logs_path else None,
        "totalWeeks": 0,
        "totalSessions": 0,
        "totalBlocks": 0,
    }

    def add_err(code: str, loc: str, msg: str, cite: str = "") -> None:
        findings.append(Finding("ERROR", code, loc, msg, cite))

    def add_warn(code: str, loc: str, msg: str, cite: str = "") -> None:
        findings.append(Finding("WARNING", code, loc, msg, cite))

    # Load KB reference files
    try:
        protocolos_list = load_json_file(PROTOCOLOS_PATH)
        protocolos_map: dict[str, dict[str, Any]] = {p["id"]: p for p in protocolos_list}
        fuentes_list = load_json_file(FUENTES_PATH)
        fuentes_ids: set[str] = {f["id"] for f in fuentes_list}
        lesiones_map: dict[str, dict[str, Any]] = load_json_file(LESIONES_PATH)
    except Exception as exc:
        add_err("KB_LOAD_ERROR", "biblioteca/", f"Failed loading reference KB files: {exc}")
        return findings, stats

    # Load plan.json
    if not plan_path.exists():
        add_err("PLAN_MISSING", str(plan_path), f"Plan file not found: {plan_path}")
        return findings, stats
    try:
        plan = load_json_file(plan_path)
    except Exception as exc:
        add_err("PLAN_INVALID_JSON", str(plan_path), f"Invalid JSON in plan file: {exc}")
        return findings, stats

    # Load profile.json (optional if missing, warn)
    profile: dict[str, Any] = {}
    if profile_path and profile_path.exists():
        try:
            profile = load_json_file(profile_path)
        except Exception as exc:
            add_err("PROFILE_INVALID_JSON", str(profile_path), f"Invalid JSON in profile file: {exc}")
            return findings, stats
    elif profile_path:
        add_warn("PROFILE_MISSING", str(profile_path), f"Profile file not found ({profile_path}); age/injury/equipment checks skipped.")

    # Load logs.json (optional)
    logs: list[dict[str, Any]] = []
    if logs_path and logs_path.exists():
        try:
            raw_logs = load_json_file(logs_path)
            if isinstance(raw_logs, list):
                logs = raw_logs
            else:
                add_warn("LOGS_INVALID_SHAPE", str(logs_path), "logs.json root should be a JSON array [].")
        except Exception as exc:
            add_warn("LOGS_INVALID_JSON", str(logs_path), f"Could not parse logs file: {exc}")

    # ------------------------------------------------------------------
    # (a) Referential integrity: plan-level & mesocycle citations
    # ------------------------------------------------------------------
    def check_citations(citations: Any, loc: str, require_non_empty: bool = False) -> None:
        if not isinstance(citations, list) or len(citations) == 0:
            if require_non_empty:
                add_warn("REF_NO_CITATIONS", loc, "Missing citations[] traceability reference.")
            return
        for idx, c in enumerate(citations):
            if not isinstance(c, dict):
                add_err("REF_INVALID_CITATION", f"{loc}.citations[{idx}]", "Citation entry must be an object.")
                continue
            sid = c.get("sourceId")
            if not sid or sid not in fuentes_ids:
                add_err(
                    "REF_MISSING_SOURCE",
                    f"{loc}.citations[{idx}]",
                    f"citation.sourceId '{sid}' does not exist in biblioteca/fuentes.json.",
                    "unified_schema.md §8.1",
                )

    check_citations(plan.get("modelCitations"), "plan.modelCitations", require_non_empty=True)

    meso_by_id: dict[str, dict[str, Any]] = {}
    for m_idx, meso in enumerate(plan.get("mesocycles") or []):
        mid = meso.get("id", f"meso_{m_idx}")
        meso_by_id[mid] = meso
        check_citations(meso.get("citations"), f"mesocycle[{mid}]", require_non_empty=True)

    for a_idx, adapt in enumerate(plan.get("adaptationHistory") or []):
        check_citations(adapt.get("citations"), f"adaptationHistory[{a_idx}]", require_non_empty=False)

    # Profile context flags
    age_cat = norm(profile.get("ageCategory"))
    age_years = profile.get("ageYears")
    is_youth_u16 = age_cat in ("youth_under_16", "youth_u16") or (
        isinstance(age_years, (int, float)) and age_years < 16
    )
    is_masters_50 = age_cat in ("masters_50_plus", "master_50_plus") or (
        isinstance(age_years, (int, float)) and age_years >= 50
    )

    profile_bw_raw = profile.get("bodyWeightKg")
    profile_bw_kg = float(profile_bw_raw) if isinstance(profile_bw_raw, (int, float)) and profile_bw_raw > 0 else None
    profile_years_raw = profile.get("yearsClimbing")
    profile_years = (
        float(profile_years_raw)
        if isinstance(profile_years_raw, (int, float)) and not isinstance(profile_years_raw, bool)
        else None
    )
    effective_climber_tier = infer_effective_climber_tier(profile, plan)

    profile_equipment_raw = profile.get("equipment")
    has_equipment_list = isinstance(profile_equipment_raw, list) and len(profile_equipment_raw) > 0
    profile_equipment: set[str] = set(profile_equipment_raw or [])

    profile_injuries = profile.get("injuries") or []
    planned_sessions_meta: list[dict[str, Any]] = []

    # Check 3 setup: active/recovering pulley injury detection
    pulley_injury_statuses: list[str] = []
    for inj in profile_injuries:
        if not isinstance(inj, dict):
            continue
        it_norm = norm(inj.get("type"))
        st_norm = norm(inj.get("status"))
        if st_norm in ("active", "recovering") and ("pulley" in it_norm or "polea" in it_norm):
            pulley_injury_statuses.append(f"{inj.get('type')}:{st_norm}")
    has_pulley_guard = bool(pulley_injury_statuses)

    # Check 4 setup: travel trips with dates
    raw_trips: list[Any] = []
    outdoor_cal = profile.get("outdoorCalendar")
    if isinstance(outdoor_cal, dict) and isinstance(outdoor_cal.get("upcomingTrips"), list):
        raw_trips.extend(outdoor_cal.get("upcomingTrips") or [])
    if isinstance(profile.get("upcomingTrips"), list):
        raw_trips.extend(profile.get("upcomingTrips") or [])

    travel_trips: list[tuple[Any, Any, str]] = []
    for trip in raw_trips:
        if not isinstance(trip, dict):
            continue
        if norm(trip.get("tripType")) != "travel":
            continue
        t_start_dt = parse_date(trip.get("startDate") or trip.get("start"))
        t_end_dt = parse_date(trip.get("endDate") or trip.get("end")) or t_start_dt
        if t_start_dt is not None and t_end_dt is not None:
            s_date = t_start_dt.date()
            e_date = t_end_dt.date()
            if e_date < s_date:
                s_date, e_date = e_date, s_date
            label = str(trip.get("label") or trip.get("name") or "travel")
            travel_trips.append((s_date, e_date, label))

    plan_start_dt = parse_date(plan.get("startDate"))
    plan_week1_monday = (
        plan_start_dt.date() - timedelta(days=plan_start_dt.isoweekday() - 1)
        if plan_start_dt is not None
        else None
    )

    # Check 1 setup: 4-pillar coverage tracking
    has_pillar_technique = False
    has_pillar_mobility = False
    has_pillar_mental = False

    # Check 2 setup: session duration budget
    profile_minutes_budget = profile.get("minutesPerSession")

    # Collect plan-wide structures for cross-session and cross-week checks
    microcycles = sorted(plan.get("microcycles") or [], key=lambda w: int(w.get("weekNumber", 0)))
    stats["totalWeeks"] = len(microcycles)

    high_tendon_schedule: list[tuple[int, int, int, str, str]] = []  # (abs_day, week, dow, session_id, title)
    climbing_schedule: list[tuple[int, int, int, str]] = []  # (abs_day, week, dow, session_id) for sessionType == 'climbing'
    hard_days_schedule: list[tuple[int, int, int, str, float]] = []  # (abs_day, week, dow, session_id, target_rpe)
    finger_max_days: list[int] = []  # abs_day of sessions containing finger_max stimulus
    heavy_pe_schedule: list[tuple[int, int, int, str, list[str]]] = []  # (abs_day, week, dow, session_id, pe_pids)
    all_scheduled_protocol_ids: set[str] = set()

    consecutive_pe_weeks = 0
    max_consecutive_pe_weeks = 0
    pe_streak_weeks: list[int] = []

    consecutive_non_deload_weeks = 0
    prev_non_deload_load: float | None = None
    prev_non_deload_wk: int | None = None
    prev_non_deload_phase: str = ""
    prev_week_load: float | None = None
    prev_week_wk: int | None = None
    prev_week_is_deload: bool = False
    prev_week_phase: str = ""
    week_load_records: list[dict[str, Any]] = []

    for micro in microcycles:
        wk = int(micro.get("weekNumber", 0))
        meso_id = micro.get("mesocycleId", "")
        meso = meso_by_id.get(meso_id, {})
        phase_type = norm(meso.get("phaseType"))
        is_deload = bool(micro.get("isDeload", False))
        vol_mult = micro.get("volumeMultiplier")
        week_load = compute_week_target_load(micro)
        week_load_records.append(
            {
                "weekNumber": wk,
                "mesoId": meso_id,
                "phaseType": phase_type,
                "isDeload": is_deload,
                "load": week_load,
                "volumeMultiplier": vol_mult,
            }
        )

        # (h-ramp) Weekly load ramp guard (non-deload targetLoad vs previous non-deload week)
        if not is_deload and phase_type != "peak_taper" and week_load > 0:
            exempt_rehab = prev_non_deload_phase == "rehab_foundation" and phase_type != "rehab_foundation"
            if not exempt_rehab and prev_non_deload_load is not None and prev_non_deload_load > 0:
                jump_ratio = (week_load - prev_non_deload_load) / prev_non_deload_load
                if jump_ratio > 0.65:
                    add_err(
                        "WEEKLY_LOAD_SPIKE",
                        f"W{wk} ({meso_id})",
                        f"Non-deload weekly targetLoad jumped +{jump_ratio * 100:.1f}% vs previous non-deload week W{prev_non_deload_wk} ({prev_non_deload_load:g} -> {week_load:g}; hard limit <=+65%).",
                        "book_01 pp. 517-519; Gabbett 2016",
                    )
                elif jump_ratio > 0.35:
                    add_warn(
                        "WEEKLY_LOAD_RAMP_HIGH",
                        f"W{wk} ({meso_id})",
                        f"Non-deload weekly targetLoad jumped +{jump_ratio * 100:.1f}% vs previous non-deload week W{prev_non_deload_wk} ({prev_non_deload_load:g} -> {week_load:g}; recommended ramp <=+35%).",
                        "book_01 pp. 517-519; Gabbett 2016",
                    )

            exempt_rehab_deload = prev_week_phase == "rehab_foundation" and phase_type != "rehab_foundation"
            if (
                not exempt_rehab_deload
                and prev_week_is_deload
                and prev_week_load is not None
                and prev_week_load > 0
            ):
                rebound_ratio = (week_load - prev_week_load) / prev_week_load
                if rebound_ratio > 1.00:
                    add_warn(
                        "WEEKLY_LOAD_REBOUND_HIGH",
                        f"W{wk} ({meso_id})",
                        f"Post-deload weekly targetLoad jumped +{rebound_ratio * 100:.1f}% vs deload week W{prev_week_wk} ({prev_week_load:g} -> {week_load:g}); smooth deload depth or ramp-in to avoid acute tendon/CNS shock.",
                        "book_01 pp. 517-519; Gabbett 2016",
                    )

            prev_non_deload_load = week_load
            prev_non_deload_wk = wk
            prev_non_deload_phase = phase_type

        prev_week_load = week_load
        prev_week_wk = wk
        prev_week_is_deload = is_deload
        prev_week_phase = phase_type

        # (j) Tapering volume cut sanity check
        if phase_type == "peak_taper" and isinstance(vol_mult, (int, float)) and vol_mult > 0.70:
            add_warn(
                "TAPER_VOLUME_HIGH",
                f"W{wk} ({meso_id})",
                f"Tapering week has volumeMultiplier={vol_mult} (>0.70); recommended volume cut is 41-60% (volumeMultiplier <=0.65).",
                "book_04 pp. 237-239",
            )

        # Deload rhythm tracking
        if is_deload or phase_type == "peak_taper":
            consecutive_non_deload_weeks = 0
        else:
            consecutive_non_deload_weeks += 1
            if consecutive_non_deload_weeks > 4:
                add_warn(
                    "DELOAD_RHYTHM_LONG",
                    f"W{wk}",
                    f"{consecutive_non_deload_weeks} consecutive non-deload weeks; consider 2:1 or 3:1 deload rhythm.",
                    "book_01 pp. 596, 613; book_07 p. 294",
                )

        sessions = sorted(micro.get("sessions") or [], key=lambda s: int(s.get("dayOfWeek", 0)))
        stats["totalSessions"] += len(sessions)

        lactic_sessions_in_week = 0
        heavy_pe_sessions_in_week: list[tuple[int, str, list[str]]] = []

        for sess in sessions:
            dow = int(sess.get("dayOfWeek", 0))
            sid = sess.get("id", f"w{wk}_d{dow}")
            stitle = sess.get("title", sid)
            stype = norm(sess.get("sessionType"))
            loc = f"W{wk} D{dow} ({sid})"

            if dow < 1 or dow > 7:
                add_err("SESSION_INVALID_DOW", loc, f"dayOfWeek={dow} out of valid range 1..7.")

            blocks = sess.get("blocks") or []
            stats["totalBlocks"] += len(blocks)

            # Duration sync & real budget check
            declared_dur = sess.get("durationMinutes")
            blocks_with_dur = [
                b.get("durationMinutes")
                for b in blocks
                if isinstance(b.get("durationMinutes"), (int, float))
            ]
            blocks_dur_sum = sum(float(d) for d in blocks_with_dur) if blocks_with_dur else 0.0

            if blocks_with_dur and isinstance(declared_dur, (int, float)):
                diff_min = abs(float(declared_dur) - blocks_dur_sum)
                if diff_min > 10:
                    add_warn(
                        "SESSION_DURATION_MISMATCH",
                        loc,
                        f"session.durationMinutes={float(declared_dur):g} differs from sum(blocks.durationMinutes)={blocks_dur_sum:g} by {diff_min:g} min (>10 min tolerance).",
                        "unified_schema.md §7",
                    )

            # Check 2: Real duration budget vs profile.minutesPerSession
            if blocks_with_dur and isinstance(profile_minutes_budget, (int, float)) and profile_minutes_budget > 0:
                over_min = blocks_dur_sum - float(profile_minutes_budget)
                if over_min > 30 and 1 <= dow <= 5:
                    add_err(
                        "SESSION_OVER_BUDGET",
                        loc,
                        f"sum(blocks.durationMinutes)={blocks_dur_sum:g} min exceeds weekday profile.minutesPerSession={float(profile_minutes_budget):g} min by +{over_min:g} min (>30 min hard limit).",
                        "unified_schema.md §7; book_05 pp. 452-454",
                    )
                elif over_min > 10:
                    add_warn(
                        "SESSION_OVER_BUDGET",
                        loc,
                        f"sum(blocks.durationMinutes)={blocks_dur_sum:g} min exceeds profile.minutesPerSession={float(profile_minutes_budget):g} min by +{over_min:g} min (>10 min tolerance).",
                        "unified_schema.md §7",
                    )

            # Check 4: Resolve session date and check if inside a travel trip
            sess_date = None
            explicit_sess_dt = parse_date(sess.get("date") or sess.get("scheduledDate"))
            if explicit_sess_dt is not None:
                sess_date = explicit_sess_dt.date()
            else:
                micro_start_dt = parse_date(micro.get("startDate"))
                if micro_start_dt is not None and 1 <= dow <= 7:
                    micro_monday = micro_start_dt.date() - timedelta(days=micro_start_dt.isoweekday() - 1)
                    sess_date = micro_monday + timedelta(days=dow - 1)
                elif plan_week1_monday is not None and wk >= 1 and 1 <= dow <= 7:
                    sess_date = plan_week1_monday + timedelta(days=(wk - 1) * 7 + (dow - 1))

            active_travel_trip: tuple[Any, Any, str] | None = None
            if sess_date is not None and travel_trips:
                for t_start, t_end, t_label in travel_trips:
                    if t_start <= sess_date <= t_end:
                        active_travel_trip = (t_start, t_end, t_label)
                        break

            block_metas: list[tuple[int, dict[str, Any], dict[str, Any] | None, str]] = []
            session_has_htl_block = False
            session_needs_warmup = False
            session_has_lactic = False
            session_has_finger_max = False
            session_heavy_pe_pids: list[str] = []
            session_finger_blocks: list[dict[str, Any]] = []
            session_has_climbing_work = stype in ("climbing", "hybrid")

            for b_idx, blk in enumerate(blocks):
                pid = blk.get("protocolId", "")
                proto = protocolos_map.get(pid)
                b_loc = f"{loc} block[{b_idx}:{pid}]"

                # (a) Protocol ID & citations
                if not pid or proto is None:
                    add_err(
                        "REF_MISSING_PROTOCOL",
                        b_loc,
                        f"block.protocolId '{pid}' does not exist in biblioteca/protocolos.json.",
                        "unified_schema.md §8.4",
                    )
                else:
                    all_scheduled_protocol_ids.add(pid)

                check_citations(blk.get("citations"), b_loc, require_non_empty=True)

                eff_cat = norm(blk.get("category") or (proto or {}).get("category"))
                eff_domain = norm(blk.get("domain") or (proto or {}).get("domain"))
                block_metas.append((b_idx, blk, proto, eff_cat))

                # Check 1: 4-pillar coverage tracking
                if eff_cat in ("technique_drill", "technique"):
                    has_pillar_technique = True
                if eff_cat in ("mobility_flexibility", "antagonist_prehab", "mobility"):
                    has_pillar_mobility = True
                if eff_cat in ("mental_drill", "mental"):
                    has_pillar_mental = True

                # Check 3: A2 Pulley full_crimp / arqueo cerrado guard
                if has_pulley_guard and block_prescribes_full_crimp(blk):
                    add_err(
                        "A2_PULLEY_FULL_CRIMP_FORBIDDEN",
                        b_loc,
                        f"Block '{pid}' prescribes full_crimp / arqueo cerrado while climber has active/recovering pulley injury ({', '.join(pulley_injury_statuses)}). Full crimp multiplies A2/A4 pulley stress up to 4x.",
                        "schweizer_2008; ehiogu_2023; book_02 p. 350; book_05 pp. 563-567",
                    )

                # Check 4: Travel trip equipment coherence
                if active_travel_trip is not None:
                    req_eq_travel: list[str] = []
                    if proto and isinstance(proto.get("requiredEquipment"), list):
                        req_eq_travel.extend(str(e) for e in proto.get("requiredEquipment") or [])
                    if isinstance(blk.get("requiredEquipment"), list):
                        req_eq_travel.extend(str(e) for e in blk.get("requiredEquipment") or [])
                    disallowed_travel = sorted({e for e in req_eq_travel if e in TRAVEL_FORBIDDEN_EQUIPMENT})
                    if disallowed_travel:
                        t_start, t_end, t_label = active_travel_trip
                        add_err(
                            "TRAVEL_EQUIPMENT_MISMATCH",
                            b_loc,
                            f"Session on {sess_date.isoformat()} falls inside travel trip '{t_label}' ({t_start.isoformat()}..{t_end.isoformat()}), but block '{pid}' requires unavailable gym/fixed equipment {disallowed_travel}.",
                            "unified_schema.md §7; book_05 pp. 470-476",
                        )

                if eff_domain == "climbing" or eff_cat in (
                    "finger_max",
                    "finger_pe",
                    "finger_aerobic",
                    "power_boulder",
                    "campus",
                    "endurance_aerobic",
                    "power_endurance",
                    "technique_drill",
                ):
                    session_has_climbing_work = True

                if proto and proto.get("highTendonLoad"):
                    session_has_htl_block = True

                if eff_cat in INTENSE_WARMUP_REQUIRED_CATEGORIES or is_dynamic_block(blk, proto) or (
                    proto and proto.get("highTendonLoad")
                ):
                    session_needs_warmup = True

                if eff_cat in LACTIC_PE_CATEGORIES:
                    session_has_lactic = True

                if eff_cat == "finger_max":
                    session_has_finger_max = True

                if pid in HEAVY_ANAEROBIC_PE_PROTOCOLS and pid not in session_heavy_pe_pids:
                    session_heavy_pe_pids.append(pid)

                # Sports-science guard: physiological minimum block duration
                blk_dur_raw = blk.get("durationMinutes")
                if isinstance(blk_dur_raw, (int, float)):
                    blk_dur_val = float(blk_dur_raw)
                    if pid == "arc_aerobic_cap" and blk_dur_val < 20:
                        add_warn(
                            "BLOCK_BELOW_PHYS_MINIMUM",
                            b_loc,
                            f"Block 'arc_aerobic_cap' durationMinutes={blk_dur_val:g} is below physiological minimum (>=20 min continuous ARC required for capillarization).",
                            "book_08 p. 245",
                        )
                    elif pid in ("max_hang_7_10s", "min_edge_hang") and blk_dur_val < 18:
                        add_warn(
                            "BLOCK_BELOW_PHYS_MINIMUM",
                            b_loc,
                            f"Block '{pid}' durationMinutes={blk_dur_val:g} is below physiological minimum (>=18 min required for maximal hangs with full 2-3 min inter-set rests).",
                            "book_04 pp. 124-126; book_02 p. 105",
                        )

                # (f) Injury contraindications per block
                for inj in profile_injuries:
                    inj_type = inj.get("type", "")
                    inj_status = norm(inj.get("status"))
                    rule = lesiones_map.get(inj_type)
                    if not rule:
                        continue
                    if inj_status in ("active", "recovering"):
                        forb_cats = {norm(c) for c in (rule.get("forbiddenCategories") or {}).get(inj_status, [])}
                        forb_pids = set((rule.get("forbiddenProtocolIds") or {}).get(inj_status, []))
                        contra_injs = set((proto or {}).get("contraindicatedInjuries") or [])
                        if eff_cat in forb_cats or pid in forb_pids or (inj_status == "active" and inj_type in contra_injs):
                            add_err(
                                "INJURY_CONTRAINDICATION",
                                b_loc,
                                f"Protocol '{pid}' (category={eff_cat}) is FORBIDDEN for {inj_status} injury '{inj_type}' ({rule.get('label')}).",
                                f"reglas_lesiones.json#{inj_type}",
                            )

                # (g) Youth <16 / Age restrictions gate
                age_res = (proto or {}).get("ageRestrictions") or {}
                min_age = age_res.get("minAge")
                youth_forbidden = bool(age_res.get("youthForbidden", False))

                if is_youth_u16:
                    if eff_cat == "campus" or youth_forbidden or (isinstance(min_age, (int, float)) and min_age >= 16):
                        add_err(
                            "YOUTH_U16_FORBIDDEN",
                            b_loc,
                            f"Protocol '{pid}' (category={eff_cat}, minAge={min_age}, youthForbidden={youth_forbidden}) is STRICTLY FORBIDDEN for youth <16 (open epiphyseal growth plates).",
                            "book_01 pp. 219-220, 568; book_03 p. 241; book_04 p. 126; book_05 pp. 491, 574-575",
                        )
                elif isinstance(age_years, (int, float)) and isinstance(min_age, (int, float)) and age_years < min_age:
                    add_err(
                        "AGE_MIN_VIOLATION",
                        b_loc,
                        f"Protocol '{pid}' requires minAge={min_age}, but profile.ageYears={age_years}.",
                        "book_05 p. 491",
                    )

                if is_masters_50 and (eff_cat == "campus" or pid in ("one_arm_hang_prog", "rfd_one_arm_levernier", "complex_training_pap_reactive")):
                    add_warn(
                        "MASTERS_50_CAUTION",
                        b_loc,
                        f"Protocol '{pid}' is discouraged for masters >50 years due to high explosive/tendon risk.",
                        "book_05 pp. 479-481",
                    )

                # (i) Equipment availability
                if has_equipment_list and proto:
                    req_eq = proto.get("requiredEquipment") or []
                    missing_eq = [e for e in req_eq if e not in profile_equipment]
                    if missing_eq:
                        add_err(
                            "EQUIPMENT_MISSING",
                            b_loc,
                            f"Protocol '{pid}' requires equipment {missing_eq}, which is not in profile.equipment {sorted(profile_equipment)}.",
                        )

                # (q-a) External load ceiling check (matches progression.ts: fingers <= +60% BW / 50 kg; pull <= +75% BW / 60 kg)
                load_kg, extracted_from_text = resolve_block_load_kg(blk)
                ceiling_kg, ceiling_label = get_load_ceiling_kg(eff_cat, profile_bw_kg)
                if load_kg is not None and ceiling_kg is not None:
                    if extracted_from_text:
                        add_warn(
                            "LOAD_FIELD_MISSING_LEGACY",
                            b_loc,
                            f"Weighted block '{pid}' lacks numeric 'addedWeightKg' field; extracted {load_kg:+g} kg from text (legacy plan compatibility). Add numeric 'addedWeightKg' to weighted blocks.",
                            "unified_schema.md §7; book_04 p. 124",
                        )
                    if load_kg > ceiling_kg:
                        add_err(
                            "LOAD_CEILING_EXCEEDED",
                            b_loc,
                            f"Block '{pid}' ({eff_cat}) prescribes added load {load_kg:+g} kg, exceeding safe ceiling {ceiling_kg:g} kg ({ceiling_label}).",
                            "dashboard/server/progression.ts (criterio operativo de seguridad); book_04 pp. 31, 124-126; book_02 p. 131",
                        )

                # Track finger block load/edge for Rule (d) (pain 3/10 forbids finger load increase)
                if eff_cat in FINGER_LOAD_CATEGORIES:
                    blk_edge = blk.get("edgeSizeMm")
                    if blk_edge is None and proto:
                        blk_edge = proto.get("edgeSizeMm")
                    session_finger_blocks.append(
                        {
                            "protocolId": pid,
                            "category": eff_cat,
                            "loadKg": load_kg,
                            "edgeSizeMm": float(blk_edge) if isinstance(blk_edge, (int, float)) else None,
                            "location": b_loc,
                        }
                    )

                # (q-b) Protocol sets cap: ERROR when block.sets > proto.sets + 2
                if proto:
                    proto_sets_raw = proto.get("sets")
                    blk_sets_raw = blk.get("sets")
                    if (
                        isinstance(proto_sets_raw, (int, float))
                        and not isinstance(proto_sets_raw, bool)
                        and proto_sets_raw > 0
                        and isinstance(blk_sets_raw, (int, float))
                        and not isinstance(blk_sets_raw, bool)
                    ):
                        max_allowed_sets = float(proto_sets_raw) + 2.0
                        if float(blk_sets_raw) > max_allowed_sets:
                            add_err(
                                "PROTOCOL_SETS_EXCEEDED",
                                b_loc,
                                f"Block '{pid}' prescribes sets={float(blk_sets_raw):g}, exceeding protocol baseline ({float(proto_sets_raw):g}) by more than +2 sets (hard limit <= {max_allowed_sets:g}).",
                                f"biblioteca/protocolos.json#{pid}; book_04 pp. 124-125, 170-171; lopez_rivera_2012; stien_2023 (tolerancia +2 series: criterio operativo del validador)",
                            )

                # (q-c) Climber eligibility: minYearsClimbing and minTier from protocolos.json
                if proto:
                    proto_min_years_raw = proto.get("minYearsClimbing")
                    if (
                        profile_years is not None
                        and isinstance(proto_min_years_raw, (int, float))
                        and not isinstance(proto_min_years_raw, bool)
                        and float(proto_min_years_raw) > 0
                        and profile_years < float(proto_min_years_raw)
                    ):
                        add_err(
                            "PROTOCOL_MIN_YEARS_VIOLATION",
                            b_loc,
                            f"Protocol '{pid}' requires minYearsClimbing={float(proto_min_years_raw):g}, but climber has yearsClimbing={profile_years:g}.",
                            f"biblioteca/protocolos.json#{pid}; book_04 p. 126; book_05 pp. 380-383; book_01 pp. 515-516",
                        )

                    proto_min_tier = norm(proto.get("minTier"))
                    if (
                        effective_climber_tier in TIER_ORDER
                        and proto_min_tier in TIER_ORDER
                        and TIER_ORDER[effective_climber_tier] < TIER_ORDER[proto_min_tier]
                    ):
                        add_err(
                            "PROTOCOL_MIN_TIER_VIOLATION",
                            b_loc,
                            f"Protocol '{pid}' requires minTier='{proto_min_tier}', but climber effective tier is '{effective_climber_tier}' (yearsClimbing={profile_years}).",
                            f"biblioteca/protocolos.json#{pid}; book_04 p. 126; book_05 pp. 380-383; book_08 pp. 304-315",
                        )

            if session_has_lactic:
                lactic_sessions_in_week += 1

            if session_has_finger_max and 1 <= dow <= 7:
                finger_max_days.append((wk - 1) * 7 + dow)

            if session_heavy_pe_pids and 1 <= dow <= 7:
                abs_day_pe = (wk - 1) * 7 + dow
                heavy_pe_sessions_in_week.append((dow, sid, session_heavy_pe_pids))
                heavy_pe_schedule.append((abs_day_pe, wk, dow, sid, session_heavy_pe_pids))

            # (b) Track highTendonLoad sessions
            declared_htl = bool(sess.get("highTendonLoad", False))
            effective_htl = declared_htl or session_has_htl_block
            if session_has_htl_block and not declared_htl:
                add_warn(
                    "TENDON_FLAG_MISMATCH",
                    loc,
                    "Session contains a highTendonLoad protocol but session.highTendonLoad is false; set highTendonLoad=true.",
                    "unified_schema.md §7",
                )
            if effective_htl and 1 <= dow <= 7:
                abs_day = (wk - 1) * 7 + dow
                high_tendon_schedule.append((abs_day, wk, dow, sid, stitle))

            planned_sessions_meta.append(
                {
                    "weekNumber": wk,
                    "dayOfWeek": dow,
                    "sessionId": sid,
                    "loc": loc,
                    "sessDate": sess_date,
                    "effectiveHtl": effective_htl,
                    "fingerBlocks": session_finger_blocks,
                }
            )

            # (l) Track consecutive climbing days & consecutive hard days (RPE >= 6)
            if 1 <= dow <= 7:
                abs_day_sched = (wk - 1) * 7 + dow
                if stype == "climbing":
                    climbing_schedule.append((abs_day_sched, wk, dow, sid))
                raw_rpe = sess.get("targetRpe")
                if stype != "mobility_recovery" and isinstance(raw_rpe, (int, float)) and float(raw_rpe) >= 6.0:
                    hard_days_schedule.append((abs_day_sched, wk, dow, sid, float(raw_rpe)))

            # (c) Warmup mandatory gate
            if session_needs_warmup and blocks:
                first_idx, first_blk, first_proto, first_cat = block_metas[0]
                first_placement = norm(first_blk.get("sessionPlacement") or (first_proto or {}).get("sessionPlacement"))
                if first_cat != "warmup" and first_placement != "warmup":
                    add_err(
                        "WARMUP_MISSING",
                        loc,
                        f"Intense/high-tendon/dynamic session MUST start with a warmup block (found '{first_blk.get('protocolId')}' / {first_cat} first).",
                        "book_04 pp. 214-215; book_03 pp. 19, 25; book_01 p. 627",
                    )
                else:
                    if not warmup_mentions_progressive_or_100(sess, first_blk, first_proto):
                        add_warn(
                            "WARMUP_CUES_INCOMPLETE",
                            loc,
                            "Warmup block/warmupCues should explicitly specify progressive ramp or >=100 movements before intense gripping.",
                            "book_04 pp. 214-215; book_03 p. 19",
                        )

            # (d) No pre-session static/PNF mobility before main climbing/strength blocks
            first_main_idx: int | None = None
            for b_idx, blk, proto, eff_cat in block_metas:
                placement = norm(blk.get("sessionPlacement") or (proto or {}).get("sessionPlacement"))
                if eff_cat in MAIN_WORK_CATEGORIES or placement in ("early_fresh", "main_strength", "main_endurance"):
                    first_main_idx = b_idx
                    break

            for b_idx, blk, proto, eff_cat in block_metas:
                if is_static_or_pnf_mobility_block(blk, proto):
                    if first_main_idx is not None and b_idx < first_main_idx:
                        add_err(
                            "PRE_SESSION_STATIC_STRETCH",
                            f"{loc} block[{b_idx}:{blk.get('protocolId')}]",
                            f"Static/PNF mobility block '{blk.get('protocolId')}' appears BEFORE main climbing/strength block (index {first_main_idx}). Static stretching >8s pre-session reduces force by 17-30%.",
                            "book_04 pp. 34, 42, 54-55, 108; book_01 p. 321",
                        )
                    if is_pnf_block(blk, proto) and session_has_climbing_work:
                        add_warn(
                            "PNF_ON_CLIMBING_DAY",
                            f"{loc} block[{b_idx}:{blk.get('protocolId')}]",
                            "PNF stretching (CR/CRAC) is scheduled in a climbing session; reserve PNF for non-climbing days.",
                            "book_04 pp. 222-224",
                        )

            # (e) Intra-session mTOR/AMPK, fresh max-fingers/campus & technical order
            first_endurance_info: tuple[int, str, str] | None = None
            first_heavy_fatigue_info: tuple[int, str, str] | None = None
            first_fatiguing_climb_info: tuple[int, str, str, float] | None = None

            for b_idx, blk, proto, eff_cat in block_metas:
                pid = blk.get("protocolId", "")
                eff_domain = norm(blk.get("domain") or (proto or {}).get("domain"))
                placement = norm(blk.get("sessionPlacement") or (proto or {}).get("sessionPlacement"))
                blk_dur = blk.get("durationMinutes")
                blk_dur_f = float(blk_dur) if isinstance(blk_dur, (int, float)) else 0.0

                is_max_finger_or_power = (
                    eff_cat in MAX_FINGERS_POWER_CATEGORIES
                    or norm(pid).startswith("max_hang")
                )
                if is_max_finger_or_power and first_fatiguing_climb_info is not None:
                    fc_idx, fc_pid, fc_cat, fc_dur = first_fatiguing_climb_info
                    add_err(
                        "MAX_FINGERS_AFTER_FATIGUING_CLIMB",
                        f"{loc} block[{b_idx}:{pid}]",
                        f"Max finger/campus block '{pid}' ({eff_cat}, index {b_idx}) appears AFTER fatiguing non-warmup climbing block '{fc_pid}' ({fc_cat}, {fc_dur:g} min >= 25 min, index {fc_idx}). Perform maximal finger/campus recruitment fresh before sustained climbing.",
                        "book_04 pp. 139-145, 229-232; book_02 pp. 105, 130-131; book_01 p. 310",
                    )

                if eff_cat in ENDURANCE_AMPK_CATEGORIES and first_endurance_info is None:
                    first_endurance_info = (b_idx, pid, eff_cat)

                if eff_cat in NEURAL_FRESH_CATEGORIES and first_endurance_info is not None:
                    e_idx, e_pid, e_cat = first_endurance_info
                    add_err(
                        "MTOR_AMPK_ORDER",
                        f"{loc} block[{b_idx}:{pid}]",
                        f"Endurance/PE block '{e_pid}' ({e_cat}, index {e_idx}) is placed BEFORE neural/strength/technique block '{pid}' ({eff_cat}, index {b_idx}). Violates mTOR/AMPK and fresh-technique ordering.",
                        "book_04 pp. 229, 231-232; book_02 p. 228; book_03 p. 17; book_08 p. 322",
                    )

                is_long_tactical_climb = (
                    pid == "drill_redpoint_onsight_tactics"
                    or (eff_cat in ("technique_drill", "technique") and blk_dur_f >= 25)
                )
                if eff_cat in ("technique_drill", "technique") and first_heavy_fatigue_info is not None:
                    hf_idx, _, hf_cat = first_heavy_fatigue_info
                    if not (is_long_tactical_climb and hf_cat in ("finger_max", "campus")):
                        add_warn(
                            "TECHNIQUE_AFTER_FATIGUE",
                            f"{loc} block[{b_idx}:{pid}]",
                            f"Technique drill '{pid}' is placed after heavy physical block (index {hf_idx}); motor learning should occur fresh.",
                            "book_01 p. 168; book_03 pp. 17, 28-29; book_08 p. 84",
                        )

                if eff_cat in ("finger_max", "power_boulder", "campus", "pull_max", "general_strength", "power_endurance", "finger_pe"):
                    if first_heavy_fatigue_info is None:
                        first_heavy_fatigue_info = (b_idx, pid, eff_cat)

                is_non_warmup_climb = (
                    eff_cat != "warmup"
                    and placement != "warmup"
                    and (eff_domain == "climbing" or eff_cat in FATIGUING_CLIMBING_CATEGORIES)
                )
                if is_non_warmup_climb and blk_dur_f >= 25 and first_fatiguing_climb_info is None:
                    first_fatiguing_climb_info = (b_idx, pid, eff_cat, blk_dur_f)

            # Check protocol-level incompatibleWithCategories within same session (warning if safe order)
            reported_incompat: set[tuple[str, str]] = set()
            for i_idx, i_blk, i_proto, i_cat in block_metas:
                if not i_proto:
                    continue
                incompat = {norm(c) for c in (i_proto.get("incompatibleWithCategories") or [])}
                if not incompat:
                    continue
                i_place = norm(i_blk.get("sessionPlacement") or i_proto.get("sessionPlacement"))
                for j_idx, j_blk, j_proto, j_cat in block_metas:
                    if i_idx == j_idx:
                        continue
                    if j_cat in incompat:
                        # Skip cooldown stretching appearing AFTER warmup (pre-session stretch is checked by (d))
                        if j_cat == "warmup" and i_place in ("cooldown", "off_day") and i_idx > j_idx:
                            continue
                        # Skip fresh technique drill placed BEFORE endurance/PE (fatigued technique is checked by (e))
                        if i_cat in ("technique_drill", "technique") and j_cat in ENDURANCE_AMPK_CATEGORIES and i_idx < j_idx:
                            continue
                        pair = tuple(sorted((i_blk.get("protocolId", ""), j_blk.get("protocolId", ""))))
                        if pair not in reported_incompat:
                            reported_incompat.add(pair)
                            add_warn(
                                "INTRASESSION_INCOMPATIBLE_CATEGORIES",
                                loc,
                                f"Session combines '{i_blk.get('protocolId')}' ({i_cat}) with '{j_blk.get('protocolId')}' ({j_cat}); '{i_blk.get('protocolId')}' marks '{j_cat}' in incompatibleWithCategories (mTOR/AMPK or tendon-recovery interference).",
                                "book_04 pp. 231-232; book_01 p. 310; unified_schema.md §2",
                            )

            # AI-coach audit guards: elbow/pulley stack, junk ARC after heavy PE, and weekend rock 48h protection
            session_pids = [str(b.get("protocolId") or "") for _, b, _, _ in block_metas]
            if "min_edge_hang" in session_pids and "one_arm_lunging" in session_pids:
                add_warn(
                    "MED_PLUS_ONE_ARM_LUNGING",
                    loc,
                    "Session stacks 'one_arm_lunging' with 'min_edge_hang' (<=14mm MED), creating high medial elbow & pulley overload risk.",
                    "book_04 pp. 124-126; book_05 pp. 375, 581",
                )
            if "arc_aerobic_cap" in session_pids and session_heavy_pe_pids:
                arc_idx = session_pids.index("arc_aerobic_cap")
                first_pe_idx = min(session_pids.index(p) for p in session_heavy_pe_pids)
                if arc_idx > first_pe_idx:
                    add_warn(
                        "ARC_JUNK_AFTER_PE",
                        loc,
                        f"Session appends 'arc_aerobic_cap' after heavy lactic PE ({', '.join(session_heavy_pe_pids)}); separate aerobic capillarization from lactic PE.",
                        "book_04 pp. 231-232; book_08 p. 245",
                    )

            typical_wknd_rock = bool(((profile.get("outdoorCalendar") or {}).get("typicalWeekendOutdoor")) is True)
            if typical_wknd_rock and not is_deload and phase_type != "peak_taper":
                s_rpe = float(sess.get("targetRpe") or 0)
                if dow == 1 and (sess.get("highTendonLoad") or session_has_htl_block):
                    add_warn(
                        "WEEKEND_ROCK_MONDAY_HTL",
                        loc,
                        "Monday schedules highTendonLoad work only 24h after typical weekend outdoor rock; prefer Mon Gym/PNF -> Tue Hard -> Wed Rest -> Thu Light ARC.",
                        "book_05 pp. 454, 470, 476",
                    )
                if dow == 4 and (sess.get("highTendonLoad") or session_has_htl_block or (session_heavy_pe_pids and s_rpe >= 7)):
                    add_warn(
                        "WEEKEND_ROCK_THURSDAY_HARD",
                        loc,
                        "Thursday schedules highTendonLoad or heavy PE (<48h before Saturday outdoor rock); keep Thursday light ARC/technique (RPE <=6) when climbing weekends.",
                        "book_05 pp. 454, 470, 476; book_01 p. 598",
                    )

        # Sports-science guard: heavy anaerobic PE >2x/wk
        if len(heavy_pe_sessions_in_week) > 2:
            pe_desc = ", ".join(f"D{d} ({'/'.join(pids)})" for d, _, pids in heavy_pe_sessions_in_week)
            add_warn(
                "PE_CONSECUTIVE_OR_TRIPLE",
                f"W{wk} ({meso_id})",
                f"Heavy anaerobic PE scheduled {len(heavy_pe_sessions_in_week)}x in week W{wk} ({pe_desc}); cap heavy lactic PE to <=2x/wk to avoid mitochondrial damage and overreaching.",
                "book_02 p. 231; book_05 pp. 229, 386-387",
            )

        # (h) Peak lactic / power_pe phase cap tracking
        is_peak_lactic_week = (not is_deload) and (
            phase_type == "power_pe" or lactic_sessions_in_week >= 2
        )
        if is_peak_lactic_week:
            consecutive_pe_weeks += 1
            pe_streak_weeks.append(wk)
            if consecutive_pe_weeks > max_consecutive_pe_weeks:
                max_consecutive_pe_weeks = consecutive_pe_weeks
            if consecutive_pe_weeks > 3:
                add_err(
                    "PE_PHASE_CAP_EXCEEDED",
                    f"W{wk} ({meso_id})",
                    f"{consecutive_pe_weeks} consecutive peak anaerobic/PE weeks without deload (weeks {pe_streak_weeks}); cap is <=3 consecutive weeks to avoid mitochondrial damage & overtraining.",
                    "book_05 pp. 229, 347, 386-387, 455; book_07 pp. 150-151",
                )
        else:
            consecutive_pe_weeks = 0
            pe_streak_weeks = []

    # ------------------------------------------------------------------
    # (j-taper) Taper volume drop check for peak_taper mesocycles
    # ------------------------------------------------------------------
    taper_records_by_meso: dict[str, list[dict[str, Any]]] = {}
    for rec in week_load_records:
        if rec["phaseType"] == "peak_taper":
            taper_records_by_meso.setdefault(rec["mesoId"], []).append(rec)

    all_non_deload_loads = [
        r["load"]
        for r in week_load_records
        if not r["isDeload"] and r["phaseType"] != "peak_taper" and r["load"] > 0
    ]
    global_peak_load = max(all_non_deload_loads) if all_non_deload_loads else 0.0

    for meso_id, t_recs in taper_records_by_meso.items():
        t_recs.sort(key=lambda r: r["weekNumber"])
        first_taper_wk = t_recs[0]["weekNumber"]
        # Guard against "fantasy taper" immediately after >=2 weeks of rehab_foundation
        recent_rehab_wks = [
            r["weekNumber"]
            for r in week_load_records
            if first_taper_wk - 3 <= r["weekNumber"] < first_taper_wk and r["phaseType"] == "rehab_foundation"
        ]
        if len(recent_rehab_wks) >= 2:
            add_warn(
                "FANTASY_TAPER_AFTER_REHAB",
                f"W{first_taper_wk} ({meso_id})",
                f"Mesocycle '{meso_id}' schedules peak_taper immediately after {len(recent_rehab_wks)} rehab_foundation weeks (W{recent_rehab_wks[0]}-W{recent_rehab_wks[-1]}); postpone peak and insert progressive rebuilding instead of tapering after rehab.",
                "book_01 p. 555; book_04 p. 238; book_05 p. 581",
            )
        prior_non_deload = [
            r["load"]
            for r in week_load_records
            if r["weekNumber"] < first_taper_wk
            and not r["isDeload"]
            and r["phaseType"] != "peak_taper"
            and r["load"] > 0
        ]
        peak_ref = max(prior_non_deload) if prior_non_deload else global_peak_load

        for rec in t_recs:
            if peak_ref > 0 and rec["load"] > 0:
                drop_pct = (peak_ref - rec["load"]) / peak_ref
                if drop_pct < 0.30:
                    add_warn(
                        "TAPER_VOLUME_NOT_REDUCED",
                        f"W{rec['weekNumber']} ({meso_id})",
                        f"Taper week targetLoad={rec['load']:g} drops only {drop_pct * 100:.1f}% below peak non-deload weekly load ({peak_ref:g}); expected >=30% reduction (literature target 41-60%).",
                        "book_04 pp. 237-239; book_01 pp. 597-599",
                    )

        if len(t_recs) >= 2:
            for prev_t, curr_t in zip(t_recs, t_recs[1:]):
                if prev_t["load"] > 0 and curr_t["load"] >= prev_t["load"]:
                    add_warn(
                        "TAPER_VOLUME_NOT_REDUCED",
                        f"W{prev_t['weekNumber']}->W{curr_t['weekNumber']} ({meso_id})",
                        f"Multi-week peak_taper has flat/non-tapering weekly targetLoad (W{prev_t['weekNumber']}={prev_t['load']:g} -> W{curr_t['weekNumber']}={curr_t['load']:g}); expected progressive volume drop across taper weeks.",
                        "book_04 pp. 237-239; book_01 pp. 597-599",
                    )

    # ------------------------------------------------------------------
    # (b) Evaluate >=48h separation across ALL highTendonLoad sessions (including Sun->Mon wrap)
    # ------------------------------------------------------------------
    high_tendon_schedule.sort(key=lambda x: x[0])
    for prev, curr in zip(high_tendon_schedule, high_tendon_schedule[1:]):
        abs_a, wk_a, dow_a, sid_a, _ = prev
        abs_b, wk_b, dow_b, sid_b, _ = curr
        gap_days = abs_b - abs_a
        if gap_days < 2:
            wrap_note = " (week-boundary Sun->Mon wrap!)" if (wk_b == wk_a + 1 and dow_a == 7 and dow_b == 1) else ""
            add_err(
                "TENDON_48H_VIOLATION",
                f"W{wk_a} D{dow_a} ({sid_a}) -> W{wk_b} D{dow_b} ({sid_b})",
                f"Two highTendonLoad sessions separated by only {gap_days * 24}h (<48h minimum){wrap_note}.",
                "book_04 pp. 137, 172; book_01 pp. 225, 591; book_02 p. 350",
            )

    # ------------------------------------------------------------------
    # (l) Consecutive climbing limit & 4+ consecutive hard days spacing guard
    # ------------------------------------------------------------------
    if climbing_schedule:
        # Deduplicate by abs_day and sort chronologically across all weeks (catches Sun->Mon->Tue wrap!)
        climb_by_day: dict[int, tuple[int, int, int, str]] = {}
        for item in climbing_schedule:
            climb_by_day.setdefault(item[0], item)
        ordered_climbs = [climb_by_day[d] for d in sorted(climb_by_day)]

        run: list[tuple[int, int, int, str]] = [ordered_climbs[0]]
        for item in ordered_climbs[1:] + [(999999, 0, 0, "")]:
            if item[0] == run[-1][0] + 1:
                run.append(item)
            else:
                if len(run) >= 3:
                    first_c, last_c = run[0], run[-1]
                    wraps = first_c[1] != last_c[1]
                    wrap_note = " (crosses week boundary Sun->Mon!)" if wraps else ""
                    span_desc = " -> ".join(f"W{w} D{d} ({sid})" for _, w, d, sid in run)
                    add_err(
                        "CONSECUTIVE_CLIMBING_3PLUS",
                        f"W{first_c[1]} D{first_c[2]} -> W{last_c[1]} D{last_c[2]}",
                        f"{len(run)} consecutive climbing days scheduled ({span_desc}){wrap_note}; NEVER schedule >=3 consecutive climbing days without a full rest, strength, or mobility_recovery day.",
                        "book_01 p. 614; book_02 p. 231; book_04 p. 137; book_05 p. 452",
                    )
                run = [item]

    if hard_days_schedule:
        hard_by_day: dict[int, tuple[int, int, int, str, float]] = {}
        for item in hard_days_schedule:
            prev_item = hard_by_day.get(item[0])
            if prev_item is None or item[4] > prev_item[4]:
                hard_by_day[item[0]] = item
        ordered_hard = [hard_by_day[d] for d in sorted(hard_by_day)]

        hard_run: list[tuple[int, int, int, str, float]] = [ordered_hard[0]]
        for item in ordered_hard[1:] + [(999999, 0, 0, "", 0.0)]:
            if item[0] == hard_run[-1][0] + 1:
                hard_run.append(item)
            else:
                if len(hard_run) >= 4:
                    first_h, last_h = hard_run[0], hard_run[-1]
                    span_desc = " -> ".join(f"W{w} D{d} (RPE {rpe:g})" for _, w, d, _, rpe in hard_run)
                    add_warn(
                        "FOUR_CONSECUTIVE_HARD_DAYS",
                        f"W{first_h[1]} D{first_h[2]} -> W{last_h[1]} D{last_h[2]}",
                        f"{len(hard_run)} consecutive hard days with targetRpe >= 6 and zero rest or mobility_recovery day in between ({span_desc}); insert a full rest or gentle mobility_recovery day.",
                        "book_01 pp. 515, 614; book_05 pp. 366, 452, 454",
                    )
                hard_run = [item]

    # ------------------------------------------------------------------
    # (h-pe-consec) Sports-science guard: heavy anaerobic PE on consecutive days
    # ------------------------------------------------------------------
    heavy_pe_schedule.sort(key=lambda x: x[0])
    for prev_pe, curr_pe in zip(heavy_pe_schedule, heavy_pe_schedule[1:]):
        abs_a, wk_a, dow_a, sid_a, pids_a = prev_pe
        abs_b, wk_b, dow_b, sid_b, pids_b = curr_pe
        gap_days = abs_b - abs_a
        if gap_days < 2:
            add_warn(
                "PE_CONSECUTIVE_OR_TRIPLE",
                f"W{wk_a} D{dow_a} ({sid_a}) -> W{wk_b} D{dow_b} ({sid_b})",
                f"Heavy anaerobic PE ({'/'.join(pids_a)} -> {'/'.join(pids_b)}) scheduled on consecutive days ({gap_days * 24}h apart); require >=1 rest/non-PE day after anaerobic PE.",
                "book_02 p. 231",
            )

    # ------------------------------------------------------------------
    # (h-detrain) Sports-science guard: DETRAINING_GAP_FINGER (>21 days / >3 active weeks without finger_max)
    # ------------------------------------------------------------------
    plan_tier = norm(plan.get("climberTier"))
    is_intermediate_plus = plan_tier in ("intermediate", "advanced", "elite")
    has_finger_contraindicating_injury = False
    for inj in profile_injuries:
        inj_type = inj.get("type", "")
        inj_status = norm(inj.get("status"))
        if inj_status in ("active", "recovering"):
            rule = lesiones_map.get(inj_type) or {}
            forb_cats = {norm(c) for c in (rule.get("forbiddenCategories") or {}).get(inj_status, [])}
            if "finger_max" in forb_cats or inj_type in FINGER_MAX_SENSITIVE_INJURIES:
                has_finger_contraindicating_injury = True
                break
    has_finger_equipment = (not has_equipment_list) or bool(profile_equipment & FINGER_MAX_EQUIPMENT)

    if (
        is_intermediate_plus
        and len(microcycles) >= 8
        and not is_youth_u16
        and not has_finger_contraindicating_injury
        and has_finger_equipment
    ):
        week_meta: dict[int, tuple[bool, str]] = {
            int(m.get("weekNumber", 0)): (
                bool(m.get("isDeload", False)),
                norm(meso_by_id.get(m.get("mesocycleId", ""), {}).get("phaseType")),
            )
            for m in microcycles
        }
        non_taper_weeks = [
            w for w, (_, pt) in week_meta.items() if pt not in ("peak_taper", "rehab_foundation")
        ]
        if non_taper_weeks:
            last_non_taper_wk = max(non_taper_weeks)
            last_non_taper_day = last_non_taper_wk * 7
            active_weeks_all = [
                w
                for w, (is_del, pt) in week_meta.items()
                if not is_del and pt not in ("peak_taper", "rehab_foundation")
            ]
            uniq_fmax_days = sorted(set(finger_max_days))

            if not uniq_fmax_days:
                if len(active_weeks_all) > 3:
                    add_warn(
                        "DETRAINING_GAP_FINGER",
                        f"W1->W{last_non_taper_wk}",
                        f"Healthy {plan_tier} plan ({len(microcycles)} weeks) has zero finger_max stimulus across {len(active_weeks_all)} non-deload/non-taper weeks (>21 days detraining gap).",
                        "book_01 p. 642; book_02 p. 114",
                    )
            else:
                # Leading gap (W1 D1 -> first finger_max)
                first_fmax = uniq_fmax_days[0]
                first_wk = (first_fmax - 1) // 7 + 1
                leading_gap = first_fmax - 1
                active_before = [w for w in active_weeks_all if w < first_wk]
                if leading_gap > 21 and len(active_before) >= 1:
                    add_warn(
                        "DETRAINING_GAP_FINGER",
                        f"W1->W{first_wk}",
                        f"Gap of {leading_gap} days (>21 days; {len(active_before)} active non-deload week(s) skipped) before first finger_max stimulus on W{first_wk}.",
                        "book_01 p. 642; book_02 p. 114",
                    )

                # Internal gaps between consecutive finger_max sessions
                for day_a, day_b in zip(uniq_fmax_days, uniq_fmax_days[1:]):
                    gap = day_b - day_a
                    wk_a = (day_a - 1) // 7 + 1
                    wk_b = (day_b - 1) // 7 + 1
                    active_between = [w for w in active_weeks_all if wk_a < w < wk_b]
                    if gap > 21 and len(active_between) >= 1:
                        add_warn(
                            "DETRAINING_GAP_FINGER",
                            f"W{wk_a}->W{wk_b}",
                            f"Gap of {gap} days (>21 days; {len(active_between)} active non-deload week(s) without finger_max) between W{wk_a} and W{wk_b}.",
                            "book_01 p. 642; book_02 p. 114",
                        )

                # Trailing gap (last finger_max -> end of last non-taper week)
                last_fmax = uniq_fmax_days[-1]
                if last_fmax < last_non_taper_day:
                    wk_last = (last_fmax - 1) // 7 + 1
                    trailing_gap = last_non_taper_day - last_fmax
                    active_after = [w for w in active_weeks_all if wk_last < w <= last_non_taper_wk]
                    if trailing_gap > 21 and len(active_after) >= 1:
                        add_warn(
                            "DETRAINING_GAP_FINGER",
                            f"W{wk_last}->W{last_non_taper_wk}",
                            f"Gap of {trailing_gap} days (>21 days; {len(active_after)} active non-deload week(s) without finger_max) after last finger_max stimulus in W{wk_last}.",
                            "book_01 p. 642; book_02 p. 114",
                        )

    # ------------------------------------------------------------------
    # (m) Check 1: Four-pillar balance in plans >= 4 weeks
    # ------------------------------------------------------------------
    if len(microcycles) >= 4:
        if not has_pillar_technique:
            add_warn(
                "FOUR_PILLAR_MISSING_TECHNIQUE",
                f"plan ({len(microcycles)} weeks)",
                "Plan >=4 weeks has zero technique blocks (technique_drill); integrate dedicated fresh technical practice to improve movement economy.",
                "book_01 pp. 168-175; book_03 pp. 17-29; book_08 pp. 82-84",
            )
        if not has_pillar_mobility:
            add_warn(
                "FOUR_PILLAR_MISSING_MOBILITY",
                f"plan ({len(microcycles)} weeks)",
                "Plan >=4 weeks has zero mobility/prehab blocks (mobility_flexibility / antagonist_prehab); include joint mobility and antagonist prehab.",
                "book_04 pp. 214-224; book_02 pp. 285-295; book_05 pp. 560-570",
            )
        if not has_pillar_mental:
            add_warn(
                "FOUR_PILLAR_MISSING_MENTAL",
                f"plan ({len(microcycles)} weeks)",
                "Plan >=4 weeks has zero psychology/mental blocks (mental_drill); include mental training (falling, breathing, visualization, commitment).",
                "book_06 pp. 269-276, 391-405; book_01 pp. 360-368",
            )

    # ------------------------------------------------------------------
    # (o) Check 3: A2 pulley H-taping / lumbricals safeguard
    # ------------------------------------------------------------------
    if has_pulley_guard and not plan_mentions_htaping_or_lumbricals(plan):
        add_warn(
            "A2_PULLEY_MISSING_HTAPING_OR_LUMBRICALS",
            f"profile.injuries[{', '.join(pulley_injury_statuses)}]",
            "Active/recovering pulley injury plan has no mention of H-taping or lumbricals (tendon glides / lumbrical loading); include H-taping protocol and lumbrical glides.",
            "book_02 p. 350; book_05 pp. 563-567; ehiogu_2023; schoffl_2007",
        )

    # ------------------------------------------------------------------
    # (f) Required prehab protocols when injured
    # ------------------------------------------------------------------
    for inj in profile_injuries:
        inj_type = inj.get("type", "")
        inj_status = norm(inj.get("status"))
        rule = lesiones_map.get(inj_type)
        if not rule:
            add_warn(
                "INJURY_UNKNOWN_TYPE",
                f"profile.injuries[{inj_type}]",
                f"Unknown injury type '{inj_type}' not present in biblioteca/reglas_lesiones.json.",
            )
            continue
        req_prehabs = (rule.get("requiredPrehabProtocolIds") or {}).get(inj_status, [])
        missing_prehabs = [pid for pid in req_prehabs if pid not in all_scheduled_protocol_ids]
        if missing_prehabs:
            if inj_status in ("active", "recovering"):
                add_err(
                    "INJURY_MISSING_PREHAB",
                    f"profile.injuries[{inj_type}:{inj_status}]",
                    f"Missing required prehab/rehab protocol(s) {missing_prehabs} for {inj_status} injury '{inj_type}'.",
                    f"reglas_lesiones.json#{inj_type}",
                )
            elif inj_status == "history":
                add_warn(
                    "INJURY_HISTORY_PREHAB_RECOMMENDED",
                    f"profile.injuries[{inj_type}:history]",
                    f"Recommended maintenance prehab protocol(s) {missing_prehabs} not found in plan for history of '{inj_type}'.",
                    f"reglas_lesiones.json#{inj_type}",
                )

    # ------------------------------------------------------------------
    # (j) Live logs.json clinical triggers (pain, 24h rule, A-F, RHR, ACWR)
    #     + Phase 2 Rule (d): hard ERROR gates on recent 7-day pain
    # ------------------------------------------------------------------
    if logs:
        dated_logs: list[tuple[datetime | None, int, dict[str, Any]]] = []
        for idx, entry in enumerate(logs):
            if isinstance(entry, dict):
                dated_logs.append((parse_date(entry.get("loggedAt")), idx, entry))
        dated_logs.sort(key=lambda item: (item[0] or datetime.min, item[1]))

        # Consider recent window: last 14 days from reference date (as_of or latest log)
        latest_dt = max((d for d, _, _ in dated_logs if d is not None), default=None)
        ref_dt = as_of or latest_dt
        if ref_dt is not None:
            recent_logs = [
                (d, i, e)
                for d, i, e in dated_logs
                if d is None or 0 <= (ref_dt.date() - d.date()).days <= 14
            ]
            recent_7d_logs = [
                (d, i, e)
                for d, i, e in dated_logs
                if d is None or 0 <= (ref_dt.date() - d.date()).days <= 7
            ]
        else:
            recent_logs = dated_logs[-7:]
            recent_7d_logs = dated_logs[-7:]

        recent_grades: list[tuple[datetime | None, str, str]] = []
        rhr_values: list[float] = []

        for dt, idx, entry in dated_logs:
            rhr = entry.get("morningRhrBpm")
            if rhr is None:
                rhr = entry.get("morningHrBpm")
            if isinstance(rhr, (int, float)) and rhr > 0:
                rhr_values.append(float(rhr))

        for dt, idx, entry in recent_logs:
            log_loc = f"logs.json[{idx}] ({entry.get('loggedAt', 'undated')})"
            pains = {
                "fingerPain": entry.get("fingerPain", 0),
                "elbowPain": entry.get("elbowPain", 0),
                "shoulderPain": entry.get("shoulderPain", 0),
                "lowerBackKneePain": entry.get("lowerBackKneePain", 0),
            }
            high_pains = {k: v for k, v in pains.items() if isinstance(v, (int, float)) and v >= 4}
            if high_pains:
                add_warn(
                    "LOG_PAIN_HIGH",
                    log_loc,
                    f"Recent log reports clinical pain >=4/10 ({high_pains}) -> immediate load reduction / deload and injury protocol required.",
                    "book_01 pp. 523-524, 534; book_05 pp. 349, 601",
                )

            finger_pain = pains.get("fingerPain")
            if isinstance(finger_pain, (int, float)) and 3 <= finger_pain < 4:
                add_warn(
                    "LOG_FINGER_PAIN_3",
                    log_loc,
                    f"Recent log reports fingerPain={finger_pain:g}/10 (>2/10 pulley safety threshold) -> deload finger/highTendonLoad blocks and monitor 24h baseline rule strictly.",
                    "book_01 pp. 523-524, 534; ehiogu_2023; reglas_lesiones.json#pulley_a2_a4",
                )

            pain_24h = entry.get("pain24hFollowUp")
            if pain_24h is None:
                pain_24h = entry.get("pain24hNextDay")
            back_24h = entry.get("painBackToBaseline24h")
            if (isinstance(pain_24h, (int, float)) and pain_24h >= 3) or back_24h is False:
                add_warn(
                    "LOG_PAIN_24H_RULE",
                    log_loc,
                    f"24h pain rule triggered (pain24h={pain_24h}, painBackToBaseline24h={back_24h}) -> cut intensity/highTendonLoad immediately.",
                    "book_01 p. 534",
                )

            grade = entry.get("sessionGrade") or entry.get("fatigueGradeAF")
            if isinstance(grade, str) and grade.strip():
                g = grade.strip().upper()
                recent_grades.append((dt, g, log_loc))
                if g in ("D", "F"):
                    add_warn(
                        "LOG_FATIGUE_GRADE_DF",
                        log_loc,
                        f"Recent session rated '{g}' on House & Johnston A-F scale -> mandatory fatigue evaluation / deload or 1-3 rest days.",
                        "book_07 pp. 95-96",
                    )

        # --------------------------------------------------------------
        # (q-d) Phase 2 Hard clinical pain gates on remaining sessions (7-day window)
        # --------------------------------------------------------------
        def extract_entry_pains(entry_dict: dict[str, Any]) -> dict[str, float]:
            out: dict[str, float] = {}
            for key in ("fingerPain", "elbowPain", "shoulderPain", "lowerBackKneePain"):
                val = entry_dict.get(key)
                if isinstance(val, (int, float)) and not isinstance(val, bool) and val > 0:
                    out[key] = float(val)
            return out

        high_pain_7d_events: list[tuple[datetime | None, str, dict[str, float]]] = []
        moderate_pain_7d_events: list[tuple[datetime | None, str, dict[str, float]]] = []
        for dt, idx, entry in recent_7d_logs:
            epains = extract_entry_pains(entry)
            if not epains:
                continue
            max_p = max(epains.values())
            lloc = f"logs.json[{idx}] ({entry.get('loggedAt', 'undated')})"
            if max_p >= 4.0:
                high_pain_7d_events.append((dt, lloc, epains))
            elif max_p >= 3.0:
                moderate_pain_7d_events.append((dt, lloc, epains))

        if (high_pain_7d_events or moderate_pain_7d_events) and planned_sessions_meta:
            completed_session_ids = {
                str(e.get("sessionId"))
                for _, _, e in dated_logs
                if e.get("sessionId") and e.get("completed", True) is not False
            }
            plan_status = norm(plan.get("status"))

            def _as_date(v: Any) -> Any:
                return v.date() if isinstance(v, datetime) else v

            dated_plan_dates = [_as_date(s["sessDate"]) for s in planned_sessions_meta if s.get("sessDate") is not None]
            max_plan_date = max(dated_plan_dates) if dated_plan_dates else None

            if plan_status == "completed":
                remaining_sessions: list[dict[str, Any]] = []
                prior_sessions: list[dict[str, Any]] = list(planned_sessions_meta)
            elif ref_dt is not None and max_plan_date is not None and ref_dt.date() <= max_plan_date:
                ref_date = ref_dt.date()
                remaining_sessions = []
                prior_sessions = []
                for sm in planned_sessions_meta:
                    s_dt = sm.get("sessDate")
                    if s_dt is not None:
                        s_date = _as_date(s_dt)
                        if s_date > ref_date or (s_date == ref_date and sm["sessionId"] not in completed_session_ids):
                            remaining_sessions.append(sm)
                        else:
                            prior_sessions.append(sm)
                    else:
                        if sm["sessionId"] not in completed_session_ids:
                            remaining_sessions.append(sm)
                        else:
                            prior_sessions.append(sm)
            else:
                logged_weeks = [
                    int(e["weekNumber"])
                    for _, _, e in dated_logs
                    if isinstance(e.get("weekNumber"), (int, float))
                    and not isinstance(e.get("weekNumber"), bool)
                    and 1 <= int(e["weekNumber"]) <= max(1, stats["totalWeeks"])
                ]
                if logged_weeks:
                    max_logged_wk = max(logged_weeks)
                    remaining_sessions = [
                        sm
                        for sm in planned_sessions_meta
                        if sm["weekNumber"] > max_logged_wk
                        or (sm["weekNumber"] == max_logged_wk and sm["sessionId"] not in completed_session_ids)
                    ]
                    prior_sessions = [sm for sm in planned_sessions_meta if sm not in remaining_sessions]
                else:
                    remaining_sessions = [
                        sm for sm in planned_sessions_meta if sm["sessionId"] not in completed_session_ids
                    ]
                    prior_sessions = [
                        sm for sm in planned_sessions_meta if sm["sessionId"] in completed_session_ids
                    ]

            # (d.1) Pain >= 4/10 in last 7 days + remaining highTendonLoad sessions -> HARD ERROR
            if high_pain_7d_events:
                rem_htl = [sm for sm in remaining_sessions if sm.get("effectiveHtl")]
                if rem_htl:
                    worst_ev = max(high_pain_7d_events, key=lambda x: max(x[2].values()))
                    sample_locs = ", ".join(sm["loc"] for sm in rem_htl[:5])
                    more = f" (+{len(rem_htl) - 5} more)" if len(rem_htl) > 5 else ""
                    add_err(
                        "PAIN_HIGH_REMAINING_HTL",
                        f"{worst_ev[1]} -> {sample_locs}{more}",
                        f"Pain >=4/10 reported in last 7 days ({worst_ev[2]}), but {len(rem_htl)} remaining session(s) still schedule highTendonLoad ({sample_locs}{more}). Remove highTendonLoad / adapt plan before continuing.",
                        "book_01 pp. 523-524, 534; book_05 pp. 349, 563, 601; ehiogu_2023; Silbernagel 2007 (DOI 10.1177/0363546506298279) [ventana fija 7d: criterio operativo]",
                    )

            # (d.2) Pain == 3/10 (or >=3/10) in last 7 days + remaining finger load increases -> HARD ERROR
            pain_3_events = moderate_pain_7d_events or high_pain_7d_events
            if pain_3_events and remaining_sessions:
                log_baseline_by_pid: dict[str, float] = {}
                log_baseline_overall: float | None = None
                for dt, _, entry in dated_logs:
                    if ref_dt is not None and dt is not None and dt.date() > ref_dt.date():
                        continue
                    for ex in entry.get("exerciseEntries") or []:
                        if not isinstance(ex, dict):
                            continue
                        ex_pid = str(ex.get("protocolId") or "")
                        ex_proto = protocolos_map.get(ex_pid)
                        ex_cat = norm((ex_proto or {}).get("category"))
                        if ex_cat not in FINGER_LOAD_CATEGORIES:
                            continue
                        ex_load: float | None = None
                        for lf in ("addedWeightKg", "loadKg", "targetLoadKg"):
                            lv = ex.get(lf)
                            if isinstance(lv, (int, float)) and not isinstance(lv, bool):
                                ex_load = float(lv)
                                break
                        if ex_load is None:
                            ex_load = extract_kg_from_text(ex.get("loadUsed"))
                        if ex_load is not None:
                            log_baseline_by_pid[ex_pid] = ex_load
                            log_baseline_overall = ex_load

                plan_prior_by_pid: dict[str, float] = {}
                plan_prior_overall: float | None = None
                plan_prior_edge_by_pid: dict[str, float] = {}
                for sm in prior_sessions:
                    for fb in sm.get("fingerBlocks") or []:
                        fpid = fb["protocolId"]
                        if fb["loadKg"] is not None:
                            plan_prior_by_pid[fpid] = fb["loadKg"]
                            plan_prior_overall = fb["loadKg"]
                        if fb["edgeSizeMm"] is not None:
                            plan_prior_edge_by_pid[fpid] = fb["edgeSizeMm"]

                seen_rem_load_by_pid: dict[str, float] = {}
                seen_rem_overall: float | None = None
                seen_rem_edge_by_pid: dict[str, float] = {}
                trigger_ev = moderate_pain_7d_events[-1] if moderate_pain_7d_events else high_pain_7d_events[-1]

                for sm in remaining_sessions:
                    for fb in sm.get("fingerBlocks") or []:
                        fpid = fb["protocolId"]
                        fload = fb["loadKg"]
                        fedge = fb["edgeSizeMm"]
                        floc = fb["location"]

                        base_load = log_baseline_by_pid.get(fpid)
                        if base_load is None:
                            base_load = plan_prior_by_pid.get(fpid)
                        if base_load is None:
                            base_load = seen_rem_load_by_pid.get(fpid)
                        if base_load is None:
                            base_load = log_baseline_overall if log_baseline_overall is not None else plan_prior_overall
                        if base_load is None:
                            base_load = seen_rem_overall

                        if fload is not None and base_load is not None and fload > base_load + 1e-6:
                            add_err(
                                "PAIN_3_FINGER_LOAD_INCREASE",
                                f"{trigger_ev[1]} -> {floc}",
                                f"Pain 3/10 reported in last 7 days ({trigger_ev[2]}), but remaining finger block '{fpid}' increases load from {base_load:+g} kg to {fload:+g} kg. Hold or reduce finger load until pain <=2/10 and 24h rule clears.",
                                "book_01 pp. 523-524, 534; ehiogu_2023; Silbernagel 2007 (DOI 10.1177/0363546506298279) [ventana fija 7d: criterio operativo]",
                            )

                        base_edge = plan_prior_edge_by_pid.get(fpid)
                        if base_edge is None:
                            base_edge = seen_rem_edge_by_pid.get(fpid)
                        if (
                            fedge is not None
                            and base_edge is not None
                            and fedge < base_edge - 1e-6
                            and (fload is None or base_load is None or fload >= base_load - 1e-6)
                        ):
                            add_err(
                                "PAIN_3_FINGER_LOAD_INCREASE",
                                f"{trigger_ev[1]} -> {floc}",
                                f"Pain 3/10 reported in last 7 days ({trigger_ev[2]}), but remaining finger block '{fpid}' reduces edge depth ({base_edge:g} mm -> {fedge:g} mm) without lowering load, increasing finger tendon stress.",
                                "book_01 pp. 523-524, 534; book_04 p. 124; lopez_rivera_2012; ehiogu_2023",
                            )

                        if fload is not None:
                            seen_rem_load_by_pid.setdefault(fpid, fload)
                            if seen_rem_overall is None:
                                seen_rem_overall = fload
                        if fedge is not None:
                            seen_rem_edge_by_pid.setdefault(fpid, fedge)

        # Check >2 consecutive C or C+D in 2 days
        consec_c = 0
        for _, g, gloc in recent_grades:
            if g == "C":
                consec_c += 1
                if consec_c >= 3:
                    add_warn(
                        "LOG_FATIGUE_CONSECUTIVE_C",
                        gloc,
                        f"{consec_c} consecutive 'C' sessions logged -> stop/evaluate fatigue before dropping to D/F.",
                        "book_07 p. 96",
                    )
            else:
                consec_c = 0

        # Morning RHR >10% above baseline for 2+ recent entries
        if len(rhr_values) >= 5:
            baseline_rhr = sum(rhr_values[:-2]) / len(rhr_values[:-2])
            if baseline_rhr > 0 and all(v > baseline_rhr * 1.10 for v in rhr_values[-2:]):
                add_warn(
                    "LOG_RHR_SPIKE",
                    "logs.json (last 2 RHR entries)",
                    f"Morning RHR ({rhr_values[-2:]}) is >10% above baseline ({baseline_rhr:.1f} bpm) for 2+ days -> autonomic fatigue/illness alert.",
                    "book_07 pp. 94-95",
                )

        # ACWR (7d acute / 28d chronic weekly avg) if dated logs span >= 14 days
        if latest_dt is not None:
            dated_loads: list[tuple[datetime, float]] = []
            for dt, _, entry in dated_logs:
                if dt is None:
                    continue
                srpe = entry.get("srpeLoad")
                if srpe is None:
                    dur = entry.get("actualDurationMinutes", 0) or 0
                    rpe = entry.get("rpe", 0) or 0
                    srpe = float(dur) * float(rpe)
                dated_loads.append((dt, float(srpe)))
            if dated_loads:
                span_days = (latest_dt - dated_loads[0][0]).days
                if span_days >= 14:
                    acute_7d = sum(v for d, v in dated_loads if (latest_dt - d).days < 7)
                    effective_weeks = min(4.0, max(1.0, float((span_days // 7) + 1))) if span_days < 21 else 4.0
                    chronic_28d = sum(v for d, v in dated_loads if (latest_dt - d).days < 28) / effective_weeks
                    if chronic_28d > 0:
                        acwr = acute_7d / chronic_28d
                        stats["acwr"] = round(acwr, 2)
                        if acwr > 1.35:
                            add_warn(
                                "LOG_ACWR_SPIKE",
                                "logs.json (7d/28d ACWR)",
                                f"ACWR={acwr:.2f} (>1.35 threshold) -> cut next week volume 25-40% and avoid extra highTendonLoad.",
                                "book_01 pp. 517-519; Gabbett 2016",
                            )

    # ------------------------------------------------------------------
    # (k) Markdown sync check (plan.md exists and is not older than plan.json)
    # ------------------------------------------------------------------
    plan_md_path = plan_path.with_suffix(".md")
    if not plan_md_path.exists():
        add_warn(
            "MARKDOWN_SYNC_MISSING",
            str(plan_md_path),
            f"Markdown companion '{plan_md_path.name}' does not exist; regenerate it to keep plan.json and plan.md in sync.",
            ".agent/rules/climbing-coach.md",
        )
    else:
        json_mtime = plan_path.stat().st_mtime
        md_mtime = plan_md_path.stat().st_mtime
        if md_mtime + 1.0 < json_mtime:
            add_warn(
                "MARKDOWN_SYNC_OUTDATED",
                str(plan_md_path),
                f"'{plan_md_path.name}' is older than '{plan_path.name}'; regenerate Markdown to stay 100% synchronized.",
                ".agent/rules/climbing-coach.md",
            )

    stats["errors"] = sum(1 for f in findings if f.severity == "ERROR")
    stats["warnings"] = sum(1 for f in findings if f.severity == "WARNING")
    stats["highTendonSessions"] = len(high_tendon_schedule)
    stats["maxConsecutivePeakPeWeeks"] = max_consecutive_pe_weeks
    return findings, stats


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="validar_plan.py",
        description="Deterministic physiological, clinical & schema validator for climbing training plans.",
    )
    parser.add_argument("--plan", default="training/plan.json", help="Path to plan JSON (default: training/plan.json)")
    parser.add_argument("--profile", default="training/profile.json", help="Path to profile JSON (default: training/profile.json)")
    parser.add_argument("--logs", default="training/logs.json", help="Path to logs JSON (default: training/logs.json)")
    parser.add_argument("--as-of", default=None, help="Optional ISO reference date (YYYY-MM-DD) for 7-day pain window evaluation")
    parser.add_argument("--json", action="store_true", help="Output machine-readable JSON report")
    return parser


def resolve_path(raw: str | None) -> Path | None:
    if not raw:
        return None
    p = Path(raw)
    if not p.is_absolute():
        p = REPO_ROOT / p
    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    plan_path = resolve_path(args.plan)
    assert plan_path is not None
    profile_path = resolve_path(args.profile)
    logs_path = resolve_path(args.logs)
    as_of_dt = parse_date(args.as_of) if args.as_of else None

    findings, stats = validate_plan(plan_path, profile_path, logs_path, as_of=as_of_dt)
    errors = [f for f in findings if f.severity == "ERROR"]
    warnings = [f for f in findings if f.severity == "WARNING"]

    if args.json:
        payload = {
            "passed": len(errors) == 0,
            "stats": stats,
            "errors": [asdict(f) for f in errors],
            "warnings": [asdict(f) for f in warnings],
        }
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        status_str = "PASS (0 errors)" if not errors else f"FAIL ({len(errors)} error(s))"
        print(f"=== PLAN VALIDATION: {status_str} | {len(warnings)} warning(s) ===")
        print(
            f"Plan: {plan_path} | Weeks: {stats['totalWeeks']} | Sessions: {stats['totalSessions']} | "
            f"Blocks: {stats['totalBlocks']} | HighTendon sessions: {stats.get('highTendonSessions', 0)}"
        )

        if errors:
            print("\nHARD ERRORS (must fix before presenting plan):")
            for idx, e in enumerate(errors, 1):
                cite = f" [{e.citation}]" if e.citation else ""
                print(f"  {idx}. [{e.code}] {e.location}: {e.message}{cite}")

        if warnings:
            print("\nWARNINGS (clinical/coaching review):")
            for idx, w in enumerate(warnings, 1):
                cite = f" [{w.citation}]" if w.citation else ""
                print(f"  {idx}. [{w.code}] {w.location}: {w.message}{cite}")

        if not errors and not warnings:
            print("\nAll physiological, clinical, referential, and sync checks passed cleanly.")

    return 0 if len(errors) == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
