import reglasLesionesJson from '../data/generated/reglas_lesiones.json';
import type {
  ExerciseItem,
  InjuryId,
  InjuryRule,
  SavedExerciseLoadOverride,
  UserBenchmarksState,
  WorkoutLogEntry,
} from '../types.ts';
import {
  CRIMPD_ROUTINES,
  getRoutineEffort,
  getRoutineSubcategory,
  type CrimpdRoutineDef,
} from './crimpdLibrary.ts';
import {
  getRecommendedProgressionForRoutine,
  type RoutineRecommendation,
} from './assessmentEngine.ts';
import { computeExerciseLoad } from './loadCalculator.ts';
import { computeLogbookSummary } from './logbookEngine.ts';
import { estimateSessionDurationMinutes } from './planEngine.ts';
import { getMatchingActiveInjuries, normalizeText } from './exerciseGuidance.ts';

const INJURY_RULES_V2 = reglasLesionesJson as unknown as Record<InjuryId, InjuryRule>;

export type CoachQualityId =
  | 'fingers'
  | 'power_boulder'
  | 'power_endurance'
  | 'endurance'
  | 'gym_core'
  | 'mobility_tech';

export type CoachLocationId =
  | 'boulder_gym'
  | 'lead_wall'
  | 'hangboard_only'
  | 'gym_weights'
  | 'home_no_gear';

export type CoachTimeBucket = 20 | 45 | 60 | 90;

export type CoachFeelingId = 'fresh' | 'normal' | 'tired' | 'pain';

export interface CoachQueryState {
  quality: CoachQualityId;
  location: CoachLocationId;
  minutes: CoachTimeBucket;
  feeling: CoachFeelingId;
  freeText: string;
}

export interface CoachAdvisoryBanner {
  id: string;
  severity: 'warning' | 'info';
  title: string;
  detail: string;
  citation: string;
  suggestLowDay?: boolean;
}

export interface CoachCandidate {
  routine: CrimpdRoutineDef;
  score: number;
  estimatedMinutes: number;
  recommendation: RoutineRecommendation;
  primaryLoadPreview: string;
  whyToday: string;
  highTendonLoad: boolean;
  hasInjuryConflict: boolean;
}

export interface CoachDecisionResult {
  candidates: CoachCandidate[];
  advisories: CoachAdvisoryBanner[];
  hoursSinceLastHighTendon: number | null;
}

export const COACH_QUALITIES: Array<{
  id: CoachQualityId;
  label: string;
  shortHint: string;
  colorHex: string;
}> = [
  { id: 'fingers', label: 'Dedos', shortHint: 'Max Hangs · Pinza · Salud', colorHex: '#ff9500' },
  { id: 'power_boulder', label: 'Potencia / Bloque', shortHint: 'Board · Límite · RFD', colorHex: '#eb5757' },
  { id: 'power_endurance', label: 'Power Endurance', shortHint: '4×4 · Repeaters · AnCap', colorHex: '#212b46' },
  { id: 'endurance', label: 'Resistencia', shortHint: 'ARC · AeroCap · AeroPow', colorHex: '#1d85e1' },
  { id: 'gym_core', label: 'Gym / Core', shortHint: 'Tracción · Antag. · Core', colorHex: '#ea580c' },
  { id: 'mobility_tech', label: 'Movilidad / Técnica', shortHint: 'Pies · PNF · Mental', colorHex: '#7c3aed' },
];

export const COACH_LOCATIONS: Array<{
  id: CoachLocationId;
  label: string;
  shortHint: string;
}> = [
  { id: 'boulder_gym', label: 'Roco Bloque', shortHint: 'Muro + tabla' },
  { id: 'lead_wall', label: 'Muro Vías', shortHint: 'Cuerda + roco' },
  { id: 'hangboard_only', label: 'Multipresa', shortHint: 'Tabla + barra' },
  { id: 'gym_weights', label: 'Gym / Anillas', shortHint: 'Pesas / barra' },
  { id: 'home_no_gear', label: 'Casa', shortHint: 'Sin material' },
];

export const COACH_TIME_OPTIONS: CoachTimeBucket[] = [20, 45, 60, 90];

