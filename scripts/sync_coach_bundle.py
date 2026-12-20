#!/usr/bin/env python3
r"""
Living Coach Sync Bundle & Diagnostic CLI (v2.1 — Python stdlib only).

Manages portable cross-device sync bundles (`coach-sync-bundle.json`, schemaVersion 2,
bundleVersion "2.1") and computes deterministic 1-2-4-8 pyramid & session-to-session
progression reports grounded in the audited 3-layer climbing knowledge base.

Subcommands:
  export             Export training/ state into a portable coach-sync-bundle.json
  import             Idempotently merge a bundle into training/ (zero silent data loss)
  pyramid-report     Analyze training/sends.json vs 1-2-4-8 pyramid, OS/RP gap & styles
  progression-report Analyze training/logs.json + training/plan.json for next-session loads

Usage examples:
  .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py export --out training/coach-sync-bundle.json
  .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py import path/to/coach-sync-bundle.json
  .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py import bundle.json --apply-profile --apply-plan
  .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py pyramid-report --discipline route
  .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py progression-report --json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

# Ensure clean UTF-8 output on Windows consoles / PowerShell
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_TRAINING_DIR = REPO_ROOT / "training"
PROTOCOLOS_PATH = REPO_ROOT / "biblioteca" / "protocolos.json"

SCHEMA_VERSION = 2
BUNDLE_VERSION = "2.1"

# Ordered grade ladders for 1-2-4-8 pyramid & onsight-redpoint gap math
FRENCH_GRADES = [
    "4a", "4b", "4c",
    "5a", "5a+", "5b", "5b+", "5c", "5c+",
    "6a", "6a+", "6b", "6b+", "6c", "6c+",
    "7a", "7a+", "7b", "7b+", "7c", "7c+",
    "8a", "8a+", "8b", "8b+", "8c", "8c+",
    "9a", "9a+", "9b", "9b+", "9c",
]

YDS_GRADES = [
    "5.6", "5.7", "5.8", "5.9",
    "5.10a", "5.10b", "5.10c", "5.10d",
    "5.11a", "5.11b", "5.11c", "5.11d",
    "5.12a", "5.12b", "5.12c", "5.12d",
    "5.13a", "5.13b", "5.13c", "5.13d",
    "5.14a", "5.14b", "5.14c", "5.14d",
    "5.15a", "5.15b", "5.15c", "5.15d",
]

FONT_GRADES = [
    "4", "4+", "5", "5+",
    "6A", "6A+", "6B", "6B+", "6C", "6C+",
    "7A", "7A+", "7B", "7B+", "7C", "7C+",
    "8A", "8A+", "8B", "8B+", "8C", "8C+",
    "9A",
]

V_GRADES = ["VB"] + [f"V{i}" for i in range(0, 18)]

TERRAIN_STYLES = ("slab", "vertical", "overhang", "dynamic", "mixed")
CORE_TERRAIN_STYLES = ("slab", "vertical", "overhang", "dynamic")

FINGER_CATEGORIES = {"finger_max", "finger_pe", "finger_aerobic"}
GYM_STRENGTH_CATEGORIES = {"pull_max", "general_strength", "core"}
WALL_CLIMBING_CATEGORIES = {"power_boulder", "endurance_aerobic", "power_endurance"}
NON_LOAD_ROUTINE_CATEGORIES = {
    "warmup",
    "mobility_flexibility",
    "mobility",
    "mobility_static",
    "stretching",
    "antagonist_prehab",
    "prehab",
    "rehab",
    "mental_drill",
    "mental",
    "technique_drill",
    "technique",
    "tactics",
    "cooldown",
    "assessment",
}
WEIGHTED_LOAD_CATEGORIES = {"finger_max", "finger_pe", "pull_max", "general_strength"}
BODYWEIGHT_ONLY_PROTOCOL_IDS = {
    "nordic_posterior_chain",
    "general_strength_bodyweight_rings",
    "lockoff_isometric",
    "front_lever_progression_ladder",
    "scotts_killer_core",
    "core_climbing_tension",
    "wall_core_tension_drills",
    "tendon_hangs_long",
    "aerobic_cap_hangs",
    "min_edge_hang",
}
SKILL_MOBILITY_CATEGORIES = NON_LOAD_ROUTINE_CATEGORIES

MAX_BW_ADDED_RATIO = 0.60
MAX_HARD_FINGER_KG = 50.0
MAX_HARD_STRENGTH_KG = 60.0


def load_valid_protocol_ids() -> set[str]:
    raw = load_json_optional(PROTOCOLOS_PATH, [])
    if not isinstance(raw, list):
        return set()
    return {str(p["id"]) for p in raw if isinstance(p, dict) and p.get("id")}


def is_non_load_routine(protocol_id: str, category: str) -> bool:
    return (category or "").strip().lower() in NON_LOAD_ROUTINE_CATEGORIES


def is_weighted_load_protocol(protocol_id: str, category: str) -> bool:
    cat = (category or "").strip().lower()
    if cat in NON_LOAD_ROUTINE_CATEGORIES:
        return False
    if protocol_id in BODYWEIGHT_ONLY_PROTOCOL_IDS:
        return False
    return cat in WEIGHTED_LOAD_CATEGORIES


def parse_load_kg(raw: Any) -> float | None:
    if raw is None or isinstance(raw, bool):
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    if not isinstance(raw, str):
        return None
    text = raw.strip()
    if not text:
        return None
    m = re.search(r"([+-]?\d+(?:[.,]\d+)?)\s*kg\b", text, re.IGNORECASE)
    if m:
        try:
            return float(m.group(1).replace(",", "."))
        except ValueError:
            return None
    low = text.lower()
    if low in ("bw", "bodyweight", "peso corporal", "pc"):
        return 0.0
    m_bare = re.match(r"^([+-]?\d+(?:[.,]\d+)?)$", text)
    if m_bare:
        try:
            return float(m_bare.group(1).replace(",", "."))
        except ValueError:
            return None
    return None


def format_kg(val: float | None) -> str | None:
    if val is None:
        return None
    if abs(val) < 1e-9:
        return "0 kg"
    return f"{val:+g} kg"


# ---------------------------------------------------------------------------
# JSON & Timestamp Utilities
# ---------------------------------------------------------------------------

def load_json_optional(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
        fh.write("\n")


def canonical_json(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def parse_timestamp(value: Any) -> tuple[datetime, bool]:
    """Parse ISO-8601 or YYYY-MM-DD into (UTC datetime, has_time_component).

    Returns (datetime.min UTC, False) when absent or unparseable.
    """
    if not value or not isinstance(value, str):
        return (datetime.min.replace(tzinfo=timezone.utc), False)
    raw = value.strip()
    if not raw:
        return (datetime.min.replace(tzinfo=timezone.utc), False)
    try:
        if len(raw) == 10 and re.match(r"^\d{4}-\d{2}-\d{2}$", raw):
            dt = datetime.strptime(raw, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            return (dt, False)
        iso = raw[:-1] + "+00:00" if raw.endswith("Z") else raw
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        else:
            dt = dt.astimezone(timezone.utc)
        return (dt, True)
    except ValueError:
        return (datetime.min.replace(tzinfo=timezone.utc), False)


def extract_record_timestamp(item: dict[str, Any], entity: str) -> tuple[datetime, bool]:
    if entity == "logs":
        fields = ("loggedAt", "recordedAt", "date")
    elif entity == "sends":
        fields = ("recordedAt", "date")
    else:
        fields = ("recordedAt", "loggedAt", "date")
    for field in fields:
        if item.get(field):
            ts = parse_timestamp(item.get(field))
            if ts[0] != datetime.min.replace(tzinfo=timezone.utc):
                return ts
    return (datetime.min.replace(tzinfo=timezone.utc), False)


def record_dedup_key(item: dict[str, Any], entity: str) -> str:
    raw_id = item.get("id")
    if isinstance(raw_id, str) and raw_id.strip():
        return f"id:{raw_id.strip()}"

    if entity == "logs":
        parts = (
            str(item.get("planId") or ""),
            str(item.get("sessionId") or ""),
            str(item.get("weekNumber") or ""),
            str(item.get("loggedAt") or ""),
            str(item.get("status") or ""),
            str(item.get("actualDurationMinutes") or ""),
            str(item.get("rpe") or ""),
        )
    elif entity == "sends":
        parts = (
            str(item.get("date") or ""),
            str(item.get("discipline") or "").lower(),
            str(item.get("grade") or "").strip().lower(),
            str(item.get("style") or "").lower(),
            str(item.get("routeName") or "").strip().lower(),
            str(item.get("cragOrGym") or "").strip().lower(),
        )
    elif entity == "checkins":
        parts = (
            str(item.get("planId") or ""),
            str(item.get("weekNumber") or ""),
            str(item.get("recordedAt") or ""),
            str(item.get("overallGradeAF") or "").upper(),
        )
    elif entity == "benchmarks":
        parts = (
            str(item.get("profileId") or ""),
            str(item.get("recordedAt") or ""),
            str(item.get("testType") or ""),
            str(item.get("value") or ""),
        )
    else:
        parts = (canonical_json(item),)
    return "fallback:" + "|".join(parts)


def merge_collection(
    existing: list[dict[str, Any]],
    incoming: list[dict[str, Any]],
    entity: str,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Idempotently merge incoming records into existing without ever dropping records."""
    by_key: dict[str, dict[str, Any]] = {}
    original_by_key: dict[str, dict[str, Any]] = {}
    for rec in existing:
        if isinstance(rec, dict):
            key = record_dedup_key(rec, entity)
            by_key[key] = rec
            original_by_key[key] = rec

    incoming_count = 0
    for rec in incoming:
        if not isinstance(rec, dict):
            continue
        incoming_count += 1
        key = record_dedup_key(rec, entity)
        if key not in by_key:
            by_key[key] = rec
            continue

        current = by_key[key]
        if canonical_json(current) == canonical_json(rec):
            continue

        cur_ts = extract_record_timestamp(current, entity)
        inc_ts = extract_record_timestamp(rec, entity)

        # Newest timestamp wins; on equal timestamp with differing payload, incoming wins
        # (re-importing the exact same bundle yields canonical equality -> unchanged).
        # Always preserve multi-macrocycle planId & weekNumber faithfully when omitted on update.
        if inc_ts >= cur_ts:
            merged_rec = dict(rec)
            if entity in ("logs", "checkins"):
                if not merged_rec.get("planId") and current.get("planId"):
                    merged_rec["planId"] = current["planId"]
                if merged_rec.get("weekNumber") is None and current.get("weekNumber") is not None:
                    merged_rec["weekNumber"] = current["weekNumber"]
            by_key[key] = merged_rec

    added = sum(1 for k in by_key if k not in original_by_key)
    updated = sum(
        1
        for k in original_by_key
        if canonical_json(by_key[k]) != canonical_json(original_by_key[k])
    )
    unchanged = sum(
        1
        for k in original_by_key
        if canonical_json(by_key[k]) == canonical_json(original_by_key[k])
    )

    merged = sorted(
        by_key.values(),
        key=lambda r: (
            extract_record_timestamp(r, entity)[0],
            str(r.get("id") or ""),
        ),
    )
    stats = {
        "added": added,
        "updated": updated,
        "unchanged": unchanged,
        "incomingProcessed": incoming_count,
        "total": len(merged),
    }
    return merged, stats


