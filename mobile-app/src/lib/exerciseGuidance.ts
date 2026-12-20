import type {
  ClimberTier,
  EquipmentId,
  ExerciseItem,
  InjuryId,
  InjuryRule,
  TaxonomyData,
  UserBenchmarksState,
} from '../types.ts';
import { EQUIPMENT_LABELS, TIER_LABELS } from './displayHelpers.ts';
import { FONT_GRADES, FRENCH_GRADES } from './loadCalculator.ts';

export type BodyZoneId =
  | 'fingers_forearms'
  | 'biceps'
  | 'triceps'
  | 'shoulders'
  | 'chest'
  | 'upper_back_lats'
  | 'core_abs'
  | 'lower_back'
  | 'glutes_hips'
  | 'quads'
  | 'adductors'
  | 'hamstrings'
  | 'calves_feet';

export const BODY_ZONE_LABELS: Record<BodyZoneId, string> = {
  fingers_forearms: 'Dedos y antebrazo',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  shoulders: 'Hombros y manguito',
  chest: 'Pectoral',
  upper_back_lats: 'Dorsal, trapecio y espalda alta',
  core_abs: 'Abdomen y oblicuos',
  lower_back: 'Zona lumbar',
  glutes_hips: 'Glúteos y cadera',
  quads: 'Cuádriceps',
  adductors: 'Aductores',
  hamstrings: 'Isquiotibiales',
  calves_feet: 'Gemelos, sóleo y pies',
};

export const ALL_BODY_ZONES: BodyZoneId[] = [
  'fingers_forearms',
  'upper_back_lats',
  'biceps',
  'shoulders',
  'chest',
  'triceps',
  'core_abs',
  'lower_back',
  'glutes_hips',
  'quads',
  'adductors',
  'hamstrings',
  'calves_feet',
];

export function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const SEARCH_SYNONYMS: Record<string, string[]> = {
  espalda: ['dorsal', 'romboides', 'trapecio', 'erectores', 'toracica', 'redondo mayor', 'remo', 'dominada'],
  antebrazo: ['fdp', 'fds', 'flexor', 'extensor', 'braquiorradial', 'pronador', 'supinador', 'carpo', 'muneca'],
  dedo: ['fdp', 'fds', 'polea', 'lumbrical', 'regleta', 'semiarqueo', 'pinza', 'bidedo'],
  dedos: ['fdp', 'fds', 'polea', 'lumbrical', 'regleta', 'semiarqueo', 'pinza', 'bidedo'],
  hombro: ['deltoides', 'manguito', 'infraespinoso', 'redondo menor', 'serrato'],
  hombros: ['deltoides', 'manguito', 'infraespinoso', 'redondo menor', 'serrato'],
  pecho: ['pectoral'],
  abdomen: ['recto abdominal', 'oblicuo', 'transverso', 'core'],
  core: ['recto abdominal', 'oblicuo', 'transverso', 'cuadrado lumbar', 'hollow', 'plancha'],
  pierna: ['cuadriceps', 'isquiotibial', 'gluteo', 'gemelo', 'soleo', 'aductor', 'gastrocnemio'],
  piernas: ['cuadriceps', 'isquiotibial', 'gluteo', 'gemelo', 'soleo', 'aductor', 'gastrocnemio'],
  isquios: ['isquiotibial', 'biceps femoral', 'semitendinoso'],
  gemelo: ['gastrocnemio', 'soleo', 'pantorrilla'],
  gemelos: ['gastrocnemio', 'soleo', 'pantorrilla'],
  cadera: ['gluteo', 'aductor', 'psoas', 'iliopsoas', 'piriforme', 'rotadores', 'coxofemoral'],
  agarre: ['regleta', 'pinza', 'crimp', 'drag', 'multipresa', 'bidedo'],
  resistencia: ['aerocap', 'aeropow', 'ancap', 'arc', '4x4', 'lactico', 'continuidad', 'umbral'],
  fuerza: ['max hang', 'dominada', '1rm', 'peso muerto', 'sentadilla', 'lastrad'],
  potencia: ['campus', 'rfd', 'dyno', 'explosiv', 'contacto', 'limit boulder'],
  movilidad: ['pnf', 'estiramiento', 'rango', 'cadera', 'toracica', 'rana'],
  lesion: ['rehab', 'prehab', 'polea', 'codo', 'tendin', 'h-taping', 'excentrico'],
};

