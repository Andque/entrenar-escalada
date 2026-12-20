#!/usr/bin/env python3
"""
AI Coach 6-Month Macrocycle Builder for Twin Profile "Álex" (7a -> 7b mixed).

Strictly grounded in the audited 3-layer KB:
  - biblioteca/protocolos.json (83 v2 protocols)
  - biblioteca/fuentes.json (8 manuals + 13 peer-reviewed studies + 4 platforms)
  - biblioteca/motor/matriz_consenso.md & .agent/skills/climbing-planner/SKILL.md

Generates 4 valid MacrocyclePlanV2 JSONs (+ synchronized .md companions) in work/sim_ia_6m/:
  1. plan_m1.json            (Meses 1-3, Semanas 1-12: Invierno / ATR + Base + Fuerza + PE 7b)
  2. plan_m2.json            (Meses 4-6, Semanas 13-24: Primavera / Roca DUP + MAW->MED)
  3. plan_m2_post_trip.json  (Ajuste en vivo: viaje roca 4 días en M2 Semana 5 / W17)
  4. plan_m2_post_elbow.json (Ajuste en vivo: brote leve codo 3/10 sin retorno 24h en M2 Semana 8 / W20)
"""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
BIB_DIR = REPO_ROOT / "biblioteca"
OUT_DIR = Path(__file__).resolve().parent

PROTOCOLOS: dict[str, dict[str, Any]] = {
    p["id"]: p
    for p in json.loads((BIB_DIR / "protocolos.json").read_text(encoding="utf-8"))
}
FUENTES_IDS: set[str] = {
    f["id"]
    for f in json.loads((BIB_DIR / "fuentes.json").read_text(encoding="utf-8"))
}

DAY_LABELS = {
    1: "Lunes",
    2: "Martes",
    3: "Miércoles",
    4: "Jueves",
    5: "Viernes",
    6: "Sábado",
    7: "Domingo",
}


def cite(source_id: str, chapter: str, pages: str, rationale: str) -> dict[str, str]:
    assert source_id in FUENTES_IDS, f"Invalid sourceId: {source_id}"
    return {
        "sourceId": source_id,
        "chapter": chapter,
        "pages": pages,
        "rationale": rationale,
    }