export const COACH_FEELINGS: Array<{
  id: CoachFeelingId;
  label: string;
  hint: string;
}> = [
  { id: 'fresh', label: 'Fresco', hint: '100% energía' },
  { id: 'normal', label: 'Normal', hint: 'Día estándar' },
  { id: 'tired', label: 'Cansado', hint: 'Sugiere −10%' },
  { id: 'pain', label: 'Molestia', hint: 'Aviso tendón' },
];

/**
 * Interpreta una frase corta en español/inglés para pre-marcar los 4 chips del Coach 100% offline.
 */
export function parseNaturalCoachInput(rawText: string): Partial<CoachQueryState> {
  const q = normalizeText(rawText);
  if (!q) return {};
  const parsed: Partial<CoachQueryState> = {};

  // 1. Tiempo disponible
  const minMatch = q.match(/(\d{2,3})\s*(min|m\b|minutos)/);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (mins <= 30) parsed.minutes = 20;
    else if (mins <= 52) parsed.minutes = 45;
    else if (mins <= 75) parsed.minutes = 60;
    else parsed.minutes = 90;
  } else if (/\b(rapido|rapida|expres|corto|corta|poco tiempo|20)\b/.test(q)) {
    parsed.minutes = 20;
  } else if (/\b(1 hora|una hora|hora)\b/.test(q)) {
    parsed.minutes = 60;
  } else if (/\b(largo|larga|2 horas|dos horas|90)\b/.test(q)) {
    parsed.minutes = 90;
  }

  // 2. Lugar / Material
  if (/\b(casa|suelo|sin material|sin equipo|salon|esterilla)\b/.test(q)) {
    parsed.location = 'home_no_gear';
  } else if (/\b(multipresa|hangboard|tabla|regleta|beastmaker)\b/.test(q)) {
    parsed.location = 'hangboard_only';
  } else if (/\b(gym|gimnasio|pesas|anillas|barra|mancuernas)\b/.test(q)) {
    parsed.location = 'gym_weights';
  } else if (/\b(via|vias|cuerda|deportiva|plafon largo)\b/.test(q)) {
    parsed.location = 'lead_wall';
  } else if (/\b(roco|rocodromo|bloque|boulder|board|moonboard|kilter)\b/.test(q)) {
    parsed.location = 'boulder_gym';
  }

  // 3. Cualidad explícita (limpiando primero menciones negativas o de fatiga como "sin dedos" / "dedos cargados")
  const qGoal = q.replace(
    /\b(sin dedos|dedos cargados|dedos cansados|dolor de dedos|me duelen los dedos|polea cargada)\b/g,
    ' '
  );
  if (/\b(power endurance|4x4|repeater|lactico|bomba|ancap|anpow|fuerza resistencia)\b/.test(qGoal)) {
    parsed.quality = 'power_endurance';
  } else if (/\b(core|abdomen|front lever|dominada|traccion|antagonista|empuje|gym|pesas|pierna)\b/.test(qGoal)) {
    parsed.quality = 'gym_core';
  } else if (/\b(movilidad|flexibilidad|estirar|pnf|tecnica|pies|mental|caidas|calentamiento|recuperacion)\b/.test(qGoal)) {
    parsed.quality = 'mobility_tech';
  } else if (/\b(resistencia|arc|aerobico|aerocap|aeropow|continuidad|aguante|volumen)\b/.test(qGoal)) {
    parsed.quality = 'endurance';
  } else if (/\b(potencia|campus|dinamico|explosiv|bloque limite|board|fuerza maxima)\b/.test(qGoal)) {
    parsed.quality = 'power_boulder';
  } else if (/\b(dedos|regleta|pinza|arqueo|polea|max hang|hang)\b/.test(qGoal)) {
    parsed.quality = 'fingers';
  }

  // 4. Sensación / Estado
  if (/\b(dolor|molestia|duele|tira|lesion|pinchazo|codo|hombro|polea cargada)\b/.test(q)) {
    parsed.feeling = 'pain';
  } else if (/\b(cansado|cansada|fatiga|espeso|reventado|cargado|cargados|suave)\b/.test(q)) {
    parsed.feeling = 'tired';
  } else if (/\b(fresco|fresca|a tope|fuerte|descansado|bien)\b/.test(q)) {
    parsed.feeling = 'fresh';
  }

  return parsed;
}

