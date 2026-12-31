import { loadLibrary, loadTrainingState, savePlan } from './storage.js';
import { classifyClimberTier, type ProtocolDef } from './planDraft.js';
import {
  MacrocyclePlanSchema,
  type MacrocyclePlan,
  type Mesocycle,
  type Microcycle,
  type PlannedSession,
  type SessionBlock,
} from './types.js';

const { protocolos } = loadLibrary();

function blockFrom(
  id: string,
  overrides?: Partial<
    Pick<
      SessionBlock,
      | 'durationMinutes'
      | 'sets'
      | 'reps'
      | 'intensityPrescription'
      | 'addedWeightKg'
      | 'targetGradeHint'
      | 'coachingCues'
    >
  >
): SessionBlock {
  const p = protocolos.find((x: ProtocolDef) => x.id === id);
  if (!p) throw new Error(`Protocol not found in biblioteca/protocolos.json: ${id}`);
  const prescription = overrides?.intensityPrescription ?? p.intensityPrescription;
  let resolvedWeight = overrides?.addedWeightKg;
  if (
    resolvedWeight === undefined &&
    (p.category === 'finger_max' || p.category === 'finger_pe' || p.category === 'pull_max')
  ) {
    const m = prescription.match(/([+-]?\d+(?:[.,]\d+)?)\s*kg\b/i);
    if (m) {
      const val = Number(m[1].replace(',', '.'));
      if (Number.isFinite(val)) resolvedWeight = val;
    }
  }
  return {
    protocolId: p.id,
    name: p.name,
    domain: p.domain,
    category: p.category,
    energySystem: p.energySystem,
    durationMinutes: overrides?.durationMinutes ?? p.durationMinutes,
    sets: overrides?.sets ?? p.sets,
    reps: overrides?.reps ?? p.reps,
    workSeconds: p.workSeconds,
    restBetweenRepsSeconds: p.restBetweenRepsSeconds,
    restBetweenSetsSeconds: p.restBetweenSetsSeconds,
    intensityPrescription: prescription,
    addedWeightKg: resolvedWeight,
    edgeSizeMm: p.edgeSizeMm,
    gripTypes: p.gripTypes,
    targetGradeHint: overrides?.targetGradeHint,
    coachingCues: overrides?.coachingCues ?? p.coachingCues,
    citations: p.citations,
    sessionPlacement: p.sessionPlacement,
    stopCriterion: p.stopCriterion || undefined,
  };
}

function hasHighTendonBlock(blocks: SessionBlock[]): boolean {
  return blocks.some((b) => {
    const def = protocolos.find((p) => p.id === b.protocolId);
    return Boolean(def?.highTendonLoad);
  });
}

function exactDuration(blocks: SessionBlock[]): number {
  return blocks.reduce((sum, b) => sum + b.durationMinutes, 0);
}