def make_block(
    protocol_id: str,
    duration_minutes: int,
    *,
    name: str | None = None,
    sets: int | None = None,
    reps: str | None = None,
    work_seconds: int | None = None,
    rest_reps_seconds: int | None = None,
    rest_sets_seconds: int | None = None,
    intensity: str | None = None,
    edge_mm: int | None = None,
    target_grade_hint: str | None = None,
    extra_cues: list[str] | None = None,
    extra_citations: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    assert protocol_id in PROTOCOLOS, f"Unknown protocolId: {protocol_id}"
    proto = PROTOCOLOS[protocol_id]
    cues = list(proto.get("coachingCues") or [])
    if extra_cues:
        cues.extend(extra_cues)
    citations = copy.deepcopy(proto.get("citations") or [])
    if extra_citations:
        citations.extend(extra_citations)

    blk: dict[str, Any] = {
        "protocolId": protocol_id,
        "name": name or proto["name"],
        "domain": proto["domain"],
        "category": proto["category"],
        "energySystem": proto["energySystem"],
        "durationMinutes": duration_minutes,
        "intensityPrescription": intensity or proto["intensityPrescription"],
        "gripTypes": list(proto.get("gripTypes") or []),
        "coachingCues": cues,
        "citations": citations,
        "sessionPlacement": proto.get("sessionPlacement"),
        "stopCriterion": proto.get("stopCriterion"),
    }

    opt_map = {
        "sets": sets if sets is not None else proto.get("sets"),
        "reps": reps if reps is not None else proto.get("reps"),
        "workSeconds": work_seconds if work_seconds is not None else proto.get("workSeconds"),
        "restBetweenRepsSeconds": (
            rest_reps_seconds
            if rest_reps_seconds is not None
            else proto.get("restBetweenRepsSeconds")
        ),
        "restBetweenSetsSeconds": (
            rest_sets_seconds
            if rest_sets_seconds is not None
            else proto.get("restBetweenSetsSeconds")
        ),
        "edgeSizeMm": edge_mm if edge_mm is not None else proto.get("edgeSizeMm"),
        "targetGradeHint": target_grade_hint,
    }
    for k, v in opt_map.items():
        if v is not None:
            blk[k] = v
    return blk


def make_session(
    session_id: str,
    day_of_week: int,
    session_type: str,
    title: str,
    focus: str,
    target_rpe: float,
    blocks: list[dict[str, Any]],
    warmup_cues: list[str],
    safety_notes: list[str],
) -> dict[str, Any]:
    dur = sum(int(b["durationMinutes"]) for b in blocks)
    htl = any(bool(PROTOCOLOS[b["protocolId"]].get("highTendonLoad")) for b in blocks)
    return {
        "id": session_id,
        "dayOfWeek": day_of_week,
        "dayLabel": DAY_LABELS[day_of_week],
        "sessionType": session_type,
        "title": title,
        "focus": focus,
        "durationMinutes": dur,
        "targetRpe": target_rpe,
        "plannedLoad": int(round(dur * target_rpe)),
        "highTendonLoad": htl,
        "warmupCues": warmup_cues,
        "blocks": blocks,
        "safetyNotes": safety_notes,
    }


def make_microcycle(
    week_number: int,
    mesocycle_id: str,
    is_deload: bool,
    volume_multiplier: float,
    intensity_focus: str,
    sessions: list[dict[str, Any]],
) -> dict[str, Any]:
    target_load = sum(int(s["plannedLoad"]) for s in sessions)
    return {
        "weekNumber": week_number,
        "mesocycleId": mesocycle_id,
        "isDeload": is_deload,
        "targetLoad": target_load,
        "volumeMultiplier": volume_multiplier,
        "intensityFocus": intensity_focus,
        "sessions": sessions,
    }


WARMUP_CLIMB_CUES = [
    "Movilidad articular dinámica de hombros, cadera y dedos (CERO estiramiento estático >8 s pre-sesión, book_04 p. 42).",
    "Rampa progresiva obligatoria de >=100 movimientos en pared (5c -> 6a -> 6b -> 6c) antes de regletas o alta intensidad (book_04 pp. 214-215; book_03 p. 19).",
    "Activar escápulas en retracción/depresión y realizar 2-3 suspensiones submáximas progresivas en regleta >=20 mm antes de carga máxima.",
]

WARMUP_GYM_CUES = [
    "5-8 min de movilidad dinámica torácica, escápulas y cadera sin estático largo previo (book_04 p. 54).",
    "2 series de aproximación progresiva (50% y 70% de carga) cuidando técnica y velocidad concéntrica (VL20).",
]

WARMUP_RECOVERY_CUES = [
    "Respiración nasal diafragmática y movilidad articular suave sin carga tendinosa ni fatiga metabólica.",
]


# ==============================================================================
# PLAN 1: M1 (Meses 1-3, Semanas 1-12) — Invierno / ATR + Base + Fuerza + PE 7b
# Layout óptimo L-J (3 sesiones + Mié DESCANSO) compatible con roca/esquí fin de semana:
#   D1 (Lun): Escalada — MAW 18mm fresco (o PE pico en W10) + Potencia/Técnica
#   D2 (Mar): Gimnasio VL20 (sin fallo, sin fatigar piernas pre-esquí) + Core + Antagonistas + PNF (día sin escalada)
#   D3 (Mié): DESCANSO COMPLETO (1 día libre tras gym antes de escalar Jue; 72h entre escaladas Lun->Jue)
#   D4 (Jue): Escalada — Técnica fresca (progresión 4 niveles book_08) + Mental (3 etapas book_06) + Aeróbico/PE (48h antes de roca sáb)
# ==============================================================================
def build_plan_m1() -> dict[str, Any]:
    mesocycles = [
        {
            "id": "meso_m1_1",
            "order": 1,
            "name": "M1.1 — Acumulación: Base Aeróbica, Técnica N1-N2 y MAW 18mm",
            "phaseType": "base_aerobic_skill",
            "startWeek": 1,
            "endWeek": 4,
            "primaryFocus": "Capilarización ARC (>=20-35 min), economía técnica (pies/brazos rectos), base MAW 18mm y fuerza VL20 + PNF.",
            "description": (
                "Fase de Acumulación (ritmo 3:1 con W4 descarga). Establece capacidad aeróbica local en antebrazos "
                "(ARC 10-25% MVC), automatiza Nivel 1-2 de técnica (book_08) y Etapa 1 mental (respiración/visualización, book_06), "
                "e inicia progresión MAW 18mm (10s, margen EL 3s) en fresco el lunes. Gimnasio VL20+PNF el martes con miércoles de descanso total."
            ),
            "citations": [
                cite("book_04_science_of_climbing", "Ch. 9: ATR Periodization & Aerobic Base", "161, 246-249", "Bloque de Acumulación ATR y zona aeróbica local 10-25% MVC."),
                cite("book_08_self_coached_climber", "Ch. 4-6 & 10: Movement Foundation & ARC", "84-140, 238-247", "Progresión motora Nivel 1-2 y ARC continuo >=20-35 min."),
                cite("book_01_climbing_bible_technical", "Ch. 2 & 6: 3:1 Waves & Gym Spacing", "515, 596, 613", "Ritmo de carga 3:1 y separación entre pesas y escalada dura."),
            ],
        },
        {
            "id": "meso_m1_2",
            "order": 2,
            "name": "M1.2 — Transformación I: Fuerza Máxima Dedos (MAW 18mm) y Potencia",
            "phaseType": "max_strength",
            "startWeek": 5,
            "endWeek": 8,
            "primaryFocus": "Pico de fuerza máxima de dedos (MAW 18mm +1-2 kg), potencia de bloque/plafón, técnica N2-N3 y transición a PE.",
            "description": (
                "Bloque de fuerza máxima y potencia (ritmo 3:1 con W8 descarga). Eleva el techo de dedos desde 126% PC "
                "hacia >130% PC mediante MAW 18mm fresco + bloque al límite/plafón. Mantiene capacidad aeróbica (gap <=7-14 d) "
                "e introduce dosis controlada de PE (boulder 4x4 en W6) + Etapa 2 mental (riesgo A-B-C y Thinkbox/Playbox)."
            ),
            "citations": [
                cite("book_04_science_of_climbing", "Ch. 8: MAW 18mm & VL20 Strength", "31-32, 124-126, 137", "Protocolo Eva López MAW 18mm (10s, EL 3s) y fuerza general VL20."),
                cite("lopez_rivera_2012", "Max Hangs vs Min Edge Order", "DOI 10.1080/19346182.2012.716061", "Completar fase MAW antes de migrar a MED maximiza ganancia (+10%)."),
                cite("book_06_rock_warriors_way", "Ch. 4-7: Risk Assessment & Attention", "120-210", "Evaluación objetiva del riesgo y gestión atencional Thinkbox/Playbox."),
            ],
        },
        {
            "id": "meso_m1_3",
            "order": 3,
            "name": "M1.3 — Transformación II: Fuerza-Resistencia Específica 7b (PE)",
            "phaseType": "power_pe",
            "startWeek": 9,
            "endWeek": 10,
            "primaryFocus": "Bloque láctico específico (2 semanas <=3 máx) atacando el limitante #1 (PE) sin sesiones consecutivas.",
            "description": (
                "Bloque concentrado de 2 semanas de Fuerza-Resistencia (cumpliendo estrictamente el techo de <=3 semanas "
                "lácticas consecutivas, book_05 p. 455). En W9 mantiene estímulo MAW lunes + series de vías jueves; en W10 "
                "aplica 2x/sem de PE (Lun 4x4 + reposos activos, Jue series de vías, 72h de separación, nunca consecutivas) "
                "con técnica N3-N4 y Etapa 3 mental (caídas progresivas y 7 pasos Rock Warrior)."
            ),
            "citations": [
                cite("book_05_training_for_climbing", "Ch. 8-9: Power Endurance Cap & 4x4", "229, 386-387, 455", "Límite de <=3 semanas lácticas pico consecutivas para proteger mitocondrias."),
                cite("book_02_beastmaking", "Ch. 11: Endurance Spacing", "231", "Máximo 2 sesiones semanales de PE y nunca en días consecutivos."),
                cite("book_01_climbing_bible_technical", "Ch. 2 & 3: Route Intervals & Falling", "308-310, 396", "Series de vías específicas y práctica progresiva de caídas."),
            ],
        },
        {
            "id": "meso_m1_4",
            "order": 4,
            "name": "M1.4 — Realización: Tapering Progresivo y Pico 7b (W11-W12)",
            "phaseType": "peak_taper",
            "startWeek": 11,
            "endWeek": 12,
            "primaryFocus": "Recorte progresivo de volumen (-46% en W11, -61% en W12), intensidad neural constante y 0 pesas pesadas.",
            "description": (
                "Tapering progresivo de 2 semanas (book_04 pp. 237-239; book_01 pp. 597-599). Elimina por completo las pesas "
                "pesadas y el acondicionamiento general, conserva activación neural breve y precisa de dedos y táctica en pared, "
                "y protege piel y SNC 48h antes de los intentos de 7b en fin de semana."
            ),
            "citations": [
                cite("book_04_science_of_climbing", "Ch. 9: Tapering Meta-Analysis", "237-239", "Recorte 41-60% volumen, intensidad constante, eliminar fuerza general."),
                cite("book_01_climbing_bible_technical", "Ch. 6: 2-Week Climbing Taper", "597-599", "Tapering de 2 semanas con 2 días de descanso previo al objetivo."),
            ],
        },
    ]

    microcycles: list[dict[str, Any]] = []

    # Helper to build M1 Gym + PNF Day (D2 Tue, non-climbing day!)
    def m1_gym_tuesday(wk: int, is_deload: bool, phase: str) -> dict[str, Any]:
        if phase == "peak_taper":
            # ZERO heavy weights in taper (book_04 pp. 237-239)
            if wk == 11:
                blocks = [
                    make_block("antagonist_wrist_forearm", 15, intensity="Ligero-moderado, 2x15 sin fatiga"),
                    make_block("shoulder_scapular_prehab", 15, intensity="Activación escapular I-Y-T sin fatiga"),
                    make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF suave (CR 5s) sin agujetas; día sin escalada"),
                ]
                return make_session(
                    f"m1_w{wk}_d2", 2, "mobility_recovery",
                    "Tapering: Prehab Escapular, Antagonistas y Movilidad PNF (0 Pesas)",
                    "Mantener rango articular y equilibrio tendinoso eliminando pesas pesadas en tapering.",
                    4.0, blocks, WARMUP_RECOVERY_CUES,
                    ["CERO pesas pesadas en tapering (book_04 pp. 237-239).", "PNF en día sin escalada (book_04 pp. 222-224)."],
                )
            blocks = [
                make_block("tendon_glides_lumbricals", 10, intensity="Suave sin fatiga para deslizamiento tendinoso"),
                make_block("antagonist_wrist_forearm", 15, intensity="Bombeo ligero circulatorio, 2x15"),
                make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad suave de cadera para high-steps"),
            ]
            return make_session(
                f"m1_w{wk}_d2", 2, "mobility_recovery",
                "Tapering Final: Prehab Suave y Movilidad de Cadera (0 Pesas)",
                "Descarga total de SNC y musculatura general preservando frescura para el fin de semana.",
                3.5, blocks, WARMUP_RECOVERY_CUES,
                ["CERO pesas pesadas ni estiramientos agresivos en semana pico (book_04 p. 239)."],
            )

        if is_deload:
            blocks = [
                make_block("general_strength_bodyweight_rings", 25, sets=2, reps="6-8 (RIR 3-4)", intensity="Mantenimiento ligero en anillas sin fallo"),
                make_block("core_climbing_tension", 15, sets=2, intensity="Tensión limpia sin fatiga lumbar"),
                make_block("antagonist_wrist_forearm", 15, sets=2, intensity="2x15 moderado"),
                make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF moderado día sin escalada"),
                make_block("mobility_hip_dynamic_static", 15, intensity="Cadera estática suave 30-45s"),
            ]
            return make_session(
                f"m1_w{wk}_d2", 2, "strength_conditioning",
                f"Descarga Gym: Mantenimiento Anillas, Core, Antagonistas y PNF (W{wk})",
                "Descarga de fuerza general (-35% volumen) + movilidad PNF en día sin escalada.",
                5.5, blocks, WARMUP_GYM_CUES,
                ["Sin pesas pesadas en descarga; mañana miércoles es DESCANSO COMPLETO antes del jueves."],
            )

        # Normal load weeks (W1-W3, W5-W7, W9-W10)
        pull_sets = 3 if wk in (1, 9, 10) else 4
        pull_load = "VL20: 4 reps @ +18-20 kg (126-129% PC, RIR 2-3, cortar si velocidad cae >20%)" if wk <= 4 else (
            "VL20: 3-4 reps @ +21-24 kg (130-135% PC, RIR 2-3, nunca al fallo)" if wk <= 7 else
            "Mantenimiento neural VL20: 3x3 @ +22 kg (RIR 3, cero fatiga residual para PE)"
        )
        gen_dur = 25 if wk <= 7 else 20
        nordic_dur = 15 if wk <= 7 else 0
        blocks = [
            make_block("weighted_pullups_max", 20, sets=pull_sets, reps="3-4 (VL20, RIR 2-3)", intensity=pull_load),
            make_block(
                "general_strength_weights", gen_dur, sets=3, reps="4-5 (VL20, RIR 2-3)",
                intensity="Peso muerto rumano ligero/empuje vertical sin fallo (no machacar piernas para esquí de travesía)",
                extra_cues=["Evitar hipertrofia/fallo de piernas para no comprometer el esquí de travesía del fin de semana (book_05 p. 336)."],
            ),
        ]
        if nordic_dur:
            blocks.append(make_block("nordic_posterior_chain", nordic_dur, sets=2, reps="5 excéntricas controladas (RIR 3)", intensity="Prehab cadena posterior/rodilla para esquí y taloneos, sin agujetas"))
        blocks.extend([
            make_block("core_climbing_tension", 15, sets=3, intensity="Anti-extensión/anti-rotación (ab roll-out, dead bug; 0 crunches, planchas <=15s)"),
            make_block("antagonist_wrist_forearm", 15, sets=2, intensity="Extensores muñeca + pronadores + rotadores externos"),
            make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF (CR/CRAC) de hombros/torácica en día SIN escalada (book_04 pp. 222-224)"),
            make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad cadera (frog, splits, rotación externa) para high-steps"),
        ])
        rpe = 6.5 if wk in (1, 9, 10) else 7.0
        return make_session(
            f"m1_w{wk}_d2", 2, "strength_conditioning",
            f"Fuerza General VL20, Core, Antagonistas y PNF (W{wk})",
            "Fuerza general sin fallo (VL20/RIR 2-3) + movilidad PNF en día sin escalada.",
            rpe, blocks, WARMUP_GYM_CUES,
            [
                "Mañana miércoles es DESCANSO COMPLETO (1 día libre tras pesas antes de escalar duro el jueves, book_01 p. 515).",
                "PNF estrictamente en día sin escalada (book_04 pp. 222-224). Sin fallo en piernas para proteger esquí del fin de semana.",
            ],
        )

    # Build W1..W12 of M1
    for wk in range(1, 13):
        if wk <= 4:
            meso_id, phase = "meso_m1_1", "base_aerobic_skill"
            is_deload = wk == 4
            vol_mult = {1: 0.85, 2: 0.95, 3: 1.00, 4: 0.65}[wk]
        elif wk <= 8:
            meso_id, phase = "meso_m1_2", "max_strength"
            is_deload = wk == 8
            vol_mult = {5: 0.90, 6: 0.98, 7: 1.05, 8: 0.65}[wk]
        elif wk <= 10:
            meso_id, phase = "meso_m1_3", "power_pe"
            is_deload = False
            vol_mult = {9: 0.98, 10: 1.02}[wk]
        else:
            meso_id, phase = "meso_m1_4", "peak_taper"
            is_deload = False
            vol_mult = {11: 0.58, 12: 0.42}[wk]

        # ---------------- D1 (MONDAY) ----------------
        if wk in (1, 2, 3):
            maw_load = {
                1: "18 mm half-crimp/open-hand: 4x10s @ +14 kg (~120% PC, EL 3s margen, 3 min desc)",
                2: "18 mm half-crimp/open-hand: 4x10s @ +16 kg (~123% PC, EL 3s margen, 3 min desc)",
                3: "18 mm half-crimp/open-hand: 5x10s @ +18 kg (~126% PC, EL 3s margen, 3 min desc)",
            }[wk]
            d1_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs (5c-6b) + 2 suspensiones progresivas 20mm"),
                make_block("max_hang_7_10s", 22 if wk < 3 else 24, sets=4 if wk < 3 else 5, reps="10 s (EL 3 s)", edge_mm=18, intensity=maw_load),
                make_block("boulder_pyramids", 30 if wk == 1 else 35, intensity="Bloques técnicos submáximos 6A-6B+ priorizando pies silenciosos y control de cadera", target_grade_hint="6A-6B+"),
                make_block("core_climbing_tension", 15, sets=3, intensity="Tensión corporal en barra/suelo (planchas <=15s, 0 crunches)"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento estático suave post-sesión (20-45s) + SMR"),
            ]
            d1 = make_session(
                f"m1_w{wk}_d1", 1, "climbing",
                f"Fuerza Dedos MAW 18mm + Pirámide Técnica de Bloque (W{wk})",
                "Reclutamiento MAW 18mm fresco + transferencia a bloque submáximo sin fatiga metabólica.",
                7.0 if wk == 1 else (7.5 if wk == 2 else 8.0),
                d1_blocks, WARMUP_CLIMB_CUES,
                ["MAW 18mm siempre fresco tras calentamiento >=100 movs; respetar regla ±15° (book_02 p. 105).", "Si escalaste duro el domingo en roca, rotar Lun<->Mar para garantizar 48h de dedos."],
            )
        elif wk == 4:
            # Deload week W4 (no HTL!, ~60% load to avoid >100% rebound into W5)
            d1_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs suaves (5b-6a+)"),
                make_block("drill_twist_flag_dropknee", 20, intensity="Nivel 2 book_08: giros, banderas y drop-knees fluidos en 6a+-6b", target_grade_hint="6a+-6b"),
                make_block("arc_aerobic_cap", 30, intensity="ARC suave 10-20% MVC, congestión <=2/5, foco en reposos activos"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento post-sesión + SMR"),
            ]
            d1 = make_session(
                f"m1_w{wk}_d1", 1, "climbing",
                "Descarga W4: Técnica Nivel 2 (Cadera/Bandera) + ARC Regenerativo",
                "Descarga tendinosa de dedos (~60% carga) manteniendo capilarización y aprendizaje motor N2.",
                5.5, d1_blocks, WARMUP_CLIMB_CUES,
                ["Semana de descarga (ritmo 3:1): cero carga máxima de dedos ni fallo."],
            )
        elif wk in (5, 6, 7):
            maw_load = {
                5: "18 mm half-crimp/open-hand: 4x10s @ +19 kg (~128% PC, EL 3s, 3 min desc)",
                6: "18 mm half-crimp/open-hand: 5x10s @ +20 kg (~129% PC, EL 3s, 3 min desc)",
                7: "18 mm half-crimp/open-hand: 5x10s @ +21.5 kg (~131% PC objetivo, EL 3s, 3 min desc)",
            }[wk]
            boulder_pid = "limit_bouldering" if wk in (5, 7) else "board_hard_session"
            d1_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos + 3 aproximaciones en regleta"),
                make_block("max_hang_7_10s", 24, sets=4 if wk == 5 else 5, reps="10 s (EL 3 s)", edge_mm=18, intensity=maw_load),
                make_block(boulder_pid, 35 if wk < 7 else 40, intensity="Bloques de 3-6 movs al límite (6B+-6C) con 3-5 min de descanso; cortar si baja potencia", target_grade_hint="6B+-6C"),
                make_block("wall_core_tension_drills", 15, intensity="Tensión de pies en desplome 35-45° (tic-tac, pies romos)"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave post-sesión + SMR"),
            ]
            d1 = make_session(
                f"m1_w{wk}_d1", 1, "climbing",
                f"Fuerza Máxima MAW 18mm + {'Bloque Límite' if boulder_pid == 'limit_bouldering' else 'System Board 40°'} (W{wk})",
                "Sobrecarga neural de dedos MAW 18mm + potencia específica de movimientos 7b.",
                7.5 if wk == 5 else (8.0 if wk == 6 else 8.5),
                d1_blocks, WARMUP_CLIMB_CUES,
                ["CERO endurance/AMPK hoy; mTOR puro con descansos >=3 min (book_04 p. 231).", "Respetar 48h desde roca del sábado; si escalaste domingo, intercambiar con martes."],
            )
        elif wk == 8:
            # Deload week W8 (no HTL, ~60% load to avoid >100% rebound into W9)
            d1_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs fáciles"),
                make_block("drill_footwork_precision_edging", 20, intensity="Nivel 3 book_08: precisión de pies, look up-down, chips only", target_grade_hint="6a+-6b+"),
                make_block("arc_aerobic_cap", 30, intensity="ARC suave 30 min, foco en respiración y reposos activos"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + SMR"),
            ]
            d1 = make_session(
                f"m1_w{wk}_d1", 1, "climbing",
                "Descarga W8: Precisión de Pies Nivel 3 + ARC Regenerativo",
                "Supercompensación tras bloque de fuerza máxima (~60% carga) antes del bloque pico de PE.",
                5.5, d1_blocks, WARMUP_CLIMB_CUES,
                ["Semana de descarga (ritmo 3:1): preparar tendones y SNC para bloque específico PE W9-W10."],
            )
        elif wk == 9:
            # W9 D1: Finger max maintenance (keeps gap <=14d!) + submax power pyramid
            d1_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos"),
                make_block("max_hang_7_10s", 20, sets=3, reps="10 s (EL 3-4 s)", edge_mm=18, intensity="Mantenimiento neural MAW 18mm: 3x10s @ +20 kg (~129% PC, 3 min desc, cero fallo)"),
                make_block("boulder_pyramids", 35, intensity="Pirámide submáxima 6A+-6B+ con control de ritmo y reposo activo", target_grade_hint="6A+-6B+"),
                make_block("core_climbing_tension", 15, sets=3, intensity="Core funcional anti-extensión sin fatiga lumbar"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento estático suave + SMR"),
            ]
            d1 = make_session(
                f"m1_w{wk}_d1", 1, "climbing",
                "Mantenimiento Dedos MAW 18mm + Pirámide Submáxima (W9)",
                "Preservar ganancias de fuerza de dedos (<14 d anti-desentrenamiento) mientras el jueves entra PE específica.",
                7.5, d1_blocks, WARMUP_CLIMB_CUES,
                ["MAW 18mm en mantenimiento (3 series frescas) antes de bloque submáximo; cero PE el lunes para proteger mTOR."],
            )
        elif wk == 10:
            # W10 D1: Peak PE #1 (72h before W10 D4 Peak PE #2 — 2x/wk PE never back-to-back!)
            d1_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos"),
                make_block("drill_inward_arcs_dynos", 20, intensity="Nivel 3-4 book_08: arcos internos, iniciación de cadera y deadpoints en fresco", target_grade_hint="6B"),
                make_block("boulder_4x4_pe", 30, sets=4, reps="4 bloques x 4 series (descanso 3 min entre series)", intensity="Fuerza-Resistencia láctica en bloques 6A+-6B (~75-85% máx), manteniendo calidad técnica bajo pump", target_grade_hint="6A+-6B"),
                make_block("active_wall_rest_intervals", 20, intensity="Intervalos con reposos activos en pared (alternar manos 3-10s, book_04 pp. 168-169)"),
                make_block("flexibility_forearm_posterior", 15, intensity="Vuelta a la calma: estiramiento estático suave + SMR"),
            ]
            d1 = make_session(
                f"m1_w{wk}_d1", 1, "climbing",
                "PE Pico #1: Dinámica Fresca + 4x4 Bloque + Reposos Activos (W10)",
                "Sesión 1 de 2 de PE pico semanal (separada 72h del jueves; técnica dinámica siempre en fresco antes del pump).",
                8.0, d1_blocks, WARMUP_CLIMB_CUES,
                ["PE máx 2x/sem y nunca en días consecutivos (book_02 p. 231).", "Última semana láctica (2/2, <=3 máx, book_05 p. 455)."],
            )
        elif wk == 11:
            # Taper W11 D1
            d1_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos"),
                make_block("max_hang_7_10s", 20, sets=3, reps="8-10 s (EL 4 s)", edge_mm=18, intensity="Activación neural de tapering: 3x8-10s @ +21 kg (intensidad alta, bajo volumen, 3 min desc)"),
                make_block("boulder_pyramids", 20, intensity="4-5 bloques nítidos de 6A+-6B+ con 3 min de descanso, cero fatiga residual", target_grade_hint="6A+-6B+"),
                make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave post-sesión"),
            ]
            d1 = make_session(
                f"m1_w{wk}_d1", 1, "climbing",
                "Tapering W11: Activación Neural MAW 18mm + Bloques Nítidos",
                "Recorte de volumen (-45%) manteniendo intensidad neural constante sin fatiga (book_04 pp. 237-239).",
                7.5, d1_blocks, WARMUP_CLIMB_CUES,
                ["Tapering: NO testar máximos ni añadir volumen extra (forbid_cramming_or_testing_in_taper)."],
            )
        else:
            # Taper W12 D1
            d1_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs suaves y nítidos"),
                make_block("short_hard_hangs_5s", 20, sets=3, reps="5 s (reclutamiento limpio)", edge_mm=18, intensity="3 suspensiones ultra-cortas de 5s @ +20-21 kg con 3-4 min descanso (cero fatiga, piel intacta)"),
                make_block("mental_visualization_dual_mode", 15, intensity="Visualización 3ª persona (corrección técnica) + 1ª persona (compromiso crux 7b)"),
            ]
            d1 = make_session(
                f"m1_w{wk}_d1", 1, "climbing",
                "Tapering Final W12: Cebado Neural 5s + Visualización Dual 7b",
                "Estímulo neural breve que preserva reclutamiento sin fatigar piel ni tendones.",
                7.5, d1_blocks, WARMUP_CLIMB_CUES,
                ["Recorte total ~60% respecto al pico; proteger yemas para los intentos de 7b del fin de semana."],
            )

        # ---------------- D2 (TUESDAY) ----------------
        d2 = m1_gym_tuesday(wk, is_deload, phase)

        # ---------------- D4 (THURSDAY — 72h after Mon climb, 48h after Tue gym, 48h before Sat rock!) ----------------
        if wk in (1, 2, 3):
            tech_pid = "drill_silent_feet_glue_hands" if wk in (1, 3) else "drill_straight_arms_press"
            mental_pid = "mental_breath_soft_eyes" if wk in (1, 3) else "mental_visualization_dual_mode"
            arc_dur = 30 if wk == 1 else 35
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs fáciles en vía/travesía"),
                make_block(tech_pid, 20, intensity=f"Nivel 1 book_08 (W{wk}): calidad de pies y economía de brazos rectos en fresco", target_grade_hint="6a-6b+"),
                make_block(mental_pid, 15, intensity="Etapa 1 book_06: respiración deliberada, ojos suaves y lectura previa de secuencia"),
                make_block("arc_aerobic_cap", arc_dur, intensity="ARC continuo 10-25% MVC (congestión <=2/5, RPE 5-6) practicando reposos activos 3-10s", target_grade_hint="6a-6b"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento estático suave post-sesión (20-60s) + SMR"),
            ]
            d4 = make_session(
                f"m1_w{wk}_d4", 4, "climbing",
                f"Técnica Nivel 1 + Mental Etapa 1 + Base Aeróbica ARC (W{wk})",
                "Aprendizaje motor en fresco + capilarización aeróbica sin quemar piel 48h antes del fin de semana.",
                6.0 if wk == 1 else 6.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes DESCANSO COMPLETO -> >=48h de recuperación antes de roca/esquí el sábado (book_05 p. 454)."],
            )
        elif wk == 4:
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs fáciles"),
                make_block("mental_visualization_dual_mode", 15, intensity="Etapa 1 book_06: visualización dual previa a 3 vías a vista suaves"),
                make_block("arc_aerobic_cap", 35, intensity="ARC regenerativo 35 min, cero pump"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + SMR"),
            ]
            d4 = make_session(
                f"m1_w{wk}_d4", 4, "climbing",
                "Descarga W4: Visualización Dual + ARC Suave Pre-Finde",
                "Mantener fluidez aeróbica y lectura de vía cerrando la semana de descarga.",
                5.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes descanso total antes de fin de semana."],
            )
        elif wk in (5, 6, 7):
            tech_pid = "drill_twist_flag_dropknee" if wk == 5 else ("drill_hover_lockoff_control" if wk == 6 else "drill_footwork_precision_edging")
            mental_pid = "mental_appropriate_risk_abc" if wk in (5, 7) else "mental_thinkbox_playbox_routines"
            if wk == 6:
                # Intro PE in W6 + ARC flush (keeps aerobic gap <=7d!)
                endur_blocks = [
                    make_block("boulder_4x4_pe", 25, sets=3, reps="4 bloques x 3 series (3 min descanso)", intensity="Introducción controlada a PE (limitante #1) en 6A-6A+, parando con margen técnico", target_grade_hint="6A-6A+"),
                    make_block("arc_aerobic_cap", 20, intensity="ARC de barrido y capilarización >=20 min a baja intensidad (RPE 5)"),
                ]
                title_d4 = "Técnica Nivel 2 + Thinkbox/Playbox + Intro PE (4x4) + ARC (W6)"
                rpe_d4 = 7.0
            else:
                endur_blocks = [
                    make_block("threshold_intervals", 30, sets=5, reps="4 min escalada : 4 min descanso (1:1)", intensity="Umbral aeróbico local RPE 7.0-7.5 en vías 6b+-6c+ (book_05 p. 403)", target_grade_hint="6b+-6c+"),
                    make_block("arc_aerobic_cap", 20, intensity="ARC suave >=20 min de enfriamiento aeróbico y economía de chapaje"),
                ]
                title_d4 = f"Técnica Nivel {'2' if wk == 5 else '3'} + Riesgo A-B-C + Umbral Aeróbico + ARC (W{wk})"
                rpe_d4 = 7.0 if wk == 5 else 7.5
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs progresivos"),
                make_block(tech_pid, 20, intensity="Drill técnico en fresco antes de fatiga metabólica", target_grade_hint="6b-6c"),
                make_block(mental_pid, 15, intensity="Etapa 2 book_06: evaluación objetiva riesgo A-B-C / ciclo Thinkbox-Playbox"),
                *endur_blocks,
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento estático suave + SMR"),
            ]
            d4 = make_session(
                f"m1_w{wk}_d4", 4, "climbing",
                title_d4,
                "Progresión técnica N2-N3 + mental Etapa 2 + elevación del techo aeróbico/PE sin dañar dedos.",
                rpe_d4, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes descanso completo: >=48h antes de roca/esquí el sábado.", "Cero highTendonLoad hoy (72h desde MAW del lunes)."],
            )
        elif wk == 8:
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs fáciles"),
                make_block("mental_thinkbox_playbox_routines", 15, intensity="Consolidar rutina Thinkbox/Playbox en vías a vista 6b-6c"),
                make_block("arc_aerobic_cap", 35, intensity="ARC suave 35 min sin pump"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + SMR"),
            ]
            d4 = make_session(
                f"m1_w{wk}_d4", 4, "climbing",
                "Descarga W8: Thinkbox/Playbox + ARC Suave",
                "Descarga aeróbica y mental antes del bloque pico de PE (W9-W10).",
                5.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes descanso total."],
            )
        elif wk in (9, 10):
            tech_pid = "drill_find_rest_clipping_efficiency" if wk == 9 else "drill_redpoint_onsight_tactics"
            mental_pid = "mental_progressive_falling" if wk == 9 else "mental_rock_warrior_7_steps"
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs progresivos en vía"),
                make_block(tech_pid, 20, intensity=f"Nivel {'3' if wk == 9 else '4'} book_08: reposos, chapaje y táctica de lectura en fresco", target_grade_hint="6c-7a"),
                make_block(mental_pid, 20, intensity="Etapa 3 book_06: caídas progresivas seguras (>=3ª chapa, sin repisas) / 7 pasos Rock Warrior"),
                make_block("lead_route_intervals", 35, sets=3, reps="3 series x 2 vías enlazadas (6c-7a, desc 1:2)", intensity="PE específica de vía deportiva 7b (RPE 8.0-8.5, gestión de pump y chapaje limpio)", target_grade_hint="6c-7a"),
                make_block("arc_aerobic_cap", 20, intensity="ARC suave >=20 min de aclarado láctico y vuelta a la calma"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave post-sesión + SMR"),
            ]
            d4 = make_session(
                f"m1_w{wk}_d4", 4, "climbing",
                f"PE Específica 7b: Táctica + Mental Etapa 3 + Series de Vías (W{wk})",
                "Transferencia directa al limitante #1 (PE 7b) con práctica de caídas y lectura bajo fatiga controlada.",
                8.0, d4_blocks, WARMUP_CLIMB_CUES,
                ["Caídas progresivas siempre por encima de 3ª chapa y sin repisas (book_06 pp. 399-400).", "Viernes descanso completo antes del fin de semana."],
            )
        elif wk == 11:
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs suaves"),
                make_block("drill_redpoint_onsight_tactics", 20, intensity="Nivel 4 book_08: 2 vías fluidas 6c-7a a vista/recuerdo simulando ritmo de proyecto 7b", target_grade_hint="6c-7a"),
                make_block("arc_aerobic_cap", 20, intensity="ARC suave >=20 min (RPE 5.0), piel intacta"),
                make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave post-sesión"),
            ]
            d4 = make_session(
                f"m1_w{wk}_d4", 4, "climbing",
                "Tapering W11: Táctica Redpoint/Onsight + ARC Fluido",
                "Mantener ritmo de vía y confianza táctica recortando fatiga metabólica.",
                6.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes descanso completo; evitar presas abrasivas."],
            )
        else:
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs muy fluidos"),
                make_block("mental_rock_warrior_7_steps", 15, intensity="Etapa 3 book_06: protocolo completo de compromiso en 2 vías de activación (6b+-6c)"),
                make_block("arc_aerobic_cap", 20, intensity="ARC muy ligero >=20 min (RPE 4.5-5.0) para flujo sanguíneo y piel fresca"),
            ]
            d4 = make_session(
                f"m1_w{wk}_d4", 4, "climbing",
                "Tapering Final W12: Protocolo Rock Warrior + ARC de Activación",
                "Puesta a punto mental y circulatoria cerrando 48h antes del fin de semana objetivo 7b.",
                5.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes descanso total (+ sábado suave si el pico es domingo) para piel y SNC al 100% (book_01 p. 599)."],
            )

        focus_map = {
            1: "Acumulación Base + MAW 18mm inicio + Técnica N1 + Mental E1",
            2: "Acumulación Base + MAW 18mm progresión + ARC 35 min",
            3: "Pico Acumulación Base + MAW 18mm 5x10s + VL20",
            4: "Descarga 3:1 (W4) + Técnica N2 + ARC regenerativo",
            5: "Fuerza Máxima MAW 18mm + Limit Bouldering + Umbral Aeróbico",
            6: "Fuerza Máxima MAW 18mm + System Board 40° + Intro PE 4x4",
            7: "Pico Fuerza Máxima MAW 18mm (131% PC) + Limit Bouldering + Umbral",
            8: "Descarga 3:1 (W8) + Precisión Pies N3 + Thinkbox/Playbox",
            9: "Bloque PE #1 (W9): MAW mant. + Series de Vías 7b + Caídas progresivas",
            10: "Bloque PE Pico (W10): 2x/sem PE (72h sep.) + Dinámica N4 + Rock Warrior",
            11: "Tapering Progresivo W11 (-46% carga, 0 pesas pesadas)",
            12: "Tapering Final W12 (-61% carga, 0 pesas pesadas, pico 7b)",
        }
        microcycles.append(
            make_microcycle(wk, meso_id, is_deload, vol_mult, focus_map[wk], [d1, d2, d4])
        )

    return {
        "schemaVersion": 2,
        "id": "plan_alex_m1_invierno_atr",
        "profileId": "profile_alex_7b",
        "title": "Álex — Macrociclo 1 (Meses 1–3, Semanas 1–12): Invierno ATR Base + Fuerza MAW 18mm + PE 7b",
        "createdAt": "2026-01-18T10:00:00Z",
        "startDate": "2026-01-19",
        "totalWeeks": 12,
        "climberTier": "advanced",
        "primaryDiscipline": "sport_lead",
        "periodizationModelId": "atr_conjugate_80_20",
        "periodizationModelName": "ATR por Bloques + Conjugada 80/20 (Invierno -> 7b)",
        "periodizationRationale": (
            "Perfil avanzado (7a vía, 6c+ OS, 6B+ bloque, 6 años, 136% PC dominadas, 126% PC dedos 20mm) con objetivo "
            "7b todos los estilos y limitantes prioritarios en Fuerza-Resistencia (PE), técnica y movilidad. El modelo "
            "ATR con mantenimiento conjugado 80/20 (book_04 pp. 246-249; book_01 p. 596) construye base aeróbica/técnica "
            "(W1-W4), eleva fuerza de dedos con MAW 18mm (W5-W8), concentra PE específica 2 semanas (W9-W10, <=3 cap) y "
            "culmina en tapering progresivo de 2 semanas sin pesas pesadas (W11-W12). Distribución L-M-J con miércoles "
            "de descanso completo para respetar 1 día libre tras gym antes de escalar duro y >=48h antes del fin de semana."
        ),
        "safetyConstraintsApplied": [
            "Ventana L-J [1,2,3,4] optimizada en 3 sesiones + Miércoles DESCANSO COMPLETO (Lun Escalada · Mar Gym VL20+PNF · Mié REST · Jue Escalada): 0 rachas >=3 días de escalada y 1 día libre tras pesas antes de escalar duro.",
            "Separación >=48h entre sesiones highTendonLoad y >=48h libres (viernes completo) antes de roca/esquí el sábado.",
            "Orden estricto intra-sesión: Calentamiento >=100 movs -> MAW/Técnica fresca -> Potencia/Endurance -> Estiramiento post-sesión (cero estático >8s pre-sesión; PNF solo martes sin escalada).",
            "Anti-desentrenamiento: gap de finger_max <=14 días y aeróbico >=20 min cada <=7 días; PE <=2x/sem nunca consecutiva y <=2 semanas lácticas pico consecutivas.",
            "Tapering W11-W12: 0 pesas pesadas, recorte progresivo W11 (-46%) > W12 (-61%) con intensidad neural preservada.",
        ],
        "externalLoadNotes": [
            "Bici commuting (3h/sem Z1): mantener estrictamente en Zona 1 nasal y separar >=6-8h de las sesiones PM de escalada/fuerza (book_04 p. 231).",
            "Esquí de travesía (4h/sem fin de semana): evitar fallo/hipertrofia de piernas en el gimnasio del martes; si el fin de semana incluye roca el domingo en lugar del sábado, rotar Lunes<->Martes (Gym+PNF lunes, MAW martes) para asegurar 48h de recuperación digital.",
        ],
        "taperStrategy": "Tapering progresivo de 2 semanas (W11: -46% carga, W12: -61% carga; 0 pesas pesadas; 3 series cortas neurales de dedos + táctica/mental + 48h libres pre-objetivo, book_04 pp. 237-239; book_01 pp. 597-599).",
        "mesocycles": mesocycles,
        "microcycles": microcycles,
        "modelCitations": [
            cite("book_04_science_of_climbing", "Ch. 8-9: ATR, MAW 18mm, VL20 & Tapering", "31-32, 124-126, 222-224, 237-249", "Columna vertebral fisiológica: ATR, MAW->MED, VL20, PNF día aparte y tapering 41-60%."),
            cite("book_01_climbing_bible_technical", "Ch. 2, 5 & 6: 80/20 Conjugate, 3:1 Rhythm & Gym Spacing", "226-232, 515, 596-599, 613", "Mantenimiento conjugado, ritmo 3:1, 1 día libre tras gym y taper 2 semanas."),
            cite("book_05_training_for_climbing", "Ch. 8-9: PE Cap & Weekend Protection", "229, 386-387, 454-455", "Tope de <=3 semanas lácticas y ventana de 48h pre-roca."),
            cite("book_08_self_coached_climber", "Ch. 4-6 & 10: 4-Level Motor Progression & ARC", "84-160, 238-247", "Progresión técnica en 4 niveles y capacidad aeróbica ARC >=20 min."),
            cite("book_06_rock_warriors_way", "Ch. 3-9: 3-Stage Mental Progression", "80-280, 399-400", "Progresión mental en 3 etapas desde respiración/lectura hasta caídas progresivas y compromiso."),
        ],
        "adaptationHistory": [],
    }


