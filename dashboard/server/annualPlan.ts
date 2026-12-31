import {
  AnnualPlanSchema,
  BENCHMARK_DEFAULT_AXIS,
  type AnnualDeloadWeek,
  type AnnualMacrocycle,
  type AnnualPhase,
  type AnnualPlan,
  type AnnualRetestItem,
  type BenchmarkEntry,
  type BenchmarkTestType,
  type CitationRef,
  type ClimberProfile,
  type MacrocycleAdjustmentItem,
  type MacrocycleClosingEvaluation,
  type RetestDelta,
} from './types.js';

const CITE_CONSUEGRA_ANNUAL: CitationRef = {
  sourceId: 'book_04_science_of_climbing',
  chapter: 'Ch. 10: Periodization, ATR Multi-Peak & Tapering',
  pages: '236-252',
  rationale:
    'Periodización anual en bloques ATR multipico con descarga/tapering del 41-60% del volumen manteniendo intensidad y transición post-pico.',
};

const CITE_BIBLIA_SEASON: CitationRef = {
  sourceId: 'book_01_climbing_bible_technical',
  chapter: 'Ch. 6: Annual Planning, 2:1/3:1 Deload & 80/20 Maintenance',
  pages: '594-613, 642',
  rationale:
    'Planificación anual con ritmo de descarga 3:1/2:1, regla 80/20 de mantenimiento y control de huecos >21 días para evitar desentrenamiento de dedos.',
};

const CITE_HOUSE_ANNUAL: CitationRef = {
  sourceId: 'book_07_new_alpinism',
  chapter: 'Ch. 3 & 8: Annual Periodization (Transition -> Base -> Specific -> Taper)',
  pages: '76-82, 294-324',
  rationale:
    'Macro-fases anuales secuenciadas (Transición -> Base -> Específico -> Pico/Taper) y semanas de recuperación periódicas.',
};

const CITE_HORST_MACRO: CitationRef = {
  sourceId: 'book_05_training_for_climbing',
  chapter: 'Ch. 8 & 10: 4-3-2-1 / DUP Macrocycles & Lactic PE Cap',
  pages: '229, 386-387, 454-460',
  rationale:
    'Estructura de macrociclos encadenados (12-13 semanas) con tope estricto de <=3 semanas consecutivas de resistencia anaeróbica láctica.',
};

const CITE_RETEST_RELIABILITY: CitationRef = {
  sourceId: 'lopez_rivera_2022',
  chapter: 'Test-Retest Reliability & Finger Strength Evaluation',
  pages: '1-7',
  rationale:
    'Re-evaluación estandarizada al cerrar cada macrociclo para cuantificar ganancia real y recalibrar cargas y limitantes del siguiente bloque.',
};

const CITE_CRITICAL_FORCE: CitationRef = {
  sourceId: 'giles_2021',
  chapter: 'Finger Flexor Critical Force Assessment',
  pages: '1-8',
  rationale:
    'Evaluación reproducible de capacidad aeróbica/fuerza-resistencia local de antebrazo entre ciclos.',
};

