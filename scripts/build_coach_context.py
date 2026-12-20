#!/usr/bin/env python3
"""
Deterministic Context Packet builder for high-precision climbing coaching prompts.

Reads repository training state and audited knowledge base files (read-only) to emit
a zero-hallucination, mathematically precalculated JSON or compact Markdown (~3-6 KB)
context packet for LLM coaching prompts.

Usage:
  python scripts/build_coach_context.py \
    [--profile training/profile.json] \
    [--benchmarks training/benchmarks.json] \
    [--logs training/logs.json] \
    [--sends training/sends.json] \
    [--checkins training/checkins.json] \
    [--format json|markdown] \
    [--out <path>]
"""

from __future__ import annotations

import argparse
import json
import sys
import unicodedata
from datetime import datetime, timezone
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
LESIONES_PATH = BIB_DIR / "reglas_lesiones.json"
DECISION_RULES_PATH = BIB_DIR / "motor" / "reglas_decision.json"

LOAD_PERCENTAGES = (70, 75, 80, 85, 90, 95, 100)

PILLAR_ORDER = (
    "Fuerza/Dedos",
    "Técnica",
    "Movilidad/Prehab",
    "Psicología/Mental",
)

CATEGORY_TO_PILLAR = {
    # Pilar 1: Fuerza/Dedos (incluye sistemas energéticos específicos y fuerza general/core)
    "finger_max": "Fuerza/Dedos",
    "finger_pe": "Fuerza/Dedos",
    "finger_aerobic": "Fuerza/Dedos",
    "power_boulder": "Fuerza/Dedos",
    "campus": "Fuerza/Dedos",
    "pull_max": "Fuerza/Dedos",
    "general_strength": "Fuerza/Dedos",
    "core": "Fuerza/Dedos",
    "endurance_aerobic": "Fuerza/Dedos",
    "power_endurance": "Fuerza/Dedos",
    "aerobic_general": "Fuerza/Dedos",
    # Pilar 2: Técnica
    "technique_drill": "Técnica",
    "technique": "Técnica",
    # Pilar 3: Movilidad/Prehab
    "mobility_flexibility": "Movilidad/Prehab",
    "antagonist_prehab": "Movilidad/Prehab",
    "rehab": "Movilidad/Prehab",
    # Pilar 4: Psicología/Mental
    "mental_drill": "Psicología/Mental",
}

MASTERS_50_DISCOURAGED_IDS = {
    "one_arm_hang_prog",
    "rfd_one_arm_levernier",
    "complex_training_pap_reactive",
}

FINGER_20MM_TEST_TYPES = (
    "max_hang_20mm_7s_pct_bw",
    "max_hang_20mm_10s_pct_bw",
    "max_hang_20mm_pct_bw",
)

FINGER_14MM_TEST_TYPES = (
    "max_hang_14mm_7s_pct_bw",
    "max_hang_14mm_10s_pct_bw",
    "max_hang_14mm_pct_bw",
    "max_hang_10mm_5s_pct_bw",
    "hang_14mm_bw_seconds",
)

PULL_TEST_TYPES = (
    "weighted_pullup_pct_bw",
    "weighted_pullup_1rm_pct_bw",
)

FRENCH_GRADE_RANK = {
    "5a": 1, "5b": 2, "5c": 3, "6a": 4, "6a+": 5, "6b": 6, "6b+": 7,
    "6c": 8, "6c+": 9, "7a": 10, "7a+": 11, "7b": 12, "7b+": 13,
    "7c": 14, "7c+": 15, "8a": 16, "8a+": 17, "8b": 18, "8b+": 19,
    "8c": 20, "8c+": 21, "9a": 22,
}

FONT_GRADE_RANK = {
    "5a": 1, "5b": 2, "5c": 3, "6a": 4, "6a+": 5, "6b": 6, "6b+": 7,
    "6c": 8, "6c+": 9, "7a": 10, "7a+": 11, "7b": 12, "7b+": 13,
    "7c": 14, "7c+": 15, "8a": 16, "8a+": 17, "8b": 18,
}


def norm(text: Any) -> str:
    if text is None:
        return ""
    nfkd = unicodedata.normalize("NFKD", str(text))
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).lower().strip()


def resolve_path(raw: str | None) -> Path | None:
    if not raw:
        return None
    p = Path(raw)
    if not p.is_absolute():
        p = REPO_ROOT / p
    return p


def load_json_safe(path: Path | None, default: Any) -> tuple[Any, bool]:
    if path is None or not path.exists():
        return default, False
    try:
        with path.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data, True
    except Exception:
        return default, False


def parse_date(raw: Any) -> datetime | None:
    if not raw or not isinstance(raw, str):
        return None
    s = raw.strip()
    for fmt in (
        "%Y-%m-%d",
        "%Y-%m-%dT%H:%M:%S.%fZ",
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%dT%H:%M:%S",
    ):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return None


def to_float(val: Any) -> float | None:
    if isinstance(val, bool) or val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    try:
        return float(str(val).strip())
    except (ValueError, TypeError):
        return None


def fmt_delta_kg(delta: float) -> str:
    if abs(delta) < 0.05:
        return "+0.0 kg"
    sign = "+" if delta > 0 else "-"
    return f"{sign}{abs(delta):.1f} kg"


def infer_climber_tier(profile: dict[str, Any]) -> str:
    explicit = norm(profile.get("climberTier"))
    if explicit in ("novice", "intermediate", "advanced", "elite"):
        return explicit
    years = to_float(profile.get("yearsClimbing")) or 0.0
    route_rank = FRENCH_GRADE_RANK.get(norm(profile.get("currentRouteGrade")), 0)
    boulder_rank = FONT_GRADE_RANK.get(norm(profile.get("currentBoulderGrade")), 0)
    peak_rank = max(route_rank, boulder_rank)
    if peak_rank >= 16 or (years >= 8 and peak_rank >= 14):
        return "elite"
    if peak_rank >= 10 or (years >= 4 and peak_rank >= 8):
        return "advanced"
    if years >= 1.5 or peak_rank >= 5:
        return "intermediate"
    return "novice"