# ---------------------------------------------------------------------------
# Grade Parsing & Pyramid Helpers
# ---------------------------------------------------------------------------

def detect_grade_ladder(grade: str, discipline: str, scale_hint: str | None = None) -> tuple[str, list[str], int] | None:
    raw = (grade or "").strip()
    if not raw:
        return None

    low = raw.lower()
    up = raw.upper()

    # YDS route grades (e.g. 5.12a, 5.10d, 5.9)
    yds_norm = low.replace("-", "a").replace("+", "d") if re.match(r"^5\.\d+[+-]$", low) else low
    if yds_norm in YDS_GRADES:
        return ("yds", YDS_GRADES, YDS_GRADES.index(yds_norm))

    # V-scale boulder grades (e.g. VB, V0..V17)
    if up in V_GRADES:
        return ("vscale", V_GRADES, V_GRADES.index(up))

    # Ambiguous French vs Font: disambiguate via discipline & scale_hint
    if discipline == "boulder" or scale_hint == "font":
        if up in FONT_GRADES:
            return ("font", FONT_GRADES, FONT_GRADES.index(up))
        if low in FRENCH_GRADES:
            return ("french", FRENCH_GRADES, FRENCH_GRADES.index(low))
    else:
        if low in FRENCH_GRADES:
            return ("french", FRENCH_GRADES, FRENCH_GRADES.index(low))
        if up in FONT_GRADES:
            return ("font", FONT_GRADES, FONT_GRADES.index(up))

    return None