export function matchesExerciseSearch(
  ex: ExerciseItem,
  rawQuery: string,
  taxonomy: TaxonomyData
): boolean {
  const q = normalizeText(rawQuery);
  if (!q) return true;

  const cat = taxonomy.categories.find((c) => c.id === ex.category);
  const phaseTexts = ex.macrocyclePhases
    .map((pid) => taxonomy.macrocyclePhases.find((p) => p.id === pid))
    .filter(Boolean)
    .map((p) => `${p!.label} ${p!.shortLabel} ${p!.physiologicalGoal}`)
    .join(' ');

  const haystack = normalizeText(
    [
      ex.name,
      ex.shortSummary,
      ex.subcategory,
      cat ? `${cat.label} ${cat.shortLabel} ${cat.description}` : '',
      phaseTexts,
      ...ex.primaryMuscles,
      ...ex.secondaryMuscles,
      ...ex.equipmentText,
      ...ex.gripTypes,
      ...ex.sourceOriginTags,
    ].join(' ')
  );

  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((token) => {
    if (haystack.includes(token)) return true;
    const aliases = SEARCH_SYNONYMS[token];
    if (aliases) {
      return aliases.some((al) => haystack.includes(al));
    }
    return false;
  });
}

function mapMuscleTextToZones(muscleText: string): BodyZoneId[] {
  const t = normalizeText(muscleText);
  const zones = new Set<BodyZoneId>();

  // Excluir expresamente etiquetas no localizadas en un músculo esquelético concreto
  if (
    t.includes('sistema nervioso') ||
    t.includes('foco visual') ||
    t.includes('sistema cardiovascular') ||
    t.includes('cadena muscular global') ||
    t.includes('cadena cinetica') ||
    t.includes('ahorro directo') ||
    t.includes('relajacion consciente') ||
    t.includes('diafragma') ||
    t.includes('intercostal') ||
    t.includes('control autonomico')
  ) {
    return [];
  }

  if (
    /fdp|fds|flexor.*dedo|extensor.*dedo|carpo|antebrazo|pulgar|tenar|lumbrical|interoseo|polea|pronador|supinador|muneca|tfcc|agarre/.test(
      t
    ) &&
    !t.includes('del pie') &&
    !t.includes('dedo gordo') &&
    !t.includes('hallux')
  ) {
    zones.add('fingers_forearms');
  }
  if (/biceps braquial|braquial anterior|braquiorradial|flexores del codo|biceps\b/.test(t) && !t.includes('biceps femoral')) {
    zones.add('biceps');
  }
  if (/triceps/.test(t)) {
    zones.add('triceps');
  }
  if (/deltoides|manguito|infraespinoso|subescapular|redondo menor|serrato|escapul|hombro/.test(t)) {
    zones.add('shoulders');
  }
  if (/pectoral/.test(t)) {
    zones.add('chest');
  }
  if (
    /dorsal|redondo mayor|trapecio|romboides|paravertebral.*toracic|erector.*toracic|rotadores toracic|musculatura toracic/.test(
      t
    ) &&
    !t.includes('interoseo dorsal') &&
    !t.includes('dorsales del pie')
  ) {
    zones.add('upper_back_lats');
  }
  if (/recto abdominal|transverso|oblicuo|core|abdominal/.test(t)) {
    zones.add('core_abs');
  }
  if (/erector|multifido|cuadrado lumbar|lumbar/.test(t) && !t.includes('toracic')) {
    zones.add('lower_back');
  }
  if (/gluteo|piriforme|cadera|iliopsoas|psoas|coxofemoral/.test(t)) {
    zones.add('glutes_hips');
  }
  if (/aductor/.test(t) && !t.includes('pulgar') && !t.includes('tenar')) {
    zones.add('adductors');
  }
  if (/cuadriceps|vasto|recto femoral/.test(t)) {
    zones.add('quads');
  }
  if (/isquiotibial|biceps femoral|semitendinoso|semimembranoso|cadena posterior/.test(t)) {
    zones.add('hamstrings');
  }
  if (/gastrocnemio|gemelo|soleo|\btibial|peroneo|plantar|dedo gordo|hallux|del pie|tobillo/.test(t)) {
    zones.add('calves_feet');
  }

  return Array.from(zones);
}