def normalize_profile(raw: dict[str, Any]) -> dict[str, Any]:
    age_years = to_float(raw.get("ageYears"))
    age_cat_raw = norm(raw.get("ageCategory"))

    if age_cat_raw in ("youth_under_16", "youth_u16") or (age_years is not None and age_years < 16):
        age_cat = "youth_under_16"
        age_group = "<16"
    elif age_cat_raw in ("youth_16_18",) or (age_years is not None and 16 <= age_years < 18):
        age_cat = "youth_16_18"
        age_group = "16-18"
    elif age_cat_raw in ("masters_50_plus", "master_50_plus", "master_over_50") or (
        age_years is not None and age_years >= 50
    ):
        age_cat = "masters_50_plus"
        age_group = ">50"
    else:
        age_cat = "adult"
        age_group = "adulto"

    outdoor = raw.get("outdoorCalendar") if isinstance(raw.get("outdoorCalendar"), dict) else {}
    typical_weekend_outdoor = bool(outdoor.get("typicalWeekendOutdoor", False))
    raw_trips = outdoor.get("upcomingTrips") if isinstance(outdoor.get("upcomingTrips"), list) else []
    now_dt = datetime.now()
    upcoming_trips: list[dict[str, Any]] = []
    for trip in raw_trips:
        if not isinstance(trip, dict):
            continue
        start_dt = parse_date(trip.get("startDate"))
        days_until = (start_dt - now_dt).days if start_dt else None
        upcoming_trips.append(
            {
                "name": trip.get("name") or "Viaje sin nombre",
                "startDate": trip.get("startDate"),
                "endDate": trip.get("endDate"),
                "discipline": trip.get("discipline"),
                "priority": trip.get("priority"),
                "daysUntil": days_until,
                "weeksUntil": round(days_until / 7.0, 1) if days_until is not None else None,
            }
        )

    ext = raw.get("externalLoad") if isinstance(raw.get("externalLoad"), dict) else {}
    mental = raw.get("mentalProfile") if isinstance(raw.get("mentalProfile"), dict) else {}
    injuries_raw = raw.get("injuries") if isinstance(raw.get("injuries"), list) else []
    injuries: list[dict[str, Any]] = []
    for inj in injuries_raw:
        if isinstance(inj, dict) and inj.get("type"):
            injuries.append(
                {
                    "type": str(inj["type"]),
                    "status": norm(inj.get("status")) or "active",
                    "notes": str(inj.get("notes") or ""),
                }
            )

    equipment = [str(e) for e in (raw.get("equipment") or []) if isinstance(e, str)]
    limiters = [str(x) for x in (raw.get("limiters") or []) if isinstance(x, str)]

    goal_type = str(raw.get("goalType") or "general_improvement")
    discipline = str(raw.get("primaryDiscipline") or ("boulder" if goal_type == "boulder" else "sport_lead"))

    minutes_per_session = int(to_float(raw.get("minutesPerSession")) or 90)
    days_per_week = int(to_float(raw.get("daysPerWeek")) or 3)
    plan_weeks = int(to_float(raw.get("planWeeks")) or 12)
    body_weight_kg = to_float(raw.get("bodyWeightKg"))

    return {
        "id": str(raw.get("id") or "default"),
        "name": str(raw.get("name") or "Perfil de Escalador"),
        "climberTier": infer_climber_tier(raw),
        "ageYears": int(age_years) if age_years is not None else None,
        "ageCategory": age_cat,
        "ageGroup": age_group,
        "sex": str(raw.get("sex") or "unspecified"),
        "primaryDiscipline": discipline,
        "goalType": goal_type,
        "projectName": raw.get("projectName"),
        "projectTargetGrade": raw.get("projectTargetGrade"),
        "projectStyle": raw.get("projectStyle"),
        "currentRouteGrade": raw.get("currentRouteGrade"),
        "currentBoulderGrade": raw.get("currentBoulderGrade"),
        "yearsClimbing": to_float(raw.get("yearsClimbing")) or 0.0,
        "bodyWeightKg": body_weight_kg,
        "planWeeks": plan_weeks,
        "daysPerWeek": days_per_week,
        "minutesPerSession": minutes_per_session,
        "preferredDaysOfWeek": raw.get("preferredDaysOfWeek") if isinstance(raw.get("preferredDaysOfWeek"), list) else [],
        "equipment": equipment,
        "limiters": limiters,
        "injuries": injuries,
        "outdoorCalendar": {
            "typicalWeekendOutdoor": typical_weekend_outdoor,
            "upcomingTrips": upcoming_trips,
        },
        "externalLoad": {
            "otherSports": ext.get("otherSports") if isinstance(ext.get("otherSports"), list) else [],
            "sleepHoursAvg": to_float(ext.get("sleepHoursAvg")),
            "lifeStressLevel": to_float(ext.get("lifeStressLevel")),
        },
        "mentalProfile": {
            "fallComfortLevel": mental.get("fallComfortLevel"),
            "mainMentalLimiter": mental.get("mainMentalLimiter"),
        },
    }


def latest_benchmark_by_types(
    benchmarks: list[dict[str, Any]],
    test_types: tuple[str, ...],
) -> dict[str, Any] | None:
    candidates: list[tuple[datetime, int, dict[str, Any]]] = []
    for idx, bm in enumerate(benchmarks):
        if not isinstance(bm, dict):
            continue
        if norm(bm.get("testType")) in test_types:
            dt = parse_date(bm.get("recordedAt")) or datetime.min
            candidates.append((dt, idx, bm))
    if not candidates:
        return None
    candidates.sort(key=lambda item: (item[0], item[1]))
    return candidates[-1][2]


def build_mvc_load_rows(bw_kg: float, mvc_pct_bw: float) -> dict[str, Any]:
    mvc_total_kg = bw_kg * (mvc_pct_bw / 100.0)
    rows: list[dict[str, Any]] = []
    for pct in LOAD_PERCENTAGES:
        total_kg = round(mvc_total_kg * (pct / 100.0), 1)
        delta_kg = round(total_kg - bw_kg, 1)
        pct_bw = round((total_kg / bw_kg) * 100.0, 1)
        rows.append(
            {
                "pctMvc": pct,
                "totalKg": total_kg,
                "deltaKg": delta_kg,
                "deltaLabel": fmt_delta_kg(delta_kg),
                "pctBw": pct_bw,
            }
        )
    return {
        "mvcPctBw": round(mvc_pct_bw, 1),
        "mvcTotalKg": round(mvc_total_kg, 1),
        "mvcDeltaKg": round(mvc_total_kg - bw_kg, 1),
        "mvcDeltaLabel": fmt_delta_kg(round(mvc_total_kg - bw_kg, 1)),
        "levels": rows,
    }


def build_bw_load_rows(bw_kg: float) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for pct in LOAD_PERCENTAGES:
        total_kg = round(bw_kg * (pct / 100.0), 1)
        delta_kg = round(total_kg - bw_kg, 1)
        rows.append(
            {
                "pctBw": pct,
                "totalKg": total_kg,
                "deltaKg": delta_kg,
                "deltaLabel": fmt_delta_kg(delta_kg),
            }
        )
    return rows