def analyze_discipline_pyramid(
    sends: list[dict[str, Any]],
    discipline: str,
    scale_hint: str | None = None,
    months: int = 12,
) -> dict[str, Any]:
    now_utc = datetime.now(timezone.utc)
    min_dt = datetime.min.replace(tzinfo=timezone.utc)
    valid_protocol_ids = load_valid_protocol_ids()

    # Anchor rolling window to max(now_utc, latest_send_dt) so both live and simulated future timelines stay accurate
    send_dts = [
        parse_timestamp(s.get("date"))[0]
        for s in sends
        if isinstance(s, dict) and str(s.get("discipline") or "").lower() == discipline
    ]
    latest_send_dt = max((d for d in send_dts if d != min_dt), default=now_utc)
    ref_dt = max(now_utc, latest_send_dt)
    cutoff = ref_dt - timedelta(days=int(round(months * 30.4375))) if months > 0 else None

    filtered: list[tuple[dict[str, Any], str, list[str], int]] = []
    unparsed: list[str] = []

    for s in sends:
        if not isinstance(s, dict):
            continue
        if str(s.get("discipline") or "").lower() != discipline:
            continue
        if cutoff is not None:
            ts, _ = parse_timestamp(s.get("date"))
            if ts != min_dt and ts < cutoff:
                continue
        parsed = detect_grade_ladder(str(s.get("grade") or ""), discipline, scale_hint)
        if parsed is None:
            unparsed.append(str(s.get("grade") or ""))
            continue
        scale_name, ladder, idx = parsed
        filtered.append((s, scale_name, ladder, idx))

    if not filtered:
        return {
            "discipline": discipline,
            "totalSends": 0,
            "windowMonths": months,
            "shape": "insufficient_data",
            "diagnosis": f"No {discipline} sends recorded in the last {months} months." if months > 0 else f"No {discipline} sends recorded.",
            "tiers": [],
            "onsightRedpointGap": None,
            "terrainDistribution": {},
            "terrainFlags": [],
            "unparsedGrades": unparsed,
            "suggestedProtocolIds": [],
            "recommendedKbQueries": [
                r".\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis endurance_pyramid",
            ],
        }

    # Pick dominant scale in case mixed scales exist
    scale_counts = Counter(item[1] for item in filtered)
    dominant_scale = scale_counts.most_common(1)[0][0]
    scoped = [item for item in filtered if item[1] == dominant_scale]
    ladder = scoped[0][2]

    counts_by_idx = Counter(item[3] for item in scoped)
    peak_idx = max(counts_by_idx.keys())
    targets = [1, 2, 4, 8]
    tiers: list[dict[str, Any]] = []
    for offset, target in enumerate(targets):
        idx = peak_idx - offset
        label = ladder[idx] if 0 <= idx < len(ladder) else f"step_{idx}"
        actual = counts_by_idx.get(idx, 0)
        tiers.append({
            "tierLabel": f"peak-{offset}" if offset > 0 else "peak",
            "grade": label,
            "target": target,
            "actual": actual,
            "deficit": max(0, target - actual),
        })

    # Attempts on upper two tiers (peak & peak-1)
    upper_attempts = [
        int(s["attempts"])
        for s, _, _, idx in scoped
        if idx >= peak_idx - 1 and isinstance(s.get("attempts"), (int, float)) and s["attempts"] > 0
    ]
    avg_upper_attempts = round(sum(upper_attempts) / len(upper_attempts), 1) if upper_attempts else None

    total_sends = len(scoped)
    has_zero_gap = any(t["actual"] == 0 for t in tiers)
    base_complete = all(t["actual"] >= t["target"] for t in tiers)

    if total_sends < 3:
        shape = "insufficient_data"
        diagnosis = (
            f"Only {total_sends} {discipline} sends logged. Keep logging sends to populate "
            "the 1-2-4-8 pyramid (book_08 pp. 304-306)."
        )
    elif not base_complete or has_zero_gap:
        shape = "steep_or_gapped"
        missing_str = ", ".join(
            f"{t['grade']} (need +{t['deficit']})" for t in tiers if t["deficit"] > 0
        )
        diagnosis = (
            f"Steep/gapped 1-2-4-8 pyramid under peak {ladder[peak_idx]}: missing base volume in "
            f"{missing_str}. Do NOT force a new peak grade yet; consolidate base tiers first "
            "(book_08 pp. 304-306)."
        )
    elif avg_upper_attempts is not None and avg_upper_attempts > 8.0:
        shape = "flat_plateau"
        diagnosis = (
            f"Full 1-2-4-8 base at peak {ladder[peak_idx]}, but high upper-tier effort "
            f"(avg {avg_upper_attempts} attempts > 8). Plateau signal — target style/energy limiters "
            "(book_08 pp. 304-306)."
        )
    else:
        shape = "flat_ready_to_push"
        diagnosis = (
            f"Solid 1-2-4-8 base consolidated under {ladder[peak_idx]} "
            f"(avg upper attempts: {avg_upper_attempts if avg_upper_attempts is not None else 'n/a'}). "
            "Ready to step up +1 subgrade / open a new peak project (book_08 pp. 304-306)."
        )

    # Onsight vs Redpoint Gap (book_06 & book_08)
    os_indices = [idx for s, _, _, idx in scoped if str(s.get("style") or "").lower() == "onsight"]
    os_or_flash_indices = [
        idx for s, _, _, idx in scoped if str(s.get("style") or "").lower() in ("onsight", "flash")
    ]
    rp_indices = [idx for s, _, _, idx in scoped if str(s.get("style") or "").lower() == "redpoint"]

    max_os_idx = max(os_indices) if os_indices else None
    max_os_flash_idx = max(os_or_flash_indices) if os_or_flash_indices else None
    max_rp_idx = max(rp_indices) if rp_indices else peak_idx

    ref_os_idx = max_os_idx if max_os_idx is not None else max_os_flash_idx
    ref_os_tag = "OS" if max_os_idx is not None else "FL"
    gap_steps = (max_rp_idx - ref_os_idx) if ref_os_idx is not None else None
    wide_threshold = 4 if discipline == "route" else 3

    if gap_steps is None:
        gap_status = "no_onsight_data"
        gap_note = "No onsight/flash sends logged yet — log onsights to measure tactical/mental gap."
    elif gap_steps >= wide_threshold:
        gap_status = "wide_gap"
        gap_note = (
            f"Wide onsight-to-redpoint gap ({gap_steps} steps: {ladder[ref_os_idx]} {ref_os_tag} vs "
            f"{ladder[max_rp_idx]} RP). Indicates route-reading, pacing, hesitation, or fall-commitment "
            "limiter (book_06; book_08 pp. 304-306)."
        )
    elif gap_steps <= 1 and not rp_indices:
        gap_status = "under_projecting"
        gap_note = (
            f"Narrow gap ({gap_steps} step) with 0 redpoint sends. Consider structured limit projecting "
            "to raise peak physical/technical ceiling."
        )
    else:
        gap_status = "balanced"
        gap_note = (
            f"Balanced onsight-to-redpoint gap ({gap_steps} steps: {ladder[ref_os_idx]} {ref_os_tag} vs "
            f"{ladder[max_rp_idx]} RP)."
        )

    gap_info = {
        "maxOnsightGrade": ladder[max_os_idx] if max_os_idx is not None else None,
        "maxOnsightOrFlashGrade": ladder[max_os_flash_idx] if max_os_flash_idx is not None else None,
        "maxRedpointOrPeakGrade": ladder[max_rp_idx],
        "gapSteps": gap_steps,
        "status": gap_status,
        "note": gap_note,
    }

    # Terrain Style Asymmetry
    style_counts = Counter(
        str(s.get("terrainStyle") or "unspecified").lower() for s in (item[0] for item in scoped)
    )
    tagged_total = sum(v for k, v in style_counts.items() if k in TERRAIN_STYLES)
    terrain_dist: dict[str, dict[str, Any]] = {}
    terrain_flags: list[str] = []

    for st in TERRAIN_STYLES:
        c = style_counts.get(st, 0)
        pct = round((c / tagged_total) * 100, 1) if tagged_total > 0 else 0.0
        terrain_dist[st] = {"count": c, "pct": pct}

    if tagged_total >= 5:
        for st in CORE_TERRAIN_STYLES:
            pct = terrain_dist[st]["pct"]
            if pct < 10.0:
                terrain_flags.append(f"underrepresented:{st} ({pct}%)")
            elif pct > 60.0:
                terrain_flags.append(f"overconcentrated:{st} ({pct}%)")
    elif tagged_total == 0:
        terrain_flags.append("no_terrain_style_tags")

    # Recommended exact query_coach_kb.py queries & verified protocol IDs (checked against protocolos.json)
    queries: list[str] = []
    candidate_protocol_ids: list[str] = []

    def add_proto_suggestion(pid: str, emit_show: bool = False) -> None:
        if valid_protocol_ids and pid not in valid_protocol_ids:
            return
        if pid not in candidate_protocol_ids:
            candidate_protocol_ids.append(pid)
        if emit_show:
            queries.append(rf".\.venv\Scripts\python.exe scripts/query_coach_kb.py show {pid}")

    if shape == "steep_or_gapped":
        queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --category endurance_aerobic")
        queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --category technique_drill")
        add_proto_suggestion("boulder_pyramids")
        add_proto_suggestion("arc_aerobic_cap")
        add_proto_suggestion("boulder_pyramids_1_2_4_8")
    elif shape == "flat_plateau":
        queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --domain plateaus")
        queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis endurance_pyramid")
        add_proto_suggestion("max_hang_7_10s")
        add_proto_suggestion("threshold_intervals")
        add_proto_suggestion("lead_route_intervals" if discipline == "route" else "boulder_4x4_pe")
    elif shape == "flat_ready_to_push":
        queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --category power_boulder")
        add_proto_suggestion("limit_bouldering")
        add_proto_suggestion("lead_route_intervals" if discipline == "route" else "board_hard_session")

    if gap_status == "wide_gap":
        queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --category mental_drill")
        add_proto_suggestion("drill_redpoint_onsight_tactics", emit_show=True)
        add_proto_suggestion("mental_progressive_falling")
        add_proto_suggestion("mental_visualization_dual_mode")
    elif gap_status == "under_projecting":
        queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --category power_boulder")
        add_proto_suggestion("limit_bouldering")
        add_proto_suggestion("boulder_pyramids")

    for flag in terrain_flags:
        if flag.startswith("underrepresented:slab"):
            queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --category technique --search slab")
            add_proto_suggestion("drill_footwork_precision_edging", emit_show=True)
            add_proto_suggestion("drill_silent_feet_glue_hands")
        elif flag.startswith("underrepresented:overhang"):
            queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --category core")
            add_proto_suggestion("drill_twist_flag_dropknee", emit_show=True)
            add_proto_suggestion("core_climbing_tension")
        elif flag.startswith("underrepresented:dynamic"):
            add_proto_suggestion("drill_inward_arcs_dynos", emit_show=True)
            add_proto_suggestion("one_arm_lunging_feet_on")
        elif flag.startswith("underrepresented:vertical"):
            add_proto_suggestion("drill_straight_arms_press", emit_show=True)
            add_proto_suggestion("drill_hover_lockoff_control")

    if not queries:
        queries.append(r".\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis endurance_pyramid")

    # Deduplicate queries preserving order
    dedup_queries = list(dict.fromkeys(queries))

    return {
        "discipline": discipline,
        "scale": dominant_scale,
        "windowMonths": months,
        "totalSends": total_sends,
        "peakGrade": ladder[peak_idx],
        "avgUpperTierAttempts": avg_upper_attempts,
        "shape": shape,
        "diagnosis": diagnosis,
        "tiers": tiers,
        "onsightRedpointGap": gap_info,
        "terrainDistribution": terrain_dist,
        "terrainTaggedCount": tagged_total,
        "terrainFlags": terrain_flags,
        "unparsedGrades": unparsed,
        "suggestedProtocolIds": candidate_protocol_ids,
        "recommendedKbQueries": dedup_queries,
    }