export function exerciseTargetsBodyZones(
  ex: ExerciseItem,
  selectedZones: BodyZoneId[],
  primaryOnly: boolean = true
): boolean {
  if (selectedZones.length === 0) return true;
  const analysis = analyzeExerciseMuscles(ex);
  const pool = primaryOnly
    ? new Set<BodyZoneId>(analysis.primaryZones)
    : new Set<BodyZoneId>([...analysis.primaryZones, ...analysis.secondaryZones]);
  return selectedZones.every((z) => pool.has(z));
}

export interface MuscleAnalysis {
  primaryZones: BodyZoneId[];
  secondaryZones: BodyZoneId[];
  hasLocalizedBodyMap: boolean;
  primaryRoleSummary: string;
  secondaryRoleSummary: string;
  isGlobalOrSystemic: boolean;
}

export function analyzeExerciseMuscles(ex: ExerciseItem): MuscleAnalysis {
  const primSet = new Set<BodyZoneId>();
  const secSet = new Set<BodyZoneId>();

  for (const m of ex.primaryMuscles) {
    for (const z of mapMuscleTextToZones(m)) primSet.add(z);
  }
  for (const m of ex.secondaryMuscles) {
    for (const z of mapMuscleTextToZones(m)) {
      if (!primSet.has(z)) secSet.add(z);
    }
  }

  const primaryZones = Array.from(primSet);
  const secondaryZones = Array.from(secSet);
  const hasLocalizedBodyMap = primaryZones.length > 0 || secondaryZones.length > 0;
  const isGlobalOrSystemic =
    !hasLocalizedBodyMap ||
    ex.primaryMuscles.some((m) =>
      /sistema nervioso|sistema cardiovascular|cadena muscular global|cadena cinetica/i.test(m)
    );

  const primaryLabels = primaryZones.map((z) => BODY_ZONE_LABELS[z]).slice(0, 3);
  const secondaryLabels = secondaryZones.map((z) => BODY_ZONE_LABELS[z]).slice(0, 3);

  let primaryRoleSummary: string;
  if (!hasLocalizedBodyMap) {
    primaryRoleSummary =
      'Este ejercicio se centra en coordinación global, técnica o control respiratorio/mental más que en aislar un músculo concreto.';
  } else {
    const roleByCategory: Record<ExerciseItem['category'], string> = {
      finger_strength: 'Soportan y generan la fuerza de agarre sobre la regleta o pinza.',
      gym_pull_push: 'Ejecutan el empuje o tracción principal del tren superior.',
      gym_legs_posterior: 'Producen el empuje de piernas, extensión de cadera o rigidez de tobillo.',
      core_tension: 'Mantienen el tronco firme para transferir tensión entre manos y pies.',
      power_rfd: 'Generan el impulso explosivo y absorben la recepción en la presa.',
      endurance: 'Sostienen esfuerzos repetidos y mejoran la resistencia local o aeróbica.',
      footwork: 'Aplican presión precisa en el pie de gato y descargan peso de los brazos.',
      movement_tactics: 'Dirigen el centro de masas y la postura corporal en la pared.',
      mobility_prehab: 'Reciben el estiramiento activo, la movilización o la carga controlada de prevención.',
    };
    primaryRoleSummary = `Motores principales (${primaryLabels.join(', ')}): ${roleByCategory[ex.category]}`;
  }

  const secondaryRoleSummary =
    secondaryLabels.length > 0
      ? `Apoyo y estabilización (${secondaryLabels.join(', ')}): fijan articulaciones y evitan compensaciones durante el movimiento.`
      : 'Los músculos secundarios listados acompañan la postura y el control articular del ejercicio.';

  return {
    primaryZones,
    secondaryZones,
    hasLocalizedBodyMap,
    primaryRoleSummary,
    secondaryRoleSummary,
    isGlobalOrSystemic,
  };
}

export interface GlossaryEntry {
  term: string;
  meaning: string;
}