function buildPlan(): void {
  const today = new Date().toISOString().slice(0, 10);
  const { profile } = loadTrainingState();
  const climberTier = classifyClimberTier(profile);

  const mesocycles: Mesocycle[] = [
    {
      id: 'meso_1',
      order: 1,
      name: 'Acumulación: Técnica de Pies, Base Aeróbica y Dedos Frescos (MAW)',
      phaseType: 'base_aerobic_skill',
      startWeek: 1,
      endWeek: 4,
      primaryFocus:
        'Lunes Bloque+ARC (≥20 min) · Martes Gym VL20+PNF · Miércoles DESCANSO · Jueves MAW 18–20mm fresco + Vías a vista',
      description:
        'Estructura óptima de 3 sesiones dentro de tu ventana Lunes–Jueves dejando el Miércoles de descanso completo (72 h entre escaladas y 1 día libre tras el gimnasio antes de escalar duro; Climbing Bible p. 515; Consuegra p. 137; Hörst p. 452).',
      citations: [
        {
          sourceId: 'book_08_self_coached_climber',
          chapter: 'Ch. 2, 4, 5 & 13: Movement Practice, Inward Arcs & Session Order',
          pages: '82-84, 117-155, 194-200, 245, 322-324',
          rationale: 'Entrenar pies, lectura y movimiento en fresco y mantener bloques ARC ≥20 min continuos.',
        },
        {
          sourceId: 'book_03_climbing_bible_practical',
          chapter: 'Ch. 1 & 2: Warmup (>100 moves) & Precision Footwork Drills',
          pages: '17-29, 44-56',
          rationale: 'Mandamiento #3: técnica siempre antes del físico y >100 movimientos de calentamiento.',
        },
        {
          sourceId: 'book_04_science_of_climbing',
          chapter: 'Ch. 8 & 10: 48–72h Tendon Recovery & ATR Accumulation',
          pages: '137, 222-224, 246-252',
          rationale: '72 h entre sesiones de alta carga tendinosa, PNF en día sin escalada y ciclo 3:1.',
        },
      ],
    },
    {
      id: 'meso_2',
      order: 2,
      name: 'Transformación I: Board 40° / Bloque Dinámico y Secuencia MED (Regleta Mínima)',
      phaseType: 'max_strength',
      startWeek: 5,
      endWeek: 8,
      primaryFocus:
        'Lunes Board 40° / Dinámicos (y ARC mantenimiento Sem 6) · Martes Fuerza sin fallo+PNF · Miércoles DESCANSO · Jueves MED fresco + Pegues 7a+/7b',
      description:
        'Eleva fuerza máxima digital pasando de MAW a regleta mínima (MED) con 72 h limpias entre Lunes y Jueves (Miércoles libre), mantiene capilarización aeróbica (hueco ≤14 d) y cierra Sem 8 con descarga real y re-test fresco el Jueves.',
      citations: [
        {
          sourceId: 'book_04_science_of_climbing',
          chapter: 'Ch. 7 & 8: RFD200ms, VL20, MAW→MED & mTOR/AMPK',
          pages: '94, 124-137, 139-155, 229-232',
          rationale: 'Progresión MAW→MED en estado 100% fresco con 72 h de recuperación tendinosa.',
        },
        {
          sourceId: 'book_02_beastmaking',
          chapter: 'Ch. 5, 10 & 15: ±15° Grip Rule, Board & 10 Daily Stretches',
          pages: '105, 130-131, 207-214, 231, 285-295',
          rationale: 'Fallo técnico >15° en multipresa, plafón progresivo y descanso real post-sesión dura.',
        },
        {
          sourceId: 'book_07_new_alpinism',
          chapter: 'Ch. 8: Max Strength Never to Failure',
          pages: '267-277',
          rationale: 'Fuerza máxima sin fallo (RIR 2–3) compatible con bicicleta y esquí de travesía.',
        },
      ],
    },
    {
      id: 'meso_3',
      order: 3,
      name: 'Transformación II: Fuerza-Resistencia (7b) con 72 h de Separación',
      phaseType: 'power_pe',
      startWeek: 9,
      endWeek: 10,
      primaryFocus:
        'Sem 9: Mantenimiento MAW 80/20 (L) + 1×3 7a+/7b (J) · Sem 10: Repeaters 10:5 + 4×4 (L) + 1×4 7a+/7b (J) con Miércoles libre',
      description:
        'Fase anaeróbica láctica acotada estrictamente a 2 semanas progresivas (Sem 9 → Sem 10; Hörst pp. 455–456), preservando mantenimiento neural 80/20 (hueco ≤14 d) y 72 h limpias entre Lunes y Jueves.',
      citations: [
        {
          sourceId: 'book_05_training_for_climbing',
          chapter: 'Ch. 8 & 10: Bouldering 4x4s, Repeaters & 2-Week PE Cap',
          pages: '366, 387-392, 452-456, 597',
          rationale: 'Limitar la fase anaeróbica láctica a 2 semanas y dejar día libre tras gimnasio antes de escalar duro.',
        },
        {
          sourceId: 'book_04_science_of_climbing',
          chapter: 'Ch. 9: Active Wall Rests & Intermittent 10:5 Protocol',
          pages: '168-171',
          rationale: 'Repeaters 10s:5s (López-Rivera) y reposos activos alternando manos 3–10 s en pared.',
        },
      ],
    },
    {
      id: 'meso_4',
      order: 4,
      name: 'Realización y Tapering Progresivo: Consolidación de 7b en Todos los Estilos',
      phaseType: 'peak_taper',
      startWeek: 11,
      endWeek: 12,
      primaryFocus:
        'Tapering progresivo real (-42% Sem 11 → -59% Sem 12), 0 pesas generales, Miércoles libre y pegues frescos a 7b el Jueves',
      description:
        'Disipa la fatiga acumulada en 2 semanas genuinamente decrecientes conservando chispa neural breve en Sem 11 (hueco finger_max ≤14 d), movilidad suave los Martes (sin pesas), Miércoles de descanso completo y Viernes–Domingo libres para encadenar 7b.',
      citations: [
        {
          sourceId: 'book_04_science_of_climbing',
          chapter: 'Ch. 10: Tapering Guidelines (Mujika & Bosquet)',
          pages: '237-239',
          rationale: 'Recortar volumen 41–60% progresivamente manteniendo intensidad produce supercompensación (+1.96%).',
        },
        {
          sourceId: 'book_01_climbing_bible_technical',
          chapter: 'Ch. 3 & 6: Thinkbox/Playbox, Weekly Order & 2-Week Peaking',
          pages: '360-368, 515, 597-599, 614',
          rationale: 'Tapering progresivo de 2 semanas respetando días completos de descanso.',
        },
        {
          sourceId: 'book_06_rock_warriors_way',
          chapter: 'Ch. 8 & 9: Commitment, Preparation-Transition-Action & Falling',
          pages: '269-276, 391-405',
          rationale: 'Transición limpia de evaluación a acción comprometida en pegues de encadene.',
        },
      ],
    },
  ];

  // Explicit per-week volume multipliers (W1..W12):
  // Smooth 3:1 waves with genuine W9->W10 ramp and progressive W11 (-42%) -> W12 (-59%) taper!
  const weeklyVol: Record<number, number> = {
    1: 0.9,
    2: 0.96,
    3: 1.03,
    4: 0.72, // Deload I
    5: 0.92,
    6: 0.98,
    7: 1.04, // Macrocycle peak
    8: 0.72, // Deload II (with fresh Thu re-test)
    9: 0.92,
    10: 1.0, // Distinct W9->W10 PE ramp
    11: 0.6, // Taper week 1 (~-42% vs W7 peak)
    12: 0.42, // Taper week 2 (~-59% vs W7 peak, strictly < W11!)
  };

  const microcycles: Microcycle[] = [];

  for (let week = 1; week <= 12; week++) {
    const meso = mesocycles.find((m) => week >= m.startWeek && week <= m.endWeek)!;
    const isDeload = week === 4 || week === 8 || week >= 11;
    const vol = weeklyVol[week];
    const sessions: PlannedSession[] = [];

    // =========================================================================
    // LUNES [Escalada] (~100–115 min): Calentamiento >=100 movs -> Técnica fresca
    // -> Bloque/Board/Dinámicos (o Repeaters 10:5 W10) -> ARC >=20 min (M1 & M2 W6/W8) -> Feehally 10
    // =========================================================================
    const monBlocks: SessionBlock[] = [];
    let monTitle = '';
    let monFocus = '';
    let monRpe = 7.5;

    if (meso.phaseType === 'base_aerobic_skill') {
      monBlocks.push(
        blockFrom('warmup_progressive_standard', { durationMinutes: 20 }),
        blockFrom(week % 2 === 1 ? 'drill_silent_feet_glue_hands' : 'drill_footwork_precision_edging', {
          durationMinutes: isDeload ? 14 : 16,
          targetGradeHint: '6a–6b+ (Nivel Motor 1–2: precisión de pies y manos pegadas en fresco)',
        })
      );
      if (isDeload) {
        monBlocks.push(
          blockFrom('volume_mileage_boulders', {
            durationMinutes: 24,
            targetGradeHint: '6A–6B fluido variando placa, vertical y desplome sin fatiga',
          }),
          blockFrom('arc_aerobic_cap', {
            durationMinutes: 20,
            targetGradeHint: '6a continuo (<25% MVC, congestión ≤2/5 para capilarización)',
          })
        );
        monTitle = 'Descarga I: Precisión de Pies, Bloques Fluidos y ARC (20 min)';
        monFocus = 'Asimilación de carga, economía gestual y mantenimiento aeróbico sin estrés tendinoso';
        monRpe = 5.5;
      } else {
        monBlocks.push(
          blockFrom('boulder_pyramids', {
            durationMinutes: Math.round(40 * vol),
            targetGradeHint: '6A+ → 6B+ (énfasis en dinámicos, arcos internos y placa)',
            coachingCues: [
              'Aplicar proyección de cadera en arco interno antes de despegar la mano (Self-Coached Climber pp. 194-200).',
              'Leer cada bloque 30 s desde la colchoneta con visualización dual antes del primer pegue.',
            ],
          }),
          blockFrom('arc_aerobic_cap', {
            durationMinutes: 20,
            targetGradeHint: '6a–6a+ continuo (<25% MVC, ≥20 min para capilarización — Self-Coached Climber p. 245)',
          })
        );
        monTitle = 'Bloque Dinámico, Técnica de Pies y Mantenimiento Aeróbico (ARC)';
        monFocus = 'Coordinación dinámica y técnica en fresco + capilarización ≥20 min (hueco aeróbico ≤7 d)';
        monRpe = 7.5;
      }
      monBlocks.push(blockFrom('feehally_10_daily_stretches', { durationMinutes: 10 }));
    } else if (meso.phaseType === 'max_strength') {
      if (isDeload) {
        // W8 Monday: genuine deload before fresh Thursday re-test!
        monBlocks.push(
          blockFrom('warmup_progressive_standard', { durationMinutes: 20 }),
          blockFrom('drill_silent_feet_glue_hands', {
            durationMinutes: 14,
            targetGradeHint: '6A–6B (técnica limpia y relajación de hombros)',
          }),
          blockFrom('volume_mileage_boulders', {
            durationMinutes: 24,
            targetGradeHint: '6A–6B fluido, cero intentos al límite',
          }),
          blockFrom('arc_aerobic_cap', {
            durationMinutes: 22,
            targetGradeHint: '6a continuo (<25% MVC, descarga activa)',
          }),
          blockFrom('feehally_10_daily_stretches', { durationMinutes: 10 })
        );
        monTitle = 'Descarga II: Fluidez Técnica y Flujo Aeróbico (Pre-Evaluación Jueves)';
        monFocus = 'Disipar fatiga de Sem 5–7 y mantener base aeróbica antes del re-test fresco del Jueves';
        monRpe = 5.5;
      } else if (week === 6) {
        // W6 Monday: dynamic boulder pyramids + 22 min ARC (keeps aerobic gap <= 14d without HTL+ARC conflict!)
        monBlocks.push(
          blockFrom('warmup_dynamic_activation_board', { durationMinutes: 20 }),
          blockFrom('drill_twist_flag_dropknee', {
            durationMinutes: 14,
            targetGradeHint: '6A+–6B (Nivel Motor 3: giro de cadera, bicicleta y pies silenciosos)',
          }),
          blockFrom('boulder_pyramids', {
            durationMinutes: 38,
            targetGradeHint: '6B → 6C (bloques dinámicos/coordinación en pirámide con descansos ≥3 min)',
          }),
          blockFrom('arc_aerobic_cap', {
            durationMinutes: 22,
            targetGradeHint: '6a+ continuo (<25% MVC, mantenimiento aeróbico 80/20 — hueco ≤14 d)',
          }),
          blockFrom('feehally_10_daily_stretches', { durationMinutes: 10 })
        );
        monTitle = 'Bloque Dinámico en Pirámide + Mantenimiento Aeróbico (ARC 22 min)';
        monFocus = 'Potencia/coordinación dinámica y dosis aeróbica conjugada 80/20 (hueco ≤14 d)';
        monRpe = 8.0;
      } else {
        // W5 (System Board 40°) & W7 (Limit Bouldering 6B+-6C+): clean single-HTL neural power session
        monBlocks.push(
          blockFrom('warmup_dynamic_activation_board', { durationMinutes: 20 }),
          blockFrom('drill_inward_arcs_dynos', {
            durationMinutes: 14,
            targetGradeHint: '6A–6B (Nivel Motor 3: activación dinámica de cadera en arco interno)',
          }),
          blockFrom(week === 5 ? 'board_hard_session' : 'limit_bouldering', {
            durationMinutes: week === 5 ? 42 : 48,
            sets: week === 5 ? 6 : 7,
            targetGradeHint:
              week === 5
                ? 'System Board / Kilter 35–40° (6–8 bloques con pies obligados y agarre abierto/semiarqueo, ≥3 min descanso)'
                : '6B+–6C+ (5–6 bloques dinámicos/límite, descansos ≥3–4 min, cortar si cae velocidad)',
          }),
          blockFrom('antagonist_wrist_forearm', { durationMinutes: 10 }),
          blockFrom('feehally_10_daily_stretches', { durationMinutes: week === 5 ? 10 : 12 })
        );
        monTitle =
          week === 5
            ? 'Plafón 40° (System Board) + Arcos Internos Dinámicos'
            : 'Bloque Dinámico al Límite (6B+–6C+) y Coordinación';
        monFocus = 'Potencia específica en bloque/board adaptada a nivel 6B+ (72 h libres hasta Jueves)';
        monRpe = week === 5 ? 8.0 : 8.5;
      }
    } else if (meso.phaseType === 'power_pe') {
      if (week === 9) {
        // W9 Monday: 80/20 neural finger_max touch (keeps finger_max gap <= 14d across W7 Thu -> W9 Mon -> W11 Mon!)
        monBlocks.push(
          blockFrom('warmup_progressive_standard', { durationMinutes: 20 }),
          blockFrom('drill_find_rest_clipping_efficiency', {
            durationMinutes: 14,
            targetGradeHint: '6a+–6b+ (Nivel Motor 4: eficiencia en chapajes y búsqueda de reposos)',
          }),
          blockFrom('max_hang_7_10s', {
            durationMinutes: 20,
            sets: 3,
            intensityPrescription:
              'Mantenimiento neural 80/20 (3 series × 10 s @ 88–90%, regleta 18 mm, 3 min descanso, regla ±15° — mantiene techo digital sin fatiga láctica)',
          }),
          blockFrom('boulder_pyramids', {
            durationMinutes: 38,
            targetGradeHint: '6A+–6B+ (transferencia dinámica y lectura limpia antes del Jueves láctico)',
          }),
          blockFrom('feehally_10_daily_stretches', { durationMinutes: 10 })
        );
        monTitle = 'Mantenimiento Neural de Dedos (80/20) + Pirámide Dinámica';
        monFocus = 'Preservar fuerza máxima digital (hueco ≤14 d) dejando 72 h hasta las series del Jueves';
        monRpe = 7.5;
      } else {
        // W10 Monday: Repeaters 10:5 + 4x4 PE (72h before Thu 1x4 lead routes -> 2x/wk non-consecutive!)
        monBlocks.push(
          blockFrom('warmup_progressive_standard', { durationMinutes: 20 }),
          blockFrom('drill_find_rest_clipping_efficiency', {
            durationMinutes: 14,
            targetGradeHint: '6a+–6b+ (Nivel Motor 4: economía y respiración previa a bloque PE)',
          }),
          blockFrom('horst_repeaters_10_5', {
            durationMinutes: 22,
            sets: 4,
            intensityPrescription:
              'Protocolo consenso López-Rivera: 10 s trabajo : 5 s descanso × 4–5 reps × 4 series (1 min descanso entre series, regleta 18–20 mm, regla ±15°)',
          }),
          blockFrom('boulder_4x4_pe', {
            durationMinutes: 32,
            sets: 4,
            targetGradeHint: '6A+–6B (4 bloques × 4 ascensos limpios, descansos 3–4 min — Hörst pp. 390–392)',
          }),
          blockFrom('feehally_10_daily_stretches', { durationMinutes: 10 })
        );
        monTitle = 'Repeaters 10:5 (4 series) + 4×4 en Bloque Específico';
        monFocus = 'Fuerza-resistencia digital + tolerancia láctica (72 h de separación hasta Jueves)';
        monRpe = 8.5;
      }
    } else {
      // Sem 11–12 Progressive Tapering: W11 (-42%) -> W12 (-59%), crisp neural spark on W11 Mon (keeps finger_max gap <= 14d!)
      const isW11 = week === 11;
      monBlocks.push(
        blockFrom('warmup_training_vs_performance_day', { durationMinutes: isW11 ? 20 : 18 }),
        blockFrom('mental_visualization_dual_mode', { durationMinutes: 10 })
      );
      if (isW11) {
        monBlocks.push(
          blockFrom('max_hang_7_10s', {
            durationMinutes: 20,
            sets: 3,
            intensityPrescription:
              'Chispa neural de tapering (3 series × 7–10 s @ 88–90% en 18 mm, 3 min descanso, cero fatiga residual)',
          }),
          blockFrom('board_hard_session', {
            durationMinutes: 18,
            sets: 3,
            targetGradeHint: '6B+–6C (3 bloques breves de chispa neural con descansos ≥4 min)',
          })
        );
      } else {
        monBlocks.push(
          blockFrom('board_hard_session', {
            durationMinutes: 16,
            sets: 3,
            targetGradeHint: '6B–6B+ (3 toques neurales explosivos y parar completamente fresco)',
          })
        );
      }
      monBlocks.push(blockFrom('feehally_10_daily_stretches', { durationMinutes: 10 }));
      monTitle = isW11
        ? 'Tapering Sem 11: Chispa Neural (MAW 3× + Board Breve, -42% vol)'
        : 'Tapering Sem 12: Activación Breve de Pico (-59% vol)';
      monFocus = isW11
        ? 'Conservar reclutamiento neural digital (hueco ≤14 d) reduciendo carga ~42%'
        : 'Toque neural mínimo dejando 72 h de frescura antes de los pegues pico a 7b';
      monRpe = isW11 ? 7.0 : 6.0;
    }

    const monDur = exactDuration(monBlocks);
    sessions.push({
      id: `w${week}_d1`,
      dayOfWeek: 1,
      dayLabel: 'Lunes',
      sessionType: 'climbing',
      title: monTitle,
      focus: monFocus,
      durationMinutes: monDur,
      targetRpe: monRpe,
      plannedLoad: Math.round(monDur * monRpe),
      highTendonLoad: hasHighTendonBlock(monBlocks),
      warmupCues: [
        '10 min movilidad dinámica (<8 s por gesto: Cossack squat 1×10/lado, rotaciones, puente torácico 1×5/lado).',
        '≥100 movimientos progresivos en bloque hasta ~75% antes de dinámicos, board o repeaters.',
      ],
      blocks: monBlocks,
      safetyNotes: [
        '72 h limpias sin escalar hasta el Jueves (Martes = gimnasio sin pesas pesadas de dedos; Miércoles = descanso completo; Consuegra p. 137).',
        'Estiramiento estático (>8 s) estrictamente al finalizar la sesión.',
      ],
    });

    // =========================================================================
    // MARTES [Fuerza General] (~55–60 min): Gym conciso VL20/RIR 2–3 sin fallo
    // (compatible bici + esquí, 0 dominadas pesadas) + Prehab + Movilidad PNF off-day!
    // En Taper W11–W12: solo movilidad/prehab suave sin pesas!
    // =========================================================================
    const tueBlocks: SessionBlock[] = [];
    let tueTitle = '';
    let tueRpe = isDeload ? 5.0 : 6.5;

    if (meso.phaseType === 'peak_taper') {
      const isW11 = week === 11;
      tueBlocks.push(
        blockFrom('shoulder_scapular_prehab', { durationMinutes: isW11 ? 12 : 10 }),
        blockFrom(isW11 ? 'mobility_thoracic_shoulder_pnf' : 'mobility_hip_dynamic_static', {
          durationMinutes: isW11 ? 16 : 14,
        }),
        blockFrom('feehally_10_daily_stretches', { durationMinutes: 10 })
      );
      tueTitle = isW11
        ? 'Tapering Sem 11: Prehab Escapular y Movilidad PNF (Sin Pesas)'
        : 'Tapering Sem 12: Soltura Articular y Descarga Activa Pre-Pico';
      tueRpe = isW11 ? 4.5 : 4.0;
    } else if (meso.phaseType === 'max_strength' && !isDeload) {
      tueBlocks.push(
        blockFrom('max_strength_alpinism_no_fail', {
          durationMinutes: week === 5 ? 24 : week === 6 ? 26 : 28,
          sets: week === 5 ? 3 : 4,
          reps: '3–4×3–4 reps @ 82–85% 1RM (VL20 / RIR 2–3 NUNCA al fallo — House & Johnston pp. 267–277): Peso Muerto moderado + Press Empuje',
        }),
        blockFrom(week % 2 === 1 ? 'core_climbing_tension' : 'shoulder_scapular_prehab', {
          durationMinutes: 14,
        }),
        blockFrom(week % 2 === 1 ? 'mobility_hip_dynamic_static' : 'mobility_thoracic_shoulder_pnf', {
          durationMinutes: 16,
        })
      );
      tueTitle = 'Gimnasio: Fuerza Máxima sin Fallo (VL20/RIR 2–3, bici/esquí) + PNF';
      tueRpe = 6.5;
    } else {
      tueBlocks.push(
        blockFrom('general_strength_weights', {
          durationMinutes: isDeload ? 22 : week === 1 || week === 9 ? 24 : week === 2 || week === 10 ? 26 : 28,
          reps: isDeload
            ? '2×5 reps ligeras (activación neural sin agujetas)'
            : '3×5–6 reps (VL20 / RIR 2–3 sin fallo): Peso Muerto Rumano moderado, Press Arnold, Pallof (protegiendo piernas para bici/esquí)',
        }),
        blockFrom(week % 2 === 1 ? 'shoulder_scapular_prehab' : 'core_climbing_tension', {
          durationMinutes: isDeload ? 12 : 14,
        }),
        blockFrom(week % 2 === 1 ? 'mobility_hip_dynamic_static' : 'mobility_thoracic_shoulder_pnf', {
          durationMinutes: isDeload ? 14 : 16,
        })
      );
      tueTitle = isDeload
        ? 'Gimnasio Suave: Activación sin Fallo, Prehab y Movilidad PNF'
        : 'Gimnasio Conciso: Fuerza General (VL20/RIR 2–3), Prehab y PNF';
      tueRpe = isDeload ? 5.0 : 6.5;
    }

    const tueDur = exactDuration(tueBlocks);
    const tueIsTaperRecovery = meso.phaseType === 'peak_taper';
    sessions.push({
      id: `w${week}_d2`,
      dayOfWeek: 2,
      dayLabel: 'Martes',
      sessionType: tueIsTaperRecovery ? 'mobility_recovery' : 'strength_conditioning',
      title: tueTitle,
      focus:
        'Fuerza estructural sin fallo (compatible bici/esquí) + Prehab + PNF en día sin escalada (seguido de Miércoles descanso completo)',
      durationMinutes: tueDur,
      targetRpe: tueRpe,
      plannedLoad: Math.round(tueDur * tueRpe),
      highTendonLoad: false,
      warmupCues: [
        '5–8 min remo/bici suave + foam roller (8–10 pasadas en dorsal, glúteo e isquios).',
        '1 serie ligera de activación escapular antes de cargar barra o mancuernas.',
      ],
      blocks: tueBlocks,
      safetyNotes: [
        'Miércoles es DESCANSO COMPLETO: 1 día libre tras el gimnasio antes de escalar duro el Jueves (Climbing Bible p. 515; Hörst p. 452).',
        'Tracción ya dominante (18 dominadas, 138% PC): se omiten dominadas lastradas pesadas los Martes para proteger codos.',
        'Nunca llegar al fallo de piernas (VL20 / RIR 2–3) por tus 7h/sem de bici commuting + esquí de travesía.',
        'Día sin escalada: único día autorizado para PNF intenso (CR/CRAC) de cadera/torácica (Consuegra pp. 222–224).',
      ],
    });

    // =========================================================================
    // MIÉRCOLES (dayOfWeek = 3): DESCANSO COMPLETO (sin sesión programada!)
    // - 72 h limpias entre escaladas (Lunes -> Jueves; Consuegra p. 137)
    // - 1 día libre tras gimnasio antes de escalar duro (Climbing Bible p. 515; Hörst p. 452)
    // =========================================================================

    // =========================================================================
    // JUEVES [Escalada] (~100–115 min): Calentamiento >=100 movs -> Multipresa fresca
    // (MAW W1-3, MED W5-7) -> Bloque mental progresivo (book_06 3 etapas)
    // -> Vías a vista / Umbral / Series 1x3–1x4 7a+/7b -> Antagonistas / SMR post-sesión
    // =========================================================================
    const thuBlocks: SessionBlock[] = [];
    let thuTitle = '';
    let thuFocus = '';
    let thuRpe = 7.5;

    if (meso.phaseType === 'base_aerobic_skill') {
      if (isDeload) {
        // W4 Thursday: deload aerobic & efficiency flow
        thuBlocks.push(
          blockFrom('warmup_progressive_standard', { durationMinutes: 18 }),
          blockFrom('drill_twist_flag_dropknee', {
            durationMinutes: 14,
            targetGradeHint: '6a+–6b (caderas pegadas al muro y fluidez sin fatiga)',
          }),
          blockFrom('mental_breath_soft_eyes', {
            durationMinutes: 10,
            targetGradeHint: '6b (Etapa 1 Mental: respiración audible + Soft-Eyes en terreno cómodo)',
          }),
          blockFrom('arc_aerobic_cap', {
            durationMinutes: 26,
            targetGradeHint: '6a–6b continuo (<25% MVC, descarga aeróbica activa)',
          }),
          blockFrom('antagonist_wrist_forearm', { durationMinutes: 10 })
        );
        thuTitle = 'Descarga I: Flujo Aeróbico (ARC), Respiración y Técnica Limpia';
        thuFocus = 'Asimilación de carga tras Miércoles libre y mantenimiento aeróbico';
        thuRpe = 5.5;
      } else {
        // W1–W3 Thursday: fresh MAW 18-20mm -> Mental Stage 1 -> Onsight routes 6c–7a
        thuBlocks.push(
          blockFrom('warmup_progressive_standard', { durationMinutes: 20 }),
          blockFrom('max_hang_7_10s', {
            durationMinutes: 20,
            sets: week === 1 ? 3 : 4,
            intensityPrescription:
              'MAW 18–20 mm semiarqueo + mano abierta (100% FRESCO tras Miércoles libre, antes de vías), 10 s con 3 s de margen (EL 3 s), 3 min descanso, regla ±15°',
          }),
          blockFrom(week % 2 === 1 ? 'mental_thinkbox_playbox_routines' : 'mental_breath_soft_eyes', {
            durationMinutes: 10,
            coachingCues: [
              'Etapa 1 Mental (Rock Warrior’s Way): respiración audible en chapajes y separación Thinkbox (análisis) / Playbox (ejecución).',
            ],
          }),
          blockFrom('drill_redpoint_onsight_tactics', {
            durationMinutes: week === 1 ? 38 : week === 2 ? 42 : 46,
            sets: week === 1 ? 3 : 4,
            reps: '3–4 vías distintas a vista (leer 2 min desde el suelo, descansos 8–10 min, cero dudas en chapajes)',
            targetGradeHint: '6c–7a (alternando placa, vertical y desplome)',
          }),
          blockFrom('antagonist_wrist_forearm', { durationMinutes: 10 }),
          blockFrom('flexibility_forearm_posterior', { durationMinutes: 10 })
        );
        thuTitle = 'Multipresa MAW Fresca (Pre-Vía) + Vías a Vista 6c–7a';
        thuFocus = 'Reclutamiento neural de dedos tras Miércoles libre + táctica a vista y SMR/antagonistas';
        thuRpe = 7.5;
      }
    } else if (meso.phaseType === 'max_strength') {
      if (week === 8) {
        // W8 Thursday: Fresh mid-cycle benchmark assessment after W8 Mon deload + Tue light + Wed FULL REST!
        thuBlocks.push(
          blockFrom('warmup_progressive_standard', { durationMinutes: 20 }),
          blockFrom('assessment_battery', {
            durationMinutes: 30,
            coachingCues: [
              'Re-test fresco tras descarga L–M y Miércoles de descanso completo: 20 mm 7 s %PC (regla ±15°), dominada 3–5RM (Brzycki) y test movilidad cadera/hombro.',
            ],
          }),
          blockFrom('antagonist_wrist_forearm', { durationMinutes: 10 }),
          blockFrom('feehally_10_daily_stretches', { durationMinutes: 12 })
        );
        thuTitle = 'Evaluación Fresca Mitad de Ciclo (Post-Descarga y Miércoles Libre)';
        thuFocus = 'Cuantificar mejoras reales en estado 100% fresco antes de Fuerza-Resistencia';
        thuRpe = 6.5;
      } else {
        // W5–W7 Thursday: Fresh MED (min_edge_hang, 72h after Mon!) -> Mental Stage 2 -> Quality 7a+/7b burns
        thuBlocks.push(
          blockFrom('warmup_progressive_standard', { durationMinutes: 20 }),
          blockFrom('min_edge_hang', {
            durationMinutes: 20,
            sets: week === 5 ? 4 : 5,
            intensityPrescription:
              'Secuencia MAW→MED (regleta mínima 12–14 mm EN FRESCO tras Miércoles libre, 7–10 s, 3–4 min descanso, regla técnica ±15°, prohibido full crimp; Consuegra p. 124)',
          }),
          blockFrom(week === 6 ? 'mental_progressive_falling' : 'mental_appropriate_risk_abc', {
            durationMinutes: week === 6 ? 14 : 10,
            coachingCues: [
              week === 6
                ? 'Etapa 2 Mental (Rock Warrior’s Way pp. 269–276, 398–402): 3–5 vuelos controlados por encima de chapa en zona yes-fall limpia.'
                : 'Etapa 2 Mental (Rock Warrior’s Way): clasificar cada sección en riesgo A/B/C antes de comprometerte en el crux.',
            ],
          }),
          blockFrom('drill_redpoint_onsight_tactics', {
            durationMinutes: week === 5 ? 42 : week === 6 ? 40 : 48,
            sets: week === 5 ? 3 : 4,
            reps: '3–4 pegues de calidad en vías 7a+ / 7b (descanso completo 10–15 min entre pegues)',
            targetGradeHint: '7a+–7b (placa, vertical, desplome y pasos dinámicos)',
          }),
          blockFrom('antagonist_wrist_forearm', { durationMinutes: 10 }),
          blockFrom('flexibility_forearm_posterior', { durationMinutes: 10 })
        );
        thuTitle = 'Multipresa MED (Regleta Mínima Fresca) + Pegues de Calidad 7a+/7b';
        thuFocus = 'Máxima fuerza digital en regleta mínima (72 h tras Lunes) + pegues largos de calidad';
        thuRpe = week === 5 ? 8.0 : 8.5;
      }
    } else if (meso.phaseType === 'power_pe') {
      // W9–W10 Thursday: Pure lead_route_intervals 1x3 -> 1x4 (72h after Mon!)
      thuBlocks.push(
        blockFrom('warmup_progressive_standard', { durationMinutes: 20 }),
        blockFrom('mental_rock_warrior_7_steps', {
          durationMinutes: 12,
          coachingCues: [
            'Etapa 3 Mental (Rock Warrior’s Way pp. 391–405): aplicar los 7 Pasos completos en las series de 7a+/7b.',
          ],
        }),
        blockFrom('lead_route_intervals', {
          durationMinutes: week === 9 ? 44 : 50,
          sets: week === 9 ? 3 : 4,
          reps:
            week === 9
              ? '1×3 vías sostenidas 7a+/7b (10 min descanso, reposos activos alternando manos 3–10 s en pared)'
              : '1×4 vías sostenidas 7a+/7b (10 min descanso, máxima calidad técnica en el crux)',
          targetGradeHint: '7a+–7b (variando placa, vertical y desplome)',
        }),
        blockFrom('antagonist_wrist_forearm', { durationMinutes: 10 }),
        blockFrom('flexibility_forearm_posterior', { durationMinutes: 10 })
      );
      thuTitle =
        week === 9
          ? 'Series de Vías Lácticas 1×3 (7a+/7b) tras Miércoles Libre'
          : 'Series de Vías Lácticas 1×4 (7a+/7b) tras Miércoles Libre';
      thuFocus = 'Transferencia específica a vías sostenidas de 7b con 72 h de frescura desde el Lunes';
      thuRpe = week === 9 ? 8.0 : 8.5;
    } else {
      // Sem 11–12 Progressive Tapering: Peak 7b redpoint burns on Thursday (Fri-Sun free!)
      const isW11 = week === 11;
      thuBlocks.push(
        blockFrom('warmup_training_vs_performance_day', { durationMinutes: isW11 ? 20 : 18 }),
        blockFrom('mental_rock_warrior_7_steps', {
          durationMinutes: 10,
          coachingCues: [
            'Etapa Mental Pico: ejecución comprometida de los 7 Pasos en pegues frescos a 7b.',
          ],
        }),
        blockFrom('drill_redpoint_onsight_tactics', {
          durationMinutes: isW11 ? 40 : 28,
          sets: isW11 ? 3 : 2,
          reps: isW11
            ? '3 pegues reales de calidad a 7b con descansos largos (15 min)'
            : '2 pegues frescos de encadene a 7b (descanso 15–20 min y terminar con reserva)',
          targetGradeHint: '7b (placa, vertical, desplome y dinámicos)',
        }),
        blockFrom('antagonist_wrist_forearm', { durationMinutes: 10 })
      );
      thuTitle = isW11
        ? 'Realización Sem 11: 3 Pegues Frescos de Encadene a 7b'
        : 'Realización Sem 12 (Pico): 2 Pegues Frescos a 7b';
      thuFocus = 'Aplicar todo el ciclo con 72 h de frescura y rutina Thinkbox/Playbox (Vie–Dom libres)';
      thuRpe = isW11 ? 7.5 : 7.0;
    }

    const thuDur = exactDuration(thuBlocks);
    sessions.push({
      id: `w${week}_d4`,
      dayOfWeek: 4,
      dayLabel: 'Jueves',
      sessionType: 'climbing',
      title: thuTitle,
      focus: thuFocus,
      durationMinutes: thuDur,
      targetRpe: thuRpe,
      plannedLoad: Math.round(thuDur * thuRpe),
      highTendonLoad: hasHighTendonBlock(thuBlocks),
      warmupCues: [
        '10 min movilidad dinámica (<8 s) + 1 serie ligera de estabilizadores de antebrazo/muñeca.',
        '≥100 movimientos progresivos en 2–3 vías fáciles antes de multipresa MAW/MED o pegues 7a+/7b.',
      ],
      blocks: thuBlocks,
      safetyNotes: [
        ...(hasHighTendonBlock(thuBlocks)
          ? [
              'Multipresa MAW/MED ejecutada SIEMPRE inmediatamente tras el calentamiento en estado 100% fresco (72 h tras el Lunes y tras Miércoles de descanso completo).',
            ]
          : ['Mantener frescura técnica, respiración deliberada y cero estiramiento estático pre-sesión.']),
        'Viernes descanso obligatorio post-Jueves (Beastmaking p. 231); Sábado–Domingo libres para bici, esquí de travesía o roca.',
      ],
    });

    microcycles.push({
      weekNumber: week,
      mesocycleId: meso.id,
      isDeload,
      targetLoad: sessions.reduce((s, x) => s + x.plannedLoad, 0),
      volumeMultiplier: vol,
      intensityFocus:
        week === 11
          ? 'Tapering progresivo Sem 11 (-42% carga vs pico, sin pesas) y pegues frescos a 7b'
          : week === 12
            ? 'Tapering progresivo Sem 12 (-59% carga vs pico, sin pesas) y supercompensación máxima'
            : isDeload
              ? 'Semana de descarga (3:1): asimilación, técnica y recuperación'
              : meso.primaryFocus,
      sessions,
    });
  }

  const externalLoadNotes = (profile.externalLoad?.otherSports ?? []).map(
    (s) => `${s.name}: ${s.hoursPerWeek}h/sem (${s.intensity})${s.notes ? ` — ${s.notes}` : ''}`
  );

  const plan: MacrocyclePlan = MacrocyclePlanSchema.parse({
    schemaVersion: 2,
    id: `plan_7b_personal_v2_${today.replace(/-/g, '')}`,
    profileId: profile.id,
    title: 'Macrociclo 12 Semanas (v2.3) — Objetivo 7b en Todos los Estilos (L·M·[X Descanso]·J)',
    isDraftTemplate: false,
    createdAt: new Date().toISOString(),
    startDate: today,
    totalWeeks: 12,
    climberTier,
    primaryDiscipline: profile.primaryDiscipline ?? 'sport_lead',
    periodizationModelId: 'block_conjugate',
    periodizationModelName:
      'Periodización por Bloques (ATR + Conjugada 80/20) — 3 sesiones L·M·J con Miércoles Descanso Completo',
    periodizationRationale:
      'Diseñada sobre el catálogo auditado v2 de 83 protocolos y la Matriz de Consenso de los 8 manuales para pasar de 6c+ a vista / 7a en 2–3 pegues a 7b en todos los estilos (placa, vertical, desplome, dinámicos). Dentro de tu disponibilidad Lunes–Jueves programa la distribución óptima de 3 sesiones: Lunes Escalada (técnica + bloque/board + ARC ≥20 min), Martes Gimnasio conciso VL20/RIR 2–3 + PNF (único día sin escalada), Miércoles DESCANSO COMPLETO (garantizando 72 h limpias entre escaladas y 1 día libre tras el gimnasio antes de escalar duro; Climbing Bible p. 515, Consuegra p. 137, Hörst p. 452) y Jueves Escalada (MAW→MED 100% fresco pre-vía + bloque mental progresivo + vías a vista/7b), dejando Viernes de recuperación y Sábado–Domingo libres para bici, esquí de travesía o roca.',
    safetyConstraintsApplied: [
      'Distribución óptima Lunes [Escalada] · Martes [Gym+PNF] · Miércoles [DESCANSO COMPLETO] · Jueves [Escalada]: 72 h limpias entre sesiones de escalada y 0 días consecutivos de escalada (Consuegra p. 137; Climbing Bible p. 614).',
      '1 día completo libre (Miércoles) tras el gimnasio pesado del Martes antes de escalar duro el Jueves (Climbing Bible p. 515; Hörst p. 452).',
      'Multipresa máxima (MAW Sem 1–3 → MED Sem 5–7, chispa neural Sem 11; hueco ≤14 d) ejecutada SIEMPRE inmediatamente tras el calentamiento en estado 100% fresco, ANTES de cualquier vía deportiva (Consuegra pp. 124, 229–232).',
      'Fuerza general en gimnasio sin fallo (VL20 / RIR 2–3, 0 dominadas pesadas) compatible con bici commuting (3h/sem) y esquí de travesía (4h/sem) (House & Johnston pp. 267–277).',
      'Calentamiento progresivo obligatorio ≥100 movimientos antes de dinámicos, board o multipresa; 0 estiramiento estático >8 s pre-sesión (PNF estrictamente en Martes, día sin escalada; Consuegra pp. 222–224).',
      'Fase anaeróbica láctica (Sem 9–10) acotada estrictamente a 2 semanas y separada 72 h (Lunes / Jueves; Hörst pp. 455–456).',
      'Tapering progresivo real de 2 semanas (Sem 11 -42% → Sem 12 -59% vs pico, 0 pesas generales, Viernes–Domingo libres; Consuegra pp. 237–239).',
    ],
    externalLoadNotes: externalLoadNotes.length > 0 ? externalLoadNotes : undefined,
    taperStrategy:
      'Tapering progresivo de 2 semanas (Sem 11 -42% → Sem 12 -59% vs pico): elimina pesas generales los Martes, mantiene chispa neural breve los Lunes, conserva Miércoles de descanso completo y cierra Jueves con 2–3 pegues frescos a 7b dejando Viernes–Domingo libres.',
    mesocycles,
    microcycles,
    modelCitations: [
      {
        sourceId: 'book_04_science_of_climbing',
        chapter: 'Ch. 7, 8 & 10: RFD200ms, VL20, MAW→MED, 48–72h Rest, PNF Off-Day & Tapering',
        pages: '31-34, 94, 124-155, 222-224, 229-239, 246-252',
        rationale: 'Árbitro principal en fisiología, recuperación tendinosa 48–72 h, orden neural fresco, PNF off-day y tapering progresivo.',
      },
      {
        sourceId: 'book_01_climbing_bible_technical',
        chapter: 'Ch. 3, 5 & 6: Thinkbox/Playbox, Free Day Post-Gym, 24h Rule & Peaking',
        pages: '319-340, 360-368, 515, 533-534, 594-614',
        rationale: 'Día libre tras gimnasio pesado antes de escalar duro, orden semanal y peaking de 2 semanas.',
      },
      {
        sourceId: 'book_02_beastmaking',
        chapter: 'Ch. 5, 10 & 15: ±15° Technical Failure, Board, Recovery & 10 Daily Stretches',
        pages: '105, 130-131, 207-214, 231, 285-295',
        rationale: 'Regla ±15° en multipresa, descanso post-sesión dura y hábito de 10 estiramientos post-sesión.',
      },
      {
        sourceId: 'book_03_climbing_bible_practical',
        chapter: 'Ch. 1 & 2: >100 Moves Warmup & Precision Footwork',
        pages: '17-29, 44-56',
        rationale: 'Calentamiento progresivo >100 movimientos y drills de pies en estado fresco.',
      },
      {
        sourceId: 'book_05_training_for_climbing',
        chapter: 'Ch. 8 & 10: Weekly Spacing, 4x4s, Repeaters & 2-Week PE Cap',
        pages: '366, 387-392, 452-456, 597',
        rationale: 'Espaciado semanal con día libre tras fuerza, bloque anaeróbico acotado a 2 semanas y SMR.',
      },
      {
        sourceId: 'book_06_rock_warriors_way',
        chapter: 'Ch. 8 & 9: Yes-Fall Practice, Visualization & Commitment',
        pages: '269-276, 391-405',
        rationale: 'Práctica progresiva de caídas, visualización del proceso y compromiso en el crux.',
      },
      {
        sourceId: 'book_07_new_alpinism',
        chapter: 'Ch. 3 & 8: A-F Fatigue Scale & Max Strength Without Failure',
        pages: '94-96, 267-277',
        rationale: 'Fuerza máxima sin fallo compatible con esquí/bici y monitoreo de fatiga A–F.',
      },
      {
        sourceId: 'book_08_self_coached_climber',
        chapter: 'Ch. 2, 4, 5, 10 & 13: Footwork, Inward Arcs, ARC >=20m & Session Order',
        pages: '82-84, 117-155, 194-200, 245, 322-324',
        rationale: 'Arcos internos en dinámicos, pies precisos, ARC continuo ≥20 min y orden de sesión.',
      },
    ],
    adaptationHistory: [],
  });

  savePlan(plan);
  console.log('Personal 12-week 7b v2.3 plan (Mon·Tue·[Wed REST]·Thu) saved to training/plan.json and training/plan.md');
}

buildPlan();