export const STANDARD_FIVE_AXIS_RETEST_BATTERY: AnnualRetestItem[] = [
  {
    axis: 'fingers',
    testType: 'max_hang_20mm_7s_pct_bw',
    label: 'Suspensión máxima 20 mm (7 s, %PC)',
    unit: '%PC',
    protocolNote:
      'Calentamiento >=100 mov., half crimp u open hand (sin full crimp), >=3 min descanso entre intentos (book_04 pp. 124-126; lopez_rivera_2022).',
    citations: [
      {
        sourceId: 'book_04_science_of_climbing',
        chapter: 'Ch. 8: Finger Strength Assessment',
        pages: '124-126',
        rationale: 'Medición de fuerza máxima relativa de flexores de dedos (%PC).',
      },
      CITE_RETEST_RELIABILITY,
    ],
  },
  {
    axis: 'pull_strength',
    testType: 'weighted_pullup_pct_bw',
    label: 'Dominada lastrada 1RM / Brzycki (%PC)',
    unit: '%PC',
    protocolNote:
      'Estimación segura 5RM o Brzycki 7-10 reps: 1RM = (PC + lastre) / (1.0278 - 0.0278*reps) (book_04 pp. 133-135; book_07 p. 271).',
    citations: [
      {
        sourceId: 'book_04_science_of_climbing',
        chapter: 'Ch. 8: Upper-Body Pulling Strength',
        pages: '133-135',
        rationale: 'Evaluación segura de fuerza máxima de tracción sin requerir 1RM al fallo.',
      },
    ],
  },
  {
    axis: 'endurance_pyramid',
    testType: 'hang_20mm_continuous_seconds',
    label: 'Resistencia continua en 20 mm (s)',
    unit: 's',
    protocolNote:
      '2 intentos al fallo técnico en regleta 20 mm con >=15 min de descanso entre intentos (book_05 pp. 351-352; giles_2021).',
    citations: [
      {
        sourceId: 'book_05_training_for_climbing',
        chapter: 'Ch. 7: Finger Endurance Assessment',
        pages: '351-352',
        rationale: 'Referencia de capacidad láctica/local de antebrazo (~45 s intermedio, 60-90 s avanzado, >90 s élite).',
      },
      CITE_CRITICAL_FORCE,
    ],
  },
  {
    axis: 'mobility_posture',
    testType: 'hip_mobility_score_1_5',
    label: 'Movilidad de cadera / rana & sentadilla profunda (1-5)',
    unit: 'score_1_5',
    protocolNote:
      'Evaluación bilateral de apertura de cadera, rotación externa y control postural en pared (book_04 pp. 214-224).',
    citations: [
      {
        sourceId: 'book_04_science_of_climbing',
        chapter: 'Ch. 9: Mobility & Posture',
        pages: '214-224',
        rationale: 'Detectar restricciones de cadera que aumentan carga innecesaria en dedos y codos.',
      },
    ],
  },
  {
    axis: 'mental_tactics',
    testType: 'horst_self_assessment_mental',
    label: 'Autoevaluación mental y táctica (0-50)',
    unit: 'pts_0_50',
    protocolNote:
      'Cuestionario 10 ítems de gestión del miedo, respiración, compromiso y lectura a vista (book_05 pp. 35-45; book_06 pp. 269-276).',
    citations: [
      {
        sourceId: 'book_06_rock_warriors_way',
        chapter: 'Attention, Falling & Commitment',
        pages: '269-276',
        rationale: 'Auditoría periódica del pilar mental para cerrar brecha entre grado a vista y ensayado.',
      },
    ],
  },
];