const TECHNICAL_GLOSSARY: Array<{ pattern: RegExp; term: string; meaning: string }> = [
  { pattern: /\bFDP\b/i, term: 'FDP', meaning: 'Flexor profundo de los dedos: cierra la punta del dedo (yema) contra la regleta.' },
  { pattern: /\bFDS\b/i, term: 'FDS', meaning: 'Flexor superficial de los dedos: flexiona la articulación media del dedo.' },
  { pattern: /\bPIP\b/i, term: 'PIP', meaning: 'Articulación interfalángica proximal (nudillo medio del dedo; ~90° en semiarqueo).' },
  { pattern: /\bVL20\b/i, term: 'VL20', meaning: 'Corte por pérdida de velocidad (~20% más lento): parar la serie antes de fatigarte en exceso.' },
  { pattern: /\bRFD\b/i, term: 'RFD', meaning: 'Tasa de desarrollo de fuerza: qué tan rápido aplicas fuerza al tocar una presa (<200 ms).' },
  { pattern: /\bRPE\b/i, term: 'RPE', meaning: 'Esfuerzo percibido del 1 al 10 (8/10 = exigente pero limpio; 10/10 = límite máximo).' },
  { pattern: /\bRIR\b/i, term: 'RIR', meaning: 'Repeticiones en reserva: cuántas repeticiones más podrías hacer antes de fallar.' },
  { pattern: /\b1RM\b/i, term: '1RM', meaning: 'Repetición máxima: peso total máximo (tu cuerpo + lastre) que mueves una sola vez.' },
  { pattern: /\bPC\b/, term: 'PC', meaning: 'Peso corporal: porcentaje calculado directamente sobre los kilos de tu cuerpo.' },
  { pattern: /\bPNF\b|\bCRAC\b/i, term: 'PNF / CRAC', meaning: 'Método de movilidad que alterna contracción isométrica, relajación y ganancia de rango activo.' },
  { pattern: /\bEMOM\b/i, term: 'EMOM', meaning: 'Every Minute On the Minute: inicias un bloque de trabajo al comienzo de cada minuto.' },
  { pattern: /\bARC\b/, term: 'ARC', meaning: 'Escalada continua de muy baja intensidad para mejorar la circulación local del antebrazo.' },
  { pattern: /\bAeroCap\b/i, term: 'AeroCap', meaning: 'Capacidad aeróbica local: base de resistencia con bombeo suave y recuperable.' },
  { pattern: /\bAeroPow\b/i, term: 'AeroPow', meaning: 'Potencia aeróbica: esfuerzos medios-altos sosteniendo congestión controlada.' },
  { pattern: /\bAnCap\b|\bAnPow\b/i, term: 'AnCap / AnPow', meaning: 'Trabajo anaeróbico intenso para resolver pasos duros seguidos bajo fatiga.' },
  { pattern: /\bG-Tox\b/i, term: 'G-Tox', meaning: 'Técnica de reposo que alterna 5s brazo abajo y 5s brazo arriba para drenar el antebrazo.' },
  { pattern: /\bBFR\b/i, term: 'BFR', meaning: 'Entrenamiento con restricción parcial controlada del flujo sanguíneo a muy baja carga.' },
  { pattern: /\bECRB\b|\bECRL\b/i, term: 'ECRB / ECRL', meaning: 'Extensores radiales del carpo: músculos del dorso del antebrazo que estabilizan la muñeca.' },
  { pattern: /\bTFCC\b/i, term: 'TFCC', meaning: 'Complejo fibrocartílago triangular: estructura estabilizadora del lado cubital de la muñeca.' },
];

export function extractGlossaryTerms(ex: ExerciseItem): GlossaryEntry[] {
  const corpus = [
    ex.name,
    ex.shortSummary,
    ex.reps || '',
    ex.sessionTimingRule,
    ex.loadAdjustment.targetRpe,
    ex.loadAdjustment.stopCriterion,
    ex.loadAdjustment.howToAdjust,
    ...ex.primaryMuscles,
    ...ex.secondaryMuscles,
    ...ex.howToPerform,
    ...ex.coachingCues,
  ].join(' ');

  const found: GlossaryEntry[] = [];
  for (const item of TECHNICAL_GLOSSARY) {
    if (item.pattern.test(corpus)) {
      found.push({ term: item.term, meaning: item.meaning });
    }
  }
  return found.slice(0, 6);
}

export interface LoadProgressionGuidance {
  increaseRule: string;
  decreaseRule: string;
  deloadRule: string;
  deloadBanner?: string;
}