# ---------------------------------------------------------------------------
# Progression Report Logic (unified_schema.md §9.4)
# ---------------------------------------------------------------------------

def build_protocol_catalog(plan: dict[str, Any] | None) -> tuple[dict[str, dict[str, Any]], dict[str, list[dict[str, Any]]]]:
    """Return (protocol_meta_by_id, plan_blocks_by_session_id)."""
    proto_meta: dict[str, dict[str, Any]] = {}
    if PROTOCOLOS_PATH.exists():
        raw_protos = load_json_optional(PROTOCOLOS_PATH, [])
        if isinstance(raw_protos, list):
            for p in raw_protos:
                if isinstance(p, dict) and p.get("id"):
                    proto_meta[p["id"]] = {
                        "name": p.get("name") or p["id"],
                        "category": p.get("category") or "unknown",
                        "sets": p.get("sets"),
                        "intensityPrescription": p.get("intensityPrescription") or "",
                        "highTendonLoad": bool(p.get("highTendonLoad", False)),
                    }

    blocks_by_session: dict[str, list[dict[str, Any]]] = {}
    if isinstance(plan, dict):
        for micro in plan.get("microcycles") or []:
            if not isinstance(micro, dict):
                continue
            for sess in micro.get("sessions") or []:
                if not isinstance(sess, dict) or not sess.get("id"):
                    continue
                sid = str(sess["id"])
                blocks = sess.get("blocks") or []
                blocks_by_session[sid] = [b for b in blocks if isinstance(b, dict)]
                for b in blocks:
                    if isinstance(b, dict) and b.get("protocolId"):
                        pid = str(b["protocolId"])
                        existing = proto_meta.get(pid, {})
                        proto_meta[pid] = {
                            "name": b.get("name") or existing.get("name") or pid,
                            "category": b.get("category") or existing.get("category") or "unknown",
                            "sets": b.get("sets") if b.get("sets") is not None else existing.get("sets"),
                            "intensityPrescription": b.get("intensityPrescription") or existing.get("intensityPrescription") or "",
                            "highTendonLoad": existing.get("highTendonLoad", bool(sess.get("highTendonLoad", False))),
                        }

    return proto_meta, blocks_by_session


def progression_delta_for_category(category: str, protocol_id: str = "") -> str:
    if is_non_load_routine(protocol_id, category):
        return "Mantener rutina (bloque sin carga externa en kg; priorizar calidad técnica, ROM y control)."
    if protocol_id in BODYWEIGHT_ONLY_PROTOCOL_IDS or category == "core":
        return "+1–2 reps controladas o progresión de palanca corporal manteniendo técnica limpia (VL20 / RIR 2–3; book_04/07)."
    if category in FINGER_CATEGORIES:
        return "+1–1.5 kg lastre (o -1–2 mm en MED; respetar techo <=60% PC / <=50 kg y regla ±15°, book_01/02/04)."
    if category in GYM_STRENGTH_CATEGORIES:
        return "+2.5 kg lastre (mantener VL20 / RIR 2–3 y techo <=60% PC / <=60 kg, nunca al fallo; book_04/07)."
    if category in WALL_CLIMBING_CATEGORIES:
        return "+1 subgrado / mayor densidad o +1 repetición limpia manteniendo calidad de pies (book_01/04/08)."
    if category == "campus":
        return "Mantener VL20 estricto; progresar distancia o +1 rep limpia solo con 0 molestia articular (book_04)."
    return "+2.5%–5% dificultad o +1 repetición de calidad manteniendo RPE <=8.5."


def _entry_pain_and_clean_status(entry: dict[str, Any], prescribed_sets: Any) -> dict[str, Any]:
    log = entry["log"]
    pain_values = [
        float(log.get(k) or 0)
        for k in ("fingerPain", "elbowPain", "shoulderPain", "lowerBackKneePain")
    ]
    if log.get("pain24hFollowUp") is not None:
        pain_values.append(float(log["pain24hFollowUp"]))
    max_pain = max(pain_values) if pain_values else 0.0
    pain_24h_failed = log.get("painBackToBaseline24h") is False
    session_grade = str(log.get("sessionGrade") or "").upper()
    status = str(log.get("status") or "completed").lower()
    rpe = float(log.get("rpe") or 0)
    block_completed = bool(entry.get("completed", status == "completed"))
    completed_sets = log.get("completedSets")
    sets_short = (
        isinstance(completed_sets, (int, float))
        and isinstance(prescribed_sets, (int, float))
        and completed_sets < prescribed_sets
    )
    is_pain_deload = max_pain >= 3 or pain_24h_failed
    is_clean = (
        status == "completed"
        and block_completed
        and not sets_short
        and rpe <= 8.5
        and max_pain <= 1
        and not pain_24h_failed
        and session_grade not in ("C", "D", "F")
    )
    return {
        "max_pain": max_pain,
        "pain_24h_failed": pain_24h_failed,
        "session_grade": session_grade,
        "status": status,
        "rpe": rpe,
        "block_completed": block_completed,
        "completed_sets": completed_sets,
        "sets_short": sets_short,
        "is_pain_deload": is_pain_deload,
        "is_clean": is_clean,
    }