# ==============================================================================
# PLAN 2: M2 (Meses 4-6, Semanas 13-24 -> weekNumber 1..12) — Primavera / Roca DUP + MAW->MED
# Adaptado a resultados de M1:
#   - Dedos suben a 131% PC -> transición MAW -> MED (min_edge_hang, book_04 p. 124) y rotación tras ~10 sesiones (long_max_hangs_20s, book_02 p. 146)
#   - Pirámide 1-2-4-8: onsight_mental_gap = 4 + debilidad en overhang/dynamic
#   - W1 = Ajuste/Transición (~0.78x volumen, book_04 p. 249)
#   - DUP genuino protegiendo roca de fin de semana (book_05 pp. 454, 459, 470):
#       D1 (Lun): Gym/PNF recuperación post-roca (0 desgaste digital/piel 24h tras domingo roca!)
#       D2 (Mar): Fresco MED (min_edge_hang) + Potencia Desplome/Dinámica (48h post-roca, 96h pre-roca!)
#       D3 (Mié): DESCANSO COMPLETO
#       D4 (Jue): DUP Onsight/Mental + ARC ligero / Mantenimiento PE controlado sin quemar piel 48h antes de roca sáb!
# ==============================================================================
def build_plan_m2() -> dict[str, Any]:
    mesocycles = [
        {
            "id": "meso_m2_1",
            "order": 1,
            "name": "M2.1 — Transición (W1) + DUP Roca: MED y Técnica Desplome/Onsight",
            "phaseType": "base_aerobic_skill",
            "startWeek": 1,
            "endWeek": 4,
            "primaryFocus": "Semana 1 de ajuste (~0.78x, book_04 p. 249), inicio MED (regleta mínima) y cierre de brecha onsight (gap=4).",
            "description": (
                "Arranca con semana de ajuste/transición (W1, ~0.78x volumen) tras el pico de M1. Instala estructura DUP "
                "de temporada de roca (book_05 pp. 454, 459, 470): Lunes recuperación post-roca (Gym VL20 suave + PNF, 0 piel), "
                "Martes fresco MED (12-14mm, aprovechando 131% PC de M1) + potencia en desplome/dinámica, Miércoles descanso "
                "completo, y Jueves tácticas a vista + mental + ARC ligero/PE controlado preservando piel 48h antes del sábado."
            ),
            "citations": [
                cite("book_04_science_of_climbing", "Ch. 8-9: Transition Week & MAW->MED", "124, 249", "Semana de transición/ajuste ~0.75-0.80x y paso de MAW a MED (+10% transferencia)."),
                cite("book_05_training_for_climbing", "Ch. 9: DUP for Outdoor Rock Season", "454, 459, 470", "Periodización Ondulante Diaria (DUP) protegiendo rendimiento en roca cada fin de semana."),
                cite("book_08_self_coached_climber", "Ch. 11: 1-2-4-8 Pyramid & Onsight Gap", "295-298, 304-306", "Corrección de brecha onsight/redpoint >=4 subgrados y asimetrías de estilo."),
            ],
        },
        {
            "id": "meso_m2_2",
            "order": 2,
            "name": "M2.2 — DUP Potencia: Pico MED (10-12mm), Desplome/Dinámica y Mantenimiento PE",
            "phaseType": "max_strength",
            "startWeek": 5,
            "endWeek": 8,
            "primaryFocus": "Consolidación MED en regleta 10-12mm, transferencia a desplome/dinámica y mantenimiento PE/aeróbico sin quemar roca.",
            "description": (
                "Bloque DUP de fuerza específica y estilo débil (ritmo 3:1 con W8 descarga). Completa el bloque MED "
                "(sesiones 4-6 de MED, acumulando ~10 sesiones de max hangs desde M1 antes de rotar estímulo), ataca "
                "explicitamente desplome (>40°) y movimientos dinámicos (one-arm lunging / arcos internos) y sostiene "
                "mantenimiento PE + aeróbico + práctica progresiva de caídas."
            ),
            "citations": [
                cite("book_04_science_of_climbing", "Ch. 8: Minimum Edge Protocol", "124-125", "4 semanas efectivas de MED en regleta mínima con margen EL 3s."),
                cite("book_02_beastmaking", "Ch. 7 & 11: Stimulus Rotation & Board", "146, 231", "Rotar estímulo de multipresa tras ~10 sesiones y no encadenar días de PE."),
                cite("book_06_rock_warriors_way", "Ch. 7-9: Progressive Falling & Commitment", "210-280, 399-400", "Práctica de caídas y compromiso para cerrar onsight_mental_gap=4."),
            ],
        },
        {
            "id": "meso_m2_3",
            "order": 3,
            "name": "M2.3 — DUP Específico 7b: Rotación Dedos (20s) + PE Mantenimiento & Onsight",
            "phaseType": "power_pe",
            "startWeek": 9,
            "endWeek": 10,
            "primaryFocus": "Rotación post-10 sesiones a Long Max Hangs 20s (book_02 p. 146) + PE específica 7b y táctica a vista.",
            "description": (
                "Tras superar 10 sesiones de suspensiones cortas MAW/MED entre M1 y M2, rota estímulo digital a "
                "Long Max Hangs 20s (book_02 pp. 146-147) el martes en fresco + potencia en desplome, y aplica 2 semanas "
                "(<=3 cap) de PE específica en vía el jueves con 48h de recuperación previa a roca."
            ),
            "citations": [
                cite("book_02_beastmaking", "Ch. 7: Long Max Hangs Rotation", "146-147", "Rotación a suspensiones largas 20s tras ~10 sesiones para evitar estancamiento neural."),
                cite("book_05_training_for_climbing", "Ch. 8-9: DUP PE Maintenance", "386-387, 455, 470", "Mantenimiento PE <=2 semanas pico sin comprometer la roca del fin de semana."),
            ],
        },
        {
            "id": "meso_m2_4",
            "order": 4,
            "name": "M2.4 — Realización Final: Tapering Progresivo 7b Todos los Estilos (W11-W12)",
            "phaseType": "peak_taper",
            "startWeek": 11,
            "endWeek": 12,
            "primaryFocus": "Recorte progresivo W11 (-46%) > W12 (-61%), 0 pesas pesadas, piel y frescura óptimas para encadenar 7b.",
            "description": (
                "Tapering progresivo de 2 semanas cerrando el arco de 6 meses. Elimina pesas pesadas, mantiene cebado "
                "neural breve de dedos el martes y activación táctica/mental ligera el jueves para llegar con supercompensación "
                "máxima al objetivo de 7b todos los estilos."
            ),
            "citations": [
                cite("book_04_science_of_climbing", "Ch. 9: Progressive Tapering", "237-239", "Recorte 41-60% volumen sin pesas pesadas manteniendo intensidad."),
                cite("book_01_climbing_bible_technical", "Ch. 6: Peak Taper Execution", "597-599", "Tapering de 2 semanas con 2 días de descanso previo al proyecto."),
            ],
        },
    ]

    microcycles: list[dict[str, Any]] = []

    for wk in range(1, 13):
        if wk <= 4:
            meso_id, phase = "meso_m2_1", "base_aerobic_skill"
            is_deload = wk == 4
            vol_mult = {1: 0.78, 2: 0.94, 3: 1.00, 4: 0.65}[wk]
        elif wk <= 8:
            meso_id, phase = "meso_m2_2", "max_strength"
            is_deload = wk == 8
            vol_mult = {5: 0.92, 6: 1.00, 7: 1.05, 8: 0.65}[wk]
        elif wk <= 10:
            meso_id, phase = "meso_m2_3", "power_pe"
            is_deload = False
            vol_mult = {9: 0.98, 10: 1.00}[wk]
        else:
            meso_id, phase = "meso_m2_4", "peak_taper"
            is_deload = False
            vol_mult = {11: 0.58, 12: 0.42}[wk]

        # ---------------- D1 (MONDAY — Post-Rock Recovery Gym/PNF, ZERO climbing/skin wear!) ----------------
        if phase == "peak_taper":
            if wk == 11:
                d1_blocks = [
                    make_block("tendon_glides_lumbricals", 10, intensity="Movilidad tendinosa post-roca sin carga"),
                    make_block("antagonist_wrist_forearm", 15, intensity="Circulatorio ligero 2x15"),
                    make_block("shoulder_scapular_prehab", 15, intensity="Estabilizadores escapulares sin fatiga"),
                    make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF suave en día sin escalada"),
                ]
                d1 = make_session(
                    f"m2_w{wk}_d1", 1, "mobility_recovery",
                    "Tapering W11: Recuperación Post-Roca, Prehab y PNF (0 Pesas)",
                    "Regeneración tendinosa y de piel post-finde eliminando pesas pesadas en tapering.",
                    4.0, d1_blocks, WARMUP_RECOVERY_CUES,
                    ["CERO pesas pesadas en tapering (book_04 pp. 237-239).", "PNF estrictamente en día sin escalada."],
                )
            else:
                d1_blocks = [
                    make_block("tendon_glides_lumbricals", 10, intensity="Suave sin carga"),
                    make_block("antagonist_wrist_forearm", 15, intensity="Ligero circulatorio"),
                    make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad suave de cadera"),
                ]
                d1 = make_session(
                    f"m2_w{wk}_d1", 1, "mobility_recovery",
                    "Tapering Final W12: Descarga Post-Roca y Movilidad (0 Pesas)",
                    "Máxima frescura articular y cutánea para el fin de semana pico 7b.",
                    3.5, d1_blocks, WARMUP_RECOVERY_CUES,
                    ["CERO pesas pesadas; priorizar sueño e hidratación de piel."],
                )
        elif is_deload:
            d1_blocks = [
                make_block("tendon_glides_lumbricals", 10, intensity="Movilidad tendinosa post-roca"),
                make_block("core_climbing_tension", 15, sets=2, intensity="Tensión ligera sin fatiga"),
                make_block("antagonist_wrist_forearm", 15, sets=2, intensity="Antagonistas suaves"),
                make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF suave en día sin escalada"),
                make_block("mobility_hip_dynamic_static", 15, intensity="Cadera suave 30-45s"),
            ]
            d1 = make_session(
                f"m2_w{wk}_d1", 1, "mobility_recovery",
                f"Descarga Post-Roca: Prehab, Core Ligero y PNF (W{wk})",
                "Recuperación activa post-roca sin carga digital ni pesas pesadas.",
                5.0, d1_blocks, WARMUP_RECOVERY_CUES,
                ["48h de protección de dedos y piel desde la roca del domingo hasta el martes."],
            )
        elif wk == 1:
            # Transition week W1 (~0.78x)
            d1_blocks = [
                make_block("general_strength_bodyweight_rings", 20, sets=2, reps="6 (RIR 3)", intensity="Activación general moderada en anillas post-roca, sin fatigar tracción pre-MED"),
                make_block("core_climbing_tension", 15, sets=2, intensity="Core anti-extensión limpio"),
                make_block("antagonist_wrist_forearm", 15, sets=2, intensity="Antagonistas muñeca/codo"),
                make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF hombros/torácica en día sin escalada"),
                make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad cadera"),
            ]
            d1 = make_session(
                f"m2_w{wk}_d1", 1, "strength_conditioning",
                "Transición W1: Recuperación Post-Roca, Anillas Suaves y PNF",
                "Semana de ajuste (~0.78x, book_04 p. 249): recuperación post-roca sin agotar dedos ni dorsal antes del MED del martes.",
                5.5, d1_blocks, WARMUP_GYM_CUES,
                ["Sin dominadas pesadas ni agarre fatigante el lunes para llegar 100% fresco al MED del martes."],
            )
        else:
            # Normal DUP Monday: Post-rock recovery gym (low-fatigue maintenance + antagonists + PNF; ZERO grip/pull failure before Tue MED!)
            pull_blk = (
                make_block("general_strength_weights", 20, sets=3, reps="4 (VL20, RIR 3)", intensity="Mantenimiento empuje vertical + bisagra de cadera moderada (cero agarre fatigante antes del MED del martes)")
                if wk in (2, 3, 5, 6, 7)
                else make_block("general_strength_bodyweight_rings", 20, sets=3, reps="6 (RIR 3)", intensity="Mantenimiento anillas/empuje ligero sin fatiga de tracción")
            )
            d1_blocks = [
                pull_blk,
                make_block("core_climbing_tension", 15, sets=3, intensity="Anti-extensión/rotación para tensión en desplome (planchas <=15s)"),
                make_block("antagonist_wrist_forearm", 15, sets=3, intensity="Extensores/pronadores preventivos de codo + manguito"),
                make_block("shoulder_scapular_prehab", 15, sets=2, intensity="Prehab escapular I-Y-T y rotadores externos"),
                make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF (CR/CRAC) en día SIN escalada (book_04 pp. 222-224)"),
                make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad de cadera (Cossack/Frog/Splits)"),
            ]
            d1 = make_session(
                f"m2_w{wk}_d1", 1, "strength_conditioning",
                f"DUP Lunes Post-Roca: Gym Mantenimiento VL20, Antagonistas y PNF (W{wk})",
                "Recuperación activa post-roca: 0 desgaste de piel/dedos, equilibrio antagonista y PNF dejando los dedos frescos para el martes.",
                6.0, d1_blocks, WARMUP_GYM_CUES,
                ["CERO carga pesada de flexores ni tracción al fallo el lunes para garantizar frescura total en MED del martes (book_05 p. 459)."],
            )

        # ---------------- D2 (TUESDAY — Fresh MED / 20s Rotation + Overhang & Dynamic Power!) ----------------
        if wk == 1:
            # Transition W1 MED familiarization
            d2_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos"),
                make_block("min_edge_hang", 20, sets=3, reps="10 s (EL 4 s)", edge_mm=14, intensity="Transición MAW->MED (familiarización): 3x10s en 14 mm PC (margen EL 4s, 3 min desc, book_04 p. 124)"),
                make_block("one_arm_lunging_feet_on", 20, intensity="Coordinación dinámica controlada con pies (ataca debilidad dynamic de pirámide)", target_grade_hint="6A+-6B"),
                make_block("wall_core_tension_drills", 15, intensity="Tensión de pies en desplome 35-40°"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave post-sesión + SMR"),
            ]
            d2 = make_session(
                f"m2_w{wk}_d2", 2, "climbing",
                "Transición W1: Inicio MED 14mm + Dinámica con Pies y Desplome",
                "Introducción progresiva a MED aprovechando el 131% PC de M1 + trabajo inicial de estilo débil (dynamic/overhang).",
                6.5, d2_blocks, WARMUP_CLIMB_CUES,
                ["Semana de ajuste (~0.78x): MED conservador en 14 mm con amplio margen EL 4s."],
            )
        elif wk in (2, 3, 5, 6, 7):
            med_cfg = {
                2: (22, 4, 12, "MED sesión 2: 4x10s en 12 mm PC (half-crimp/open-hand, EL 3s, 3 min desc)"),
                3: (24, 5, 12, "MED sesión 3: 5x10s en 12 mm PC (EL 3s, 3 min desc, ±15° estricto)"),
                5: (22, 4, 10, "MED sesión 4: 4x10s en 10-11 mm PC (EL 3s, 3 min desc, madera limpia)"),
                6: (24, 5, 10, "MED sesión 5: 5x10s en 10 mm PC (EL 3s, 3 min desc)"),
                7: (24, 5, 10, "MED sesión 6 (cierre ciclo ~10 sesiones): 5x10s en 10 mm PC (EL 3s, 3 min desc)"),
            }[wk]
            power_blk = (
                make_block("board_hard_session", 35, intensity="System Board 40° (ataca debilidad overhang): 6-8 bloques cortos explosivos 6B-6C, 3-4 min desc", target_grade_hint="6B-6C")
                if wk in (2, 5, 7)
                else make_block("one_arm_lunging_feet_on", 30, intensity="Lanzamientos reactivos a un brazo con pies + deadpoints en desplome (ataca debilidad dynamic/overhang)", target_grade_hint="6B-6B+")
            )
            d2_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos + aproximación en regleta"),
                make_block("min_edge_hang", med_cfg[0], sets=med_cfg[1], reps="10 s (EL 3 s)", edge_mm=med_cfg[2], intensity=med_cfg[3]),
                power_blk,
                make_block("wall_core_tension_drills", 15, intensity="Core específico en desplome >45° (pies romos, diagonal, tensión corporal)"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento estático suave post-sesión + SMR"),
            ]
            d2 = make_session(
                f"m2_w{wk}_d2", 2, "climbing",
                f"DUP Martes Fresco: MED {med_cfg[2]}mm + {'Desplome Board 40°' if wk in (2, 5, 7) else 'Dinámica en Desplome'} (W{wk})",
                "Estímulo principal mTOR semanal (48h post-roca, 96h pre-roca): MED + estilo débil (overhang/dynamic).",
                7.5 if wk in (2, 5) else (8.0 if wk in (3, 6) else 8.5),
                d2_blocks, WARMUP_CLIMB_CUES,
                ["MED siempre fresco tras >=100 movs; cortar si yemas sensibles (<15mm limita piel, book_02 p. 154).", "Miércoles DESCANSO COMPLETO (96h libres de HTL hasta la roca del sábado)."],
            )
        elif wk in (4, 8):
            # Deload Tue (no HTL!)
            d2_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs suaves"),
                make_block("drill_inward_arcs_dynos", 20, intensity="Coordinación dinámica suave y arcos internos en 6A-6A+ (estilo débil sin impacto)", target_grade_hint="6A-6A+"),
                make_block("arc_aerobic_cap", 30, intensity="ARC fluido 30 min en vertical/ligero desplome (RPE 5.0)"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + SMR"),
            ]
            d2 = make_session(
                f"m2_w{wk}_d2", 2, "climbing",
                f"Descarga W{wk}: Dinámica Fluida + ARC Regenerativo",
                "Descarga de dedos/SNC (~60% carga) manteniendo coordinación dinámica sin fatiga tendinosa.",
                5.5, d2_blocks, WARMUP_CLIMB_CUES,
                ["Semana de descarga (3:1): cero hangboard máximo ni board duro."],
            )
        elif wk in (9, 10):
            # Post-10-session rotation: long_max_hangs_20s (book_02 pp. 146-147)!
            d2_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos"),
                make_block(
                    "long_max_hangs_20s", 22, sets=4, reps="20 s (EL 2-3 s)", edge_mm=18,
                    intensity="Rotación post-10 sesiones (book_02 pp. 146-147): 4x20s en 18 mm (hipertrofia funcional y rigidez tendinosa, 3-4 min desc)",
                    extra_cues=["Rotación obligatoria de estímulo tras acumular >=10 sesiones de 10s (MAW+MED) entre M1 y M2 (book_02 p. 146)."],
                ),
                make_block("system_wall_hypertrophy_recruitment", 35, intensity="System Wall simétrico 35-40° (ataca overhang/dynamic) con 3 min descanso", target_grade_hint="6B-6B+"),
                make_block("wall_core_tension_drills", 15, intensity="Core en desplome >45° manteniendo pies pegados"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + SMR"),
            ]
            d2 = make_session(
                f"m2_w{wk}_d2", 2, "climbing",
                f"DUP Martes: Rotación Dedos (Long Hangs 20s) + System Wall Desplome (W{wk})",
                "Rotación de estímulo de dedos tras 10 sesiones (book_02 p. 146) + potencia específica en desplome.",
                8.0, d2_blocks, WARMUP_CLIMB_CUES,
                ["Miércoles descanso completo; 96h hasta el sábado de roca."],
            )
        elif wk == 11:
            d2_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs nítidos"),
                make_block("min_edge_hang", 20, sets=3, reps="8 s (EL 4 s)", edge_mm=12, intensity="Cebado neural MED de tapering: 3x8s en 12 mm PC (3 min desc, cero fatiga)"),
                make_block("one_arm_lunging_feet_on", 20, intensity="4-5 lanzamientos dinámicos limpios con 3 min desc (sin quemar piel)", target_grade_hint="6B"),
                make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave"),
            ]
            d2 = make_session(
                f"m2_w{wk}_d2", 2, "climbing",
                "Tapering W11: Cebado Neural MED 12mm + Dinámica Nítida",
                "Preservar reclutamiento de regleta mínima y potencia dinámica reduciendo volumen -46%.",
                7.5, d2_blocks, WARMUP_CLIMB_CUES,
                ["Tapering: cero volumen basura ni tests máximos (book_04 p. 239)."],
            )
        else:
            d2_blocks = [
                make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs suaves"),
                make_block("short_hard_hangs_5s", 20, sets=3, reps="5 s (reclutamiento limpio)", edge_mm=14, intensity="3x5s nítidas en madera 14 mm (3-4 min desc, piel 100% intacta)"),
                make_block("mental_visualization_dual_mode", 15, intensity="Visualización dual de los proyectos 7b de fin de semana"),
            ]
            d2 = make_session(
                f"m2_w{wk}_d2", 2, "climbing",
                "Tapering Final W12: Cebado Neural 5s + Visualización Dual 7b",
                "Máxima frescura neural y cutánea para culminar el objetivo 7b.",
                7.5, d2_blocks, WARMUP_CLIMB_CUES,
                ["Recorte total ~61% respecto al pico; cero pesas pesadas."],
            )

        # ---------------- D4 (THURSDAY — DUP Onsight/Mental + Light ARC / Controlled PE Maintenance, 48h pre-rock!) ----------------
        if wk == 1:
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs suaves"),
                make_block("drill_redpoint_onsight_tactics", 20, intensity="Cerrar brecha onsight (gap=4): lectura 2 min en suelo + 2 vías 6b+-6c a vista", target_grade_hint="6b+-6c"),
                make_block("mental_visualization_dual_mode", 15, intensity="Visualización previa + chequeo respiración en reposos"),
                make_block("arc_aerobic_cap", 25, intensity="ARC ligero >=25 min (RPE 5.0), cero desgaste de piel 48h antes del sábado"),
                make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave"),
            ]
            d4 = make_session(
                f"m2_w{wk}_d4", 4, "climbing",
                "Transición W1: Táctica Onsight + Visualización + ARC Ligero Pre-Roca",
                "Atacar onsight_mental_gap=4 sin desgastar piel ni antebrazos 48h antes de la roca del sábado.",
                5.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes DESCANSO COMPLETO -> 48h libres antes de la roca del sábado (book_05 pp. 454, 470)."],
            )
        elif wk in (2, 5, 7):
            mental_pid = "mental_progressive_falling" if wk in (2, 5) else "mental_rock_warrior_7_steps"
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs fluidos"),
                make_block("drill_redpoint_onsight_tactics", 25, intensity="Atacar onsight_mental_gap=4: 3 vías a vista (6c-7a) con lectura rápida y ritmo decidido", target_grade_hint="6c-7a"),
                make_block(mental_pid, 20, intensity="Compromiso y caídas progresivas controladas (>3ª chapa, sin repisas) para reducir duda a vista"),
                make_block("arc_aerobic_cap", 25, intensity="ARC ligero-moderado 25 min (RPE 5.5) en presas amables preservando piel para sábado"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + SMR"),
            ]
            d4 = make_session(
                f"m2_w{wk}_d4", 4, "climbing",
                f"DUP Jueves Pre-Roca: Onsight + Mental Compromiso + ARC Ligero (W{wk})",
                "Cerrar brecha onsight/mental manteniendo capilarización sin fatigar antebrazos ni piel 48h antes del sábado.",
                6.0 if wk == 2 else 6.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes DESCANSO COMPLETO: protección de piel y glucógeno 48h antes de roca (book_05 p. 470)."],
            )
        elif wk in (3, 6):
            # Controlled PE maintenance + ARC flush (non-skin-destructive, 48h before Sat rock!)
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs progresivos"),
                make_block("drill_inward_arcs_dynos", 20, intensity="Dinámica y continuidad en desplome moderado (ataca estilo débil)", target_grade_hint="6B"),
                make_block("active_wall_rest_intervals", 25, intensity="Mantenimiento PE controlado (RPE 7.0-7.5, presas romas/cazos sin abrasión) con reposos activos 3-10s", target_grade_hint="6c-7a"),
                make_block("arc_aerobic_cap", 20, intensity="ARC suave >=20 min de barrido láctico"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + SMR"),
            ]
            d4 = make_session(
                f"m2_w{wk}_d4", 4, "climbing",
                f"DUP Jueves: Dinámica + Mantenimiento PE Controlado + ARC (W{wk})",
                "Mantenimiento quincenal de PE sin destruir piel (presas amables) dejando 48h completas antes de roca.",
                7.0, d4_blocks, WARMUP_CLIMB_CUES,
                ["Evitar regletas afiladas hoy; viernes descanso total para supercompensar el sábado."],
            )
        elif wk in (4, 8):
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs fáciles"),
                make_block("mental_appropriate_risk_abc" if wk == 4 else "mental_thinkbox_playbox_routines", 15, intensity="Consolidación mental en 2 vías fáciles a vista (6b-6b+)"),
                make_block("arc_aerobic_cap", 30, intensity="ARC suave 30 min sin fatiga"),
                make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave"),
            ]
            d4 = make_session(
                f"m2_w{wk}_d4", 4, "climbing",
                f"Descarga W{wk}: Mental Suave + ARC Pre-Roca",
                "Descarga activa manteniendo fluidez y frescura para el fin de semana.",
                5.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes descanso completo."],
            )
        elif wk in (9, 10):
            # 2-week PE specific block in M2 (<=3 cap!)
            mental_pid = "mental_progressive_falling" if wk == 9 else "mental_rock_warrior_7_steps"
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs progresivos"),
                make_block("drill_redpoint_onsight_tactics", 20, intensity="2 vías a vista 6c+-7a en desplome moderado con lectura táctica", target_grade_hint="6c+-7a"),
                make_block(mental_pid, 15, intensity="Compromiso en crux / protocolo 7 pasos Rock Warrior"),
                make_block("lead_route_intervals", 30, sets=3, reps="3x2 vías enlazadas (6c-7a, desc 1:2)", intensity="PE específica de vía deportiva 7b en presas cómodas (RPE 7.5-8.0, parar con 1-2 movs en reserva para proteger sábado)", target_grade_hint="6c-7a"),
                make_block("arc_aerobic_cap", 20, intensity="ARC suave >=20 min de barrido y relajación"),
                make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave post-sesión"),
            ]
            d4 = make_session(
                f"m2_w{wk}_d4", 4, "climbing",
                f"DUP Jueves PE 7b: Onsight + Mental + Series de Vías + ARC (W{wk})",
                "Mantenimiento PE pico en vía deportiva (2 semanas <=3 cap) sin comprometer piel pre-roca.",
                7.5, d4_blocks, WARMUP_CLIMB_CUES,
                ["Presas cómodas/no abrasivas; viernes descanso completo + carga 4:1 CHO:PRO post-sesión (book_05 p. 531)."],
            )
        elif wk == 11:
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs suaves"),
                make_block("drill_redpoint_onsight_tactics", 20, intensity="2 vías fluidas a vista 6c-7a cuidando ritmo y respiración", target_grade_hint="6c-7a"),
                make_block("arc_aerobic_cap", 20, intensity="ARC suave >=20 min, piel 100% protegida"),
                make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave"),
            ]
            d4 = make_session(
                f"m2_w{wk}_d4", 4, "climbing",
                "Tapering W11: Onsight Fluido + ARC Ligero Pre-Roca",
                "Ritmo a vista nítido y circulación sin fatiga metabólica.",
                6.0, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes descanso completo."],
            )
        else:
            d4_blocks = [
                make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs muy suaves"),
                make_block("mental_rock_warrior_7_steps", 15, intensity="Protocolo 7 pasos en 2 vías de activación 6b+-6c"),
                make_block("arc_aerobic_cap", 20, intensity="ARC muy ligero >=20 min (RPE 4.5) preservando piel para proyecto 7b"),
            ]
            d4 = make_session(
                f"m2_w{wk}_d4", 4, "climbing",
                "Tapering Final W12: Rock Warrior 7 Pasos + ARC Suave",
                "Activación mental y circulatoria cerrando 48h antes del fin de semana objetivo.",
                5.0, d4_blocks, WARMUP_CLIMB_CUES,
                ["Viernes descanso total para llegar con supercompensación plena al 7b."],
            )

        focus_map = {
            1: "Transición/Ajuste M2 (~0.78x) + Inicio MED 14mm + Onsight/ARC",
            2: "DUP Roca: MED 12mm + Board Desplome 40° + Onsight/Caídas",
            3: "DUP Roca: MED 12mm (5x10s) + Dinámica + Mantenimiento PE",
            4: "Descarga 3:1 (W4) + Dinámica fluida + ARC regenerativo",
            5: "DUP Potencia: MED 10mm + Board Desplome 40° + Onsight/Caídas",
            6: "DUP Potencia: MED 10mm + Dinámica + Mantenimiento PE",
            7: "Pico MED 10mm (cierre 10 sesiones) + Board 40° + Rock Warrior",
            8: "Descarga 3:1 (W8) + Dinámica fluida + Thinkbox/Playbox",
            9: "Rotación Dedos (Long Hangs 20s) + System Wall Desplome + PE Vías",
            10: "Rotación Dedos (20s) + System Wall + PE Vías 7b + Rock Warrior",
            11: "Tapering Progresivo W11 (-46% carga, 0 pesas pesadas)",
            12: "Tapering Final W12 (-61% carga, 0 pesas pesadas, pico 7b)",
        }
        microcycles.append(
            make_microcycle(wk, meso_id, is_deload, vol_mult, focus_map[wk], [d1, d2, d4])
        )

    return {
        "schemaVersion": 2,
        "id": "plan_alex_m2_primavera_dup",
        "profileId": "profile_alex_7b",
        "title": "Álex — Macrociclo 2 (Meses 4–6, Semanas 13–24): Primavera Roca DUP + MAW→MED + Onsight/Desplome",
        "createdAt": "2026-04-12T10:00:00Z",
        "startDate": "2026-04-13",
        "totalWeeks": 12,
        "climberTier": "advanced",
        "primaryDiscipline": "sport_lead",
        "periodizationModelId": "dup_rock_season",
        "periodizationModelName": "DUP Temporada de Roca (Ondulante Diaria + Transición MAW→MED)",
        "periodizationRationale": (
            "Adaptación de M2 a los resultados reales de M1: dedos consolidados en 131% PC (desbloquea transición "
            "MAW->MED mediante min_edge_hang, book_04 p. 124, rotando tras ~10 sesiones a long_max_hangs_20s, book_02 p. 146) "
            "y diagnóstico de pirámide 1-2-4-8 mostrando onsight_mental_gap=4 + debilidad en overhang/dynamic. "
            "Abre con semana de ajuste (~0.78x, book_04 p. 249) e implementa DUP genuino (book_05 pp. 454, 459, 470): "
            "Lunes recuperación post-roca (Gym mantenimiento + PNF, 0 desgaste de piel), Martes fresco MED + desplome/dinámica, "
            "Miércoles descanso completo, Jueves onsight/mental + ARC ligero o PE controlado sin quemar piel 48h antes de la roca del sábado."
        ),
        "safetyConstraintsApplied": [
            "DUP L-M-J con Miércoles DESCANSO COMPLETO y Lunes SIN escalada (48h recuperación de piel/dedos post-roca domingo + PNF día aparte).",
            "Jueves sin highTendonLoad y presas no abrasivas + Viernes descanso completo -> 48h de frescura y piel intacta antes del sábado en roca.",
            "Rotación de estímulo de dedos tras ~10 sesiones acumuladas (MAW M1 -> MED W1-W7 -> Long Max Hangs 20s W9-W10, book_02 p. 146).",
            "Tope PE <=2 semanas lácticas pico (W9-W10), anti-desentrenamiento finger_max <=14 d y aeróbico >=20 min cada semana.",
            "Tapering progresivo W11 (-46%) > W12 (-61%) con 0 pesas pesadas (book_04 pp. 237-239).",
        ],
        "externalLoadNotes": [
            "Temporada de roca sáb/dom: terminar el Día 1 con reserva, aplicar recarga líquida 4:1 CHO:PRO en <=30 min y limar/hidratar piel tras escalar (book_05 pp. 531, 540; book_01 pp. 423-427).",
            "Bici commuting (3h/sem Z1): mantener cadencia ágil Z1; si se realiza esquí de primavera o aproximación larga (>4h) el domingo, reducir intensidad del gym del lunes a movilidad_recovery.",
        ],
        "taperStrategy": "Tapering progresivo de 2 semanas (W11: -46%, W12: -61%; 0 pesas pesadas; cebado neural corto el martes + activación mental/ARC suave el jueves, book_04 pp. 237-239).",
        "mesocycles": mesocycles,
        "microcycles": microcycles,
        "modelCitations": [
            cite("book_05_training_for_climbing", "Ch. 9: Daily Undulating Periodization (DUP)", "454, 459, 470", "DUP para mantener fuerza/PE mientras se rinde en roca cada fin de semana."),
            cite("book_04_science_of_climbing", "Ch. 8-9: MAW->MED, Transition Week & Tapering", "124, 237-239, 249", "Transición ~0.75-0.80x, orden MAW->MED y recorte progresivo 41-60%."),
            cite("book_02_beastmaking", "Ch. 7 & 12: 10-Session Rotation & Skin Care", "146-147, 154, 246-250", "Rotación a 20s tras ~10 sesiones y gestión de piel en regletas <15mm."),
            cite("book_08_self_coached_climber", "Ch. 11: 1-2-4-8 Pyramid Diagnostics", "295-298, 304-306", "Corrección de brecha onsight/redpoint y estilos débiles."),
            cite("book_06_rock_warriors_way", "Ch. 7-9: Onsight Commitment & Falling", "210-280, 399-400", "Práctica progresiva de caídas y protocolo 7 pasos."),
        ],
        "adaptationHistory": [],
    }