export function getLoadProgressionGuidance(
  ex: ExerciseItem,
  currentStepLevel: number,
  isDeloadWeek?: boolean
): LoadProgressionGuidance {
  const model = ex.loadAdjustment.model;
  const nextStep = ex.progressionLadder.find((s) => s.level === currentStepLevel + 1);
  const currentStep = ex.progressionLadder.find((s) => s.level === currentStepLevel);

  let increaseRule: string;
  if (model === 'pct_total_hang' || model === 'pct_one_arm_hang') {
    increaseRule =
      'Sube +1 a +2 kg (o +2–3% del deslizador) solo tras completar todas las series con técnica estricta y 1–2s de margen en 2 sesiones seguidas.';
  } else if (model === 'pct_1rm_pull' || model === 'pct_one_arm_pull' || model === 'pct_total_dip') {
    increaseRule =
      'Sube +2 a +2.5 kg cuando completes todas las series manteniendo velocidad ágil y cumpliendo el RIR objetivo en 2 sesiones seguidas.';
  } else if (model === 'pct_bw_external') {
    increaseRule =
      'Sube +2–5% del peso externo cuando completes el rango alto de repeticiones con control limpio sin compensar la postura.';
  } else if (model === 'relative_route_grade' || model === 'relative_boulder_grade') {
    increaseRule =
      'Sube medio grado (o reduce 10–15s el descanso si es resistencia) cuando encadenes todas las series con holgura técnica.';
  } else if (model === 'pain_rom_threshold') {
    increaseRule =
      'Aumenta carga o rango muy poco a poco (+5–10%) solo si el dolor se mantuvo ≤2/10 durante la sesión y en 0/10 a las 24 horas.';
  } else {
    increaseRule = nextStep
      ? `Avanza a "Nivel ${nextStep.level}: ${nextStep.name}" cuando cumplas: ${currentStep?.unlockCriteria || 'ejecución limpia en todas las series'}.`
      : 'Aumenta ligeramente la dificultad técnica o el tiempo bajo tensión solo si completas todas las series con control total.';
  }

  const decreaseRule = `Reduce carga un 5–15% (quita 2–5 kg, añade asistencia o baja un grado) si aparece: ${ex.loadAdjustment.stopCriterion}`;

  const deloadRule = ex.highTendonLoad
    ? 'Haz semana de descarga (baja volumen 40–50% y trabaja submáximo) cada 3–4 semanas de progresión, si aparece rigidez matinal en dedos/codos >10 min, dolor tendinoso ≥3/10 que dura >24h o caída de rendimiento 2 sesiones seguidas. Respeta siempre ≥48h antes de repetir carga alta.'
    : 'Haz semana de descarga (reduce series un 40–50% manteniendo movimientos fluidos lejos del fallo) cada 3–4 semanas intensas o si acumulas fatiga persistente, peor sueño o empeoramiento técnico 2 sesiones seguidas.';

  const deloadBanner = isDeloadWeek
    ? 'Estás en semana de descarga en tu plan actual: reduce aproximadamente a la mitad las series y trabaja lejos del fallo.'
    : undefined;

  return { increaseRule, decreaseRule, deloadRule, deloadBanner };
}

export interface ExecutionGuide {
  startingPosition: string;
  executionSteps: string[];
  breathingNotes: string[];
  tempoAndTimingNotes: string[];
  missingDataNotes: string[];
}