def build_load_tables(
    profile: dict[str, Any],
    benchmarks: list[dict[str, Any]],
) -> dict[str, Any]:
    bw = profile.get("bodyWeightKg")
    result: dict[str, Any] = {
        "bodyWeightKg": bw,
        "bwReference": build_bw_load_rows(bw) if bw and bw > 0 else [],
        "fingers20mm": {"available": False, "note": "Sin benchmark 20 mm %BW o sin bodyWeightKg."},
        "fingers14mm": {"available": False, "note": "Sin benchmark 14 mm registrado; usar tabla 20 mm o medir en Sem 1."},
        "weightedPullup": {"available": False, "note": "Sin benchmark weighted_pullup_pct_bw o sin bodyWeightKg."},
    }

    if not bw or bw <= 0:
        return result

    bm_20 = latest_benchmark_by_types(benchmarks, FINGER_20MM_TEST_TYPES)
    if bm_20 is not None:
        val = to_float(bm_20.get("value"))
        if val and val > 0:
            table = build_mvc_load_rows(bw, val)
            result["fingers20mm"] = {
                "available": True,
                "testType": bm_20.get("testType"),
                "recordedAt": bm_20.get("recordedAt"),
                "notes": bm_20.get("notes") or "",
                **table,
            }

    bm_14 = latest_benchmark_by_types(benchmarks, FINGER_14MM_TEST_TYPES)
    if bm_14 is not None:
        val = to_float(bm_14.get("value"))
        ttype = norm(bm_14.get("testType"))
        if val and val > 0 and "pct_bw" in ttype:
            table = build_mvc_load_rows(bw, val)
            result["fingers14mm"] = {
                "available": True,
                "testType": bm_14.get("testType"),
                "recordedAt": bm_14.get("recordedAt"),
                "notes": bm_14.get("notes") or "",
                **table,
            }
        elif val and val > 0:
            result["fingers14mm"] = {
                "available": False,
                "testType": bm_14.get("testType"),
                "recordedAt": bm_14.get("recordedAt"),
                "rawValue": val,
                "unit": bm_14.get("unit") or "s",
                "note": f"Test 14 mm en duración ({val:g} {bm_14.get('unit') or 's'}), no en %BW; usar tabla 20 mm para cargas en kg.",
            }

    bm_pull = latest_benchmark_by_types(benchmarks, PULL_TEST_TYPES)
    if bm_pull is not None:
        val = to_float(bm_pull.get("value"))
        if val and val > 0:
            table = build_mvc_load_rows(bw, val)
            result["weightedPullup"] = {
                "available": True,
                "testType": bm_pull.get("testType"),
                "recordedAt": bm_pull.get("recordedAt"),
                "notes": bm_pull.get("notes") or "",
                **table,
            }

    return result