function addDaysIso(startYmd: string, days: number): string {
  const [y, m, d] = startYmd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function weekStartIso(seasonStartYmd: string, weekNumber: number): string {
  return addDaysIso(seasonStartYmd, (weekNumber - 1) * 7);
}

function weekEndIso(seasonStartYmd: string, weekNumber: number): string {
  return addDaysIso(seasonStartYmd, weekNumber * 7 - 1);
}

export function createDefaultAnnualPlan(seasonStartYmd = '2027-01-04'): AnnualPlan {
  const seasonEndYmd = addDaysIso(seasonStartYmd, 52 * 7 - 1);

  const macroDefs: Array<{
    id: string;
    order: number;
    name: string;
    status: 'active' | 'planned';
    startWeek: number;
    endWeek: number;
    periodizationModelId: string;
    focus: string;
    targetLimiters: string[];
    goalIds: string[];
  }> = [
    {
      id: 'macro_1_invierno',
      order: 1,
      name: 'Macrociclo 1 · Base Aeróbica y Fuerza Máxima (Invierno)',
      status: 'active',
      startWeek: 1,
      endWeek: 13,
      periodizationModelId: 'atr_blocks',
      focus: 'Construir capilarización (ARC), técnica fresca y fuerza máxima de dedos/tracción (MAW -> MED).',
      targetLimiters: ['finger_strength', 'aerobic_capacity'],
      goalIds: ['goal_b_indoor_base'],
    },
    {
      id: 'macro_2_primavera',
      order: 2,
      name: 'Macrociclo 2 · Conversión Específica y Pico A (Primavera)',
      status: 'planned',
      startWeek: 14,
      endWeek: 26,
      periodizationModelId: 'atr_blocks',
      focus: 'Transferir fuerza a potencia/fuerza-resistencia específica (<=3 sem PE) y afinamiento (taper 41-60% vol) para objetivo A de primavera.',
      targetLimiters: ['power_endurance', 'mental_tactics'],
      goalIds: ['goal_a_primavera'],
    },
    {
      id: 'macro_3_verano',
      order: 3,
      name: 'Macrociclo 3 · Transición Activa y Reconstrucción de Fuerza II (Verano)',
      status: 'planned',
      startWeek: 27,
      endWeek: 39,
      periodizationModelId: 'dup_non_linear',
      focus: 'Descarga/transición articular inicial, corrección de limitantes detectados en el re-test de M2 y segundo bloque de fuerza/técnica.',
      targetLimiters: ['pull_strength', 'mobility_posture'],
      goalIds: ['goal_c_verano_viaje'],
    },
    {
      id: 'macro_4_otono',
      order: 4,
      name: 'Macrociclo 4 · Pico B y Cierre de Temporada (Otoño)',
      status: 'planned',
      startWeek: 40,
      endWeek: 52,
      periodizationModelId: 'atr_blocks',
      focus: 'Conversión específica a roca, taper progresivo para objetivo A de otoño y semana final de transición + re-test anual.',
      targetLimiters: ['power_endurance', 'finger_strength'],
      goalIds: ['goal_a_otono'],
    },
  ];

  const macrocycles: AnnualMacrocycle[] = macroDefs.map((m) => {
    const totalWeeks = m.endWeek - m.startWeek + 1;
    return {
      id: m.id,
      order: m.order,
      name: m.name,
      status: m.status,
      startDate: weekStartIso(seasonStartYmd, m.startWeek),
      endDate: weekEndIso(seasonStartYmd, m.endWeek),
      startWeek: m.startWeek,
      endWeek: m.endWeek,
      totalWeeks,
      linkedPlanId: null,
      periodizationModelId: m.periodizationModelId,
      focus: m.focus,
      targetLimiters: m.targetLimiters,
      goalIds: m.goalIds,
      limits: {
        totalWeeks,
        maxConsecutivePeakPeWeeks: 3,
        minHighTendonRestHours: 48,
        maxFingerAddedPctBw: 60,
        maxFingerAddedKg: 50,
        maxPullAddedPctBw: 75,
        maxPullAddedKg: 60,
      },
      retestBattery: STANDARD_FIVE_AXIS_RETEST_BATTERY,
    };
  });

  const phases: AnnualPhase[] = [
    {
      id: 'phase_m1_base',
      name: 'Base aeróbica y técnica',
      phaseKind: 'base_accumulation',
      macrocycleId: 'macro_1_invierno',
      startDate: weekStartIso(seasonStartYmd, 1),
      endDate: weekEndIso(seasonStartYmd, 4),
      startWeek: 1,
      endWeek: 4,
      primaryFocus: 'Capilarización ARC, economía gestual y acondicionamiento tendinoso.',
      citations: [CITE_HOUSE_ANNUAL, CITE_BIBLIA_SEASON],
    },
    {
      id: 'phase_m1_strength',
      name: 'Fuerza máxima dedos y tracción',
      phaseKind: 'strength_power',
      macrocycleId: 'macro_1_invierno',
      startDate: weekStartIso(seasonStartYmd, 5),
      endDate: weekEndIso(seasonStartYmd, 12),
      startWeek: 5,
      endWeek: 12,
      primaryFocus: 'Bloque MAW -> MED, bloque límite y dominadas lastradas con ritmo 3:1.',
      citations: [CITE_CONSUEGRA_ANNUAL, CITE_BIBLIA_SEASON],
    },
    {
      id: 'phase_m1_retest',
      name: 'Descarga y re-test cierre M1',
      phaseKind: 'transition',
      macrocycleId: 'macro_1_invierno',
      startDate: weekStartIso(seasonStartYmd, 13),
      endDate: weekEndIso(seasonStartYmd, 13),
      startWeek: 13,
      endWeek: 13,
      primaryFocus: 'Supercompensación, batería de 5 ejes y calibración de M2.',
      citations: [CITE_RETEST_RELIABILITY, CITE_CONSUEGRA_ANNUAL],
    },
    {
      id: 'phase_m2_strength_power',
      name: 'Potencia de contacto y fuerza-mantenimiento',
      phaseKind: 'strength_power',
      macrocycleId: 'macro_2_primavera',
      startDate: weekStartIso(seasonStartYmd, 14),
      endDate: weekEndIso(seasonStartYmd, 18),
      startWeek: 14,
      endWeek: 18,
      primaryFocus: 'Transferencia a bloque límite/dinámico y mantenimiento 80/20 de dedos.',
      citations: [CITE_BIBLIA_SEASON, CITE_HORST_MACRO],
    },
    {
      id: 'phase_m2_pe',
      name: 'Fuerza-resistencia específica (<=3 sem pico)',
      phaseKind: 'specific_pe',
      macrocycleId: 'macro_2_primavera',
      startDate: weekStartIso(seasonStartYmd, 19),
      endDate: weekEndIso(seasonStartYmd, 22),
      startWeek: 19,
      endWeek: 22,
      primaryFocus: 'Intervalos específicos en vía / 4x4 respetando tope <=3 sem anaeróbicas + descarga.',
      citations: [CITE_HORST_MACRO, CITE_CONSUEGRA_ANNUAL],
    },
    {
      id: 'phase_m2_taper',
      name: 'Tapering y Pico A (Primavera) + Re-test',
      phaseKind: 'peak_taper',
      macrocycleId: 'macro_2_primavera',
      startDate: weekStartIso(seasonStartYmd, 23),
      endDate: weekEndIso(seasonStartYmd, 26),
      startWeek: 23,
      endWeek: 26,
      primaryFocus: 'Recorte progresivo de volumen 41-60% manteniendo intensidad + ventana de encadene y re-test M2.',
      citations: [CITE_CONSUEGRA_ANNUAL, CITE_RETEST_RELIABILITY],
    },
    {
      id: 'phase_m3_transition',
      name: 'Transición regenerativa post-pico A',
      phaseKind: 'transition',
      macrocycleId: 'macro_3_verano',
      startDate: weekStartIso(seasonStartYmd, 27),
      endDate: weekEndIso(seasonStartYmd, 28),
      startWeek: 27,
      endWeek: 28,
      primaryFocus: 'Regeneración tendinosa/neural, movilidad y escalada lúdica de baja exigencia.',
      citations: [CITE_HOUSE_ANNUAL, CITE_BIBLIA_SEASON],
    },
    {
      id: 'phase_m3_base_strength',
      name: 'Reconstrucción DUP de base y fuerza II',
      phaseKind: 'strength_power',
      macrocycleId: 'macro_3_verano',
      startDate: weekStartIso(seasonStartYmd, 29),
      endDate: weekEndIso(seasonStartYmd, 38),
      startWeek: 29,
      endWeek: 38,
      primaryFocus: 'Ataque a nuevos limitantes revelados en re-test M2 manteniendo volumen sostenible en verano.',
      citations: [CITE_HORST_MACRO, CITE_BIBLIA_SEASON],
    },
    {
      id: 'phase_m3_retest',
      name: 'Descarga y re-test cierre M3',
      phaseKind: 'transition',
      macrocycleId: 'macro_3_verano',
      startDate: weekStartIso(seasonStartYmd, 39),
      endDate: weekEndIso(seasonStartYmd, 39),
      startWeek: 39,
      endWeek: 39,
      primaryFocus: 'Evaluación de 5 ejes para calibrar cargas del bloque de otoño.',
      citations: [CITE_RETEST_RELIABILITY, CITE_CRITICAL_FORCE],
    },
    {
      id: 'phase_m4_specific',
      name: 'Conversión específica a proyecto de otoño',
      phaseKind: 'specific_pe',
      macrocycleId: 'macro_4_otono',
      startDate: weekStartIso(seasonStartYmd, 40),
      endDate: weekEndIso(seasonStartYmd, 47),
      startWeek: 40,
      endWeek: 47,
      primaryFocus: 'Simulación de estilo del proyecto objetivo, fuerza-resistencia en bloques <=3 sem y táctica.',
      citations: [CITE_CONSUEGRA_ANNUAL, CITE_HORST_MACRO],
    },
    {
      id: 'phase_m4_peak_close',
      name: 'Tapering Pico B (Otoño) + Transición anual',
      phaseKind: 'peak_taper',
      macrocycleId: 'macro_4_otono',
      startDate: weekStartIso(seasonStartYmd, 48),
      endDate: weekEndIso(seasonStartYmd, 52),
      startWeek: 48,
      endWeek: 52,
      primaryFocus: 'Ventana de rendimiento otoñal, descarga final y re-test de cierre de temporada.',
      citations: [CITE_CONSUEGRA_ANNUAL, CITE_HOUSE_ANNUAL, CITE_RETEST_RELIABILITY],
    },
  ];

  // 3:1 deload rhythm + peak tapers + macrocycle closing re-test weeks (14 scheduled deload/taper/transition weeks across 52w)
  const deloadSpecs: Array<{
    weekNumber: number;
    macrocycleId: string;
    kind: AnnualDeloadWeek['kind'];
    volumeCutPct: number;
    rationale: string;
  }> = [
    { weekNumber: 4, macrocycleId: 'macro_1_invierno', kind: 'deload_3_1', volumeCutPct: 40, rationale: 'Descarga 3:1 tras bloque de base aeróbica (book_01 pp. 596, 613).' },
    { weekNumber: 8, macrocycleId: 'macro_1_invierno', kind: 'deload_3_1', volumeCutPct: 40, rationale: 'Descarga 3:1 entre sub-bloques de fuerza máxima (absorción tendinosa).' },
    { weekNumber: 12, macrocycleId: 'macro_1_invierno', kind: 'deload_3_1', volumeCutPct: 45, rationale: 'Descarga previa a semana de re-test de cierre de M1.' },
    { weekNumber: 13, macrocycleId: 'macro_1_invierno', kind: 'transition_retest', volumeCutPct: 50, rationale: 'Cierre M1: batería de 5 ejes en estado fresco para calibrar M2 (lopez_rivera_2022).' },
    { weekNumber: 17, macrocycleId: 'macro_2_primavera', kind: 'deload_3_1', volumeCutPct: 40, rationale: 'Descarga 3:1 tras bloque de potencia antes de fase láctica.' },
    { weekNumber: 21, macrocycleId: 'macro_2_primavera', kind: 'deload_3_1', volumeCutPct: 45, rationale: 'Descarga obligatoria tras 3 semanas de PE (book_05 pp. 229, 386-387).' },
    { weekNumber: 24, macrocycleId: 'macro_2_primavera', kind: 'taper_peak', volumeCutPct: 50, rationale: 'Tapering pre-pico A (recorte volumen 41-60%, intensidad mantenida; book_04 pp. 237-239).' },
    { weekNumber: 26, macrocycleId: 'macro_2_primavera', kind: 'transition_retest', volumeCutPct: 55, rationale: 'Cierre M2: re-test 5 ejes tras Pico A antes de transición de verano.' },
    { weekNumber: 27, macrocycleId: 'macro_3_verano', kind: 'transition_retest', volumeCutPct: 60, rationale: 'Semana de transición regenerativa post-pico A (book_07 pp. 76-82).' },
    { weekNumber: 31, macrocycleId: 'macro_3_verano', kind: 'deload_3_1', volumeCutPct: 40, rationale: 'Descarga 3:1 en bloque de reconstrucción estival.' },
    { weekNumber: 35, macrocycleId: 'macro_3_verano', kind: 'deload_3_1', volumeCutPct: 40, rationale: 'Descarga 3:1 de asimilación de fuerza II.' },
    { weekNumber: 39, macrocycleId: 'macro_3_verano', kind: 'transition_retest', volumeCutPct: 50, rationale: 'Cierre M3: re-test 5 ejes para calibrar el pico de otoño (M4).' },
    { weekNumber: 43, macrocycleId: 'macro_4_otono', kind: 'deload_3_1', volumeCutPct: 45, rationale: 'Descarga obligatoria tras 3 semanas específicas antes de consolidar resistencia.' },
    { weekNumber: 48, macrocycleId: 'macro_4_otono', kind: 'taper_peak', volumeCutPct: 50, rationale: 'Tapering progresivo pre-Pico B de otoño (book_04 pp. 237-239).' },
    { weekNumber: 52, macrocycleId: 'macro_4_otono', kind: 'transition_retest', volumeCutPct: 60, rationale: 'Cierre de temporada: transición regenerativa y re-test anual de 5 ejes.' },
  ];

  const deloadWeeks: AnnualDeloadWeek[] = deloadSpecs.map((d) => ({
    weekNumber: d.weekNumber,
    startDate: weekStartIso(seasonStartYmd, d.weekNumber),
    endDate: weekEndIso(seasonStartYmd, d.weekNumber),
    macrocycleId: d.macrocycleId,
    kind: d.kind,
    volumeCutPct: d.volumeCutPct,
    rationale: d.rationale,
    citations:
      d.kind === 'taper_peak'
        ? [CITE_CONSUEGRA_ANNUAL]
        : d.kind === 'transition_retest'
          ? [CITE_HOUSE_ANNUAL, CITE_RETEST_RELIABILITY]
          : [CITE_BIBLIA_SEASON, CITE_HORST_MACRO],
  }));

  return AnnualPlanSchema.parse({
    schemaVersion: 2,
    id: `annual_${seasonStartYmd.slice(0, 4)}`,
    profileId: 'personal',
    seasonName: `Temporada Anual ${seasonStartYmd.slice(0, 4)} (52 semanas · 4 Macrociclos ATR/DUP)`,
    startDate: seasonStartYmd,
    endDate: seasonEndYmd,
    totalWeeks: 52,
    updatedAt: new Date().toISOString(),
    rationale:
      'Capa anual de 12 meses que encadena 4 macrociclos de 13 semanas con límites fisiológicos y temporales fijos, ritmo de descarga 3:1, doble pico (primavera y otoño) y re-testeo de 5 ejes al cerrar cada macrociclo para calibrar el siguiente. Estructura de 4×13 semanas: criterio operativo basado en Consuegra (pp. 236-252), Mobråten & Christophersen (pp. 594-613) y House & Johnston (pp. 76-82, 294-324).',
    goals: [
      {
        id: 'goal_b_indoor_base',
        title: 'Consolidar base de fuerza y técnica en sala',
        priority: 'B',
        discipline: 'sport_lead',
        targetDate: weekEndIso(seasonStartYmd, 13),
        targetGrade: 'Personalizar en Dashboard',
        location: 'Rocódromo / Multipresa',
        notes: 'Validar progreso con batería de 5 ejes en semana 13.',
      },
      {
        id: 'goal_a_primavera',
        title: 'Objetivo Principal A · Pico de Primavera en Roca',
        priority: 'A',
        discipline: 'sport_lead',
        targetDate: weekEndIso(seasonStartYmd, 25),
        targetGrade: 'Personalizar grado objetivo',
        location: 'Escuela principal primavera',
        notes: 'Precedido por taper de volumen 41-60% en semanas 24-25.',
      },
      {
        id: 'goal_c_verano_viaje',
        title: 'Viaje / bloque veraniego de volumen y estilo variado',
        priority: 'C',
        discipline: 'sport_lead',
        targetDate: weekEndIso(seasonStartYmd, 34),
        targetGrade: 'Pirámide a vista',
        location: 'Roca altura / verano',
        notes: 'Priorizar disfrute, variedad de estilos y salud articular.',
      },
      {
        id: 'goal_a_otono',
        title: 'Objetivo Principal A · Pico de Otoño (Proyecto anual)',
        priority: 'A',
        discipline: 'sport_lead',
        targetDate: weekEndIso(seasonStartYmd, 50),
        targetGrade: 'Personalizar grado objetivo',
        location: 'Escuela principal otoño',
        notes: 'Cierre de temporada con taper en semana 48-49 y re-test final en semana 52.',
      },
    ],
    phases,
    deloadWeeks,
    macrocycles,
    citations: [
      CITE_CONSUEGRA_ANNUAL,
      CITE_BIBLIA_SEASON,
      CITE_HOUSE_ANNUAL,
      CITE_HORST_MACRO,
      CITE_RETEST_RELIABILITY,
      CITE_CRITICAL_FORCE,
    ],
  });
}

export interface RetestResultInput {
  testType: BenchmarkTestType;
  value: number;
  unit?: string;
  notes?: string;
}

export interface CloseMacrocycleResult {
  annualPlan: AnnualPlan;
  closingEvaluation: MacrocycleClosingEvaluation;
  nextMacrocycle: AnnualMacrocycle | null;
  newBenchmarks: BenchmarkEntry[];
}

/**
 * Verifies that two AnnualPlan versions preserve the exact boundaries & physiological
 * limits of all chained macrocycles (startDate, endDate, startWeek, endWeek, totalWeeks, limits).
 */
export function assertMacrocycleLimitsUnchanged(
  before: AnnualPlan,
  after: AnnualPlan
): void {
  if (before.macrocycles.length !== after.macrocycles.length) {
    throw new Error('Macrocycle count changed; chaining must preserve macrocycle boundaries.');
  }
  for (let i = 0; i < before.macrocycles.length; i++) {
    const a = before.macrocycles[i];
    const b = after.macrocycles[i];
    if (
      a.id !== b.id ||
      a.startDate !== b.startDate ||
      a.endDate !== b.endDate ||
      a.startWeek !== b.startWeek ||
      a.endWeek !== b.endWeek ||
      a.totalWeeks !== b.totalWeeks ||
      JSON.stringify(a.limits) !== JSON.stringify(b.limits)
    ) {
      throw new Error(
        `Macrocycle '${a.id}' limits/boundaries were altered; annual chaining must not modify macrocycle limits.`
      );
    }
  }
}

/**
 * Closes a macrocycle using fresh 5-axis re-test results, computes deltas vs prior
 * benchmarks, identifies updated limiters, and calibrates the NEXT macrocycle's focus
 * and limiters WITHOUT altering any macrocycle's dates, weeks, or physiological limits.
 */
export function closeMacrocycleAndCalibrateNext(
  annualPlan: AnnualPlan,
  macrocycleId: string,
  retestInputs: RetestResultInput[],
  existingBenchmarks: BenchmarkEntry[],
  profile?: ClimberProfile
): CloseMacrocycleResult {
  if (!Array.isArray(retestInputs) || retestInputs.length === 0) {
    throw new Error('Debes aportar al menos un resultado de re-test para cerrar el macrociclo.');
  }

  const nextAnnual: AnnualPlan = JSON.parse(JSON.stringify(annualPlan)) as AnnualPlan;
  const idx = nextAnnual.macrocycles.findIndex((m) => m.id === macrocycleId);
  if (idx === -1) {
    throw new Error(`Macrociclo '${macrocycleId}' no encontrado en el plan anual.`);
  }

  const currentMacro = nextAnnual.macrocycles[idx];
  const nextMacro = idx + 1 < nextAnnual.macrocycles.length ? nextAnnual.macrocycles[idx + 1] : null;
  const nowIso = new Date().toISOString();

  // Map latest prior benchmark value per testType
  const latestPriorByType = new Map<BenchmarkTestType, BenchmarkEntry>();
  const sortedPrior = existingBenchmarks
    .slice()
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  for (const bm of sortedPrior) {
    latestPriorByType.set(bm.testType, bm);
  }

  const batteryByType = new Map(currentMacro.retestBattery.map((item) => [item.testType, item]));

  const newBenchmarks: BenchmarkEntry[] = [];
  const deltas: RetestDelta[] = [];

  for (const input of retestInputs) {
    if (typeof input.value !== 'number' || !Number.isFinite(input.value)) continue;
    const axis = BENCHMARK_DEFAULT_AXIS[input.testType];
    const batteryItem = batteryByType.get(input.testType);
    const unit = input.unit?.trim() || batteryItem?.unit || 'unit';
    const label = batteryItem?.label || input.testType;

    const entry: BenchmarkEntry = {
      schemaVersion: 2,
      id: `bm_retest_${macrocycleId}_${input.testType}_${Date.now().toString(36)}`,
      profileId: profile?.id || annualPlan.profileId || 'personal',
      recordedAt: nowIso.slice(0, 10),
      testType: input.testType,
      axis,
      value: input.value,
      unit,
      notes: input.notes?.trim() || `Re-test cierre ${currentMacro.name}`,
    };
    newBenchmarks.push(entry);

    const prior = latestPriorByType.get(input.testType);
    const prevVal = prior ? prior.value : null;
    const delta = prevVal !== null ? Math.round((input.value - prevVal) * 100) / 100 : null;
    const pctChange =
      prevVal !== null && prevVal !== 0
        ? Math.round(((input.value - prevVal) / Math.abs(prevVal)) * 1000) / 10
        : null;

    let direction: RetestDelta['direction'] = 'baseline';
    if (delta !== null) {
      if (delta > 0.5 || (pctChange !== null && pctChange >= 2.0)) direction = 'improved';
      else if (delta < -0.5 || (pctChange !== null && pctChange <= -2.0)) direction = 'declined';
      else direction = 'flat';
    }

    deltas.push({
      axis,
      testType: input.testType,
      label,
      unit,
      previousValue: prevVal,
      newValue: input.value,
      delta,
      pctChange,
      direction,
    });
  }

  if (newBenchmarks.length === 0) {
    throw new Error('No se encontraron valores numéricos válidos en los resultados de re-test.');
  }

  // Derive updated top limiters strictly from benchmark thresholds & deltas
  const identifiedLimiters: string[] = [];
  const reasonsByLimiter: Record<string, string[]> = {};
  const flagLimiter = (limiter: string, reason: string) => {
    if (!identifiedLimiters.includes(limiter)) identifiedLimiters.push(limiter);
    (reasonsByLimiter[limiter] ??= []).push(reason);
  };

  for (const d of deltas) {
    if (d.testType === 'max_hang_20mm_7s_pct_bw') {
      if (d.direction === 'declined' || d.direction === 'flat' || d.newValue < 125) {
        flagLimiter(
          'finger_strength',
          `Dedos 20mm (${d.newValue}%PC${d.delta !== null ? `, delta ${d.delta >= 0 ? '+' : ''}${d.delta}` : ''}) requiere prioridad MAW/MED (book_04 pp. 124-126; lopez_rivera_2022).`
        );
      }
    } else if (d.testType === 'weighted_pullup_pct_bw') {
      if (d.direction === 'declined' || d.newValue < 130) {
        flagLimiter(
          'pull_strength',
          `Tracción lastrada (${d.newValue}%PC${d.delta !== null ? `, delta ${d.delta >= 0 ? '+' : ''}${d.delta}` : ''}) por debajo de referencia avanzada ~133%PC (book_04 pp. 133-135; book_05 p. 383).`
        );
      }
    } else if (d.testType === 'hang_20mm_continuous_seconds') {
      if (d.direction === 'declined' || d.newValue < 60) {
        flagLimiter(
          'power_endurance',
          `Resistencia continua 20mm (${d.newValue}s < 60s referencia avanzada; book_05 pp. 351-352; giles_2021).`
        );
      }
    } else if (d.testType === 'hip_mobility_score_1_5' || d.testType === 'shoulder_mobility_score_1_5') {
      if (d.newValue <= 3 || d.direction === 'declined') {
        flagLimiter(
          'mobility_posture',
          `${d.label} (${d.newValue}/5) indica restricción articular a corregir en bloques de movilidad (book_04 pp. 214-224).`
        );
      }
    } else if (d.testType === 'horst_self_assessment_mental') {
      if (d.newValue <= 32 || d.direction === 'declined') {
        flagLimiter(
          'mental_tactics',
          `Autoevaluación mental (${d.newValue}/50) sugiere incluir práctica estructurada de caída y respiración (book_06 pp. 269-276).`
        );
      }
    }
  }

  if (identifiedLimiters.length === 0) {
    identifiedLimiters.push('power_endurance', 'finger_strength');
    reasonsByLimiter['power_endurance'] = [
      'Todos los tests evaluados muestran progresión/nivel sólido; priorizar transferencia específica manteniendo fuerza 80/20 (book_01 p. 613).',
    ];
  }

  const nextAdjustments: MacrocycleAdjustmentItem[] = [];

  if (nextMacro) {
    const prevLimitersStr = nextMacro.targetLimiters.join(', ') || 'ninguno';
    const nextLimitersList = identifiedLimiters.slice(0, 3);
    const nextLimitersStr = nextLimitersList.join(', ');

    if (prevLimitersStr !== nextLimitersStr) {
      nextMacro.targetLimiters = nextLimitersList;
      nextAdjustments.push({
        field: 'targetLimiters',
        before: prevLimitersStr,
        after: nextLimitersStr,
        reason: nextLimitersList
          .flatMap((lim) => reasonsByLimiter[lim] ?? [])
          .join(' '),
        citations: [
          'book_04_science_of_climbing pp. 124-126, 236-252',
          'lopez_rivera_2022',
          'giles_2021',
        ],
      });
    }

    const improvedAxes = deltas
      .filter((d) => d.direction === 'improved')
      .map((d) => `${d.label} (${d.delta !== null && d.delta >= 0 ? '+' : ''}${d.delta} ${d.unit})`);
    const focusAddition = `Calibrado tras re-test ${currentMacro.id}: priorizar [${nextLimitersStr}]${
      improvedAxes.length > 0 ? `; consolidar mejoras en ${improvedAxes.join(', ')}` : ''
    } manteniendo límites intactos (${nextMacro.totalWeeks} sem, ${nextMacro.startDate} -> ${nextMacro.endDate}).`;

    const prevFocus = nextMacro.focus;
    nextMacro.focus = focusAddition;
    nextMacro.calibrationNotes = `Calibrado el ${nowIso.slice(0, 10)} a partir de ${deltas.length} test(s) de cierre de ${currentMacro.id}.`;
    nextMacro.status = 'active';

    nextAdjustments.push({
      field: 'focus',
      before: prevFocus,
      after: nextMacro.focus,
      reason: `Reorientación del foco del siguiente macrociclo según resultados objetivos del re-test de cierre (sin alterar fechas, semanas ni límites fisiológicos).`,
      citations: [
        'book_01_climbing_bible_technical pp. 594-613',
        'book_04_science_of_climbing pp. 236-252',
        'lopez_rivera_2022',
      ],
    });
  }

  const closingEvaluation: MacrocycleClosingEvaluation = {
    closedAt: nowIso,
    recordedBenchmarks: newBenchmarks,
    deltas,
    identifiedLimiters: identifiedLimiters.slice(0, 3),
    summary: `Cerrado ${currentMacro.name} con ${deltas.length} test(s) registrados. Limitantes actualizados: ${identifiedLimiters
      .slice(0, 3)
      .join(', ')}.${
      nextMacro
        ? ` Siguiente macrociclo (${nextMacro.id}) activado y calibrado conservando todos sus límites (${nextMacro.startDate} -> ${nextMacro.endDate}, ${nextMacro.totalWeeks} sem).`
        : ' Último macrociclo de la temporada completado.'
    }`,
    nextMacrocycleId: nextMacro?.id ?? null,
    nextMacrocycleAdjustments: nextAdjustments,
    limitsPreserved: true,
  };

  currentMacro.status = 'completed';
  currentMacro.closingEvaluation = closingEvaluation;
  nextAnnual.updatedAt = nowIso;

  // Enforce immutability invariant on all macrocycle boundaries & physiological limits
  assertMacrocycleLimitsUnchanged(annualPlan, nextAnnual);

  const validated = AnnualPlanSchema.parse(nextAnnual);
  return {
    annualPlan: validated,
    closingEvaluation,
    nextMacrocycle: nextMacro ? validated.macrocycles[idx + 1] : null,
    newBenchmarks,
  };
}