export function buildExecutionGuide(ex: ExerciseItem): ExecutionGuide {
  const steps = ex.howToPerform || [];
  const startingPosition = steps[0] || '';
  const executionSteps = steps.length > 1 ? steps.slice(1) : steps;

  const allTextLines = [...steps, ...ex.coachingCues];
  const breathingNotes = allTextLines.filter((line) =>
    /\b(respir\w*|exhal\w*|inhal\w*|apnea\w*|nasal|pssshh)\b|toma\s+aire|soltar\s+(el\s+)?aire|vaciar\s+(todo\s+el\s+)?aire/i.test(
      line
    )
  );

  const tempoAndTimingNotes: string[] = [];
  if (ex.sets || ex.reps) {
    tempoAndTimingNotes.push(
      `Prescripción base: ${ex.sets ? `${ex.sets} series · ` : ''}${ex.reps || `${ex.durationMinutes} min`}`
    );
  }
  if (ex.timerPreset.phases && ex.timerPreset.phases.length > 0) {
    tempoAndTimingNotes.push(
      `Fases cronometradas: ${ex.timerPreset.phases.map((p) => `${p.label} (${p.seconds}s)`).join(' → ')}`
    );
  } else if (ex.timerPreset.workSeconds > 0) {
    const parts = [`Trabajo: ${ex.timerPreset.workSeconds}s`];
    if (ex.timerPreset.restBetweenRepsSeconds > 0) {
      parts.push(`Pausa entre reps: ${ex.timerPreset.restBetweenRepsSeconds}s`);
    }
    if (ex.timerPreset.restBetweenSetsSeconds > 0) {
      parts.push(`Descanso entre series: ${ex.timerPreset.restBetweenSetsSeconds}s`);
    }
    tempoAndTimingNotes.push(parts.join(' · '));
  }

  const hasExplicitTempo = allTextLines.some((line) =>
    /tempo|\d\s*segundos|\ds\b|lento|explosiv|cadencia|pausa\s*\d/i.test(line)
  );

  const missingDataNotes: string[] = [];
  if (breathingNotes.length === 0) {
    missingDataNotes.push(
      'Pauta específica de respiración no detallada en la fuente actual del catálogo (evita contener el aire en esfuerzos largos).'
    );
  }
  if (!hasExplicitTempo && ex.timerPreset.mode === 'interval' && ex.timerPreset.repsPerSet === 1) {
    missingDataNotes.push(
      'Tempo exacto por repetición (subida/bajada en segundos) no especificado en la fuente actual; mantén control técnico constante.'
    );
  }
  if (ex.loadAdjustment.model === 'rpe_velocity_loss') {
    missingDataNotes.push(
      'Sin fórmula numérica de kilos en la fuente actual: la carga se regula por esfuerzo percibido (RPE) y calidad de ejecución.'
    );
  }

  return {
    startingPosition,
    executionSteps,
    breathingNotes,
    tempoAndTimingNotes,
    missingDataNotes,
  };
}

export const ALL_INJURY_IDS: InjuryId[] = [
  'pulley_a2_a4',
  'elbow_tendinopathy',
  'shoulder_impingement',
  'finger_synovitis',
  'wrist_strain',
  'skin_overuse',
  'youth_epiphysis_growth_plate',
  'lower_back_knee_overuse',
];

const LOWER_BACK_KNEE_PATTERN =
  /drop[_ -]?knee|heel[_ -]?hook|taloneo|russian[_ -]?twist|crunch|sit[_ -]?up|hyperextension|nordic|deadlift|squat|lunge|stepup|box[_ -]?jump|sprint/;

/**
 * Comprueba si un ejercicio está contraindicado para una lesión concreta (v2: 8 claves).
 * Cubre etiquetas directas en ejercicios.json y reglas clínicas v2 para placa epifisaria
 * juvenil y sobrecarga lumbar/rodilla.
 */
export function isExerciseContraindicatedForInjury(ex: ExerciseItem, injuryId: InjuryId): boolean {
  if (ex.contraindicatedInjuries.includes(injuryId)) return true;

  if (injuryId === 'youth_epiphysis_growth_plate') {
    if (ex.category === 'mobility_prehab') return false;
    return (
      ex.highTendonLoad ||
      ex.category === 'finger_strength' ||
      ex.category === 'power_rfd' ||
      ex.requiredEquipment.includes('campus_board') ||
      ex.requiredEquipment.includes('hangboard')
    );
  }

  if (injuryId === 'lower_back_knee_overuse') {
    if (ex.category === 'mobility_prehab') return false;
    if (ex.category === 'gym_legs_posterior') return true;
    const text = normalizeText(`${ex.id} ${ex.name} ${ex.subcategory}`);
    return LOWER_BACK_KNEE_PATTERN.test(text);
  }

  return false;
}

export function getMatchingActiveInjuries(
  ex: ExerciseItem,
  activeInjuries: InjuryId[]
): InjuryId[] {
  if (activeInjuries.length === 0) return [];
  return activeInjuries.filter((inj) => isExerciseContraindicatedForInjury(ex, inj));
}

export interface ExercisePrecaution {
  kind: 'injury' | 'missing_equipment' | 'high_tier';
  severity: 'critical' | 'warning';
  title: string;
  reason: string;
  detail?: string;
  injuryId?: InjuryId;
  maxAcceptablePainScale0to10?: number;
  rule24hCheck?: string;
  deloadTrigger?: string;
  returnToClimbCriteria?: string[];
}