def evaluate_protocol_progression(
    protocol_id: str,
    meta: dict[str, Any],
    history: list[dict[str, Any]],
    global_deload_flag: bool,
    global_deload_reason: str | None,
    body_weight_kg: float = 70.0,
) -> dict[str, Any]:
    latest_entry = history[-1]
    log = latest_entry["log"]
    category = meta.get("category", "unknown")
    name = latest_entry.get("title") or meta.get("name") or protocol_id
    prescribed_sets = meta.get("sets")

    st = _entry_pain_and_clean_status(latest_entry, prescribed_sets)
    max_pain = st["max_pain"]
    pain_24h_failed = st["pain_24h_failed"]
    session_grade = st["session_grade"]
    status = st["status"]
    rpe = st["rpe"]
    block_completed = st["block_completed"]
    completed_sets = st["completed_sets"]
    sets_short = st["sets_short"]

    weighted = is_weighted_load_protocol(protocol_id, category)
    routine_only = is_non_load_routine(protocol_id, category)

    raw_load_used = latest_entry.get("loadUsed")
    current_load_kg = parse_load_kg(raw_load_used) if weighted else None
    last_load_display = raw_load_used if raw_load_used else (format_kg(current_load_kg) if current_load_kg is not None else None)

    # Non-load categories (warmup, mobility, prehab, rehab, mental, tactics, cooldown, technique, assessment)
    if routine_only:
        reasons: list[str] = [f"non-load routine category ({category})"]
        if max_pain >= 3 or pain_24h_failed or session_grade in ("D", "F") or global_deload_flag:
            if max_pain >= 3:
                reasons.append(f"maxPain={max_pain:g}/10")
            if pain_24h_failed:
                reasons.append("painBackToBaseline24h=false")
            if session_grade in ("D", "F"):
                reasons.append(f"sessionGrade={session_grade}")
            if global_deload_flag and global_deload_reason:
                reasons.append(global_deload_reason)
            guidance = (
                "Mantener rutina en rango sin dolor (<=2/10); priorizar movilidad suave, prehab y recuperación "
                "sin prescripción de sobrecarga/descarga en kg."
            )
        else:
            guidance = (
                "Mantener rutina (bloque sin carga externa en kg; priorizar calidad técnica, ROM y control)."
            )
        return {
            "protocolId": protocol_id,
            "name": name,
            "category": category,
            "lastLoggedAt": log.get("loggedAt"),
            "lastLoadUsed": last_load_display,
            "recommendedLoadKg": None,
            "cleanSessionsAtCurrentLoad": None,
            "ceilingKg": None,
            "lastRpe": rpe,
            "maxPain": max_pain,
            "sessionGrade": session_grade or None,
            "action": "ROUTINE",
            "reasons": reasons,
            "nextSessionGuidance": guidance,
        }

    # Physiological load ceiling for weighted protocols: <= +60% BW and <= 50/60 kg
    hard_cap = MAX_HARD_FINGER_KG if category in FINGER_CATEGORIES else MAX_HARD_STRENGTH_KG
    ceiling_kg = round(min(body_weight_kg * MAX_BW_ADDED_RATIO, hard_cap, MAX_HARD_STRENGTH_KG), 1) if weighted else None

    reasons = []
    if max_pain >= 3:
        reasons.append(f"maxPain={max_pain:g}/10 (>=3)")
    if pain_24h_failed:
        reasons.append("painBackToBaseline24h=false")
    if session_grade in ("D", "F"):
        reasons.append(f"sessionGrade={session_grade}")
    if global_deload_flag and global_deload_reason:
        reasons.append(global_deload_reason)

    # Count consecutive pain deloads for clinical escalation
    consecutive_pain_deloads = 0
    for h in reversed(history):
        if _entry_pain_and_clean_status(h, prescribed_sets)["is_pain_deload"]:
            consecutive_pain_deloads += 1
        else:
            break

    recommended_load_kg: float | None = current_load_kg
    clean_streak: int | None = None

    if reasons:
        action = "DELOAD"
        if weighted and current_load_kg is not None:
            total_load = max(body_weight_kg + current_load_kg, 20.0)
            deload_delta = max(2.5, round(total_load * 0.10, 1))
            floor_kg = 0.0 if current_load_kg >= 0 else -15.0
            next_kg = round(max(floor_kg, current_load_kg - deload_delta), 1)
            recommended_load_kg = next_kg
            guidance = (
                f"Descargar -10% (-{deload_delta:g} kg -> {format_kg(next_kg)}) y -1 serie "
                "(eliminar highTendonLoad si dolor >=4/10; book_01 p. 534, book_07 pp. 95-96)."
            )
        else:
            recommended_load_kg = None
            guidance = (
                "Descargar volumen -10% a -20% / -1 serie / bajar intensidad "
                "(eliminar highTendonLoad si dolor >=4/10; book_01 p. 534, book_07 pp. 95-96)."
            )
        if consecutive_pain_deloads >= 2:
            reasons.append(f"consecutivePainDeloads={consecutive_pain_deloads} (>=2)")
            guidance += " ALERTA CLÍNICA: >=2 sesiones consecutivas con dolor/fallo 24h -> PARAR carga y derivar a fisioterapeuta/médico."
    elif rpe > 9.5:
        action = "HOLD_TRIM"
        reasons.append(f"RPE={rpe:g} (>9.5 technical overshoot)")
        guidance = "Mantener carga estable y recortar -1 serie en la próxima sesión para recuperar VL20 / RIR 2–3 (book_04/07)."
    elif (
        (8.5 < rpe <= 9.5)
        or max_pain == 2
        or status != "completed"
        or not block_completed
        or sets_short
        or session_grade == "C"
    ):
        action = "HOLD"
        if 8.5 < rpe <= 9.5:
            reasons.append(f"RPE={rpe:g} (9.0-9.5 consolidation zone)")
        if max_pain == 2:
            reasons.append("maxPain=2/10 (watch closely)")
        if status != "completed" or not block_completed:
            reasons.append(f"incomplete (status={status}, blockCompleted={block_completed})")
        if sets_short:
            reasons.append(f"completedSets={completed_sets} < prescribed={prescribed_sets}")
        if session_grade == "C":
            reasons.append("sessionGrade=C")
        guidance = "Mantener carga y series estables; consolidar técnica limpia y velocidad antes del siguiente salto (book_02/04)."
    else:
        # Clean session: enforce real 2-session consolidation at current load before bumping
        clean_streak = 0
        for h in reversed(history):
            hst = _entry_pain_and_clean_status(h, prescribed_sets)
            if not hst["is_clean"]:
                break
            if weighted and current_load_kg is not None:
                h_kg = parse_load_kg(h.get("loadUsed"))
                if h_kg is None or abs(h_kg - current_load_kg) > 0.25:
                    break
            clean_streak += 1

        if clean_streak < 2:
            action = "HOLD"
            reasons.append(
                f"RPE={rpe:g} (<=8.5), maxPain={max_pain:g} (<=1), completed; consolidation {clean_streak}/2 clean sessions before bumping"
            )
            load_label = format_kg(current_load_kg) if current_load_kg is not None else "carga actual"
            guidance = (
                f"Consolidar {load_label} 1 sesión limpia más ({clean_streak}/2 sesiones limpias; "
                "regla Feehally/López >=2 sesiones antes de subir carga, book_02/04)."
            )
        elif weighted and current_load_kg is not None and ceiling_kg is not None:
            if current_load_kg >= ceiling_kg:
                action = "HOLD"
                recommended_load_kg = ceiling_kg
                reasons.append(
                    f"physiological ceiling reached ({format_kg(current_load_kg)} >= +{ceiling_kg:g} kg / 60% BW)"
                )
                guidance = (
                    f"Techo fisiológico de lastre alcanzado (+{ceiling_kg:g} kg; <=60% PC / <=60 kg). "
                    "No añadir más kg; progresar reduciendo regleta (-2 mm), trabajo a 1 brazo asistido o transferencia a muro (book_02/04)."
                )
            else:
                action = "PROGRESS"
                if category in FINGER_CATEGORIES:
                    step_kg = 0.5 if current_load_kg >= body_weight_kg * 0.45 else 1.5
                else:
                    step_kg = 1.0 if current_load_kg >= body_weight_kg * 0.50 else 2.5
                next_kg = round(min(current_load_kg + step_kg, ceiling_kg), 1)
                delta_kg = round(next_kg - current_load_kg, 1)
                recommended_load_kg = next_kg
                reasons.append(
                    f"RPE={rpe:g} (<=8.5), maxPain={max_pain:g} (<=1), {clean_streak} clean sessions consolidated at {format_kg(current_load_kg)}"
                )
                guidance = (
                    f"Progresar +{delta_kg:g} kg -> {format_kg(next_kg)} "
                    f"(techo +{ceiling_kg:g} kg; {clean_streak} sesiones consolidadas; book_01/02/04)."
                )
        else:
            action = "PROGRESS"
            recommended_load_kg = None
            reasons.append(
                f"RPE={rpe:g} (<=8.5), maxPain={max_pain:g} (<=1), {clean_streak} clean sessions consolidated"
            )
            guidance = progression_delta_for_category(category, protocol_id)

    return {
        "protocolId": protocol_id,
        "name": name,
        "category": category,
        "lastLoggedAt": log.get("loggedAt"),
        "lastLoadUsed": last_load_display,
        "recommendedLoadKg": recommended_load_kg,
        "cleanSessionsAtCurrentLoad": clean_streak,
        "ceilingKg": ceiling_kg,
        "lastRpe": rpe,
        "maxPain": max_pain,
        "sessionGrade": session_grade or None,
        "action": action,
        "reasons": reasons,
        "nextSessionGuidance": guidance,
    }


