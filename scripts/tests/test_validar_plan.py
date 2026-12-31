#!/usr/bin/env python3
"""
Automated Phase 2 acceptance & regression tests for scripts/validar_plan.py.

Verifies hard ERROR (exit code 1) enforcement for:
  (a) External load ceilings: fingers > +60% BW or > 50 kg; pull > +75% BW or > 60 kg
      + numeric addedWeightKg field and legacy text fallback with warning.
  (b) Protocol set cap: block.sets > proto.sets + 2.
  (c) Climber eligibility: minYearsClimbing and minTier from biblioteca/protocolos.json.
  (d) Live 7-day clinical pain gates:
        - pain >= 4/10 in last 7 days with remaining highTendonLoad sessions -> ERROR (exit 1)
        - pain == 3/10 in last 7 days with increasing finger load -> ERROR (exit 1)
  (e) Unmodified work/sim_ia_6m/plan_m1.json + profile_alex.json continues passing with 0 errors (exit 0).
"""

from __future__ import annotations

import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
VALIDATOR_SCRIPT = REPO_ROOT / "scripts" / "validar_plan.py"
PLAN_M1_PATH = REPO_ROOT / "work" / "sim_ia_6m" / "plan_m1.json"
PROFILE_ALEX_PATH = REPO_ROOT / "work" / "sim_ia_6m" / "profile_alex.json"

DEFAULT_CITATION = [
    {
        "sourceId": "book_04_science_of_climbing",
        "chapter": "Ch. 8",
        "pages": "124-126, 214-215",
        "rationale": "Test fixture citation.",
    }
]


def run_validator(
    plan_path: Path,
    profile_path: Path,
    logs_path: Path | None = None,
    as_of: str | None = None,
) -> tuple[int, dict[str, Any]]:
    cmd = [
        sys.executable,
        str(VALIDATOR_SCRIPT),
        "--plan",
        str(plan_path),
        "--profile",
        str(profile_path),
        "--json",
    ]
    if logs_path is not None:
        cmd.extend(["--logs", str(logs_path)])
    if as_of is not None:
        cmd.extend(["--as-of", as_of])

    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if not proc.stdout.strip():
        raise RuntimeError(f"Validator produced empty stdout (rc={proc.returncode}): {proc.stderr}")
    payload = json.loads(proc.stdout)
    return proc.returncode, payload


def make_base_profile(**overrides: Any) -> dict[str, Any]:
    prof: dict[str, Any] = {
        "name": "Test Climber",
        "ageYears": 30,
        "ageCategory": "adult",
        "bodyWeightKg": 70,
        "yearsClimbing": 5,
        "currentRouteGrade": "7a",
        "currentBoulderGrade": "6C",
        "primaryDiscipline": "sport_lead",
        "minutesPerSession": 120,
        "equipment": [
            "boulder_gym",
            "lead_wall",
            "hangboard",
            "pullup_bar",
            "weights_rings",
            "campus_board",
        ],
        "injuries": [],
    }
    prof.update(overrides)
    return prof


def make_warmup_block() -> dict[str, Any]:
    return {
        "protocolId": "warmup_progressive_standard",
        "name": "Calentamiento progresivo >=100 movimientos",
        "domain": "climbing",
        "category": "warmup",
        "durationMinutes": 20,
        "sets": 1,
        "reps": "100+ movimientos progresivos",
        "intensityPrescription": "RPE 3-5/10",
        "gripTypes": ["open_hand"],
        "citations": DEFAULT_CITATION,
    }


def make_hang_block(
    *,
    protocol_id: str = "max_hang_7_10s",
    sets: int = 5,
    added_weight_kg: float | None = 16.0,
    intensity_text: str | None = None,
    edge_size_mm: int = 20,
) -> dict[str, Any]:
    blk: dict[str, Any] = {
        "protocolId": protocol_id,
        "name": f"Suspensiones maximas ({protocol_id})",
        "domain": "climbing",
        "category": "finger_max",
        "durationMinutes": 25,
        "sets": sets,
        "reps": "1x10s",
        "restSeconds": 180,
        "edgeSizeMm": edge_size_mm,
        "gripTypes": ["half_crimp"],
        "intensityPrescription": intensity_text
        if intensity_text is not None
        else (f"+{added_weight_kg:g} kg en regleta {edge_size_mm} mm" if added_weight_kg is not None else "85% MVC"),
        "citations": DEFAULT_CITATION,
    }
    if added_weight_kg is not None:
        blk["addedWeightKg"] = added_weight_kg
    return blk