function getHoursSinceLastHighTendon(
  logs: WorkoutLogEntry[],
  exercisesById: Map<string, ExerciseItem>,
  nowMs: number
): number | null {
  const highLogs = logs
    .filter((l) => {
      if (l.highTendonLoad) return true;
      const ex = l.exerciseId ? exercisesById.get(l.exerciseId) : undefined;
      return Boolean(ex?.highTendonLoad);
    })
    .map((l) => Date.parse(l.loggedAt))
    .filter((t) => Number.isFinite(t) && t <= nowMs)
    .sort((a, b) => b - a);

  if (highLogs.length === 0) return null;
  return Math.round(((nowMs - highLogs[0]) / (60 * 60 * 1000)) * 10) / 10;
}

function routineMatchesQuality(rt: CrimpdRoutineDef, quality: CoachQualityId): number {
  const sub = getRoutineSubcategory(rt);
  if (quality === 'fingers') {
    if (rt.categoryId === 'finger_health' || sub === 'finger_strength') return 100;
    if (rt.title.toLowerCase().includes('hang') || rt.title.toLowerCase().includes('dedos')) return 75;
    return 0;
  }
  if (quality === 'power_boulder') {
    if (rt.categoryId === 'strength_power' && sub !== 'finger_strength') return 100;
    if (sub === 'bouldering' || sub === 'power') return 95;
    if (rt.categoryId === 'strength_power') return 70;
    return 0;
  }
  if (quality === 'power_endurance') {
    if (rt.categoryId === 'power_endurance' || sub === 'anaerobic_capacity') return 100;
    if (sub === 'aerobic_power') return 65;
    return 0;
  }
  if (quality === 'endurance') {
    if (rt.categoryId === 'endurance' || sub === 'aerobic_capacity' || sub === 'aerobic_power') return 100;
    if (sub === 'regeneration') return 70;
    return 0;
  }
  if (quality === 'gym_core') {
    if (rt.categoryId === 'conditioning' || sub === 'core' || sub === 'upper_body' || sub === 'antagonist_lower') return 100;
    return 0;
  }
  if (quality === 'mobility_tech') {
    if (rt.categoryId === 'mobility_skill' || sub === 'flexibility' || sub === 'technique') return 100;
    if (sub === 'regeneration') return 75;
    return 0;
  }
  return 0;
}

function scoreLocationCompatibility(
  resolved: ExerciseItem[],
  location: CoachLocationId
): { score: number; compatible: boolean } {
  const envs = new Set(resolved.map((e) => e.environment));
  const reqs = new Set(resolved.flatMap((e) => e.requiredEquipment));

  if (location === 'home_no_gear') {
    const needsWallOrCampus =
      reqs.has('boulder_gym') ||
      reqs.has('lead_wall') ||
      reqs.has('system_board') ||
      reqs.has('spray_wall') ||
      reqs.has('campus_board') ||
      envs.has('wall');
    const needsHang = reqs.has('hangboard');
    if (!needsWallOrCampus && !needsHang && !reqs.has('weights_rings')) {
      return { score: 45, compatible: true };
    }
    if (!needsWallOrCampus && !needsHang) return { score: 20, compatible: true };
    return { score: -40, compatible: false };
  }

  if (location === 'hangboard_only') {
    const needsWall =
      reqs.has('boulder_gym') || reqs.has('lead_wall') || reqs.has('system_board') || reqs.has('spray_wall');
    if (!needsWall && (reqs.has('hangboard') || envs.has('hangboard_campus'))) {
      return { score: 45, compatible: true };
    }
    if (!needsWall) return { score: 25, compatible: true };
    return { score: -35, compatible: false };
  }

  if (location === 'gym_weights') {
    const needsWall =
      reqs.has('boulder_gym') || reqs.has('lead_wall') || reqs.has('system_board') || reqs.has('spray_wall');
    if (!needsWall && (reqs.has('weights_rings') || envs.has('gym_weights_rings') || envs.has('home_mat'))) {
      return { score: 45, compatible: true };
    }
    if (!needsWall) return { score: 20, compatible: true };
    return { score: -30, compatible: false };
  }

  if (location === 'lead_wall') {
    if (reqs.has('lead_wall')) return { score: 45, compatible: true };
    if (envs.has('wall') || reqs.has('hangboard') || reqs.has('boulder_gym')) return { score: 30, compatible: true };
    return { score: 15, compatible: true };
  }

  // boulder_gym (tiene muro + board + tabla)
  if (reqs.has('lead_wall') && !reqs.has('boulder_gym')) return { score: 5, compatible: true };
  return { score: 35, compatible: true };
}