def compute_progression_report(training_dir: Path) -> dict[str, Any]:
    logs = load_json_optional(training_dir / "logs.json", [])
    plan = load_json_optional(training_dir / "plan.json", None)
    checkins = load_json_optional(training_dir / "checkins.json", [])
    profile = load_json_optional(training_dir / "profile.json", {})

    if not isinstance(logs, list):
        logs = []
    if not isinstance(checkins, list):
        checkins = []
    if not isinstance(profile, dict):
        profile = {}

    raw_bw = profile.get("bodyWeightKg")
    body_weight_kg = float(raw_bw) if isinstance(raw_bw, (int, float)) and raw_bw > 20 else 70.0
    active_plan_id = plan.get("id") if isinstance(plan, dict) else None

    proto_meta, blocks_by_session = build_protocol_catalog(plan if isinstance(plan, dict) else None)

    # Check global check-in & recent log clinical triggers
    global_alerts: list[str] = []
    global_deload_flag = False
    global_deload_reason: str | None = None

    sorted_checkins = sorted(
        [c for c in checkins if isinstance(c, dict)],
        key=lambda c: extract_record_timestamp(c, "checkins")[0],
    )
    if sorted_checkins:
        latest_ci = sorted_checkins[-1]
        ci_grade = str(latest_ci.get("overallGradeAF") or "").upper()
        if ci_grade in ("D", "F"):
            global_deload_flag = True
            global_deload_reason = f"latestCheckInGrade={ci_grade} (W{latest_ci.get('weekNumber')})"
            global_alerts.append(
                f"Weekly check-in W{latest_ci.get('weekNumber')} rated {ci_grade} -> mandatory deload/load cut (book_07 pp. 95-96)."
            )
        if latest_ci.get("pain24hIssues") is True:
            global_deload_flag = True
            global_deload_reason = global_deload_reason or f"checkInPain24hIssues=true (W{latest_ci.get('weekNumber')})"
            global_alerts.append(
                f"Weekly check-in W{latest_ci.get('weekNumber')} flagged 24h pain issues -> deload & apply reglas_lesiones.json (book_01 p. 534)."
            )

    sorted_logs = sorted(
        [l for l in logs if isinstance(l, dict)],
        key=lambda l: extract_record_timestamp(l, "logs")[0],
    )

    # Detect >2 consecutive 'C' grades in recent sessions
    recent_grades = [
        str(l.get("sessionGrade") or "").upper()
        for l in sorted_logs[-3:]
        if l.get("sessionGrade")
    ]
    if len(recent_grades) == 3 and all(g == "C" for g in recent_grades):
        global_deload_flag = True
        global_deload_reason = global_deload_reason or "3 consecutive C sessions"
        global_alerts.append("3 consecutive 'C' session grades -> autonomic fatigue deload trigger (book_07 p. 96).")

    # Build full chronological history per protocolId without bleeding session addedWeightKg onto bodyweight/unrelated blocks
    history_by_protocol: dict[str, list[dict[str, Any]]] = {}

    def resolve_fallback_added_weight(log_obj: dict[str, Any], candidate_pids: list[tuple[str, str]]) -> set[str]:
        """Return the set of protocolIds in this session eligible to inherit session-level addedWeightKg."""
        if log_obj.get("addedWeightKg") is None:
            return set()
        weighted_candidates = [pid for pid, cat in candidate_pids if is_weighted_load_protocol(pid, cat)]
        if len(weighted_candidates) == 1:
            return {weighted_candidates[0]}
        if len(weighted_candidates) > 1:
            # Prefer specific finger_max / pull_max primary weighted protocols rather than bleeding across all blocks
            primary = [
                pid for pid, cat in candidate_pids
                if pid in weighted_candidates and cat in ("finger_max", "finger_pe", "pull_max")
            ]
            if len(primary) == 1:
                return {primary[0]}
        return set()

    for log in sorted_logs:
        entries = log.get("exerciseEntries")
        if isinstance(entries, list) and entries:
            valid_entries = [e for e in entries if isinstance(e, dict) and e.get("protocolId")]
            any_explicit_load = any(bool(e.get("loadUsed")) for e in valid_entries)
            cand_pairs = [
                (str(e["protocolId"]), proto_meta.get(str(e["protocolId"]), {}).get("category", "unknown"))
                for e in valid_entries
            ]
            eligible_for_session_kg = set() if any_explicit_load else resolve_fallback_added_weight(log, cand_pairs)

            for e in valid_entries:
                pid = str(e["protocolId"])
                explicit_load = e.get("loadUsed")
                if not explicit_load and pid in eligible_for_session_kg and log.get("addedWeightKg") is not None:
                    resolved_load = format_kg(float(log["addedWeightKg"]))
                else:
                    resolved_load = explicit_load
                history_by_protocol.setdefault(pid, []).append(
                    {
                        "log": log,
                        "title": e.get("title"),
                        "completed": bool(e.get("completed", log.get("status") == "completed")),
                        "loadUsed": resolved_load,
                    }
                )
        else:
            sid = str(log.get("sessionId") or "")
            log_plan_id = log.get("planId")
            # Avoid mapping historical M1 logs onto M2 blocks when planId differs
            can_map_plan = not (active_plan_id and log_plan_id and log_plan_id != active_plan_id)
            planned_blocks = (blocks_by_session.get(sid) or []) if can_map_plan else []
            if planned_blocks:
                cand_pairs = [
                    (
                        str(b.get("protocolId") or ""),
                        str(b.get("category") or proto_meta.get(str(b.get("protocolId") or ""), {}).get("category", "unknown")),
                    )
                    for b in planned_blocks
                    if b.get("protocolId")
                ]
                eligible_for_session_kg = resolve_fallback_added_weight(log, cand_pairs)
                for b in planned_blocks:
                    pid = str(b.get("protocolId") or "")
                    if not pid:
                        continue
                    resolved_load = (
                        format_kg(float(log["addedWeightKg"]))
                        if pid in eligible_for_session_kg and log.get("addedWeightKg") is not None
                        else None
                    )
                    history_by_protocol.setdefault(pid, []).append(
                        {
                            "log": log,
                            "title": b.get("name"),
                            "completed": log.get("status") == "completed",
                            "loadUsed": resolved_load,
                        }
                    )
            else:
                pid = sid or "free_session"
                cat = proto_meta.get(pid, {}).get("category", "unknown")
                resolved_load = (
                    format_kg(float(log["addedWeightKg"]))
                    if is_weighted_load_protocol(pid, cat) and log.get("addedWeightKg") is not None
                    else None
                )
                history_by_protocol.setdefault(pid, []).append(
                    {
                        "log": log,
                        "title": f"Session ({pid})",
                        "completed": log.get("status") == "completed",
                        "loadUsed": resolved_load,
                    }
                )

    recommendations: list[dict[str, Any]] = []
    for pid, history in sorted(history_by_protocol.items()):
        meta = proto_meta.get(pid, {"name": pid, "category": "unknown", "sets": None})
        recommendations.append(
            evaluate_protocol_progression(
                pid,
                meta,
                history,
                global_deload_flag,
                global_deload_reason,
                body_weight_kg=body_weight_kg,
            )
        )

    # Identify planned protocols with no logged history yet
    planned_ids: list[str] = []
    if isinstance(plan, dict):
        seen: set[str] = set()
        for micro in plan.get("microcycles") or []:
            for sess in (micro.get("sessions") or []):
                for b in (sess.get("blocks") or []):
                    pid = b.get("protocolId")
                    if pid and pid not in seen:
                        seen.add(pid)
                        planned_ids.append(pid)

    unlogged_planned = [
        {
            "protocolId": pid,
            "name": proto_meta.get(pid, {}).get("name", pid),
            "category": proto_meta.get(pid, {}).get("category", "unknown"),
            "intensityPrescription": proto_meta.get(pid, {}).get("intensityPrescription", ""),
        }
        for pid in planned_ids
        if pid not in history_by_protocol
    ]

    return {
        "logsAnalyzed": len(sorted_logs),
        "checkinsAnalyzed": len(sorted_checkins),
        "planId": active_plan_id,
        "bodyWeightKg": body_weight_kg,
        "globalAlerts": global_alerts,
        "protocolRecommendations": recommendations,
        "unloggedPlannedProtocolsCount": len(unlogged_planned),
        "unloggedPlannedProtocolsSample": unlogged_planned[:10],
    }