# ==============================================================================
# PLAN 3: M2 Post-Trip (Ajuste en vivo: viaje roca 4 días en M2 Semana 5 / W17)
#   - Pre-trip micro-taper & skin protection 48-72h (W4 D4 + W5 D1/D2 sin board/MED abrasivo)
#   - W5 (M2 Semana 5 / W17): isDeload=true, sustituye volumen indoor por viaje 4d roca (Jue-Dom)
#   - Post-trip 72-96h protección tendinosa/piel (W6 D1 mobility_recovery 24h post, W6 D2 gym ligero 48h post,
#     W6 D3 REST 72h post, W6 D4 retorno controlado suave 96h post — CERO board 82m 24h post-trip!)
#   - Rampa de retorno suave W5 -> W6 -> W7 sin saltos bruscos de carga!
# ==============================================================================
def build_plan_m2_post_trip() -> dict[str, Any]:
    plan = build_plan_m2()
    plan["id"] = "plan_alex_m2_post_trip"
    plan["title"] = "Álex — M2 Ajustado (Viaje Roca 4 Días en Semana 5 / W17): Micro-Taper y Retorno Protegido"

    by_wk = {m["weekNumber"]: m for m in plan["microcycles"]}

    # 1. W4 D4 (pre-trip skin protection)
    w4 = by_wk[4]
    w4["intensityFocus"] = "Descarga W4 + Protección Previa de Piel Pre-Viaje (72-96h)"
    w4["sessions"][2] = make_session(
        "m2_w4_d4", 4, "climbing",
        "Descarga W4: Mental + ARC Suave en Presas Lisas (Cuidado de Piel Pre-Viaje)",
        "Preparar frescura articular y preservar capa córnea antes de la semana de viaje.",
        5.0,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs en presas grandes/lisas"),
            make_block("mental_appropriate_risk_abc", 15, intensity="Evaluación riesgo A-B-C para vías a vista del viaje"),
            make_block("arc_aerobic_cap", 25, intensity="ARC suave en presas no abrasivas (0 regletas afiladas)"),
            make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave + hidratación de piel sin cera"),
        ],
        WARMUP_CLIMB_CUES,
        ["Limar callos suavemente (grano 120) e hidratar post-sesión; cero board abrasivo pre-viaje (book_02 p. 248)."],
    )
    w4["targetLoad"] = sum(s["plannedLoad"] for s in w4["sessions"])

    # 2. W5 (Trip Week — M2 Week 5 / W17): marked isDeload=True, micro-taper Mon+Tue, Thu-Sun 4-day rock trip!
    w5_d1 = make_session(
        "m2_w5_d1", 1, "mobility_recovery",
        "Pre-Viaje (72h): Prehab Tendinoso, Antagonistas y PNF (0 Piel)",
        "Activar movilidad y antagonistas sin ningún desgaste cutáneo ni fatiga muscular 72h antes del viaje.",
        4.5,
        [
            make_block("tendon_glides_lumbricals", 10, intensity="Deslizamiento tendinoso suave"),
            make_block("antagonist_wrist_forearm", 15, intensity="Antagonistas suaves 2x15"),
            make_block("shoulder_scapular_prehab", 15, intensity="Estabilizadores escapulares sin fatiga"),
            make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF suave en día sin escalada"),
        ],
        WARMUP_RECOVERY_CUES,
        ["Micro-taper pre-viaje: 0 pesas pesadas, 0 board, 0 micro-regletas (book_05 p. 453)."],
    )
    w5_d2 = make_session(
        "m2_w5_d2", 2, "climbing",
        "Micro-Taper Pre-Viaje (48h): Activación Fluida y Visualización (Protección Piel)",
        "Última activación suave 48h antes del viaje de 4 días (Jue-Dom); cero abrasión y cero carga tendinosa máxima.",
        5.5,
        [
            make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs fluidos en presas grandes/madera"),
            make_block("mental_visualization_dual_mode", 15, intensity="Visualización dual para vías a vista y proyectos del viaje"),
            make_block("arc_aerobic_cap", 25, intensity="ARC ligero 25 min (RPE 5.0) en presas lisas manteniendo riego sanguíneo sin fatigar piel"),
            make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + cuidado de yemas"),
        ],
        WARMUP_CLIMB_CUES,
        [
            "Miércoles DESCANSO COMPLETO (48h piel/SNC antes de Jue-Dom viaje roca 4 días).",
            "Durante el viaje (4 días): planificar 2 días escalada + 1 descanso activo + 1 escalada o terminar Día 1-2 con reserva + 4:1 CHO:PRO (book_05 pp. 527, 531).",
        ],
    )
    by_wk[5] = make_microcycle(
        5, "meso_m2_2", True, 0.55,
        "VIAJE ROCA 4 DÍAS (Jue-Dom, W17): Micro-Taper Pre-Viaje + Sustitución Carga Indoor (Deload)",
        [w5_d1, w5_d2],
    )

    # 3. W6 (Post-Trip Week): 72-96h tendon/skin protection (NO 82m overhang 24h post-trip!) + smooth return ramp!
    w6_d1 = make_session(
        "m2_w6_d1", 1, "mobility_recovery",
        "Post-Viaje +24h: Regeneración de Piel, Prehab y PNF (0 Pared / 0 Board)",
        "Protección estricta 24h post-viaje de 4 días: cero escalada, cero pesas, recuperación cutánea y articular.",
        3.5,
        [
            make_block("tendon_glides_lumbricals", 10, intensity="Deslizamiento tendinoso suave sin carga"),
            make_block("antagonist_wrist_forearm", 15, intensity="Bombeo ligero circulatorio extensores/pronadores"),
            make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF suave post-viaje en día sin escalada"),
            make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad suave de cadera e isquios"),
        ],
        WARMUP_RECOVERY_CUES,
        ["24h post-viaje 4 días: PROHIBIDO escalar en plafón/desplome ni colgarse de regletas (book_01 p. 426; book_05 p. 545)."],
    )
    w6_d2 = make_session(
        "m2_w6_d2", 2, "strength_conditioning",
        "Post-Viaje +48h: Fuerza General Ligera VL20 y Core (0 Dedos / 0 Piel)",
        "48h post-viaje: reactivar cadena posterior, core y escápulas sin cargar dedos ni piel.",
        5.5,
        [
            make_block("general_strength_bodyweight_rings", 20, sets=2, reps="6 (RIR 3-4)", intensity="Empuje y tracción ligera en anillas sin fatiga"),
            make_block("core_climbing_tension", 15, sets=2, intensity="Core anti-extensión limpio"),
            make_block("shoulder_scapular_prehab", 15, sets=2, intensity="Prehab escapular y rotadores externos"),
            make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad de cadera"),
        ],
        WARMUP_GYM_CUES,
        ["48h post-viaje: cero board, cero hangboard, cero dominadas máximas; mañana miércoles DESCANSO COMPLETO (72h post-viaje)."],
    )
    w6_d4 = make_session(
        "m2_w6_d4", 4, "climbing",
        "Retorno Progresivo +96h: Reactivación Madera 20mm + Táctica Vertical/Onsight",
        "96h post-viaje: retorno controlado de dedos en madera cómoda (20mm submáx) + lectura táctica sin abrasión ni desplome extremo.",
        6.5,
        [
            make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs muy progresivos"),
            make_block("max_hang_7_10s", 20, sets=3, reps="10 s (EL 4 s)", edge_mm=20, intensity="Reactivación submáxima controlada en madera 20 mm @ ~85% MAW (+14 kg, EL 4s, 3 min desc; cero micro-regleta)"),
            make_block("drill_redpoint_onsight_tactics", 25, intensity="3 vías tácticas submáximas (6b+-6c+) en placa/vertical consolidando lectura del viaje", target_grade_hint="6b+-6c+"),
            make_block("mental_rock_warrior_7_steps", 15, intensity="Revisión mental post-viaje: anclar aprendizajes de compromiso y respiración"),
            make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave post-sesión + SMR"),
        ],
        WARMUP_CLIMB_CUES,
        [
            "Retorno tras 96h completas de descarga tendinosa/cutánea (Lun 24h + Mar 48h + Mié 72h libres de pared).",
            "Si persiste thin skin o dolor >2/10 a 24h, sustituir las 3 suspensiones por ARC suave 20 min (book_01 p. 426, 534).",
        ],
    )
    by_wk[6] = make_microcycle(
        6, "meso_m2_2", False, 0.78,
        "Retorno Post-Viaje (72-96h Protección Piel/Tendón) + Rampa Suave (~78%)",
        [w6_d1, w6_d2, w6_d4],
    )

    # 4. W7 smooth rebuild ramp (~90% -> keeps W6->W7 jump <= +35%!)
    w7 = by_wk[7]
    w7["volumeMultiplier"] = 0.90
    w7["intensityFocus"] = "Reconstrucción Progresiva Post-Viaje (~90%): Retorno a MED 12mm + Desplome Controlado"
    w7["sessions"][0] = make_session(
        "m2_w7_d1", 1, "strength_conditioning",
        "DUP Lunes: Gym Mantenimiento VL20, Antagonistas y PNF (Rampa W7)",
        "Reconstrucción gradual de fuerza general y PNF sin fatiga excesiva.",
        5.5,
        [
            make_block("general_strength_weights", 20, sets=2, reps="4 (VL20, RIR 3)", intensity="Mantenimiento moderado sin fallo"),
            make_block("core_climbing_tension", 15, sets=2, intensity="Core anti-extensión limpio"),
            make_block("antagonist_wrist_forearm", 15, sets=2, intensity="Antagonistas preventivos"),
            make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF día sin escalada"),
            make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad cadera"),
        ],
        WARMUP_GYM_CUES,
        ["Rampa gradual post-viaje para evitar picos agudos de carga (ACWR <=1.35, Gabbett 2016)."],
    )
    w7["sessions"][1] = make_session(
        "m2_w7_d2", 2, "climbing",
        "DUP Martes: Retorno MED 12mm + Desplome Controlado (W7)",
        "Retorno progresivo a MED (12 mm, 4 series) y desplome controlado (90% volumen).",
        7.5,
        [
            make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos"),
            make_block("min_edge_hang", 22, sets=4, reps="10 s (EL 3-4 s)", edge_mm=12, intensity="Retorno controlado MED: 4x10s en 12 mm PC (EL 3-4s, 3 min desc)"),
            make_block("board_hard_session", 25, intensity="System Board 40° dosificado: 5 bloques nítidos 6B-6B+ con 3-4 min desc", target_grade_hint="6B-6B+"),
            make_block("flexibility_forearm_posterior", 15, intensity="Estiramiento suave + SMR"),
        ],
        WARMUP_CLIMB_CUES,
        ["Miércoles descanso completo; 5 días desde W6 D4 (>=48h HTL)."],
    )
    w7["sessions"][2] = make_session(
        "m2_w7_d4", 4, "climbing",
        "DUP Jueves: Onsight + Rock Warrior + ARC Fluido (W7)",
        "Consolidar ritmo a vista y capilarización manteniendo carga controlada pre-descarga W8.",
        6.0,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs fluidos"),
            make_block("drill_redpoint_onsight_tactics", 20, intensity="2-3 vías a vista 6c-7a", target_grade_hint="6c-7a"),
            make_block("mental_rock_warrior_7_steps", 15, intensity="Protocolo 7 pasos en cruxes"),
            make_block("arc_aerobic_cap", 25, intensity="ARC suave 25 min (RPE 5.5)"),
            make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave"),
        ],
        WARMUP_CLIMB_CUES,
        ["Viernes descanso total."],
    )
    w7["targetLoad"] = sum(s["plannedLoad"] for s in w7["sessions"])

    # Smooth W9 ramp-in post-trip so W7 (1565) -> W9 (~2060) stays <= +35% and W8 -> W9 stays <= +100%
    w9 = by_wk[9]
    w9["volumeMultiplier"] = 0.94
    w9["sessions"][0]["targetRpe"] = 5.5
    w9["sessions"][0]["plannedLoad"] = int(round(w9["sessions"][0]["durationMinutes"] * 5.5))
    w9["sessions"][1]["targetRpe"] = 7.5
    w9["sessions"][1]["plannedLoad"] = int(round(w9["sessions"][1]["durationMinutes"] * 7.5))
    w9["sessions"][2]["targetRpe"] = 7.0
    w9["sessions"][2]["plannedLoad"] = int(round(w9["sessions"][2]["durationMinutes"] * 7.0))
    w9["targetLoad"] = sum(s["plannedLoad"] for s in w9["sessions"])

    plan["microcycles"] = [by_wk[i] for i in range(1, 13)]
    plan["adaptationHistory"].append({
        "id": "adapt_m2_outdoor_trip_w5",
        "appliedAt": "2026-05-06T09:00:00Z",
        "flagId": "OUTDOOR_ROCK_TRIP_4D_W17",
        "summary": (
            "Modo Salida a Roca (viaje 4 días en M2 Semana 5 / W17, Jue-Dom): (1) micro-taper y protección de piel "
            "48-72h pre-viaje (W4 D4 + W5 D1/D2 sin board ni MED abrasivo); (2) W5 marcada isDeload=true sustituyendo "
            "volumen indoor por roca real; (3) protección post-viaje 72-96h en W6 (Lun +24h mobility_recovery, Mar +48h "
            "gym ligero 0 dedos, Mié +72h descanso completo, Jue +96h retorno controlado en madera 20mm + vertical — "
            "CERO desplome/board 24h post-viaje); (4) rampa suave W6 (78%) -> W7 (90%) evitando picos ACWR."
        ),
        "affectedWeeks": [4, 5, 6, 7],
        "citations": [
            cite("book_05_training_for_climbing", "Ch. 9 & 11: Outdoor Trip Mode & Multi-Day Rock", "453-454, 470, 527, 531, 601", "Sustituir carga indoor, 48h pre-viaje y recuperación post-roca."),
            cite("book_01_climbing_bible_technical", "Ch. 4 & 5: Skincare & Load Spikes", "423-427, 517-519", "Protección de piel (1-2 días regeneración thin skin) y control de saltos de carga."),
            cite("book_02_beastmaking", "Ch. 12: Skin Management", "154, 246-250", "Evitar micro-regletas/resina abrasiva pre y post viaje."),
            cite("gabbett_2016", "ACWR Load Ramp Safety", "DOI 10.1136/bjsports-2015-095788", "Rampa progresiva de retorno post-descarga evitando picos >35%."),
        ],
    })
    return plan