def analyze_telemetry(
    profile: dict[str, Any],
    logs: list[dict[str, Any]],
    checkins: list[dict[str, Any]],
    sends: list[dict[str, Any]],
) -> dict[str, Any]:
    dated_logs: list[tuple[datetime | None, int, dict[str, Any]]] = []
    for idx, entry in enumerate(logs):
        if isinstance(entry, dict):
            dt = parse_date(entry.get("loggedAt") or entry.get("date"))
            dated_logs.append((dt, idx, entry))
    dated_logs.sort(key=lambda item: (item[0] or datetime.min, item[1]))

    latest_dt = max((d for d, _, _ in dated_logs if d is not None), default=None)
    if latest_dt is not None:
        recent_logs = [(d, i, e) for d, i, e in dated_logs if d is None or (latest_dt - d).days <= 14]
    else:
        recent_logs = dated_logs[-7:]

    # Sleep metrics
    sleep_vals_logs: list[float] = []
    low_sleep_sessions = 0
    low_sleep_rpes: list[float] = []
    normal_sleep_rpes: list[float] = []
    low_sleep_pains: list[float] = []
    normal_sleep_pains: list[float] = []

    pain_peaks = {
        "fingerPain": 0.0,
        "elbowPain": 0.0,
        "shoulderPain": 0.0,
        "lowerBackKneePain": 0.0,
    }
    max_pain_24h = 0.0
    pain_24h_not_baseline_count = 0
    recent_grades: list[str] = []
    rhr_values: list[float] = []
    weekly_srpe_by_week: dict[str, float] = {}

    for _, _, entry in dated_logs:
        rhr = to_float(entry.get("morningRhrBpm"))
        if rhr is None:
            rhr = to_float(entry.get("morningHrBpm"))
        if rhr is not None and rhr > 0:
            rhr_values.append(rhr)

        srpe = to_float(entry.get("srpeLoad"))
        if srpe is None:
            dur = to_float(entry.get("actualDurationMinutes")) or 0.0
            rpe = to_float(entry.get("rpe")) or 0.0
            srpe = dur * rpe
        wk_num = entry.get("weekNumber")
        if wk_num is not None and srpe > 0:
            wk_key = f"W{wk_num}"
            weekly_srpe_by_week[wk_key] = round(weekly_srpe_by_week.get(wk_key, 0.0) + srpe, 1)

    for _, _, entry in recent_logs:
        sleep = to_float(entry.get("sleepHoursLastNight"))
        if sleep is None:
            sleep = to_float(entry.get("sleepHours"))

        rpe = to_float(entry.get("rpe"))
        entry_pains: list[float] = []
        for field in pain_peaks:
            val = to_float(entry.get(field))
            if val is not None and val > 0:
                entry_pains.append(val)
                if val > pain_peaks[field]:
                    pain_peaks[field] = val
        entry_max_pain = max(entry_pains) if entry_pains else 0.0

        if sleep is not None and sleep > 0:
            sleep_vals_logs.append(sleep)
            if sleep <= 6.0:
                low_sleep_sessions += 1
                if rpe is not None:
                    low_sleep_rpes.append(rpe)
                low_sleep_pains.append(entry_max_pain)
            else:
                if rpe is not None:
                    normal_sleep_rpes.append(rpe)
                normal_sleep_pains.append(entry_max_pain)

        p24 = to_float(entry.get("pain24hFollowUp"))
        if p24 is None:
            p24 = to_float(entry.get("pain24hNextDay"))
        if p24 is not None and p24 > max_pain_24h:
            max_pain_24h = p24
        if entry.get("painBackToBaseline24h") is False or (p24 is not None and p24 >= 3.0):
            pain_24h_not_baseline_count += 1

        grade = entry.get("sessionGrade") or entry.get("fatigueGradeAF")
        if isinstance(grade, str) and grade.strip():
            recent_grades.append(grade.strip().upper())

    # Checkins parsing
    valid_checkins = [c for c in checkins if isinstance(c, dict)]
    valid_checkins.sort(key=lambda c: (parse_date(c.get("recordedAt")) or datetime.min, int(to_float(c.get("weekNumber")) or 0)))
    latest_checkin = valid_checkins[-1] if valid_checkins else None

    # Determine sleep average & source
    if sleep_vals_logs:
        avg_sleep = round(sum(sleep_vals_logs) / len(sleep_vals_logs), 2)
        sleep_source = "logs"
    elif latest_checkin and (
        to_float(latest_checkin.get("sleepAvgHours")) is not None
        or to_float((latest_checkin.get("corosMetrics") or {}).get("avgSleepHours")) is not None
    ):
        ck_sleep = to_float(latest_checkin.get("sleepAvgHours"))
        if ck_sleep is None:
            ck_sleep = to_float((latest_checkin.get("corosMetrics") or {}).get("avgSleepHours"))
        avg_sleep = round(ck_sleep, 2) if ck_sleep is not None else None
        sleep_source = "checkins"
    else:
        prof_sleep = profile.get("externalLoad", {}).get("sleepHoursAvg")
        avg_sleep = round(prof_sleep, 2) if prof_sleep is not None else None
        sleep_source = "profile_baseline" if avg_sleep is not None else "unavailable"

    # Acute 7d sRPE & ACWR
    srpe_last_7d: float | None = None
    acwr: float | None = None
    if latest_dt is not None:
        dated_loads: list[tuple[datetime, float]] = []
        for dt, _, entry in dated_logs:
            if dt is None:
                continue
            srpe = to_float(entry.get("srpeLoad"))
            if srpe is None:
                dur = to_float(entry.get("actualDurationMinutes")) or 0.0
                rpe = to_float(entry.get("rpe")) or 0.0
                srpe = dur * rpe
            dated_loads.append((dt, srpe))
        if dated_loads:
            acute_7d = sum(v for d, v in dated_loads if (latest_dt - d).days < 7)
            srpe_last_7d = round(acute_7d, 1)
            span_days = (latest_dt - dated_loads[0][0]).days
            if span_days >= 14:
                eff_weeks = min(4.0, max(1.0, float((span_days // 7) + 1))) if span_days < 21 else 4.0
                chronic_28d = sum(v for d, v in dated_loads if (latest_dt - d).days < 28) / eff_weeks
                if chronic_28d > 0:
                    acwr = round(acute_7d / chronic_28d, 2)

    # Morning RHR spike detection
    rhr_spike = False
    rhr_baseline: float | None = None
    if len(rhr_values) >= 5:
        rhr_baseline = round(sum(rhr_values[:-2]) / len(rhr_values[:-2]), 1)
        if rhr_baseline > 0 and all(v > rhr_baseline * 1.10 for v in rhr_values[-2:]):
            rhr_spike = True

    # Consecutive C / D / F analysis
    max_consec_c = 0
    curr_c = 0
    for g in recent_grades:
        if g == "C":
            curr_c += 1
            max_consec_c = max(max_consec_c, curr_c)
        else:
            curr_c = 0
    has_c_and_d_recent = ("C" in recent_grades[-2:] and "D" in recent_grades[-2:]) if len(recent_grades) >= 2 else False
    has_grade_f = "F" in recent_grades
    has_grade_d = "D" in recent_grades

    # Real correlations
    correlations: list[str] = []
    if low_sleep_sessions > 0 and low_sleep_rpes and normal_sleep_rpes:
        avg_low_rpe = sum(low_sleep_rpes) / len(low_sleep_rpes)
        avg_norm_rpe = sum(normal_sleep_rpes) / len(normal_sleep_rpes)
        correlations.append(
            f"Sueño <=6.0 h ({low_sleep_sessions} ses.): RPE medio {avg_low_rpe:.1f} vs {avg_norm_rpe:.1f} con >6 h."
        )
    if low_sleep_sessions > 0 and low_sleep_pains and normal_sleep_pains:
        avg_low_p = sum(low_sleep_pains) / len(low_sleep_pains)
        avg_norm_p = sum(normal_sleep_pains) / len(normal_sleep_pains)
        if avg_low_p > avg_norm_p + 0.5:
            correlations.append(
                f"Mayor dolor articular en sesiones con sueño <=6.0 h ({avg_low_p:.1f}/10 vs {avg_norm_p:.1f}/10)."
            )
    if not logs:
        stress = profile.get("externalLoad", {}).get("lifeStressLevel")
        correlations.append(
            f"Sin logs registrados aún; línea base perfil: sueño {avg_sleep if avg_sleep is not None else 'N/D'} h, estrés {int(stress) if stress is not None else 'N/D'}/5."
        )

    # Readiness Traffic Light (separate from clinical injury semaphore, combined later)
    readiness_status = "GREEN"
    readiness_reasons: list[str] = []
    max_pain_overall = max(pain_peaks.values()) if pain_peaks else 0.0

    if has_grade_f or rhr_spike or (acwr is not None and acwr > 1.5) or max_pain_overall >= 4.0:
        readiness_status = "RED"
        if has_grade_f:
            readiness_reasons.append("Sesión reciente calificada 'F' (sobrecarga aguda)")
        if rhr_spike:
            readiness_reasons.append(f"RHR matutina >+10% sobre baseline ({rhr_baseline} bpm) >=2 días")
        if acwr is not None and acwr > 1.5:
            readiness_reasons.append(f"ACWR={acwr:.2f} (>1.50 riesgo alto)")
        if max_pain_overall >= 4.0:
            readiness_reasons.append(f"Pico de dolor reciente {max_pain_overall:g}/10 (>=4/10)")
    elif (
        has_grade_d
        or max_consec_c >= 3
        or has_c_and_d_recent
        or (acwr is not None and acwr > 1.35)
        or pain_24h_not_baseline_count > 0
        or max_pain_overall >= 3.0
        or low_sleep_sessions >= 2
        or (avg_sleep is not None and avg_sleep < 6.5)
        or (latest_checkin and norm(latest_checkin.get("overallGradeAF")) in ("c", "d", "f"))
        or (latest_checkin and latest_checkin.get("pain24hIssues") is True)
        or ((profile.get("externalLoad", {}).get("lifeStressLevel") or 0) >= 4)
    ):
        readiness_status = "AMBER"
        if has_grade_d or max_consec_c >= 3 or has_c_and_d_recent:
            readiness_reasons.append(f"Fatiga escala A-F reciente ({','.join(recent_grades[-4:])})")
        if acwr is not None and acwr > 1.35:
            readiness_reasons.append(f"ACWR={acwr:.2f} (>1.35 precaución)")
        if pain_24h_not_baseline_count > 0:
            readiness_reasons.append(f"Regla 24 h activada ({pain_24h_not_baseline_count} registro(s), pico 24 h={max_pain_24h:g}/10)")
        if max_pain_overall >= 3.0:
            readiness_reasons.append(f"Pico de dolor articular {max_pain_overall:g}/10")
        if low_sleep_sessions >= 2 or (avg_sleep is not None and avg_sleep < 6.5):
            readiness_reasons.append(f"Déficit de sueño (media {avg_sleep} h, sesiones <=6.0 h: {low_sleep_sessions})")
        if latest_checkin and (
            norm(latest_checkin.get("overallGradeAF")) in ("c", "d", "f")
            or latest_checkin.get("pain24hIssues") is True
        ):
            readiness_reasons.append(f"Check-in W{latest_checkin.get('weekNumber')} con fatiga/dolor 24 h")
        if (profile.get("externalLoad", {}).get("lifeStressLevel") or 0) >= 4:
            readiness_reasons.append(f"Estrés vital elevado ({int(profile['externalLoad']['lifeStressLevel'])}/5)")
    else:
        readiness_reasons.append("Sin alertas de fatiga, sueño, RHR ni dolor 24 h.")

    # Sends summary
    valid_sends = [s for s in sends if isinstance(s, dict)]
    style_counts: dict[str, int] = {}
    for s in valid_sends:
        ts = norm(s.get("terrainStyle"))
        if ts:
            style_counts[ts] = style_counts.get(ts, 0) + 1

    return {
        "totalLogs": len(dated_logs),
        "recentLogs14d": len(recent_logs),
        "sleepAvgHours": avg_sleep,
        "sleepSource": sleep_source,
        "lowSleepSessionsLe6h": low_sleep_sessions,
        "painPeaks0to10": pain_peaks,
        "maxPain0to10": max_pain_overall,
        "maxPain24h": max_pain_24h,
        "pain24hNotBaselineCount": pain_24h_not_baseline_count,
        "srpeLast7d": srpe_last_7d,
        "weeklySrpeByWeek": weekly_srpe_by_week,
        "acwr": acwr,
        "recentGradesAF": recent_grades[-6:],
        "rhrBaselineBpm": rhr_baseline,
        "rhrSpikeAlert": rhr_spike,
        "correlations": correlations,
        "readinessTrafficLight": readiness_status,
        "readinessReasons": readiness_reasons,
        "sendsCount": len(valid_sends),
        "sendsTerrainDistribution": style_counts,
        "latestCheckin": {
            "weekNumber": latest_checkin.get("weekNumber"),
            "overallGradeAF": latest_checkin.get("overallGradeAF"),
            "adherencePct": latest_checkin.get("adherencePct"),
            "sleepAvgHours": latest_checkin.get("sleepAvgHours"),
            "pain24hIssues": latest_checkin.get("pain24hIssues"),
        } if latest_checkin else None,
    }


def compute_clinical_traffic_light(
    profile: dict[str, Any],
    telemetry: dict[str, Any],
) -> dict[str, Any]:
    reasons: list[str] = []
    status = "GREEN"

    active_injuries = [i for i in profile["injuries"] if i["status"] == "active"]
    recovering_injuries = [i for i in profile["injuries"] if i["status"] == "recovering"]
    is_youth_u18 = profile["ageCategory"] in ("youth_under_16", "youth_16_18")
    finger_pain = telemetry["painPeaks0to10"].get("fingerPain", 0.0)

    if (
        active_injuries
        or telemetry["maxPain0to10"] >= 4.0
        or (is_youth_u18 and finger_pain > 0)
        or telemetry["readinessTrafficLight"] == "RED"
    ):
        status = "RED"
        if active_injuries:
            reasons.append("Lesión(es) activa(s): " + ", ".join(i["type"] for i in active_injuries))
        if telemetry["maxPain0to10"] >= 4.0:
            reasons.append(f"Dolor articular reciente >=4/10 ({telemetry['maxPain0to10']:g}/10)")
        if is_youth_u18 and finger_pain > 0:
            reasons.append(f"Alerta epifisaria <18 años: dolor digital {finger_pain:g}/10 (tolerancia 0/10)")
        if telemetry["readinessTrafficLight"] == "RED":
            reasons.extend(telemetry["readinessReasons"])
    elif (
        recovering_injuries
        or telemetry["readinessTrafficLight"] == "AMBER"
        or telemetry["maxPain0to10"] >= 3.0
        or telemetry["pain24hNotBaselineCount"] > 0
    ):
        status = "AMBER"
        if recovering_injuries:
            reasons.append("Lesión(es) en recuperación: " + ", ".join(i["type"] for i in recovering_injuries))
        if telemetry["readinessTrafficLight"] == "AMBER":
            reasons.extend(telemetry["readinessReasons"])
    else:
        reasons.append("Sin lesiones activas/en recuperación ni banderas rojas/ámbar en telemetría.")

    stop_criteria = [
        "VL20: cortar serie si cae 15-20% velocidad MPV o fallo por fatiga en mov. <=3 (bloque límite).",
        "Dedos: soltar si PIP abre >15°, se pierde escápula activa o aparece pinchazo.",
        "Dolor: parar si dedos >2/10 (tendón >3/10, <18 a >0/10) o sin retorno a baseline en <=24 h.",
        "Aeróbico (ARC): bajar carga si congestión >3/10 (2/5).",
    ]
    amber_substitute = (
        "Sustituto Ámbar: cancelar `HTL` (max hangs, campus, board límite, repeaters) -> técnica en presas cómodas "
        "(`drill_silent_feet_glue_hands`/`volume_mileage_boulders` RPE<=6), `arc_aerobic_cap` (<=3/10) + prehab (`tendon_glides_lumbricals`, `shoulder_scapular_prehab`)."
    )

    return {
        "status": status,
        "reasons": reasons,
        "stopCriteria": stop_criteria,
        "amberSubstitute": amber_substitute,
    }


def filter_protocols_by_pillars(
    profile: dict[str, Any],
    protocolos: list[dict[str, Any]],
    lesiones_map: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    is_youth_u16 = profile["ageCategory"] == "youth_under_16"
    is_masters_50 = profile["ageCategory"] == "masters_50_plus"
    age_years = profile.get("ageYears")
    profile_eq = set(profile.get("equipment") or [])
    has_eq_filter = len(profile_eq) > 0

    forbidden_cats: set[str] = set()
    forbidden_pids: set[str] = set()
    active_injury_types: set[str] = set()
    required_prehab_ids: list[str] = []

    for inj in profile.get("injuries") or []:
        itype = inj["type"]
        istatus = inj["status"]
        rule = lesiones_map.get(itype) or {}
        if istatus == "active":
            active_injury_types.add(itype)
        if istatus in ("active", "recovering"):
            forbidden_cats.update(norm(c) for c in (rule.get("forbiddenCategories") or {}).get(istatus, []))
            forbidden_pids.update((rule.get("forbiddenProtocolIds") or {}).get(istatus, []))
        for pid in (rule.get("requiredPrehabProtocolIds") or {}).get(istatus, []):
            if pid not in required_prehab_ids:
                required_prehab_ids.append(pid)

    pillars: dict[str, list[dict[str, Any]]] = {p: [] for p in PILLAR_ORDER}
    warmups: list[dict[str, Any]] = []
    assessments: list[dict[str, Any]] = []
    excluded_counts = {"age": 0, "injury": 0, "equipment": 0}
    excluded_ids: list[str] = []

    for proto in protocolos:
        if not isinstance(proto, dict) or not proto.get("id"):
            continue
        pid = str(proto["id"])
        cat = norm(proto.get("category"))
        age_res = proto.get("ageRestrictions") or {}
        min_age = to_float(age_res.get("minAge"))
        youth_forbidden = bool(age_res.get("youthForbidden", False))

        # 1. Age gate
        if is_youth_u16 and (cat == "campus" or youth_forbidden or (min_age is not None and min_age >= 16)):
            excluded_counts["age"] += 1
            excluded_ids.append(pid)
            continue
        if age_years is not None and min_age is not None and age_years < min_age:
            excluded_counts["age"] += 1
            excluded_ids.append(pid)
            continue
        if is_masters_50 and (cat == "campus" or pid in MASTERS_50_DISCOURAGED_IDS):
            excluded_counts["age"] += 1
            excluded_ids.append(pid)
            continue

        # 2. Injury gate
        contra_injs = set(proto.get("contraindicatedInjuries") or [])
        if cat in forbidden_cats or pid in forbidden_pids or bool(active_injury_types & contra_injs):
            excluded_counts["injury"] += 1
            excluded_ids.append(pid)
            continue

        # 3. Equipment gate
        req_eq = proto.get("requiredEquipment") or []
        if has_eq_filter and any(eq not in profile_eq for eq in req_eq):
            excluded_counts["equipment"] += 1
            excluded_ids.append(pid)
            continue

        citations = proto.get("citations") or []
        source_id = (
            citations[0].get("sourceId")
            if citations and isinstance(citations[0], dict) and citations[0].get("sourceId")
            else (proto.get("sourceBookIds") or [""])[0]
        )

        entry = {
            "protocolId": pid,
            "name": proto.get("name") or pid,
            "category": cat,
            "durationMinutes": int(to_float(proto.get("durationMinutes")) or 0),
            "highTendonLoad": bool(proto.get("highTendonLoad", False)),
            "sessionPlacement": proto.get("sessionPlacement") or "",
            "disciplines": proto.get("disciplines") or [],
            "evidencePriority": proto.get("evidencePriority") or "primary",
            "sourceId": source_id,
        }

        if cat == "warmup":
            warmups.append(entry)
        elif cat == "assessment":
            assessments.append(entry)
        else:
            pillar = CATEGORY_TO_PILLAR.get(cat, "Fuerza/Dedos")
            pillars[pillar].append(entry)

    return {
        "pillars": pillars,
        "warmups": warmups,
        "assessments": assessments,
        "requiredPrehabProtocolIds": required_prehab_ids,
        "eligibleCount": sum(len(v) for v in pillars.values()) + len(warmups) + len(assessments),
        "excludedCounts": excluded_counts,
        "excludedTotal": sum(excluded_counts.values()),
    }


def extract_mandatory_rules(
    profile: dict[str, Any],
    decision_data: dict[str, Any],
    lesiones_map: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    age_cat = profile["ageCategory"]
    tier = profile["climberTier"]
    weekend_rock = profile["outdoorCalendar"]["typicalWeekendOutdoor"]
    has_trips = len(profile["outdoorCalendar"]["upcomingTrips"]) > 0
    is_alpine = profile["goalType"] == "multipitch_endurance" or profile["primaryDiscipline"] in ("alpine", "trad_multipitch")

    applicable_rules: list[dict[str, Any]] = []
    for rule in decision_data.get("rules") or []:
        if not isinstance(rule, dict):
            continue
        rid = rule.get("id", "")
        domain = norm(rule.get("domain"))
        applies = [norm(a) for a in (rule.get("appliesTo") or ["all"])]
        severity = norm(rule.get("severity"))

        include = False
        if domain == "youth_under_16":
            include = age_cat in ("youth_under_16", "youth_16_18")
        elif domain == "master_over_50":
            include = age_cat == "masters_50_plus"
        elif domain == "weekend_rock":
            include = weekend_rock
        elif domain == "tapering":
            include = has_trips or tier in ("intermediate", "advanced", "elite")
        elif rid == "rule_alpine_short_horizon_skip_specific":
            include = is_alpine
        elif severity == "hard_constraint" and ("all" in applies or tier in applies):
            include = True
        elif domain in ("deloads", "aerobic_endurance", "mental_tactics") and ("all" in applies or tier in applies):
            include = True

        if include:
            cites = [c.get("sourceId") for c in (rule.get("citations") or []) if isinstance(c, dict) and c.get("sourceId")]
            applicable_rules.append(
                {
                    "id": rid,
                    "domain": domain,
                    "severity": severity,
                    "condition": rule.get("condition", ""),
                    "action": rule.get("action", ""),
                    "sourceIds": cites[:2],
                }
            )

    applicable_forbids: list[dict[str, Any]] = []
    for f in decision_data.get("forbiddenCombinations") or []:
        if not isinstance(f, dict):
            continue
        fid = f.get("id", "")
        if fid == "forbid_youth_campus_fullcrimp_weighted_diet" and age_cat not in ("youth_under_16", "youth_16_18"):
            continue
        if fid == "forbid_excess_pack_load_downhill_or_wall_me" and not is_alpine:
            continue
        cites = [c.get("sourceId") for c in (f.get("citations") or []) if isinstance(c, dict) and c.get("sourceId")]
        applicable_forbids.append(
            {
                "id": fid,
                "rule": f.get("rule", ""),
                "sourceIds": cites[:2],
            }
        )

    injury_rules: list[dict[str, Any]] = []
    for inj in profile.get("injuries") or []:
        itype = inj["type"]
        istatus = inj["status"]
        rule = lesiones_map.get(itype)
        if not rule:
            continue
        injury_rules.append(
            {
                "injuryType": itype,
                "status": istatus,
                "label": rule.get("label", itype),
                "maxAcceptablePainScale0to10": rule.get("maxAcceptablePainScale0to10"),
                "safetyMessage": (rule.get("safetyMessage") or {}).get(istatus, ""),
                "gripRestrictions": (rule.get("gripRestrictions") or {}).get(istatus, ""),
                "requiredPrehabProtocolIds": (rule.get("requiredPrehabProtocolIds") or {}).get(istatus, []),
                "rule24hCheck": rule.get("rule24hCheck", ""),
                "deloadTrigger": rule.get("deloadTrigger", ""),
            }
        )

    return {
        "decisionRules": applicable_rules,
        "forbiddenCombinations": applicable_forbids,
        "injuryRules": injury_rules,
    }


def build_context_packet(
    profile_raw: dict[str, Any],
    benchmarks: list[dict[str, Any]],
    logs: list[dict[str, Any]],
    sends: list[dict[str, Any]],
    checkins: list[dict[str, Any]],
    protocolos: list[dict[str, Any]],
    lesiones_map: dict[str, dict[str, Any]],
    decision_data: dict[str, Any],
) -> dict[str, Any]:
    profile = normalize_profile(profile_raw)
    load_tables = build_load_tables(profile, benchmarks)
    telemetry = analyze_telemetry(profile, logs, checkins, sends)
    clinical = compute_clinical_traffic_light(profile, telemetry)
    pillars_data = filter_protocols_by_pillars(profile, protocolos, lesiones_map)
    rules_data = extract_mandatory_rules(profile, decision_data, lesiones_map)

    return {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "profile": profile,
        "safetyFilters": {
            "clinicalTrafficLight": clinical["status"],
            "clinicalReasons": clinical["reasons"],
            "readinessTrafficLight": telemetry["readinessTrafficLight"],
            "timeBudgetRule": f"sum(blocks.durationMinutes) <= {profile['minutesPerSession']} min",
            "weekendRockProtection": (
                "48 h previas libres de highTendonLoad (jueves máx. ARC/técnica RPE <=6, viernes descanso completo; lunes sin highTendonLoad)."
                if profile["outdoorCalendar"]["typicalWeekendOutdoor"]
                else "Sin salida fija a roca en fin de semana."
            ),
            "stopCriteria": clinical["stopCriteria"],
            "amberSubstitute": clinical["amberSubstitute"],
        },
        "loadTables": load_tables,
        "telemetry": telemetry,
        "fourPillars": pillars_data,
        "mandatoryRules": rules_data,
    }


def render_markdown(packet: dict[str, Any]) -> str:
    p = packet["profile"]
    sf = packet["safetyFilters"]
    lt = packet["loadTables"]
    tel = packet["telemetry"]
    fp = packet["fourPillars"]
    mr = packet["mandatoryRules"]

    lines: list[str] = []
    lines.append(f"# COACH CONTEXT PACKET — {p['name']}")
    lines.append(
        f"- **Semáforo Clínico:** `{sf['clinicalTrafficLight']}` | **Preparación:** `{sf['readinessTrafficLight']}`"
        f" | **Nivel:** `{p['climberTier']}` | **Edad:** `{p['ageGroup']}` ({p['ageYears'] or 'N/D'} a)"
        f" | **Disciplina:** `{p['primaryDiscipline']}`"
    )
    lines.append(
        f"- **Objetivo:** {p.get('projectName') or p['goalType']} (Grado actual: {p.get('currentRouteGrade') or '-'} vía / "
        f"{p.get('currentBoulderGrade') or '-'} bloque -> Meta: {p.get('projectTargetGrade') or '-'})"
    )
    lines.append(
        f"- **Presupuesto:** {p['daysPerWeek']} días/sem | **`sum(blocks) <= {p['minutesPerSession']} min`** | "
        f"Días pref.: {p['preferredDaysOfWeek']} | Peso: {p['bodyWeightKg'] or 'N/D'} kg | Exp.: {p['yearsClimbing']:g} años"
    )
    trips = p["outdoorCalendar"]["upcomingTrips"]
    trips_str = (
        ", ".join(f"{t['name']} ({t['startDate']}, {t['weeksUntil']} sem)" for t in trips)
        if trips
        else "Ninguno"
    )
    lines.append(
        f"- **Roca Fin de Semana:** `{'SÍ' if p['outdoorCalendar']['typicalWeekendOutdoor'] else 'NO'}` ({sf['weekendRockProtection']}) | "
        f"**Viajes:** {trips_str}"
    )
    injs_str = (
        ", ".join(f"{i['type']} ({i['status']})" for i in p["injuries"])
        if p["injuries"]
        else "Ninguna activa"
    )
    ext_sports = ", ".join(
        f"{s.get('name')} {s.get('hoursPerWeek')}h/sem ({s.get('intensity')})"
        for s in (p["externalLoad"]["otherSports"] or [])
        if isinstance(s, dict)
    ) or "Ninguno"
    lines.append(
        f"- **Lesiones:** {injs_str} | **Limitantes:** {', '.join(p['limiters']) or 'N/D'} | **Carga externa:** {ext_sports}"
    )
    lines.append(f"- **Motivo Semáforo:** {'; '.join(sf['clinicalReasons'])}")

    # 2. Load Tables
    lines.append("")
    lines.append("## 1. Tabla de Cargas Precalculadas (USAR EXACTAMENTE ESTOS KG; 0 CÁLCULOS DEL LLM)")
    bw = lt.get("bodyWeightKg")
    if bw:
        f20 = lt["fingers20mm"]
        f14 = lt["fingers14mm"]
        pull = lt["weightedPullup"]
        hdr_parts = [f"BW={bw:g} kg"]
        if f20.get("available"):
            hdr_parts.append(f"Dedos 20mm MVC={f20['mvcTotalKg']:.1f} kg ({f20['mvcPctBw']:g}%BW, {f20['mvcDeltaLabel']})")
        if f14.get("available"):
            hdr_parts.append(f"Dedos 14mm MVC={f14['mvcTotalKg']:.1f} kg ({f14['mvcPctBw']:g}%BW, {f14['mvcDeltaLabel']})")
        if pull.get("available"):
            hdr_parts.append(f"Tracción MVC={pull['mvcTotalKg']:.1f} kg ({pull['mvcPctBw']:g}%BW, {pull['mvcDeltaLabel']})")
        lines.append("Referencias: " + " | ".join(hdr_parts))

        cols = ["%"]
        cols.append("%BW (kg / Δ)")
        if f20.get("available"):
            cols.append("Dedos 20mm %MVC (kg / Δ)")
        if f14.get("available"):
            cols.append("Dedos 14mm %MVC (kg / Δ)")
        if pull.get("available"):
            cols.append("Tracción %MVC (kg / Δ)")
        lines.append("| " + " | ".join(cols) + " |")
        lines.append("| " + " | ".join(["---"] * len(cols)) + " |")

        for idx, pct in enumerate(LOAD_PERCENTAGES):
            bw_row = lt["bwReference"][idx]
            row_vals = [f"{pct}%", f"{bw_row['totalKg']:.1f} ({bw_row['deltaLabel']})"]
            if f20.get("available"):
                r = f20["levels"][idx]
                row_vals.append(f"{r['totalKg']:.1f} ({r['deltaLabel']})")
            if f14.get("available"):
                r = f14["levels"][idx]
                row_vals.append(f"{r['totalKg']:.1f} ({r['deltaLabel']})")
            if pull.get("available"):
                r = pull["levels"][idx]
                row_vals.append(f"{r['totalKg']:.1f} ({r['deltaLabel']})")
            lines.append("| " + " | ".join(row_vals) + " |")

        if not f14.get("available"):
            lines.append(f"- *Nota 14 mm:* {f14.get('note')}")
    else:
        lines.append("- Sin `bodyWeightKg` en perfil; solicitar peso corporal antes de prescribir cargas en kg.")

    # 3. Telemetry
    lines.append("")
    lines.append("## 2. Telemetría de Logs y Correlaciones Reales")
    pains = tel["painPeaks0to10"]
    lines.append(
        f"- **Logs (14d/total):** {tel['recentLogs14d']}/{tel['totalLogs']} | **Sueño medio:** {tel['sleepAvgHours'] or 'N/D'} h "
        f"({tel['sleepSource']}) | **Sesiones sueño <=6.0 h:** {tel['lowSleepSessionsLe6h']}"
    )
    lines.append(
        f"- **Picos dolor (0-10):** dedos={pains['fingerPain']:g}, codo={pains['elbowPain']:g}, "
        f"hombro={pains['shoulderPain']:g}, lumbar/rod={pains['lowerBackKneePain']:g} | "
        f"**Dolor 24 h máx:** {tel['maxPain24h']:g}/10 (no-baseline: {tel['pain24hNotBaselineCount']})"
    )
    srpe_str = f"{tel['srpeLast7d']:g}" if tel["srpeLast7d"] is not None else "N/D"
    acwr_str = f"{tel['acwr']:.2f}" if tel["acwr"] is not None else "N/D"
    grades_str = ",".join(tel["recentGradesAF"]) if tel["recentGradesAF"] else "N/D"
    lines.append(
        f"- **sRPE 7d:** {srpe_str} | **ACWR:** {acwr_str} | **Notas A-F:** {grades_str} | "
        f"**Sends:** {tel['sendsCount']} | **Semáforo Preparación:** `{tel['readinessTrafficLight']}`"
    )
    lines.append("- **Correlaciones:** " + " ".join(tel["correlations"]))

    # 4. Four Pillars (compact IDs + duration + HTL + sourceId via exact alias legend)
    lines.append("")
    excl = fp["excludedCounts"]
    lines.append(
        f"## 3. Cobertura 4 Pilares ({fp['eligibleCount']} elegibles; "
        f"excluidos: edad={excl['age']}, lesión={excl['injury']}, equipo={excl['equipment']})"
    )
    book_aliases = {
        "book_01_climbing_bible_technical": "b01",
        "book_02_beastmaking": "b02",
        "book_03_climbing_bible_practical": "b03",
        "book_04_science_of_climbing": "b04",
        "book_05_training_for_climbing": "b05",
        "book_06_rock_warriors_way": "b06",
        "book_07_new_alpinism": "b07",
        "book_08_self_coached_climber": "b08",
    }
    lines.append(
        "Leyenda `sourceId`: "
        + ", ".join(f"{short}={full}" for full, short in book_aliases.items())
    )
    lines.append("Formato: `protocolId`(min,HTL,src). USAR SOLO IDs ELEGIBLES.")

    def fmt_proto(item: dict[str, Any]) -> str:
        htl = ",HTL" if item["highTendonLoad"] else ""
        src = book_aliases.get(item["sourceId"], item["sourceId"])
        return f"{item['protocolId']}({item['durationMinutes']}m{htl},{src})"

    disc = p["primaryDiscipline"]
    is_youth = p["ageCategory"] in ("youth_under_16", "youth_16_18")
    warmups_md = [
        w for w in fp["warmups"]
        if is_youth or w["protocolId"] != "warmup_youth_playful_base"
    ]
    if warmups_md:
        lines.append("- **Calentamiento:** " + "; ".join(fmt_proto(x) for x in warmups_md))

    for pillar_name in PILLAR_ORDER:
        items = fp["pillars"].get(pillar_name) or []
        if pillar_name == "Fuerza/Dedos" and len(items) > 12:
            # Select balanced primary discipline-matched protocols across categories to keep prompt compact (~3-6 KB)
            primary_disc = [
                x for x in items
                if x.get("evidencePriority") != "alternative"
                and (not x.get("disciplines") or disc in x.get("disciplines"))
            ]
            pool = primary_disc or items
            cat_counts: dict[str, int] = {}
            shown: list[dict[str, Any]] = []
            for item in pool:
                c = item["category"]
                if cat_counts.get(c, 0) < 2:
                    shown.append(item)
                    cat_counts[c] = cat_counts.get(c, 0) + 1
                if len(shown) >= 12:
                    break
            suffix = f" *(+{len(items) - len(shown)} más en --format json)*" if len(items) > len(shown) else ""
        else:
            shown = items
            suffix = ""
        lines.append(
            f"- **{pillar_name} ({len(items)}):** "
            + ("; ".join(fmt_proto(x) for x in shown) if shown else "Ninguno")
            + suffix
        )
    if fp["requiredPrehabProtocolIds"]:
        lines.append("- **Prehab Obligatorio por Lesión:** " + ", ".join(f"`{x}`" for x in fp["requiredPrehabProtocolIds"]))

    # 5. Mandatory Rules (compact)
    lines.append("")
    lines.append("## 4. Reglas Obligatorias Aplicables")
    if mr["injuryRules"]:
        for ir in mr["injuryRules"]:
            lines.append(
                f"- **Lesión `{ir['injuryType']}` ({ir['status']}, máx dolor {ir['maxAcceptablePainScale0to10']}/10):** "
                f"{ir['safetyMessage']} | Agarre: {ir['gripRestrictions']}"
            )
    else:
        lines.append("- **Puerta clínica base:** dolor dedos <=2/10, tendón <=3/10, retorno a baseline en <=24 h (`b01`).")

    lines.append(
        "- **Orden y separación (`reglas_decision.json`):** `warmup`(>=100 movs) -> `early_fresh`(técnica/dedos máx/campus) -> "
        "`main_strength` -> `main_endurance` -> `cooldown`; >=48 h entre `HTL`; máx. 4 días/sem escalada; nunca >=3 días seguidos escalando; "
        "prohibido estiramiento estático >8 s pre-sesión, mTOR tras AMPK, full crimp por defecto en multipresa/campus, fuerza al fallo (VL40) "
        "y >3 sem consecutivas de pico láctico PE."
    )
    if p["ageCategory"] == "youth_under_16":
        lines.append("- **Protección <16 años:** prohibido campus, MAW/MED, lastre, full crimp y déficit calórico; dolor PIP 0/10 -> cese absoluto.")
    elif p["ageCategory"] == "masters_50_plus":
        lines.append("- **Protección >50 años:** calentamiento >=30 min; evitar campus/1 brazo/dinámicos extremos y días intensos seguidos.")

    # 6. Prompt Guardrails
    lines.append("")
    lines.append("## 5. Directivas de Prescripción (Checklist Obligatorio)")
    lines.append(f"1. **Cargas exactas:** copiar kg y Δ (`+kg`/`-kg`) de la Sección 1 sin recalcular.")
    lines.append(f"2. **Tiempo:** en cada sesión `sum(blocks.durationMinutes) <= {p['minutesPerSession']} min` y sincronizado con `session.durationMinutes`.")
    lines.append("3. **Criterio de parada + Sustituto Ámbar:**")
    for sc in sf["stopCriteria"]:
        lines.append(f"   - {sc}")
    lines.append(f"   - {sf['amberSubstitute']}")
    lines.append(
        "4. **Balance 4 Pilares:** cada microciclo debe cubrir `Fuerza/Dedos`, `Técnica` (en fresco), `Movilidad/Prehab` "
        "(post-sesión o día libre) y `Psicología/Mental` (respiración/caída/visualización)."
    )

    return "\n".join(lines) + "\n"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="build_coach_context.py",
        description="Build deterministic coaching context packet (JSON or compact Markdown) from training files and KB.",
    )
    parser.add_argument("--profile", default="training/profile.json", help="Path to profile.json")
    parser.add_argument("--benchmarks", default="training/benchmarks.json", help="Path to benchmarks.json")
    parser.add_argument("--logs", default="training/logs.json", help="Path to logs.json")
    parser.add_argument("--sends", default="training/sends.json", help="Path to sends.json")
    parser.add_argument("--checkins", default="training/checkins.json", help="Path to checkins.json")
    parser.add_argument(
        "--format",
        choices=("json", "markdown"),
        default="markdown",
        help="Output format: json or markdown (default: markdown)",
    )
    parser.add_argument("--out", default=None, help="Optional output file path (prints to stdout if omitted)")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    profile_raw, _ = load_json_safe(resolve_path(args.profile), {})
    benchmarks_raw, _ = load_json_safe(resolve_path(args.benchmarks), [])
    logs_raw, _ = load_json_safe(resolve_path(args.logs), [])
    sends_raw, _ = load_json_safe(resolve_path(args.sends), [])
    checkins_raw, _ = load_json_safe(resolve_path(args.checkins), [])

    protocolos_raw, _ = load_json_safe(PROTOCOLOS_PATH, [])
    lesiones_raw, _ = load_json_safe(LESIONES_PATH, {})
    decision_raw, _ = load_json_safe(DECISION_RULES_PATH, {})

    if not isinstance(profile_raw, dict):
        profile_raw = {}
    if not isinstance(benchmarks_raw, list):
        benchmarks_raw = []
    if not isinstance(logs_raw, list):
        logs_raw = []
    if not isinstance(sends_raw, list):
        sends_raw = []
    if not isinstance(checkins_raw, list):
        checkins_raw = []
    if not isinstance(protocolos_raw, list):
        protocolos_raw = []
    if not isinstance(lesiones_raw, dict):
        lesiones_raw = {}
    if not isinstance(decision_raw, dict):
        decision_raw = {}

    packet = build_context_packet(
        profile_raw=profile_raw,
        benchmarks=benchmarks_raw,
        logs=logs_raw,
        sends=sends_raw,
        checkins=checkins_raw,
        protocolos=protocolos_raw,
        lesiones_map=lesiones_raw,
        decision_data=decision_raw,
    )

    if args.format == "json":
        output = json.dumps(packet, ensure_ascii=False, indent=2) + "\n"
    else:
        output = render_markdown(packet)

    if args.out:
        out_path = resolve_path(args.out)
        assert out_path is not None
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(output, encoding="utf-8")
    else:
        sys.stdout.write(output)

    return 0


if __name__ == "__main__":
    sys.exit(main())