# ---------------------------------------------------------------------------
# Subcommand Handlers
# ---------------------------------------------------------------------------

def cmd_export(args: argparse.Namespace) -> int:
    tdir = Path(args.training_dir).resolve()
    out_path = Path(args.out).resolve()

    profile = load_json_optional(tdir / "profile.json", None)
    benchmarks = load_json_optional(tdir / "benchmarks.json", None)
    plan = load_json_optional(tdir / "plan.json", None)
    logs = load_json_optional(tdir / "logs.json", [])
    sends = load_json_optional(tdir / "sends.json", [])
    checkins = load_json_optional(tdir / "checkins.json", [])

    bundle: dict[str, Any] = {
        "schemaVersion": SCHEMA_VERSION,
        "bundleVersion": BUNDLE_VERSION,
        "exportedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": args.source,
    }
    if isinstance(profile, dict):
        bundle["profile"] = profile
    if isinstance(benchmarks, list):
        bundle["benchmarks"] = benchmarks
    if isinstance(plan, dict):
        bundle["plan"] = plan
    bundle["logs"] = logs if isinstance(logs, list) else []
    bundle["sends"] = sends if isinstance(sends, list) else []
    bundle["checkins"] = checkins if isinstance(checkins, list) else []

    write_json(out_path, bundle)

    summary = {
        "out": str(out_path),
        "schemaVersion": SCHEMA_VERSION,
        "bundleVersion": BUNDLE_VERSION,
        "source": args.source,
        "profileIncluded": "profile" in bundle,
        "planIncluded": "plan" in bundle,
        "counts": {
            "benchmarks": len(bundle.get("benchmarks", [])),
            "logs": len(bundle["logs"]),
            "sends": len(bundle["sends"]),
            "checkins": len(bundle["checkins"]),
        },
    }
    if args.json:
        print(json.dumps(summary, indent=2, ensure_ascii=False))
    else:
        print(f"[EXPORT OK] Wrote CoachSyncBundleV2 (v{BUNDLE_VERSION}) -> {out_path}")
        print(
            f"  profile={'yes' if summary['profileIncluded'] else 'no'} | "
            f"plan={'yes' if summary['planIncluded'] else 'no'} | "
            f"benchmarks={summary['counts']['benchmarks']} | "
            f"logs={summary['counts']['logs']} | "
            f"sends={summary['counts']['sends']} | "
            f"checkins={summary['counts']['checkins']}"
        )
    return 0


def cmd_import(args: argparse.Namespace) -> int:
    tdir = Path(args.training_dir).resolve()
    bundle_path = Path(args.bundle).resolve()

    if not bundle_path.exists():
        print(f"ERROR: Bundle file not found: {bundle_path}", file=sys.stderr)
        return 1

    try:
        with bundle_path.open("r", encoding="utf-8") as fh:
            bundle = json.load(fh)
    except json.JSONDecodeError as exc:
        print(f"ERROR: Invalid JSON in bundle {bundle_path}: {exc}", file=sys.stderr)
        return 1

    if not isinstance(bundle, dict):
        print("ERROR: Bundle root must be a JSON object.", file=sys.stderr)
        return 1

    report: dict[str, Any] = {
        "bundlePath": str(bundle_path),
        "source": bundle.get("source"),
        "bundleVersion": bundle.get("bundleVersion"),
        "dryRun": bool(args.dry_run),
        "collections": {},
        "profile": "absent",
        "plan": "absent",
    }

    for entity, filename in (
        ("logs", "logs.json"),
        ("sends", "sends.json"),
        ("checkins", "checkins.json"),
        ("benchmarks", "benchmarks.json"),
    ):
        target_path = tdir / filename
        existing = load_json_optional(target_path, [])
        if not isinstance(existing, list):
            existing = []
        incoming = bundle.get(entity)
        if not isinstance(incoming, list):
            incoming = []

        merged, stats = merge_collection(existing, incoming, entity)
        report["collections"][entity] = stats
        if not args.dry_run and (stats["added"] > 0 or stats["updated"] > 0 or not target_path.exists()):
            write_json(target_path, merged)

    # Optional profile / plan application (protected by explicit flags)
    for field, flag, filename in (
        ("profile", args.apply_profile, "profile.json"),
        ("plan", args.apply_plan, "plan.json"),
    ):
        incoming_obj = bundle.get(field)
        if isinstance(incoming_obj, dict):
            target_path = tdir / filename
            existing_obj = load_json_optional(target_path, None)
            if not flag:
                report[field] = "skipped (pass --apply-" + field + " to apply)"
            elif existing_obj is not None and canonical_json(existing_obj) == canonical_json(incoming_obj):
                report[field] = "unchanged"
            else:
                if not args.dry_run:
                    write_json(target_path, incoming_obj)
                report[field] = "updated"

    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        prefix = "[IMPORT DRY-RUN]" if args.dry_run else "[IMPORT OK]"
        print(f"{prefix} {bundle_path} (source={report['source']}, bundleVersion={report['bundleVersion']})")
        for entity, st in report["collections"].items():
            print(
                f"  {entity:10s}: +{st['added']} added | ~{st['updated']} updated | "
                f"={st['unchanged']} unchanged | total={st['total']}"
            )
        print(f"  profile   : {report['profile']}")
        print(f"  plan      : {report['plan']}")
    return 0