# ==============================================================================
# PLAN 4: M2 Post-Elbow (Ajuste en vivo: brote leve codo 3/10, painBackToBaseline24h=false en M2 W8 / W20)
#   - W1-W7: históricas ejecutadas antes del brote
#   - W8-W10: reestructuradas en mesociclo rehab_foundation (Fase Calma W8 deload -> Rehab W9 -> Retorno <=85% W10)
#   - W11-W12: peak_taper monótono W11 > W12, 0 pesas pesadas
#   - Elimina inmediatamente en W8-W12: tracción pesada (pull_max), board, hangboard, intervalos alto pump
#   - Prescribe elbow_eccentric_rehab 3x/sem CONTINUAMENTE en W8-W12 (+ nota continuar hasta 6-12 sem!)
#     + antagonist_wrist_forearm (prehab obligatorio en reglas_lesiones.json#elbow_tendinopathy)
# ==============================================================================
def build_plan_m2_post_elbow() -> dict[str, Any]:
    plan = build_plan_m2()
    plan["id"] = "plan_alex_m2_post_elbow"
    plan["title"] = "Álex — M2 Ajustado (Brote Codo 3/10 Sin Retorno 24h en W8 / W20): Rehab Excéntrica 3×/sem y Retorno <=85%"

    # Update mesocycles: M2.2 ends at W7, M2.3 becomes rehab_foundation (W8-W10), M2.4 stays peak_taper (W11-W12)
    plan["mesocycles"] = [
        plan["mesocycles"][0],  # W1-W4
        {
            **plan["mesocycles"][1],
            "endWeek": 7,
            "name": "M2.2 — DUP Potencia: MED y Desplome (W5-W7, Pre-Brote Codo)",
        },
        {
            "id": "meso_m2_rehab_elbow",
            "order": 3,
            "name": "M2.3 — Rehabilitación de Codo (Excéntrico Lento 3×/sem) y Retorno Progresivo <=85% (W8-W10)",
            "phaseType": "rehab_foundation",
            "startWeek": 8,
            "endWeek": 10,
            "primaryFocus": "Cese inmediato de tracción pesada/board/hangboard/alto pump; carga excéntrica lenta 3×/sem y retorno técnico vertical <=85%.",
            "description": (
                "Activado tras brote de codo en W8 (elbowPain=3/10, painBackToBaseline24h=false -> regla 24h, book_01 p. 534). "
                "Elimina por completo dominadas lastradas, bloqueos agudos, system board, multipresa e intervalos lácticos de alto pump. "
                "Prescribe protocolo elbow_eccentric_rehab (excéntrico lento 4-6s, 3x6-8, book_01 p. 555; book_04 p. 218) 3x/sem "
                "de forma ininterrumpida en W8-W12 (con indicación de prolongar hasta completar >=6-12 semanas de remodelado tendinoso) "
                "y progresión de retorno en vertical <=85% de carga pico en W10."
            ),
            "citations": [
                cite("book_01_climbing_bible_technical", "Ch. 5: 24h Rule & Elbow Slow Resistance", "534, 549-560", "Regla 24h y carga tendinosa lenta 3x6-8 (6-8s/rep), 3x/sem durante 6-12+ semanas."),
                cite("book_04_science_of_climbing", "Ch. 8: Epicondylitis Eccentric Protocol", "213-218", "Extensión muñeca/pronación excéntrica 4-6s, 3x/sem hasta 70-80% 1RM; no abusar de AINEs."),
                cite("book_05_training_for_climbing", "Ch. 13: Elbow Tendinopathy Phase I-II", "579-585", "Fase I calma + Fase II excéntrico días alternos y retorno en vías verticales."),
            ],
        },
        {
            "id": "meso_m2_taper_elbow",
            "order": 4,
            "name": "M2.4 — Tapering Protegido de Codo (W11-W12, 0 Pesas, Excéntrico 3×/sem)",
            "phaseType": "peak_taper",
            "startWeek": 11,
            "endWeek": 12,
            "primaryFocus": "Tapering monótono W11 > W12 (-47% -> -60%), manteniendo elbow_eccentric_rehab 3×/sem y escalada vertical/técnica sin dolor.",
            "description": (
                "Conserva tapering progresivo real (W11 > W12) sin abandonar la ventana terapéutica mínima de 6-12 semanas "
                "del tendón epicondíleo (elbow_eccentric_rehab 3x/sem continuo). Cero pesas pesadas, cero board/hangboard y "
                "foco en vías verticales/técnicas sin bloqueos agudos."
            ),
            "citations": [
                cite("book_04_science_of_climbing", "Ch. 8-9: Elbow Rehab Continuity & Taper", "218, 237-239", "Mantener carga excéntrica 3x/sem sin cortar ventana tendinosa + recorte progresivo 41-60%."),
                cite("book_01_climbing_bible_technical", "Ch. 5-6: Elbow Long-Term Remodeling & Taper", "555, 597-599", "Remodelado tendinoso de codo exige continuidad >=6-12 semanas incluso en taper."),
            ],
        },
    ]

    by_wk = {m["weekNumber"]: m for m in plan["microcycles"]}

    ELBOW_SAFETY = [
        "PROTOCOLO CODO ACTIVO (regla 24h, book_01 p. 534): PROHIBIDO dominadas lastradas, bloqueos agudos (<90°), system board, hangboard e intervalos de alto pump.",
        "Dolor sordo tolerable <=3/10 durante excéntrico lento SOLO si regresa a baseline en <=24h sin mayor rigidez matutina; ante dolor punzante o empeoramiento 24h -> volver a Fase I de calma.",
        "Continuar elbow_eccentric_rehab 3×/sem durante >=6-12 semanas totales tras finalizar M2 para completar el remodelado de colágeno (book_01 p. 555; book_04 p. 218).",
    ]

    def elbow_blk(intensity: str) -> dict[str, Any]:
        return make_block(
            "elbow_eccentric_rehab", 15, sets=3, reps="6-8 lentas (4-6s excéntrico)",
            intensity=intensity,
            extra_cues=["Mantener 3×/sem ininterrumpido W8-W12 y prolongar post-plan hasta completar >=6-12 semanas (book_01 p. 555; book_04 p. 218)."],
        )

    # W8 (Deload / Phase I Calm-Down + Eccentric 3x/wk)
    w8_d1 = make_session(
        "m2_w8_d1", 1, "mobility_recovery",
        "Brote Codo W8 (Fase I): Excéntrico Lento #1/3, Antagonistas y PNF",
        "Calma tisular inmediata: elimina tracción y board, inicia protocolo excéntrico lento de codo + PNF.",
        4.0,
        [
            elbow_blk("Fase I-II inicio: excéntrico muy lento (4-6s bajada) carga suave, dolor <=2-3/10 con retorno 24h"),
            make_block("antagonist_wrist_forearm", 15, sets=2, intensity="Extensores/pronadores suaves sin dolor agudo"),
            make_block("shoulder_scapular_prehab", 15, sets=2, intensity="Estabilización escapular descargando codo"),
            make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF suave hombros/torácica en día sin escalada"),
        ],
        WARMUP_RECOVERY_CUES, ELBOW_SAFETY,
    )
    w8_d2 = make_session(
        "m2_w8_d2", 2, "climbing",
        "Brote Codo W8: Técnica Pies/Brazos Rectos Vertical + ARC Suave + Excéntrico #2/3",
        "Escalada estrictamente vertical/placa en cazos (cero desplome, cero bloqueos, cero pump) + excéntrico de codo.",
        5.0,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs muy suaves en placa/vertical con brazos rectos"),
            make_block("drill_silent_feet_glue_hands", 20, intensity="100% pies y brazos estirados en placa/vertical (5c-6a+); prohibido bloquear codo <90°", target_grade_hint="5c-6a+"),
            make_block("arc_aerobic_cap", 20, intensity="ARC muy ligero en vertical (pump <=1/5, cero congestión)"),
            elbow_blk("Sesión #2/3 semanal: 3x8 excéntrico lento 4-6s, monitorizar respuesta a 24h"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    w8_d4 = make_session(
        "m2_w8_d4", 4, "climbing",
        "Brote Codo W8: Visualización + Brazos Rectos + ARC Suave + Excéntrico #3/3",
        "Economía de brazo recto, lectura mental y tercera dosis semanal de carga excéntrica lenta.",
        5.0,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs muy suaves en vertical"),
            make_block("drill_straight_arms_press", 15, intensity="Escalada con brazos rectos y empuje de piernas evitando tracción de bíceps/braquial", target_grade_hint="5c-6a+"),
            make_block("mental_visualization_dual_mode", 15, intensity="Visualización dual de vías verticales/técnicas"),
            make_block("arc_aerobic_cap", 20, intensity="ARC suave en vertical 20 min, cero pump"),
            elbow_blk("Sesión #3/3 semanal: 3x8 excéntrico lento 4-6s; validar dolor <=2/10 a las 24h"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    by_wk[8] = make_microcycle(
        8, "meso_m2_rehab_elbow", True, 0.55,
        "BROTE CODO (W20): Fase I Calma + Excéntrico Lento 3×/sem + 0 Board/Hangboard/Tracción",
        [w8_d1, w8_d2, w8_d4],
    )

    # W9 (Rehab Consolidation: ~68% of peak, vertical technique + lower body/core + eccentric 3x/wk)
    w9_d1 = make_session(
        "m2_w9_d1", 1, "strength_conditioning",
        "Rehab Codo W9: Cadena Posterior, Core, Excéntrico #1/3 y PNF (0 Tracción Pesada)",
        "Mantener condición física general (piernas/core) sin cargar codos + excéntrico lento progresivo + PNF.",
        5.5,
        [
            make_block("nordic_posterior_chain", 20, sets=3, reps="5-6 (RIR 3)", intensity="Fuerza piernas/cadena posterior sin estrés de codo"),
            make_block("core_climbing_tension", 15, sets=3, intensity="Core anti-extensión/rotación en suelo (cero colgado en barra)"),
            elbow_blk("Fase II W9 #1/3: 3x6-8 excéntrico lento 5s (~65% carga tolerada, dolor <=2/10 y retorno 24h)"),
            make_block("antagonist_wrist_forearm", 15, sets=2, intensity="Extensores/pronadores controlados"),
            make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF hombros/torácica día sin escalada"),
        ],
        WARMUP_GYM_CUES, ELBOW_SAFETY,
    )
    w9_d2 = make_session(
        "m2_w9_d2", 2, "climbing",
        "Rehab Codo W9: Precisión de Pies Vertical + ARC Controlado + Excéntrico #2/3",
        "Escalada técnica vertical (6a+-6b+) optimizando transferencia de peso a pies + excéntrico #2/3.",
        5.5,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs progresivos en placa/vertical"),
            make_block("drill_footwork_precision_edging", 20, intensity="Precisión de pies en vertical/placa (6a+-6b+) descargando extremidad superior", target_grade_hint="6a+-6b+"),
            make_block("arc_aerobic_cap", 25, intensity="ARC suave-moderado en vertical (pump <=2/5, cero desplome)"),
            elbow_blk("Fase II W9 #2/3: 3x6-8 excéntrico lento 5s (control estricto regla 24h)"),
            make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave post-sesión sin presionar directamente el tendón"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    w9_d4 = make_session(
        "m2_w9_d4", 4, "climbing",
        "Rehab Codo W9: Táctica Onsight Vertical + Mental + ARC + Excéntrico #3/3",
        "Seguir cerrando onsight_mental_gap en vías verticales (6b-6c) + tercera dosis excéntrica semanal.",
        5.5,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs en vertical"),
            make_block("drill_redpoint_onsight_tactics", 20, intensity="3 vías a vista en vertical/placa (6b-6b+) priorizando brazos rectos y lectura limpia", target_grade_hint="6b-6b+"),
            make_block("mental_rock_warrior_7_steps", 15, intensity="Protocolo 7 pasos en placa/vertical"),
            make_block("arc_aerobic_cap", 20, intensity="ARC aeróbico controlado 20 min en vertical"),
            elbow_blk("Fase II W9 #3/3: 3x6-8 excéntrico lento 5s"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    by_wk[9] = make_microcycle(
        9, "meso_m2_rehab_elbow", False, 0.70,
        "Rehab Codo (W21): Consolidación Excéntrica 3×/sem + Escalada Vertical Técnica (~68%)",
        [w9_d1, w9_d2, w9_d4],
    )

    # W10 (Progressive Return Ramp <=85% of pre-injury peak ~2015 -> target ~1590 = 79% <= 85%!)
    w10_d1 = make_session(
        "m2_w10_d1", 1, "strength_conditioning",
        "Retorno Progresivo W10 (<=85%): Pierna, Core, Excéntrico Pesado #1/3 y PNF",
        "Progresión de carga tendinosa lenta (70-75% 1RM) sin reintroducir dominadas lastradas ni bloqueos.",
        6.0,
        [
            make_block("nordic_posterior_chain", 20, sets=3, reps="6 (RIR 2-3)", intensity="Cadena posterior y pierna unilateral"),
            make_block("core_climbing_tension", 15, sets=3, intensity="Core funcional anti-extensión sin colgarse"),
            elbow_blk("Fase II avanzada W10 #1/3: 3x6-8 excéntrico lento 4-6s progresando a ~70-75% 1RM (book_04 p. 218)"),
            make_block("antagonist_wrist_forearm", 15, sets=3, intensity="Antagonistas progresivos"),
            make_block("mobility_thoracic_shoulder_pnf", 20, intensity="PNF completo hombros/torácica en día sin escalada"),
        ],
        WARMUP_GYM_CUES, ELBOW_SAFETY,
    )
    w10_d2 = make_session(
        "m2_w10_d2", 2, "climbing",
        "Retorno Progresivo W10 (<=85%): Ritmo/Reposos + ARC + Excéntrico #2/3",
        "Retorno gradual a vías técnicas verticales/ligero desplome (<=85% grado: 6b+-6c+) con brazos rectos, 0 board/hangboard.",
        6.0,
        [
            make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos"),
            make_block("drill_find_rest_clipping_efficiency", 20, intensity="Eficiencia de reposo y chapaje en vertical (6b+-6c+, <=85% intensidad, 0 bloqueos agudos)", target_grade_hint="6b+-6c+"),
            make_block("arc_aerobic_cap", 25, intensity="ARC rítmico 25 min manteniendo pump <=2/5"),
            elbow_blk("Fase II avanzada W10 #2/3: 3x6-8 excéntrico lento 4-6s"),
            make_block("flexibility_forearm_posterior", 10, intensity="Estiramiento suave post-sesión"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    w10_d4 = make_session(
        "m2_w10_d4", 4, "climbing",
        "Retorno Progresivo W10 (<=85%): Onsight + Caídas + ARC + Excéntrico #3/3",
        "Volumen controlado <=85% (vertical/técnico) cerrando la rampa de retorno antes del tapering protegido.",
        6.0,
        [
            make_block("warmup_progressive_standard", 20, intensity="Rampa >=100 movs progresivos"),
            make_block("drill_redpoint_onsight_tactics", 20, intensity="3 vías a vista 6b+-6c+ en vertical técnica (<=85%, cero desplome duro)", target_grade_hint="6b+-6c+"),
            make_block("mental_progressive_falling", 15, intensity="Caídas progresivas suaves en vertical limpia (>3ª chapa)"),
            make_block("arc_aerobic_cap", 20, intensity="ARC controlado 20 min"),
            elbow_blk("Fase II avanzada W10 #3/3: 3x6-8 excéntrico lento 4-6s"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    by_wk[10] = make_microcycle(
        10, "meso_m2_rehab_elbow", False, 0.80,
        "Retorno Progresivo Codo (W22, <=85% Carga): Excéntrico 3×/sem + Vertical/Onsight",
        [w10_d1, w10_d2, w10_d4],
    )

    # W11 (Protected Taper Week 1: ~1060 load = -47% vs peak ~2015, 0 heavy weights, eccentric 3x/wk!)
    w11_d1 = make_session(
        "m2_w11_d1", 1, "mobility_recovery",
        "Tapering Protegido W11: Excéntrico Codo #1/3, Prehab y PNF (0 Pesas)",
        "Tapering sin pesas manteniendo continuidad estricta del protocolo excéntrico de codo (semana 4/6-12).",
        4.0,
        [
            elbow_blk("Tapering W11 #1/3: 3x6-8 excéntrico lento 5s (continuidad obligatoria remodelado tendinoso)"),
            make_block("antagonist_wrist_forearm", 15, sets=2, intensity="Antagonistas suaves"),
            make_block("shoulder_scapular_prehab", 10, sets=2, intensity="Activación escapular ligera"),
            make_block("mobility_thoracic_shoulder_pnf", 15, intensity="PNF suave día sin escalada"),
        ],
        WARMUP_RECOVERY_CUES, ELBOW_SAFETY,
    )
    w11_d2 = make_session(
        "m2_w11_d2", 2, "climbing",
        "Tapering Protegido W11: Táctica Onsight Vertical + ARC + Excéntrico #2/3",
        "Calidad técnica vertical (6c-7a en placa/vertical) recortando volumen -47% sin board ni hangboard.",
        6.0,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs fluidos"),
            make_block("drill_redpoint_onsight_tactics", 20, intensity="2 vías verticales limpias 6c-7a priorizando pies y brazos estirados", target_grade_hint="6c-7a"),
            make_block("arc_aerobic_cap", 20, intensity="ARC fluido 20 min sin pump"),
            elbow_blk("Tapering W11 #2/3: 3x6-8 excéntrico lento 5s"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    w11_d4 = make_session(
        "m2_w11_d4", 4, "climbing",
        "Tapering Protegido W11: Rock Warrior 7 Pasos + ARC + Excéntrico #3/3",
        "Preparación mental y fluidez aeróbica protegiendo el tendón epicondíleo.",
        6.0,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs suaves"),
            make_block("mental_rock_warrior_7_steps", 20, intensity="Protocolo completo 7 pasos en 2 vías verticales 6c"),
            make_block("arc_aerobic_cap", 20, intensity="ARC suave 20 min"),
            elbow_blk("Tapering W11 #3/3: 3x6-8 excéntrico lento 5s"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    by_wk[11] = make_microcycle(
        11, "meso_m2_taper_elbow", False, 0.56,
        "Tapering Protegido Codo W11 (-47% Carga, 0 Pesas, Excéntrico 3×/sem)",
        [w11_d1, w11_d2, w11_d4],
    )

    # W12 (Protected Taper Week 2: ~813 load = -60% vs peak, strictly < W11, eccentric 3x/wk!)
    w12_d1 = make_session(
        "m2_w12_d1", 1, "mobility_recovery",
        "Tapering Final Protegido W12: Excéntrico Codo #1/3 y Movilidad (0 Pesas)",
        "Descarga máxima de SNC y tejido manteniendo la dosis terapéutica de codo (semana 5/6-12).",
        3.5,
        [
            elbow_blk("Tapering Final W12 #1/3: 3x6 excéntrico lento 5s (continuar tras fin de plan >=1-7 sem más hasta 6-12 sem)"),
            make_block("antagonist_wrist_forearm", 15, sets=2, intensity="Circulatorio ligero"),
            make_block("mobility_hip_dynamic_static", 15, intensity="Movilidad suave de cadera"),
        ],
        WARMUP_RECOVERY_CUES, ELBOW_SAFETY,
    )
    w12_d2 = make_session(
        "m2_w12_d2", 2, "climbing",
        "Tapering Final Protegido W12: Visualización + ARC Suave + Excéntrico #2/3",
        "Sesión corta de fluidez vertical y mantenimiento tendinoso sin fatiga.",
        5.5,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs muy suaves"),
            make_block("mental_visualization_dual_mode", 10, intensity="Visualización dual de vías técnicas/verticales"),
            make_block("arc_aerobic_cap", 20, intensity="ARC muy ligero 20 min en placa/vertical"),
            elbow_blk("Tapering Final W12 #2/3: 3x6 excéntrico lento 5s"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    w12_d4 = make_session(
        "m2_w12_d4", 4, "climbing",
        "Tapering Final Protegido W12: Respiración + ARC Suave + Excéntrico #3/3",
        "Cierre monótono del tapering (-60%) llegando sin dolor a vías técnicas en roca.",
        5.0,
        [
            make_block("warmup_progressive_standard", 15, intensity="Rampa >=100 movs muy fluidos"),
            make_block("mental_breath_soft_eyes", 15, intensity="Respiración deliberada y ojos suaves en vertical fácil"),
            make_block("arc_aerobic_cap", 20, intensity="ARC suave 20 min, piel y codo frescos"),
            elbow_blk("Tapering Final W12 #3/3: 3x6 excéntrico lento 5s (mantener 3×/sem post-plan hasta completar >=6-12 sem)"),
        ],
        WARMUP_CLIMB_CUES, ELBOW_SAFETY,
    )
    by_wk[12] = make_microcycle(
        12, "meso_m2_taper_elbow", False, 0.42,
        "Tapering Final Protegido Codo W12 (-60% Carga, W11>W12, Excéntrico 3×/sem)",
        [w12_d1, w12_d2, w12_d4],
    )

    plan["microcycles"] = [by_wk[i] for i in range(1, 13)]
    plan["safetyConstraintsApplied"].append(
        "REHAB CODO ACTIVO DESDE W8 (elbowPain=3/10, painBackToBaseline24h=false): eliminados board, hangboard, pull_max e intervalos alto pump en W8-W12; prescrito elbow_eccentric_rehab 3×/sem ininterrumpido W8-W12 (continuar >=6-12 sem) + retorno vertical <=85% en W10 + taper monótono W11>W12."
    )
    plan["adaptationHistory"].append({
        "id": "adapt_m2_elbow_flare_w8",
        "appliedAt": "2026-06-01T08:30:00Z",
        "flagId": "ELBOW_PAIN_3_24H_RULE_W20",
        "summary": (
            "Ajuste clínico por brote leve de codo en M2 Semana 8 / W20 (elbowPain=3/10, painBackToBaseline24h=false): "
            "(1) retirados inmediatamente tracción pesada (pull_max), system board, hangboard e intervalos de alto pump en W8-W12; "
            "(2) reestructuradas W8-W10 en mesociclo rehab_foundation (W8 descarga calma, W9 consolidación vertical, W10 rampa "
            "de retorno <=85% de carga pico); (3) prescrito elbow_eccentric_rehab 3×/sem de forma continua en W8-W12 (5 sem en plan "
            "+ continuidad obligatoria hasta completar >=6-12 sem de remodelado tendinoso) junto a antagonist_wrist_forearm; "
            "(4) preservado tapering progresivo monótono W11 (-47%) > W12 (-60%) sin pesas pesadas."
        ),
        "affectedWeeks": [8, 9, 10, 11, 12],
        "citations": [
            cite("book_01_climbing_bible_technical", "Ch. 5: 24h Pain Rule & Elbow Rehab", "534, 549-560", "Regla 24h y carga tendinosa lenta 3x6-8 (6-8s/rep), 3x/sem durante >=6-12 semanas."),
            cite("book_04_science_of_climbing", "Ch. 8-9: Epicondylitis & Taper", "213-218, 237-239", "Protocolo excéntrico 4-6s 3x/sem hasta 70-80% 1RM y recorte progresivo en taper."),
            cite("book_05_training_for_climbing", "Ch. 13: Elbow Tendinopathy Rehab", "579-585", "Fase I calma + Fase II excéntrico días alternos y retorno en vías verticales."),
        ],
    })
    return plan


def render_plan_markdown(plan: dict[str, Any]) -> str:
    lines: list[str] = [
        f"# {plan['title']}",
        "",
        f"- **Plan ID:** `{plan['id']}` | **Perfil:** `{plan['profileId']}` | **Inicio:** `{plan['startDate']}` | **Duración:** {plan['totalWeeks']} semanas",
        f"- **Modelo de Periodización:** {plan['periodizationModelName']} (`{plan['periodizationModelId']}`)",
        f"- **Nivel / Disciplina:** `{plan['climberTier']}` / `{plan.get('primaryDiscipline', 'sport_lead')}`",
        "",
        "## Justificación Metodológica",
        plan["periodizationRationale"],
        "",
        "## Restricciones de Seguridad y Carga Externa",
    ]
    for s in plan.get("safetyConstraintsApplied") or []:
        lines.append(f"- {s}")
    for e in plan.get("externalLoadNotes") or []:
        lines.append(f"- **Carga externa:** {e}")

    lines.extend(["", "## Mesociclos", ""])
    for m in plan["mesocycles"]:
        lines.append(f"### {m['order']}. {m['name']} (W{m['startWeek']}–W{m['endWeek']} · `{m['phaseType']}`)")
        lines.append(f"- **Foco:** {m['primaryFocus']}")
        lines.append(f"- **Descripción:** {m['description']}")
        cites = "; ".join(f"`{c['sourceId']}` (p. {c['pages']})" for c in m.get("citations") or [])
        lines.append(f"- **Fuentes:** {cites}")
        lines.append("")

    if plan.get("adaptationHistory"):
        lines.extend(["## Historial de Adaptaciones en Vivo", ""])
        for a in plan["adaptationHistory"]:
            lines.append(f"- **`{a['flagId']}`** (W{a['affectedWeeks']}): {a['summary']}")
        lines.append("")

    lines.extend(["## Microciclos y Sesiones", ""])
    for w in plan["microcycles"]:
        deload_tag = " [DESCARGA]" if w["isDeload"] else ""
        lines.append(
            f"### Semana {w['weekNumber']}{deload_tag} — `{w['mesocycleId']}` | Carga objetivo: **{w['targetLoad']}** sRPE | Vol: `{w['volumeMultiplier']}×`"
        )
        lines.append(f"- **Foco:** {w['intensityFocus']}")
        for s in w["sessions"]:
            htl_tag = " · `HIGH TENDON LOAD`" if s["highTendonLoad"] else ""
            lines.append(
                f"  - **{s['dayLabel']} (D{s['dayOfWeek']}) — {s['title']}** (`{s['sessionType']}`, {s['durationMinutes']} min, RPE {s['targetRpe']}, sRPE {s['plannedLoad']}{htl_tag})"
            )
            for b in s["blocks"]:
                lines.append(f"    - `{b['protocolId']}` ({b['durationMinutes']} min): {b['intensityPrescription']}")
        lines.append("")

    return "\n".join(lines) + "\n"


def save_plan(filename: str, plan: dict[str, Any]) -> None:
    json_path = OUT_DIR / filename
    md_path = json_path.with_suffix(".md")
    json_path.write_text(json.dumps(plan, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    md_path.write_text(render_plan_markdown(plan), encoding="utf-8")
    loads = [w["targetLoad"] for w in plan["microcycles"]]
    print(f"[OK] {json_path.name} + {md_path.name} | weeks={len(loads)} | loads={loads}")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    save_plan("plan_m1.json", build_plan_m1())
    save_plan("plan_m2.json", build_plan_m2())
    save_plan("plan_m2_post_trip.json", build_plan_m2_post_trip())
    save_plan("plan_m2_post_elbow.json", build_plan_m2_post_elbow())


if __name__ == "__main__":
    main()