const TIER_ORDER: Record<ClimberTier, number> = {
  novice: 1,
  intermediate: 2,
  advanced: 3,
  elite: 4,
};

export function estimateUserTier(user: UserBenchmarksState): ClimberTier {
  const routeIdx = FRENCH_GRADES.indexOf(user.currentRouteGrade.trim().toLowerCase());
  const boulderIdx = FONT_GRADES.indexOf(user.currentBoulderGrade.trim().toUpperCase());
  const best = Math.max(routeIdx, boulderIdx);
  // 0..7 (~4..6b+) -> novice/inter, 8..12 (~6c..7b) -> intermediate, 13..16 (~7b+..7c+) -> advanced, 17+ (~8a+) -> elite
  if (best >= 17) return 'elite';
  if (best >= 13) return 'advanced';
  if (best >= 6) return 'intermediate';
  return 'novice';
}

export function evaluateExercisePrecautions(
  ex: ExerciseItem,
  user: UserBenchmarksState,
  injuryRules: Partial<Record<InjuryId, InjuryRule>> & Record<string, InjuryRule | undefined>
): ExercisePrecaution[] {
  const precautions: ExercisePrecaution[] = [];

  // 1. Lesiones activas registradas por el usuario (8 claves v2)
  const matchingInjuries = getMatchingActiveInjuries(ex, user.activeInjuries);
  for (const inj of matchingInjuries) {
    const rule = injuryRules[inj];
    precautions.push({
      kind: 'injury',
      severity: 'critical',
      injuryId: inj,
      title: `Contraindicado con tu lesión activa: ${rule?.label || inj}`,
      reason: `Tienes marcada esta lesión en "Tus Marcas y Lesiones" y este ejercicio somete esa zona a alta tensión.`,
      detail:
        rule?.safetyMessage?.active ||
        'Evítalo mientras la molestia esté activa y revisa una alternativa compatible abajo.',
      maxAcceptablePainScale0to10: rule?.maxAcceptablePainScale0to10,
      rule24hCheck: rule?.rule24hCheck,
      deloadTrigger: rule?.deloadTrigger,
      returnToClimbCriteria: rule?.returnToClimbCriteria,
    });
  }

  // 2. Equipo necesario que no figura en el equipo del usuario
  if (ex.requiredEquipment.length > 0 && user.equipment.length > 0) {
    const missing = ex.requiredEquipment.filter((eq) => !user.equipment.includes(eq));
    // Si un ejercicio acepta varios entornos (ej. boulder_gym y lead_wall), solo avisar si falta TODOS los requeridos
    const hasAnyRequired = ex.requiredEquipment.some((eq) => user.equipment.includes(eq));
    if (!hasAnyRequired && missing.length > 0) {
      const missingLabels = missing.map((m) => EQUIPMENT_LABELS[m as EquipmentId] || m);
      precautions.push({
        kind: 'missing_equipment',
        severity: 'warning',
        title: 'Te falta equipo configurado para este ejercicio',
        reason: `Requiere ${missingLabels.join(' o ')}, que actualmente no tienes marcado en "Tu Equipo Disponible".`,
        detail: 'Puedes revisar alternativas que encajen con tu equipo actual abajo o actualizar tu equipo en Marcas.',
      });
    }
  }

  // 3. Nivel mínimo superior al estimado por el grado del usuario
  const userTier = estimateUserTier(user);
  if (TIER_ORDER[ex.minTier] > TIER_ORDER[userTier]) {
    precautions.push({
      kind: 'high_tier',
      severity: 'warning',
      title: `Nivel recomendado: ${TIER_LABELS[ex.minTier]}`,
      reason: `Según tus grados actuales (Vía ${user.currentRouteGrade} / Bloque ${user.currentBoulderGrade}, nivel estimado ${TIER_LABELS[userTier]}), este ejercicio exige mayor base${ex.minYearsClimbing > 0 ? ` (≥${ex.minYearsClimbing} años escalando)` : ''}.`,
      detail: 'Empieza siempre por el Nivel 1 de la escalera de progresiones o revisa una alternativa más accesible abajo.',
    });
  }

  return precautions;
}