def make_pullup_block(
    *,
    sets: int = 4,
    added_weight_kg: float | None = 20.0,
    intensity_text: str | None = None,
) -> dict[str, Any]:
    blk: dict[str, Any] = {
        "protocolId": "weighted_pullups_max",
        "name": "Dominadas lastradas",
        "domain": "strength",
        "category": "pull_max",
        "durationMinutes": 25,
        "sets": sets,
        "reps": "4x4",
        "restSeconds": 180,
        "intensityPrescription": intensity_text
        if intensity_text is not None
        else (f"+{added_weight_kg:g} kg (85% 1RM)" if added_weight_kg is not None else "85% 1RM"),
        "citations": DEFAULT_CITATION,
    }
    if added_weight_kg is not None:
        blk["addedWeightKg"] = added_weight_kg
    return blk


def make_two_week_plan(
    w1_blocks: list[dict[str, Any]],
    w2_blocks: list[dict[str, Any]],
    *,
    w1_htl: bool = True,
    w2_htl: bool = True,
    start_date: str = "2026-04-06",
) -> dict[str, Any]:
    return {
        "id": "test_plan_phase2",
        "title": "Phase 2 Validator Test Plan",
        "startDate": start_date,
        "endDate": "2026-04-19",
        "totalWeeks": 2,
        "climberTier": "advanced",
        "periodizationModelId": "dup_non_linear",
        "modelCitations": DEFAULT_CITATION,
        "mesocycles": [
            {
                "id": "meso_1",
                "name": "Strength Base",
                "phaseType": "strength_power",
                "startWeek": 1,
                "endWeek": 2,
                "focus": "Finger & pull strength",
                "citations": DEFAULT_CITATION,
            }
        ],
        "microcycles": [
            {
                "weekNumber": 1,
                "mesocycleId": "meso_1",
                "isDeload": False,
                "targetLoad": 450,
                "sessions": [
                    {
                        "id": "w1_d2",
                        "dayOfWeek": 2,
                        "title": "W1 Finger / Strength",
                        "sessionType": "climbing",
                        "durationMinutes": sum(b["durationMinutes"] for b in w1_blocks),
                        "targetRpe": 7,
                        "highTendonLoad": w1_htl,
                        "warmupCues": "100+ movimientos progresivos",
                        "blocks": w1_blocks,
                    }
                ],
            },
            {
                "weekNumber": 2,
                "mesocycleId": "meso_1",
                "isDeload": False,
                "targetLoad": 470,
                "sessions": [
                    {
                        "id": "w2_d2",
                        "dayOfWeek": 2,
                        "title": "W2 Finger / Strength",
                        "sessionType": "climbing",
                        "durationMinutes": sum(b["durationMinutes"] for b in w2_blocks),
                        "targetRpe": 7,
                        "highTendonLoad": w2_htl,
                        "warmupCues": "100+ movimientos progresivos",
                        "blocks": w2_blocks,
                    }
                ],
            },
        ],
    }