def cmd_pyramid_report(args: argparse.Namespace) -> int:
    tdir = Path(args.training_dir).resolve()
    sends = load_json_optional(tdir / "sends.json", [])
    profile = load_json_optional(tdir / "profile.json", {})
    if not isinstance(sends, list):
        sends = []
    if not isinstance(profile, dict):
        profile = {}

    if args.discipline:
        disciplines = [args.discipline]
    else:
        present = sorted({str(s.get("discipline") or "").lower() for s in sends if isinstance(s, dict) and s.get("discipline")})
        disciplines = [d for d in present if d in ("route", "boulder")] or ["route", "boulder"]

    reports = []
    for disc in disciplines:
        scale_hint = profile.get("routeScale") if disc == "route" else profile.get("boulderScale")
        reports.append(analyze_discipline_pyramid(sends, disc, scale_hint=scale_hint, months=args.months))

    payload = {
        "totalSendsFile": len(sends),
        "windowMonths": args.months,
        "disciplines": reports,
    }

    if args.json:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        return 0

    print(f"=== 1-2-4-8 PYRAMID REPORT (sends={len(sends)}, window={args.months}m) ===")
    for rep in reports:
        print(f"\n[{rep['discipline'].upper()}] sends={rep['totalSends']} | shape={rep['shape']}")
        print(f"  Diagnosis: {rep['diagnosis']}")
        if rep["tiers"]:
            print("  1-2-4-8 Pyramid Tiers:")
            for t in rep["tiers"]:
                bar = "#" * min(t["actual"], 12)
                status = "OK" if t["deficit"] == 0 else f"need +{t['deficit']}"
                print(
                    f"    {t['tierLabel']:6s} ({t['grade']:>5s}): {t['actual']:2d} / {t['target']:2d}  "
                    f"[{bar:<12s}] ({status})"
                )
        gap = rep.get("onsightRedpointGap")
        if gap:
            print(f"  Onsight vs Redpoint: [{gap['status']}] {gap['note']}")
        if rep.get("terrainDistribution"):
            dist_str = ", ".join(
                f"{k}={v['count']} ({v['pct']}%)" for k, v in rep["terrainDistribution"].items()
            )
            print(f"  Terrain styles (tagged={rep.get('terrainTaggedCount', 0)}): {dist_str}")
        if rep.get("terrainFlags"):
            print(f"  Style flags: {', '.join(rep['terrainFlags'])}")
        if rep.get("suggestedProtocolIds"):
            print(f"  Suggested protocols (verified): {', '.join(rep['suggestedProtocolIds'])}")
        if rep.get("recommendedKbQueries"):
            print("  Recommended KB queries:")
            for q in rep["recommendedKbQueries"]:
                print(f"    {q}")
    return 0


def cmd_progression_report(args: argparse.Namespace) -> int:
    tdir = Path(args.training_dir).resolve()
    report = compute_progression_report(tdir)

    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0

    print(
        f"=== SESSION-TO-SESSION PROGRESSION REPORT "
        f"(logs={report['logsAnalyzed']}, checkins={report['checkinsAnalyzed']}, plan={report['planId'] or 'none'}) ==="
    )
    if report["globalAlerts"]:
        print("\n[GLOBAL CLINICAL / FATIGUE ALERTS]")
        for alert in report["globalAlerts"]:
            print(f"  ! {alert}")

    recs = report["protocolRecommendations"]
    if not recs:
        print("\nNo logged sessions yet in training/logs.json.")
        if report["unloggedPlannedProtocolsCount"] > 0:
            print(
                f"Active plan defines {report['unloggedPlannedProtocolsCount']} protocols — "
                "start at prescribed baseline load/RPE and log sessions to unlock automatic progression."
            )
        return 0

    print(f"\n[PER-PROTOCOL NEXT-SESSION GUIDANCE] ({len(recs)} protocols logged)")
    for rec in recs:
        load_str = f" | lastLoad={rec['lastLoadUsed']}" if rec["lastLoadUsed"] else ""
        target_str = (
            f" -> next={format_kg(rec['recommendedLoadKg'])}"
            if rec.get("recommendedLoadKg") is not None
            else ""
        )
        grade_str = f" | grade={rec['sessionGrade']}" if rec["sessionGrade"] else ""
        print(
            f"  - [{rec['action']:9s}] {rec['protocolId']} ({rec['category']}) — {rec['name']}"
        )
        print(
            f"      Last ({rec['lastLoggedAt']}): RPE={rec['lastRpe']:g} | maxPain={rec['maxPain']:g}/10"
            f"{load_str}{target_str}{grade_str}"
        )
        print(f"      Reasons: {'; '.join(rec['reasons'])}")
        print(f"      Next   : {rec['nextSessionGuidance']}")
    return 0


# ---------------------------------------------------------------------------
# Argument Parser
# ---------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="sync_coach_bundle.py",
        description="Living Coach Sync Bundle (v2.1), 1-2-4-8 Pyramid & Progression CLI.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    # Shared helper for --training-dir
    def add_common(p: argparse.ArgumentParser) -> None:
        p.add_argument(
            "--training-dir",
            default=str(DEFAULT_TRAINING_DIR),
            help="Directory containing training JSON files (default: training/)",
        )
        p.add_argument("--json", action="store_true", help="Emit machine-readable JSON output")

    # export
    p_exp = sub.add_parser("export", help="Export training/ state into coach-sync-bundle.json")
    p_exp.add_argument("--out", required=True, help="Output path for coach-sync-bundle.json")
    p_exp.add_argument(
        "--source",
        choices=["cli", "dashboard", "mobile-app"],
        default="cli",
        help="Bundle source identifier (default: cli)",
    )
    add_common(p_exp)
    p_exp.set_defaults(func=cmd_export)

    # import
    p_imp = sub.add_parser("import", help="Idempotently merge a coach-sync-bundle.json into training/")
    p_imp.add_argument("bundle", help="Path to incoming coach-sync-bundle.json")
    p_imp.add_argument("--apply-profile", action="store_true", help="Also overwrite training/profile.json from bundle")
    p_imp.add_argument("--apply-plan", action="store_true", help="Also overwrite training/plan.json from bundle")
    p_imp.add_argument("--dry-run", action="store_true", help="Simulate merge without writing files")
    add_common(p_imp)
    p_imp.set_defaults(func=cmd_import)

    # pyramid-report
    p_pyr = sub.add_parser("pyramid-report", help="Analyze training/sends.json vs 1-2-4-8 pyramid & style gaps")
    p_pyr.add_argument("--discipline", choices=["route", "boulder"], help="Filter to a single discipline")
    p_pyr.add_argument(
        "--months",
        type=int,
        default=12,
        help="Rolling lookback window in months (default: 12; 0 = all-time)",
    )
    add_common(p_pyr)
    p_pyr.set_defaults(func=cmd_pyramid_report)

    # progression-report
    p_prog = sub.add_parser("progression-report", help="Compute next-session load/progression guidance per protocol")
    add_common(p_prog)
    p_prog.set_defaults(func=cmd_progression_report)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    sys.exit(main())