export function rankCoachRoutines(
  query: CoachQueryState,
  user: UserBenchmarksState,
  logs: WorkoutLogEntry[],
  exercisesById: Map<string, ExerciseItem>,
  customRoutines: CrimpdRoutineDef[] = [],
  loadOverrides: Record<string, SavedExerciseLoadOverride> = {},
  nowMs: number = Date.now()
): CoachDecisionResult {
  const allRoutines = [...customRoutines, ...CRIMPD_ROUTINES];
  const hoursSinceHighTendon = getHoursSinceLastHighTendon(logs, exercisesById, nowMs);
  const logSummary = computeLogbookSummary(logs, exercisesById, nowMs);
  const lastLoggedTitle = logs[0]?.sessionTitle?.toLowerCase() || '';
  const freeNorm = normalizeText(query.freeText);

  const scored: CoachCandidate[] = [];

  for (const rt of allRoutines) {
    // Excluir assessments puros salvo que el usuario escriba explícitamente "test"
    if (getRoutineSubcategory(rt) === 'assessment_test' && !freeNorm.includes('test')) {
      continue;
    }

    const qualityScore = routineMatchesQuality(rt, query.quality);
    if (qualityScore <= 0) continue;

    const rec = getRecommendedProgressionForRoutine(rt, user, exercisesById);
    const activeProg =
      rt.progressions?.find((p) => p.code === rec.recommendedCode) || rt.progressions?.[0];
    const activeSteps = activeProg?.stepsOverride || rt.steps;
    const resolved = activeSteps
      .map((s) => ({ step: s, ex: exercisesById.get(s.exerciseId) }))
      .filter((x): x is { step: (typeof activeSteps)[number]; ex: ExerciseItem } => Boolean(x.ex));

    if (resolved.length === 0) continue;

    const estMins = Math.max(
      10,
      estimateSessionDurationMinutes(resolved.map((x) => x.ex)) + (activeProg?.durationDeltaMin || 0)
    );
    const locCheck = scoreLocationCompatibility(
      resolved.map((x) => x.ex),
      query.location
    );

    // Proximidad al tiempo elegido
    const diffMin = Math.abs(estMins - query.minutes);
    const timeScore = Math.max(-25, 35 - diffMin * 0.7) + (query.minutes <= 45 && rt.isQuick ? 12 : 0);

    // Ajuste suave por sensación (sin cambiar la cualidad elegida)
    const eff = activeProg?.effort || getRoutineEffort(rt);
    let feelingScore = 0;
    if (query.feeling === 'fresh' && (eff === 'hard' || eff === 'very_hard' || eff === 'max_effort')) {
      feelingScore = 10;
    } else if (query.feeling === 'tired' && (eff === 'easy' || eff === 'moderate')) {
      feelingScore = 14;
    } else if (query.feeling === 'pain') {
      const highT = resolved.some((x) => x.ex.highTendonLoad);
      feelingScore = highT ? -10 : 12;
    }

    // Penalizar repetir exactamente la última sesión registrada
    const repeatPenalty = lastLoggedTitle && rt.title.toLowerCase() === lastLoggedTitle ? -18 : 0;

    // Bonus ligero si coincide alguna palabra del texto libre
    let textBonus = 0;
    if (freeNorm) {
      const hay = normalizeText(`${rt.title} ${rt.subtitle}`);
      const tokens = freeNorm.split(/\s+/).filter((t) => t.length >= 4);
      for (const tok of tokens) {
        if (hay.includes(tok)) textBonus += 12;
      }
    }

    // Penalizar leve si tiene contraindicación con lesión registrada (cubre las 8 claves v2)
    const hasInjuryConflict =
      user.activeInjuries.length > 0 &&
      resolved.some((x) => getMatchingActiveInjuries(x.ex, user.activeInjuries).length > 0);
    const injuryScore = hasInjuryConflict ? -15 : 6;

    const totalScore =
      qualityScore + locCheck.score + timeScore + feelingScore + repeatPenalty + textBonus + injuryScore;

    const mainStep = resolved.find((x) => x.step.roleLabel === 'Principal') || resolved[0];
    const mainLoad = computeExerciseLoad(
      mainStep.ex,
      user,
      activeProg?.targetPctOverride,
      loadOverrides[mainStep.ex.id],
      query.feeling === 'tired' ? 0.9 : 1
    );

    const locLabel = COACH_LOCATIONS.find((l) => l.id === query.location)?.label || '';
    const whyParts: string[] = [
      `Encaja en ${estMins} min (${locLabel})`,
      `Nivel ${rec.recommendedCode} calibrado`,
    ];
    if (query.feeling === 'tired') {
      whyParts.push('cargas listas para Día Bajo −10%');
    }

    scored.push({
      routine: rt,
      score: totalScore,
      estimatedMinutes: estMins,
      recommendation: rec,
      primaryLoadPreview: mainLoad.headline,
      whyToday: whyParts.join(' · '),
      highTendonLoad: resolved.some((x) => x.ex.highTendonLoad),
      hasInjuryConflict,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Construir avisos NO bloqueantes (el usuario manda siempre)
  const advisories: CoachAdvisoryBanner[] = [];
  const top = scored[0];

  if (
    top?.highTendonLoad &&
    hoursSinceHighTendon !== null &&
    hoursSinceHighTendon < 48
  ) {
    advisories.push({
      id: 'tendon_48h',
      severity: 'warning',
      title: `Regla 48 h tendinosa (${Math.round(hoursSinceHighTendon)} h desde última carga alta)`,
      detail:
        'Tu última sesión de alta carga tendinosa fue hace menos de 48 h. Puedes hacerla si te notas perfecto, o bajar carga −10% / pasar a Movilidad o Gym sin dedos.',
      citation: 'Consuegra p. 136 · CB1 p. 591',
      suggestLowDay: true,
    });
  }

  if (logSummary.advisory.status === 'deload') {
    advisories.push({
      id: 'logbook_deload',
      severity: 'warning',
      title: logSummary.advisory.title,
      detail: logSummary.advisory.detail,
      citation: 'House & Johnston pp. 95–96 · CB1 p. 534',
      suggestLowDay: true,
    });
  }

  if (query.feeling === 'tired') {
    advisories.push({
      id: 'tired_low_day',
      severity: 'info',
      title: 'Sensación Cansado: activa "Día bajo (−10%)" al entrar',
      detail:
        'Si en el calentamiento fallas bloques fáciles al 80%, recorta un 10% la carga o cambia a rodaje controlado al 50–70%.',
      citation: 'Beastmaking (Shauna Coxsey) p. 216',
      suggestLowDay: true,
    });
  }

  if (query.feeling === 'pain' || top?.hasInjuryConflict) {
    const activeRules = user.activeInjuries
      .map((id) => INJURY_RULES_V2[id])
      .filter((r): r is InjuryRule => Boolean(r));
    const strictestPain =
      activeRules.length > 0
        ? Math.min(
            ...activeRules.map((r) =>
              typeof r.maxAcceptablePainScale0to10 === 'number'
                ? r.maxAcceptablePainScale0to10
                : 2
            )
          )
        : 2;
    const primaryRule =
      activeRules.find((r) => r.maxAcceptablePainScale0to10 === strictestPain) || activeRules[0];

    advisories.push({
      id: 'pain_guard',
      severity: 'warning',
      title:
        strictestPain === 0
          ? 'Tolerancia 0/10 (protección epifisaria / lesión activa)'
          : `Molestia o lesión registrada: dolor ≤${strictestPain}/10 y regla 24 h`,
      detail:
        primaryRule?.rule24hCheck ||
        'Solo continúa si el dolor es ≤2/10 y vuelve a 0 en menos de 24 h. Si aparece pinchazo agudo en polea o codo, para de inmediato.',
      citation: 'CB1 p. 534 · Hörst p. 601',
    });
  }

  if (top?.recommendation.safetyCaution) {
    advisories.push({
      id: 'prereq_caution',
      severity: 'warning',
      title: 'Prerrequisito fisiológico',
      detail: top.recommendation.safetyCaution,
      citation: 'Consuegra p. 126 · Feehally p. 242',
    });
  }

  return {
    candidates: scored.slice(0, 12),
    advisories,
    hoursSinceLastHighTendon: hoursSinceHighTendon,
  };
}