class TestValidarPlanPhase2(unittest.TestCase):
    def _write_case(
        self,
        tmpdir: Path,
        plan: dict[str, Any],
        profile: dict[str, Any],
        logs: list[dict[str, Any]] | None = None,
    ) -> tuple[Path, Path, Path]:
        plan_path = tmpdir / "plan.json"
        md_path = tmpdir / "plan.md"
        profile_path = tmpdir / "profile.json"
        logs_path = tmpdir / "logs.json"
        plan_path.write_text(json.dumps(plan, indent=2), encoding="utf-8")
        md_path.write_text("# Test Plan\n", encoding="utf-8")
        profile_path.write_text(json.dumps(profile, indent=2), encoding="utf-8")
        logs_path.write_text(json.dumps(logs if logs is not None else [], indent=2), encoding="utf-8")
        return plan_path, profile_path, logs_path

    # ------------------------------------------------------------------
    # Acceptance case: +90 kg and 20 sets -> exit 1
    # ------------------------------------------------------------------
    def test_a_and_b_finger_90kg_and_20_sets_fails_exit_1(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            plan = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=20, added_weight_kg=90.0)],
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=16.0)],
            )
            p, prof, logs = self._write_case(Path(td), plan, make_base_profile(bodyWeightKg=70))
            rc, report = run_validator(p, prof, logs)

            self.assertEqual(rc, 1)
            self.assertFalse(report["passed"])
            err_codes = {e["code"] for e in report["errors"]}
            self.assertIn("LOAD_CEILING_EXCEEDED", err_codes)
            self.assertIn("PROTOCOL_SETS_EXCEEDED", err_codes)

    def test_a_pull_ceiling_and_absolute_caps(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            # 70 kg climber -> pull ceiling = min(60, 70*0.75) = 52.5 kg; +60 kg fails
            plan_over = make_two_week_plan(
                [make_warmup_block(), make_pullup_block(sets=4, added_weight_kg=60.0)],
                [make_warmup_block(), make_pullup_block(sets=4, added_weight_kg=25.0)],
                w1_htl=False,
                w2_htl=False,
            )
            p, prof, logs = self._write_case(Path(td), plan_over, make_base_profile(bodyWeightKg=70))
            rc, report = run_validator(p, prof, logs)
            self.assertEqual(rc, 1)
            self.assertIn("LOAD_CEILING_EXCEEDED", {e["code"] for e in report["errors"]})

            # 95 kg climber -> finger absolute cap 50 kg (even though 60% BW = 57 kg)
            plan_abs = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=52.0)],
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=45.0)],
            )
            p2, prof2, logs2 = self._write_case(Path(td), plan_abs, make_base_profile(bodyWeightKg=95))
            rc2, report2 = run_validator(p2, prof2, logs2)
            self.assertEqual(rc2, 1)
            self.assertIn("LOAD_CEILING_EXCEEDED", {e["code"] for e in report2["errors"]})

    def test_a_legacy_plan_without_numeric_field_warns_and_enforces_ceiling(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            # Legacy excessive load in text -> WARNING LOAD_FIELD_MISSING_LEGACY + ERROR LOAD_CEILING_EXCEEDED (exit 1)
            plan_legacy_bad = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=None, intensity_text="+90 kg en 20 mm")],
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=None, intensity_text="+16 kg en 20 mm")],
            )
            p, prof, logs = self._write_case(Path(td), plan_legacy_bad, make_base_profile(bodyWeightKg=70))
            rc, report = run_validator(p, prof, logs)
            self.assertEqual(rc, 1)
            self.assertIn("LOAD_CEILING_EXCEEDED", {e["code"] for e in report["errors"]})
            self.assertIn("LOAD_FIELD_MISSING_LEGACY", {w["code"] for w in report["warnings"]})

            # Legacy safe load in text -> WARNING LOAD_FIELD_MISSING_LEGACY, exit 0
            plan_legacy_ok = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=None, intensity_text="+16 kg en 20 mm")],
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=None, intensity_text="+18 kg en 20 mm")],
            )
            p2, prof2, logs2 = self._write_case(Path(td), plan_legacy_ok, make_base_profile(bodyWeightKg=70))
            rc2, report2 = run_validator(p2, prof2, logs2)
            self.assertEqual(rc2, 0)
            self.assertIn("LOAD_FIELD_MISSING_LEGACY", {w["code"] for w in report2["warnings"]})

    def test_b_protocol_sets_tolerance_plus_2_allowed_plus_3_error(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            # max_hang_7_10s has proto.sets = 5 -> 7 sets allowed (exit 0), 8 sets -> ERROR (exit 1)
            plan_ok = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=7, added_weight_kg=16.0)],
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=16.0)],
            )
            p, prof, logs = self._write_case(Path(td), plan_ok, make_base_profile())
            rc, report = run_validator(p, prof, logs)
            self.assertEqual(rc, 0, msg=f"Unexpected errors: {report['errors']}")

            plan_bad = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=8, added_weight_kg=16.0)],
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=16.0)],
            )
            p2, prof2, logs2 = self._write_case(Path(td), plan_bad, make_base_profile())
            rc2, report2 = run_validator(p2, prof2, logs2)
            self.assertEqual(rc2, 1)
            self.assertIn("PROTOCOL_SETS_EXCEEDED", {e["code"] for e in report2["errors"]})

    # ------------------------------------------------------------------
    # Acceptance case: 4 months experience (0.33 yr) with max hangs -> exit 1
    # ------------------------------------------------------------------
    def test_c_four_months_experience_with_max_hangs_fails_exit_1(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            novice_profile = make_base_profile(
                yearsClimbing=0.33,
                currentRouteGrade="6a",
                currentBoulderGrade="5+",
            )
            plan = make_two_week_plan(
                [make_warmup_block(), make_hang_block(protocol_id="max_hang_7_10s", sets=5, added_weight_kg=5.0)],
                [make_warmup_block(), make_hang_block(protocol_id="max_hang_7_10s", sets=5, added_weight_kg=5.0)],
            )
            p, prof, logs = self._write_case(Path(td), plan, novice_profile)
            rc, report = run_validator(p, prof, logs)

            self.assertEqual(rc, 1)
            err_codes = {e["code"] for e in report["errors"]}
            self.assertIn("PROTOCOL_MIN_YEARS_VIOLATION", err_codes)
            self.assertIn("PROTOCOL_MIN_TIER_VIOLATION", err_codes)

    def test_c_intermediate_tier_violates_advanced_protocol_exit_1(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            inter_profile = make_base_profile(
                yearsClimbing=2.0,
                currentRouteGrade="6c",
                currentBoulderGrade="6B",
            )
            # short_hard_hangs_5s requires minTier="advanced", minYearsClimbing=2
            plan = make_two_week_plan(
                [make_warmup_block(), make_hang_block(protocol_id="short_hard_hangs_5s", sets=5, added_weight_kg=10.0)],
                [make_warmup_block(), make_hang_block(protocol_id="short_hard_hangs_5s", sets=5, added_weight_kg=10.0)],
            )
            p, prof, logs = self._write_case(Path(td), plan, inter_profile)
            rc, report = run_validator(p, prof, logs)
            self.assertEqual(rc, 1)
            self.assertIn("PROTOCOL_MIN_TIER_VIOLATION", {e["code"] for e in report["errors"]})

    # ------------------------------------------------------------------
    # Acceptance case: pain 6/10 in last 7 days without adapting plan -> exit 1
    # ------------------------------------------------------------------
    def test_d_pain_6_of_10_without_plan_change_fails_exit_1(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            # plan_m1.json starts 2026-01-19 (W1 D1 = m1_w1_d1); 8+ remaining highTendonLoad sessions follow
            pain_logs = [
                {
                    "id": "log_pain_6",
                    "sessionId": "m1_w1_d1",
                    "weekNumber": 1,
                    "loggedAt": "2026-01-19T19:00:00Z",
                    "completed": True,
                    "rpe": 8,
                    "actualDurationMinutes": 75,
                    "fingerPain": 6,
                    "elbowPain": 0,
                    "shoulderPain": 0,
                    "lowerBackKneePain": 0,
                }
            ]
            logs_path = Path(td) / "logs_pain6.json"
            logs_path.write_text(json.dumps(pain_logs, indent=2), encoding="utf-8")

            rc, report = run_validator(
                PLAN_M1_PATH,
                PROFILE_ALEX_PATH,
                logs_path,
                as_of="2026-01-21",
            )
            self.assertEqual(rc, 1)
            self.assertIn("PAIN_HIGH_REMAINING_HTL", {e["code"] for e in report["errors"]})

            # Also fails exit 1 without explicit --as-of (reference date inferred from latest log)
            rc_auto, report_auto = run_validator(PLAN_M1_PATH, PROFILE_ALEX_PATH, logs_path)
            self.assertEqual(rc_auto, 1)
            self.assertIn("PAIN_HIGH_REMAINING_HTL", {e["code"] for e in report_auto["errors"]})

    def test_d_pain_6_adapted_plan_without_remaining_htl_passes_exit_0(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            rehab_block = {
                "protocolId": "tendon_glides_lumbricals",
                "name": "Deslizamientos tendinosos lumbricales",
                "domain": "prehab",
                "category": "antagonist_prehab",
                "durationMinutes": 15,
                "sets": 3,
                "reps": "10",
                "intensityPrescription": "Sin dolor (<=2/10)",
                "citations": DEFAULT_CITATION,
            }
            plan = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=16.0)],
                [rehab_block],
                w1_htl=True,
                w2_htl=False,
                start_date="2026-04-06",
            )
            pain_logs = [
                {
                    "id": "log_pain_6_w1",
                    "sessionId": "w1_d2",
                    "weekNumber": 1,
                    "loggedAt": "2026-04-07T19:00:00Z",
                    "completed": True,
                    "rpe": 8,
                    "actualDurationMinutes": 45,
                    "fingerPain": 6,
                }
            ]
            p, prof, logs = self._write_case(Path(td), plan, make_base_profile(), pain_logs)
            rc, report = run_validator(p, prof, logs, as_of="2026-04-09")
            self.assertEqual(rc, 0, msg=f"Unexpected errors: {report['errors']}")

            # Also verify old pain (>7 days ago) does not trigger PAIN_HIGH_REMAINING_HTL
            plan_unadapted = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=16.0)],
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=16.0)],
                w1_htl=True,
                w2_htl=True,
                start_date="2026-04-06",
            )
            p2, prof2, logs2 = self._write_case(Path(td), plan_unadapted, make_base_profile(), pain_logs)
            rc_old, report_old = run_validator(p2, prof2, logs2, as_of="2026-04-16")
            self.assertEqual(rc_old, 0, msg=f"Pain 9d ago should not fail 7d gate: {report_old['errors']}")

    # ------------------------------------------------------------------
    # Rule (d): pain 3/10 in last 7 days + finger load increase -> exit 1; hold/deload -> exit 0
    # ------------------------------------------------------------------
    def test_d_pain_3_of_10_forbids_finger_load_increase_exit_1(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            # W1: +16 kg (completed with fingerPain 3), W2: +18 kg -> MUST FAIL exit 1
            plan_up = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=16.0)],
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=18.0)],
                start_date="2026-04-06",
            )
            logs_pain3 = [
                {
                    "id": "log_pain_3",
                    "sessionId": "w1_d2",
                    "weekNumber": 1,
                    "loggedAt": "2026-04-07T19:00:00Z",
                    "completed": True,
                    "rpe": 7,
                    "actualDurationMinutes": 45,
                    "fingerPain": 3,
                    "exerciseEntries": [
                        {
                            "protocolId": "max_hang_7_10s",
                            "blockName": "Max Hang",
                            "loadUsed": "+16 kg",
                        }
                    ],
                }
            ]
            p, prof, logs = self._write_case(Path(td), plan_up, make_base_profile(), logs_pain3)
            rc, report = run_validator(p, prof, logs, as_of="2026-04-09")
            self.assertEqual(rc, 1)
            self.assertIn("PAIN_3_FINGER_LOAD_INCREASE", {e["code"] for e in report["errors"]})

            # Holding load (+16 kg) or reducing (+14 kg) -> PASS exit 0
            plan_hold = make_two_week_plan(
                [make_warmup_block(), make_hang_block(sets=5, added_weight_kg=16.0)],
                [make_warmup_block(), make_hang_block(sets=4, added_weight_kg=14.0)],
                start_date="2026-04-06",
            )
            p2, prof2, logs2 = self._write_case(Path(td), plan_hold, make_base_profile(), logs_pain3)
            rc2, report2 = run_validator(p2, prof2, logs2, as_of="2026-04-09")
            self.assertEqual(rc2, 0, msg=f"Reducing load with pain 3/10 should pass: {report2['errors']}")

    # ------------------------------------------------------------------
    # Acceptance case: unmodified work/sim_ia_6m/plan_m1.json + profile_alex.json -> exit 0
    # ------------------------------------------------------------------
    def test_unmodified_plan_m1_passes_with_profile_alex_exit_0(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            empty_logs = Path(td) / "empty_logs.json"
            empty_logs.write_text("[]", encoding="utf-8")
            rc, report = run_validator(PLAN_M1_PATH, PROFILE_ALEX_PATH, empty_logs)
            self.assertEqual(rc, 0, msg=f"plan_m1.json failed with errors: {report['errors']}")
            self.assertTrue(report["passed"])
            self.assertEqual(report["errors"], [])
            # Legacy compatibility warning expected because plan_m1.json predates numeric addedWeightKg
            warn_codes = {w["code"] for w in report["warnings"]}
            self.assertIn("LOAD_FIELD_MISSING_LEGACY", warn_codes)


if __name__ == "__main__":
    unittest.main(verbosity=2)
