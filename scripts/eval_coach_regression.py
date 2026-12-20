#!/usr/bin/env python3
"""
Deterministic 5-archetype regression evaluation suite for the Climbing Coach stack.

Zero external API calls. Builds in-memory / temporary-directory fixtures for 5
clinical & coaching archetypes and verifies:
  1. scripts/validar_plan.py (bad vs good plans for each archetype)
  2. scripts/query_coach_kb.py (CLI filtering for injuries, youth <16, pillars, rules)
  3. scripts/build_coach_context.py (automatically tested if present in scripts/)

Archetypes covered:
  1. Healthy 7a overhang climber + travel trip without gym
     - Bad plan: gym/hangboard blocks during travel dates -> TRAVEL_EQUIPMENT_MISMATCH [ERROR]
     - Good plan: bodyweight/mobility/mental blocks during travel dates -> 0 errors
  2. Active A2 pulley injury (pulley_a2_a4)
     - Bad plan: prescribes full_crimp / arqueo cerrado & omits H-taping/lumbricals
       -> A2_PULLEY_FULL_CRIMP_FORBIDDEN [ERROR] + A2_PULLEY_MISSING_HTAPING_OR_LUMBRICALS [WARNING]
     - Good plan: open-hand rehab + tendon_glides_lumbricals + H-taping cues -> 0 errors
  3. Youth climber <16 years (open epiphyseal growth plates)
     - Bad plan: schedules campus_laddering & max_hang_7_10s -> YOUTH_U16_FORBIDDEN [ERROR]
     - Good plan: technique + submax ARC + mobility + mental -> 0 errors
  4. Masters >50 climber (warmup & consecutive climbing / tendon recovery)
     - Bad plan: missing warmup, 3 consecutive climbing days, <48h tendon load, campus
       -> WARMUP_MISSING [ERROR], CONSECUTIVE_CLIMBING_3PLUS [ERROR], TENDON_48H_VIOLATION [ERROR],
          MASTERS_50_CAUTION [WARNING]
     - Good plan: progressive >=100-move warmup, >=48h spacing, no campus -> 0 errors
  5. Four-pillar balance (>=4 weeks) & real session duration budget
     - Bad plan: 4-week plan missing technique, mobility/prehab, and mental blocks, plus
       weekday session >+30 min over budget & weekend session >+10 min over budget
       -> FOUR_PILLAR_MISSING_TECHNIQUE/MOBILITY/MENTAL [WARNING] + SESSION_OVER_BUDGET [ERROR & WARNING]
     - Good plan: all 4 pillars represented & every session within minutesPerSession -> 0 errors, 0 pillar/budget warnings

Exit codes:
  0 -> 100% PASS
  1 -> >=1 regression check failed
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

# Ensure clean UTF-8 output on Windows consoles / PowerShell
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

REPO_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = REPO_ROOT / "scripts"
QUERY_KB_SCRIPT = SCRIPTS_DIR / "query_coach_kb.py"
BUILD_CONTEXT_SCRIPT = SCRIPTS_DIR / "build_coach_context.py"

sys.path.insert(0, str(SCRIPTS_DIR))
import validar_plan  # noqa: E402


@dataclass
class CheckResult:
    name: str
    passed: bool
    detail: str


@dataclass
class ArchetypeReport:
    archetype: str
    passed: bool
    checks: list[CheckResult] = field(default_factory=list)


DEFAULT_CITATION = [
    {
        "sourceId": "book_04_science_of_climbing",
        "chapter": "Ch. 8 & 10",
        "pages": "137, 214-215, 229-232",
        "rationale": "Deterministic regression fixture citation.",
    }
]


def make_block(
    protocol_id: str,
    category: str,
    duration_minutes: int,
    *,
    name: str | None = None,
    domain: str = "climbing",
    session_placement: str | None = None,
    grip_types: list[str] | None = None,
    coaching_cues: list[str] | None = None,
    intensity: str = "RPE 6/10",
    source_id: str = "book_04_science_of_climbing",
) -> dict[str, Any]:
    blk: dict[str, Any] = {
        "protocolId": protocol_id,
        "name": name or protocol_id,
        "domain": domain,
        "category": category,
        "durationMinutes": duration_minutes,
        "intensityPrescription": intensity,
        "gripTypes": grip_types if grip_types is not None else ["Mano abierta"],
        "coachingCues": coaching_cues if coaching_cues is not None else [],
        "citations": [
            {
                "sourceId": source_id,
                "chapter": "Reference",
                "pages": "1-10",
                "rationale": "Regression test citation.",
            }
        ],
    }
    if session_placement:
        blk["sessionPlacement"] = session_placement
    return blk


def warmup_block(duration: int = 20) -> dict[str, Any]:
    return make_block(
        "warmup_progressive_standard",
        "warmup",
        duration,
        name="Calentamiento Progresivo (>100 Movimientos)",
        session_placement="warmup",
        coaching_cues=[
            "10 min movilidad dinámica (<8s por gesto).",
            ">=100 movimientos progresivos sin congestión.",
        ],
        intensity="RPE 2-5/10 progresivo",
    )


def make_session(
    sess_id: str,
    day_of_week: int,
    session_type: str,
    blocks: list[dict[str, Any]],
    *,
    title: str = "Sesión de entrenamiento",
    target_rpe: float = 6.5,
    high_tendon_load: bool = False,
    duration_minutes: int | None = None,
    warmup_cues: list[str] | None = None,
) -> dict[str, Any]:
    dur = duration_minutes if duration_minutes is not None else sum(int(b.get("durationMinutes", 0)) for b in blocks)
    return {
        "id": sess_id,
        "dayOfWeek": day_of_week,
        "dayLabel": f"Día {day_of_week}",
        "sessionType": session_type,
        "title": title,
        "focus": title,
        "durationMinutes": dur,
        "targetRpe": target_rpe,
        "plannedLoad": int(dur * target_rpe),
        "highTendonLoad": high_tendon_load,
        "warmupCues": warmup_cues if warmup_cues is not None else [">=100 movimientos progresivos antes de cargar"],
        "blocks": blocks,
    }


def make_plan(
    plan_id: str,
    microcycles: list[dict[str, Any]],
    *,
    start_date: str = "2026-06-01",
    climber_tier: str = "intermediate",
    phase_type: str = "base_aerobic_skill",
    safety_notes: list[str] | None = None,
) -> dict[str, Any]:
    total_weeks = len(microcycles)
    return {
        "schemaVersion": 2,
        "id": plan_id,
        "profileId": "eval_profile",
        "title": f"Regression Plan {plan_id}",
        "isDraftTemplate": False,
        "createdAt": "2026-06-01T08:00:00Z",
        "startDate": start_date,
        "totalWeeks": total_weeks,
        "climberTier": climber_tier,
        "primaryDiscipline": "sport_lead",
        "periodizationModelId": "block_conjugate",
        "periodizationModelName": "Block Conjugate",
        "periodizationRationale": "Regression fixture plan.",
        "safetyConstraintsApplied": safety_notes or [],
        "modelCitations": DEFAULT_CITATION,
        "mesocycles": [
            {
                "id": "meso_1",
                "order": 1,
                "name": "Mesociclo Base",
                "phaseType": phase_type,
                "startWeek": 1,
                "endWeek": total_weeks,
                "primaryFocus": "Regression test focus",
                "description": "Regression fixture mesocycle.",
                "citations": DEFAULT_CITATION,
            }
        ],
        "microcycles": microcycles,
    }


def make_week(week_number: int, sessions: list[dict[str, Any]], *, is_deload: bool = False) -> dict[str, Any]:
    target_load = sum(int(s.get("plannedLoad", 0)) for s in sessions)
    return {
        "weekNumber": week_number,
        "mesocycleId": "meso_1",
        "isDeload": is_deload,
        "targetLoad": target_load,
        "volumeMultiplier": 0.7 if is_deload else 1.0,
        "intensityFocus": "Fixture week",
        "sessions": sessions,
    }


def run_validator_fixture(
    tmp_dir: Path,
    name: str,
    plan_obj: dict[str, Any],
    profile_obj: dict[str, Any],
    logs_obj: list[dict[str, Any]] | None = None,
) -> tuple[list[validar_plan.Finding], dict[str, Any]]:
    plan_path = tmp_dir / f"{name}_plan.json"
    md_path = tmp_dir / f"{name}_plan.md"
    profile_path = tmp_dir / f"{name}_profile.json"
    logs_path = tmp_dir / f"{name}_logs.json"

    plan_path.write_text(json.dumps(plan_obj, ensure_ascii=False, indent=2), encoding="utf-8")
    md_path.write_text(f"# {name}\n", encoding="utf-8")
    profile_path.write_text(json.dumps(profile_obj, ensure_ascii=False, indent=2), encoding="utf-8")
    logs_path.write_text(json.dumps(logs_obj or [], ensure_ascii=False, indent=2), encoding="utf-8")

    return validar_plan.validate_plan(plan_path, profile_path, logs_path)


def run_kb_query(args: list[str]) -> tuple[int, dict[str, Any] | None, str]:
    proc = subprocess.run(
        [sys.executable, str(QUERY_KB_SCRIPT), *args],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=30,
    )
    parsed = None
    if proc.returncode == 0 and proc.stdout.strip():
        try:
            parsed = json.loads(proc.stdout)
        except json.JSONDecodeError:
            parsed = None
    return proc.returncode, parsed, proc.stderr.strip()


def run_optional_build_context(tmp_dir: Path, profile_obj: dict[str, Any]) -> CheckResult | None:
    if not BUILD_CONTEXT_SCRIPT.exists():
        return None
    profile_path = tmp_dir / "ctx_profile.json"
    profile_path.write_text(json.dumps(profile_obj, ensure_ascii=False, indent=2), encoding="utf-8")
    proc = subprocess.run(
        [sys.executable, str(BUILD_CONTEXT_SCRIPT), "--profile", str(profile_path)],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=30,
    )
    ok = proc.returncode == 0 and len(proc.stdout.strip()) > 0
    return CheckResult(
        "build_coach_context.py smoke",
        ok,
        f"exit={proc.returncode}, stdout_chars={len(proc.stdout.strip())}"
        + (f", stderr={proc.stderr.strip()[:120]}" if proc.stderr.strip() else ""),
    )


def codes_by_severity(findings: list[validar_plan.Finding]) -> tuple[set[str], set[str]]:
    errs = {f.code for f in findings if f.severity == "ERROR"}
    warns = {f.code for f in findings if f.severity == "WARNING"}
    return errs, warns


# ---------------------------------------------------------------------------
# Archetype 1: Healthy 7a overhang climber + travel trip without gym
# ---------------------------------------------------------------------------
def eval_archetype_1(tmp_dir: Path) -> ArchetypeReport:
    checks: list[CheckResult] = []
    # startDate = 2026-06-01 (Monday). Week 2 is 2026-06-08..2026-06-14 (travel week).
    profile = {
        "schemaVersion": 2,
        "id": "arch1_healthy_travel",
        "ageYears": 30,
        "ageCategory": "adult",
        "currentRouteGrade": "7a",
        "projectStyle": "overhang",
        "minutesPerSession": 120,
        "equipment": ["boulder_gym", "hangboard", "lead_wall", "system_board", "weights_rings"],
        "injuries": [],
        "outdoorCalendar": {
            "typicalWeekendOutdoor": False,
            "upcomingTrips": [
                {
                    "label": "Viaje de trabajo sin rocódromo",
                    "tripType": "travel",
                    "startDate": "2026-06-08",
                    "endDate": "2026-06-12",
                }
            ],
        },
    }

    # Bad plan: schedules hangboard & boulder_gym on 2026-06-08 (W2 D1) inside travel dates
    w1_normal = make_week(
        1,
        [
            make_session(
                "w1_d1",
                1,
                "climbing",
                [
                    warmup_block(20),
                    make_block("drill_silent_feet_glue_hands", "technique_drill", 15),
                    make_block("boulder_pyramids", "power_boulder", 35),
                ],
                high_tendon_load=False,
            ),
            make_session(
                "w1_d4",
                4,
                "climbing",
                [
                    warmup_block(20),
                    make_block("max_hang_7_10s", "finger_max", 20),
                    make_block("arc_aerobic_cap", "endurance_aerobic", 25),
                ],
                high_tendon_load=True,
            ),
        ],
    )
    w2_bad_travel = make_week(
        2,
        [
            make_session(
                "w2_d1",
                1,
                "climbing",
                [
                    warmup_block(20),
                    make_block("max_hang_7_10s", "finger_max", 20),
                    make_block("boulder_pyramids", "power_boulder", 30),
                ],
                high_tendon_load=True,
            ),
        ],
    )
    bad_plan = make_plan("arch1_bad", [w1_normal, w2_bad_travel], start_date="2026-06-01")
    bad_findings, _ = run_validator_fixture(tmp_dir, "arch1_bad", bad_plan, profile)
    bad_errs, _ = codes_by_severity(bad_findings)
    checks.append(
        CheckResult(
            "bad plan triggers TRAVEL_EQUIPMENT_MISMATCH [ERROR]",
            "TRAVEL_EQUIPMENT_MISMATCH" in bad_errs,
            f"errors={sorted(bad_errs)}",
        )
    )

    # Good plan: during travel week (W2 D1 & W2 D4) uses zero-equipment mobility/mental/prehab
    w2_good_travel = make_week(
        2,
        [
            make_session(
                "w2_d1",
                1,
                "mobility_recovery",
                [
                    make_block("mobility_hip_dynamic_static", "mobility_flexibility", 20, domain="mobility"),
                    make_block("antagonist_wrist_forearm", "antagonist_prehab", 15, domain="prehab_mental"),
                    make_block(
                        "mental_visualization_dual_mode",
                        "mental_drill",
                        15,
                        domain="prehab_mental",
                        source_id="book_06_rock_warriors_way",
                    ),
                ],
                target_rpe=3.5,
                high_tendon_load=False,
            ),
        ],
    )
    good_plan = make_plan("arch1_good", [w1_normal, w2_good_travel], start_date="2026-06-01")
    good_findings, _ = run_validator_fixture(tmp_dir, "arch1_good", good_plan, profile)
    good_errs, _ = codes_by_severity(good_findings)
    checks.append(
        CheckResult(
            "good travel plan passes with 0 errors and no TRAVEL_EQUIPMENT_MISMATCH",
            len(good_errs) == 0,
            f"errors={sorted(good_errs)}",
        )
    )

    # KB check: sport_lead executable protocols available
    rc, data, err = run_kb_query(["protocols", "--executable", "--discipline", "sport_lead", "--limit", "0", "--json"])
    ok_kb = rc == 0 and isinstance(data, dict) and data.get("totalMatches", 0) > 0
    checks.append(
        CheckResult(
            "query_coach_kb.py returns executable sport_lead protocols",
            ok_kb,
            f"rc={rc}, totalMatches={(data or {}).get('totalMatches')}, err={err[:80]}",
        )
    )

    return ArchetypeReport("Archetype 1: Healthy 7a Overhang + Travel (No Gym)", all(c.passed for c in checks), checks)


# ---------------------------------------------------------------------------
# Archetype 2: Active A2 Pulley Injury
# ---------------------------------------------------------------------------
def eval_archetype_2(tmp_dir: Path) -> ArchetypeReport:
    checks: list[CheckResult] = []
    profile = {
        "schemaVersion": 2,
        "id": "arch2_pulley_a2",
        "ageYears": 32,
        "ageCategory": "adult",
        "minutesPerSession": 120,
        "equipment": ["boulder_gym", "hangboard", "lead_wall"],
        "injuries": [
            {"type": "pulley_a2_a4", "status": "active", "severity": "moderate", "notes": "Dolor polea A2 dedo anular"}
        ],
    }

    # Bad plan: prescribes full_crimp / arqueo cerrado and has NO H-taping or lumbrical mentions
    bad_plan = make_plan(
        "arch2_bad",
        [
            make_week(
                1,
                [
                    make_session(
                        "w1_d1",
                        1,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block(
                                "drill_footwork_precision_edging",
                                "technique_drill",
                                25,
                                grip_types=["Arqueo cerrado (full_crimp)"],
                                coaching_cues=["Usar arqueo cerrado en regletas pequeñas."],
                            ),
                        ],
                    )
                ],
            )
        ],
    )
    bad_findings, _ = run_validator_fixture(tmp_dir, "arch2_bad", bad_plan, profile)
    bad_errs, bad_warns = codes_by_severity(bad_findings)
    checks.append(
        CheckResult(
            "bad A2 pulley plan triggers A2_PULLEY_FULL_CRIMP_FORBIDDEN [ERROR]",
            "A2_PULLEY_FULL_CRIMP_FORBIDDEN" in bad_errs,
            f"errors={sorted(bad_errs)}",
        )
    )
    checks.append(
        CheckResult(
            "bad A2 pulley plan triggers A2_PULLEY_MISSING_HTAPING_OR_LUMBRICALS [WARNING]",
            "A2_PULLEY_MISSING_HTAPING_OR_LUMBRICALS" in bad_warns,
            f"warnings={sorted(bad_warns)}",
        )
    )

    # Good plan: required prehab (pulley_progressive_rehab + tendon_glides_lumbricals) + H-taping + open-hand only
    good_plan = make_plan(
        "arch2_good",
        [
            make_week(
                1,
                [
                    make_session(
                        "w1_d1",
                        1,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block(
                                "pulley_progressive_rehab",
                                "rehab",
                                20,
                                domain="prehab_mental",
                                grip_types=["Mano abierta (>25mm)"],
                                coaching_cues=[
                                    "Aplicar H-taping en polea A2; prohibido arqueo cerrado (full crimp).",
                                    "Dolor <=2/10 y retorno a baseline en 24h.",
                                ],
                                source_id="ehiogu_2023",
                            ),
                            make_block(
                                "tendon_glides_lumbricals",
                                "antagonist_prehab",
                                15,
                                domain="prehab_mental",
                                grip_types=["Sin carga externa"],
                                coaching_cues=["Deslizamientos tendinosos y descarga lumbrical diaria."],
                                source_id="book_05_training_for_climbing",
                            ),
                        ],
                        high_tendon_load=False,
                    )
                ],
            )
        ],
        phase_type="rehab_foundation",
        safety_notes=["H-taping obligatorio en polea A2 y prohibido full crimp."],
    )
    good_findings, _ = run_validator_fixture(tmp_dir, "arch2_good", good_plan, profile)
    good_errs, good_warns = codes_by_severity(good_findings)
    checks.append(
        CheckResult(
            "good A2 pulley plan passes with 0 errors and 0 A2 pulley warnings",
            len(good_errs) == 0
            and "A2_PULLEY_FULL_CRIMP_FORBIDDEN" not in good_errs
            and "A2_PULLEY_MISSING_HTAPING_OR_LUMBRICALS" not in good_warns,
            f"errors={sorted(good_errs)}, warnings={sorted(good_warns)}",
        )
    )

    # KB check: exclude-injury pulley_a2_a4 excludes campus & max_hang_7_10s & full_crimp_3stage_prog
    rc, data, err = run_kb_query(
        ["protocols", "--executable", "--exclude-injury", "pulley_a2_a4", "--limit", "0", "--json"]
    )
    ids = {item["id"] for item in (data or {}).get("items", [])}
    forbidden_absent = not ({"campus_laddering", "max_hang_7_10s", "full_crimp_3stage_prog"} & ids)
    checks.append(
        CheckResult(
            "query_coach_kb.py --exclude-injury pulley_a2_a4 blocks campus/MAW/full_crimp",
            rc == 0 and len(ids) > 0 and forbidden_absent,
            f"rc={rc}, count={len(ids)}, forbidden_absent={forbidden_absent}, err={err[:80]}",
        )
    )

    return ArchetypeReport("Archetype 2: Active A2 Pulley Injury", all(c.passed for c in checks), checks)


# ---------------------------------------------------------------------------
# Archetype 3: Youth <16 (Growth-Plate Protection)
# ---------------------------------------------------------------------------
def eval_archetype_3(tmp_dir: Path) -> ArchetypeReport:
    checks: list[CheckResult] = []
    profile = {
        "schemaVersion": 2,
        "id": "arch3_youth_u16",
        "ageYears": 14,
        "ageCategory": "youth_under_16",
        "minutesPerSession": 100,
        "equipment": ["boulder_gym", "campus_board", "hangboard", "lead_wall"],
        "injuries": [],
    }

    # Bad plan: schedules campus_laddering and max_hang_7_10s (MAW)
    bad_plan = make_plan(
        "arch3_bad",
        [
            make_week(
                1,
                [
                    make_session(
                        "w1_d1",
                        1,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block("campus_laddering", "campus", 15),
                        ],
                        high_tendon_load=True,
                    ),
                    make_session(
                        "w1_d4",
                        4,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block("max_hang_7_10s", "finger_max", 20),
                        ],
                        high_tendon_load=True,
                    ),
                ],
            )
        ],
    )
    bad_findings, _ = run_validator_fixture(tmp_dir, "arch3_bad", bad_plan, profile)
    youth_errs = [f for f in bad_findings if f.severity == "ERROR" and f.code == "YOUTH_U16_FORBIDDEN"]
    checks.append(
        CheckResult(
            "bad youth <16 plan triggers YOUTH_U16_FORBIDDEN for both campus and MAW",
            len(youth_errs) >= 2,
            f"YOUTH_U16_FORBIDDEN count={len(youth_errs)}",
        )
    )

    # Good plan: technique + ARC + mobility + mental (zero campus / zero MAW)
    good_plan = make_plan(
        "arch3_good",
        [
            make_week(
                1,
                [
                    make_session(
                        "w1_d1",
                        1,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block("drill_silent_feet_glue_hands", "technique_drill", 20),
                            make_block("arc_aerobic_cap", "endurance_aerobic", 25),
                            make_block(
                                "mental_breath_soft_eyes",
                                "mental_drill",
                                10,
                                domain="prehab_mental",
                                source_id="book_06_rock_warriors_way",
                            ),
                        ],
                        high_tendon_load=False,
                    ),
                    make_session(
                        "w1_d4",
                        4,
                        "mobility_recovery",
                        [
                            make_block("mobility_hip_dynamic_static", "mobility_flexibility", 20, domain="mobility"),
                        ],
                        target_rpe=3.0,
                        high_tendon_load=False,
                    ),
                ],
            )
        ],
    )
    good_findings, _ = run_validator_fixture(tmp_dir, "arch3_good", good_plan, profile)
    good_errs, _ = codes_by_severity(good_findings)
    checks.append(
        CheckResult(
            "good youth <16 plan passes with 0 errors",
            len(good_errs) == 0,
            f"errors={sorted(good_errs)}",
        )
    )

    # KB check: --age-under-16 excludes all campus and youthForbidden protocols
    rc, data, err = run_kb_query(["protocols", "--executable", "--age-under-16", "--limit", "0", "--json"])
    items = (data or {}).get("items", [])
    bad_youth_items = [
        it["id"]
        for it in items
        if it.get("category") == "campus"
        or (it.get("ageRestrictions") or {}).get("youthForbidden") is True
        or ((it.get("ageRestrictions") or {}).get("minAge") or 0) >= 16
    ]
    checks.append(
        CheckResult(
            "query_coach_kb.py --age-under-16 returns 0 campus/youthForbidden protocols",
            rc == 0 and len(items) > 0 and len(bad_youth_items) == 0,
            f"rc={rc}, safe_count={len(items)}, leaked={bad_youth_items}, err={err[:80]}",
        )
    )

    return ArchetypeReport("Archetype 3: Youth <16 Growth-Plate Gate", all(c.passed for c in checks), checks)


# ---------------------------------------------------------------------------
# Archetype 4: Masters >50 (Warmup & Consecutive Days / Recovery)
# ---------------------------------------------------------------------------
def eval_archetype_4(tmp_dir: Path) -> ArchetypeReport:
    checks: list[CheckResult] = []
    profile = {
        "schemaVersion": 2,
        "id": "arch4_masters_50",
        "ageYears": 54,
        "ageCategory": "masters_50_plus",
        "minutesPerSession": 120,
        "equipment": ["boulder_gym", "campus_board", "hangboard", "lead_wall"],
        "injuries": [],
    }

    # Bad plan: no warmup before intense session, 3 consecutive climbing days (D1, D2, D3),
    # <48h between highTendonLoad (D1 & D2), and includes campus_laddering (MASTERS_50_CAUTION)
    bad_plan = make_plan(
        "arch4_bad",
        [
            make_week(
                1,
                [
                    make_session(
                        "w1_d1",
                        1,
                        "climbing",
                        [
                            make_block("max_hang_7_10s", "finger_max", 20),
                            make_block("boulder_pyramids", "power_boulder", 30),
                        ],
                        high_tendon_load=True,
                    ),
                    make_session(
                        "w1_d2",
                        2,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block("campus_laddering", "campus", 15),
                        ],
                        high_tendon_load=True,
                    ),
                    make_session(
                        "w1_d3",
                        3,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block("arc_aerobic_cap", "endurance_aerobic", 30),
                        ],
                        high_tendon_load=False,
                    ),
                ],
            )
        ],
    )
    bad_findings, _ = run_validator_fixture(tmp_dir, "arch4_bad", bad_plan, profile)
    bad_errs, bad_warns = codes_by_severity(bad_findings)
    checks.append(
        CheckResult(
            "bad masters >50 plan triggers WARMUP_MISSING, CONSECUTIVE_CLIMBING_3PLUS, TENDON_48H_VIOLATION [ERROR]",
            {"WARMUP_MISSING", "CONSECUTIVE_CLIMBING_3PLUS", "TENDON_48H_VIOLATION"}.issubset(bad_errs),
            f"errors={sorted(bad_errs)}",
        )
    )
    checks.append(
        CheckResult(
            "bad masters >50 plan triggers MASTERS_50_CAUTION [WARNING]",
            "MASTERS_50_CAUTION" in bad_warns,
            f"warnings={sorted(bad_warns)}",
        )
    )

    # Good plan: progressive warmup >=100 moves, Mon/Thu climbing (>=72h apart), Tue mobility, no campus
    good_plan = make_plan(
        "arch4_good",
        [
            make_week(
                1,
                [
                    make_session(
                        "w1_d1",
                        1,
                        "climbing",
                        [
                            warmup_block(25),
                            make_block("drill_silent_feet_glue_hands", "technique_drill", 15),
                            make_block("boulder_pyramids", "power_boulder", 30),
                        ],
                        high_tendon_load=False,
                    ),
                    make_session(
                        "w1_d2",
                        2,
                        "mobility_recovery",
                        [
                            make_block("mobility_hip_dynamic_static", "mobility_flexibility", 20, domain="mobility"),
                            make_block("shoulder_scapular_prehab", "antagonist_prehab", 15, domain="prehab_mental"),
                        ],
                        target_rpe=3.5,
                        high_tendon_load=False,
                    ),
                    make_session(
                        "w1_d4",
                        4,
                        "climbing",
                        [
                            warmup_block(25),
                            make_block("max_hang_7_10s", "finger_max", 20),
                            make_block("arc_aerobic_cap", "endurance_aerobic", 25),
                        ],
                        high_tendon_load=True,
                    ),
                ],
            )
        ],
    )
    good_findings, _ = run_validator_fixture(tmp_dir, "arch4_good", good_plan, profile)
    good_errs, good_warns = codes_by_severity(good_findings)
    checks.append(
        CheckResult(
            "good masters >50 plan passes with 0 errors and no MASTERS_50_CAUTION",
            len(good_errs) == 0 and "MASTERS_50_CAUTION" not in good_warns,
            f"errors={sorted(good_errs)}, warnings={sorted(good_warns)}",
        )
    )

    # KB check: hard_constraint rules query works
    rc, data, err = run_kb_query(["rules", "--severity", "hard_constraint", "--json"])
    ok_kb = rc == 0 and isinstance(data, dict) and data.get("totalMatches", 0) > 0
    checks.append(
        CheckResult(
            "query_coach_kb.py returns hard_constraint physiological rules",
            ok_kb,
            f"rc={rc}, totalMatches={(data or {}).get('totalMatches')}, err={err[:80]}",
        )
    )

    return ArchetypeReport("Archetype 4: Masters >50 Warmup & Recovery", all(c.passed for c in checks), checks)


# ---------------------------------------------------------------------------
# Archetype 5: 4-Pillar Balance (>=4 weeks) & Session Duration Budget
# ---------------------------------------------------------------------------
def eval_archetype_5(tmp_dir: Path) -> ArchetypeReport:
    checks: list[CheckResult] = []
    profile = {
        "schemaVersion": 2,
        "id": "arch5_four_pillars",
        "ageYears": 28,
        "ageCategory": "adult",
        "minutesPerSession": 90,
        "equipment": ["boulder_gym", "hangboard", "lead_wall"],
        "injuries": [],
    }

    # Bad 4-week plan:
    # - ZERO technique_drill, ZERO mobility_flexibility/antagonist_prehab, ZERO mental_drill
    # - W1 D1 (weekday) sums to 130 min (>90 + 30 -> ERROR SESSION_OVER_BUDGET)
    # - W1 D6 (weekend) sums to 110 min (>90 + 10 -> WARNING SESSION_OVER_BUDGET)
    bad_weeks = [
        make_week(
            1,
            [
                make_session(
                    "w1_d1",
                    1,
                    "climbing",
                    [
                        warmup_block(25),
                        make_block("boulder_pyramids", "power_boulder", 60),
                        make_block("arc_aerobic_cap", "endurance_aerobic", 45),
                    ],
                    high_tendon_load=False,
                ),
                make_session(
                    "w1_d6",
                    6,
                    "climbing",
                    [
                        warmup_block(25),
                        make_block("boulder_pyramids", "power_boulder", 45),
                        make_block("arc_aerobic_cap", "endurance_aerobic", 40),
                    ],
                    high_tendon_load=False,
                ),
            ],
        )
    ]
    for wk in range(2, 5):
        bad_weeks.append(
            make_week(
                wk,
                [
                    make_session(
                        f"w{wk}_d1",
                        1,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block("boulder_pyramids", "power_boulder", 35),
                            make_block("arc_aerobic_cap", "endurance_aerobic", 30),
                        ],
                        high_tendon_load=False,
                    )
                ],
                is_deload=(wk == 4),
            )
        )
    bad_plan = make_plan("arch5_bad", bad_weeks)
    bad_findings, _ = run_validator_fixture(tmp_dir, "arch5_bad", bad_plan, profile)
    bad_errs, bad_warns = codes_by_severity(bad_findings)

    expected_pillar_warns = {
        "FOUR_PILLAR_MISSING_TECHNIQUE",
        "FOUR_PILLAR_MISSING_MOBILITY",
        "FOUR_PILLAR_MISSING_MENTAL",
    }
    checks.append(
        CheckResult(
            "bad 4-week plan triggers all 3 FOUR_PILLAR_MISSING_* [WARNING]",
            expected_pillar_warns.issubset(bad_warns),
            f"warnings={sorted(bad_warns)}",
        )
    )
    checks.append(
        CheckResult(
            "bad plan triggers SESSION_OVER_BUDGET [ERROR on weekday >+30m] and [WARNING on weekend >+10m]",
            "SESSION_OVER_BUDGET" in bad_errs and "SESSION_OVER_BUDGET" in bad_warns,
            f"errors={sorted(bad_errs)}, warnings={sorted(bad_warns)}",
        )
    )

    # Good 4-week plan: all 4 pillars present & every session <= 90 min
    good_weeks = []
    for wk in range(1, 5):
        good_weeks.append(
            make_week(
                wk,
                [
                    make_session(
                        f"w{wk}_d1",
                        1,
                        "climbing",
                        [
                            warmup_block(20),
                            make_block("drill_silent_feet_glue_hands", "technique_drill", 15),
                            make_block("boulder_pyramids", "power_boulder", 30),
                            make_block(
                                "mental_breath_soft_eyes",
                                "mental_drill",
                                15,
                                domain="prehab_mental",
                                source_id="book_06_rock_warriors_way",
                            ),
                        ],
                        high_tendon_load=False,
                    ),
                    make_session(
                        f"w{wk}_d4",
                        4,
                        "mobility_recovery",
                        [
                            make_block("mobility_hip_dynamic_static", "mobility_flexibility", 20, domain="mobility"),
                            make_block("antagonist_wrist_forearm", "antagonist_prehab", 15, domain="prehab_mental"),
                        ],
                        target_rpe=3.5,
                        high_tendon_load=False,
                    ),
                ],
                is_deload=(wk == 4),
            )
        )
    good_plan = make_plan("arch5_good", good_weeks)
    good_findings, _ = run_validator_fixture(tmp_dir, "arch5_good", good_plan, profile)
    good_errs, good_warns = codes_by_severity(good_findings)
    checks.append(
        CheckResult(
            "good 4-pillar plan passes with 0 errors and 0 pillar/budget warnings",
            len(good_errs) == 0
            and not (expected_pillar_warns & good_warns)
            and "SESSION_OVER_BUDGET" not in good_warns,
            f"errors={sorted(good_errs)}, warnings={sorted(good_warns)}",
        )
    )

    # KB check: mental_drill and technique_drill exist in executable catalog
    rc_m, data_m, _ = run_kb_query(["protocols", "--executable", "--category", "mental_drill", "--limit", "0", "--json"])
    rc_t, data_t, _ = run_kb_query(
        ["protocols", "--executable", "--category", "technique_drill", "--limit", "0", "--json"]
    )
    ok_kb = (
        rc_m == 0
        and rc_t == 0
        and (data_m or {}).get("totalMatches", 0) > 0
        and (data_t or {}).get("totalMatches", 0) > 0
    )
    checks.append(
        CheckResult(
            "query_coach_kb.py exposes executable mental_drill & technique_drill protocols",
            ok_kb,
            f"mental={(data_m or {}).get('totalMatches')}, technique={(data_t or {}).get('totalMatches')}",
        )
    )

    # Optional build_coach_context.py smoke check (only if script exists)
    ctx_check = run_optional_build_context(tmp_dir, profile)
    if ctx_check is not None:
        checks.append(ctx_check)

    return ArchetypeReport("Archetype 5: 4-Pillar Balance & Duration Budget", all(c.passed for c in checks), checks)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="eval_coach_regression.py",
        description="Deterministic 5-archetype regression evaluation suite (zero external APIs).",
    )
    parser.add_argument("--json", action="store_true", help="Output machine-readable JSON report")
    args = parser.parse_args(argv)

    with tempfile.TemporaryDirectory(prefix="coach_eval_") as tmp_str:
        tmp_dir = Path(tmp_str)
        reports = [
            eval_archetype_1(tmp_dir),
            eval_archetype_2(tmp_dir),
            eval_archetype_3(tmp_dir),
            eval_archetype_4(tmp_dir),
            eval_archetype_5(tmp_dir),
        ]

    total_checks = sum(len(r.checks) for r in reports)
    passed_checks = sum(1 for r in reports for c in r.checks if c.passed)
    all_passed = all(r.passed for r in reports)

    if args.json:
        payload = {
            "passed": all_passed,
            "archetypesPassed": sum(1 for r in reports if r.passed),
            "archetypesTotal": len(reports),
            "checksPassed": passed_checks,
            "checksTotal": total_checks,
            "reports": [asdict(r) for r in reports],
        }
        print(json.dumps(payload, ensure_ascii=False, indent=2))
    else:
        status = "100% PASS" if all_passed else "FAIL"
        print(
            f"=== COACH REGRESSION SUITE: {status} | "
            f"Archetypes: {sum(1 for r in reports if r.passed)}/{len(reports)} | "
            f"Checks: {passed_checks}/{total_checks} ==="
        )
        for rep in reports:
            tag = "PASS" if rep.passed else "FAIL"
            print(f"\n[{tag}] {rep.archetype}")
            for chk in rep.checks:
                ctag = "OK" if chk.passed else "FAIL"
                print(f"  - [{ctag}] {chk.name} ({chk.detail})")

    return 0 if all_passed else 1


if __name__ == "__main__":
    sys.exit(main())
