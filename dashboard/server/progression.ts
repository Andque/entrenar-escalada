import type {
  CitationRef,
  MacrocyclePlan,
  PlannedSession,
  ProtocolDomain,
  ProtocolProgressionSuggestion,
  ProtocolV2,
  SessionLog,
} from './types.js';

const CITATION_FEEHALLY_131: CitationRef = {
  sourceId: 'book_02_beastmaking',
  chapter: 'Ch. 6: Hangboard Progression & Consolidation',
  pages: '131',
  rationale: 'Progresar la carga solo tras consolidar ≥2 sesiones limpias en la carga actual antes de subir.',
};

const CITATION_CONSUEGRA_31: CitationRef = {
  sourceId: 'book_04_science_of_climbing',
  chapter: 'Ch. 2: Progressive Overload & Adaptation',
  pages: '31',
  rationale: 'Sobrecarga progresiva dosificada (+1–2 kg en dedos / +2.5 kg en tracción) respetando adaptación tendinosa y techos fisiológicos.',
};

const CITATION_CHRISTOPHERSEN_534: CitationRef = {
  sourceId: 'book_01_climbing_bible_technical',
  chapter: 'Ch. 5: Pain Monitoring & 24h Rule',
  pages: '534',
  rationale: 'Dolor ≥3/10 o sin retorno al baseline en ≤24h exige descargar inmediatamente la carga mecánica y escalar a revisión clínica si recurre.',
};

const CITATION_HOUSE_267: CitationRef = {
  sourceId: 'book_07_new_alpinism',
  chapter: 'Ch. 3 & 8: Fatigue Grading (A–F) & Deload',
  pages: '95-96, 267',
  rationale: 'Fatiga acumulada (nota D/F) o RPE cercano al fallo sin margen requieren mantener o descargar antes de sobreentrenar.',
};

const CITATION_FEEHALLY_146: CitationRef = {
  sourceId: 'book_02_beastmaking',
  chapter: 'Ch. 6: Hangboard 10-Session Consolidation & Rotation',
  pages: '146, 359',
  rationale: 'Tras ~10 sesiones en un mismo protocolo de dedos conviene rotar estímulo (MAW → MED, 20s o 7:53) para evitar estancamiento y sobreuso.',
};

const CITATION_LOPEZ_MAW_MED: CitationRef = {
  sourceId: 'book_04_science_of_climbing',
  chapter: 'Ch. 8: MAW to MED Hangboard Sequencing',
  pages: '124-126',
  rationale: 'Secuenciar fuerza máxima con lastre (MAW 18–20 mm) hacia regleta mínima (MED) produce mayores ganancias que repetir indefinidamente el mismo estímulo.',
};

const CITATION_CHRISTOPHERSEN_515: CitationRef = {
  sourceId: 'book_01_climbing_bible_technical',
  chapter: 'Ch. 5: Detraining & Tendon Re-acclimatization',
  pages: '515-516, 526, 642',
  rationale: 'Tras un parón >14 días sin carga digital se exige reaclimatación tendinosa progresiva (≥2 sesiones de mantenimiento) antes de incrementar lastre.',
};

const FINGER_CATEGORIES = new Set(['finger_max', 'finger_pe', 'finger_aerobic']);
const WEIGHTED_PULL_CATEGORIES = new Set(['pull_max']);
const WEIGHTED_STRENGTH_CATEGORIES = new Set(['pull_max', 'general_strength', 'core']);
const WALL_CLIMBING_CATEGORIES = new Set([
  'power_boulder',
  'endurance_aerobic',
  'power_endurance',
  'aerobic_general',
  'campus',
]);

const ROUTINE_CATEGORIES = new Set([
  'warmup',
  'mobility_flexibility',
  'mobility',
  'antagonist_prehab',
  'prehab',
  'rehab',
  'mental_drill',
  'mental',
  'tactics',
  'cooldown',
  'assessment',
  'technique_drill',
  'technique',
]);

const ROUTINE_DOMAINS = new Set<ProtocolDomain>(['mobility', 'prehab_mental']);

const BODYWEIGHT_ONLY_STRENGTH_IDS = new Set([
  'nordic_posterior_chain',
  'general_strength_bodyweight_rings',
  'core_climbing_tension',
  'scotts_killer_core',
  'wall_core_tension_drills',
  'front_lever_progression_ladder',
  'climbers_back_postural_correction',
]);

const ZOD_MIN_ADDED_KG = -40;
const ZOD_MAX_ADDED_KG = 80;

export function isRoutineProtocol(protocol: Pick<ProgressionProtocolMeta, 'id' | 'category' | 'domain'>): boolean {
  return ROUTINE_DOMAINS.has(protocol.domain) || ROUTINE_CATEGORIES.has(protocol.category);
}

function formatSignedKg(kg: number): string {
  const rounded = Math.round(kg * 10) / 10;
  return rounded >= 0 ? `+${rounded} kg` : `${rounded} kg`;
}

function clampZodKg(kg: number): number {
  return Math.max(ZOD_MIN_ADDED_KG, Math.min(ZOD_MAX_ADDED_KG, Math.round(kg * 10) / 10));
}

function parseKgFromText(text?: string): number | undefined {
  if (!text) return undefined;
  const match = text.match(/([+-]?\d+(?:[.,]\d+)?)\s*kg/i);
  if (!match) return undefined;
  const val = Number(match[1].replace(',', '.'));
  return Number.isFinite(val) ? val : undefined;
}

function getMaxPain(log: SessionLog): number {
  return Math.max(
    log.fingerPain ?? 0,
    log.elbowPain ?? 0,
    log.shoulderPain ?? 0,
    log.lowerBackKneePain ?? 0
  );
}

function isPainTriggered(log: SessionLog): boolean {
  return (
    getMaxPain(log) >= 3 ||
    log.painBackToBaseline24h === false ||
    (log.pain24hFollowUp !== undefined && log.pain24hFollowUp >= 3)
  );
}

function isCleanLog(log: SessionLog): boolean {
  return (
    log.status === 'completed' &&
    log.rpe <= 8.5 &&
    getMaxPain(log) <= 1 &&
    log.sessionGrade !== 'C' &&
    log.sessionGrade !== 'D' &&
    log.sessionGrade !== 'F' &&
    !isPainTriggered(log)
  );
}

function extractLoadKgForProtocol(
  log: SessionLog,
  protocolId: string,
  category: string
): number | undefined {
  // 1. Always prefer explicit per-protocol entry loadUsed
  const entry = log.exerciseEntries?.find((e) => e.protocolId === protocolId);
  const entryKg = parseKgFromText(entry?.loadUsed);
  if (entryKg !== undefined) return entryKg;

  // Never bleed session-level addedWeightKg into bodyweight/unweighted general strength or core blocks!
  if (BODYWEIGHT_ONLY_STRENGTH_IDS.has(protocolId)) {
    return undefined;
  }

  // If exerciseEntries were recorded for this session and THIS protocol explicitly left loadUsed blank,
  // while another protocol recorded a load, do NOT bleed the session-level addedWeightKg into this protocol.
  const otherEntryHasLoad =
    (log.exerciseEntries ?? []).some(
      (e) => e.protocolId !== protocolId && parseKgFromText(e.loadUsed) !== undefined
    );
  if (otherEntryHasLoad && entry && !entry.loadUsed) {
    return undefined;
  }

  // 2. Fallback to session-level addedWeightKg ONLY for finger protocols or weighted pull_max protocols
  if (FINGER_CATEGORIES.has(category) && log.addedWeightKg !== undefined) {
    return log.addedWeightKg;
  }
  if (WEIGHTED_PULL_CATEGORIES.has(category)) {
    if (log.addedWeightKg !== undefined) return log.addedWeightKg;
    const notesKg = parseKgFromText(log.strengthNotes);
    if (notesKg !== undefined) return notesKg;
  }

  return undefined;
}

function getPhysiologicalCeilingKg(category: string, bodyWeightKg: number): number {
  const bw = Math.max(40, Math.min(120, bodyWeightKg || 70));
  if (FINGER_CATEGORIES.has(category)) {
    // Max +60% BW and strictly <= 50 kg (always <= 80 kg Zod limit)
    return Math.min(50, Math.round(bw * 0.6 * 10) / 10);
  }
  if (WEIGHTED_PULL_CATEGORIES.has(category)) {
    // Max +75% BW and strictly <= 60 kg (always <= 80 kg Zod limit)
    return Math.min(60, Math.round(bw * 0.75 * 10) / 10);
  }
  // Other explicitly loaded strength protocols: cap at 80 kg (Zod max)
  return Math.min(ZOD_MAX_ADDED_KG, Math.round(bw * 1.0 * 10) / 10);
}

export interface ProgressionProtocolMeta {
  id: string;
  name: string;
  category: string;
  domain: ProtocolDomain;
}

const DAY_MS = 86_400_000;

function resolveReferenceTimeMs(referenceDate?: string | number): number {
  if (referenceDate !== undefined) {
    const parsed = typeof referenceDate === 'number' ? referenceDate : Date.parse(referenceDate);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

export function computeProtocolProgression(
  protocol: ProgressionProtocolMeta,
  matchingLogs: SessionLog[],
  bodyWeightKg = 70,
  referenceDate?: string | number
): ProtocolProgressionSuggestion {
  const performedLogs = matchingLogs
    .filter((l) => l.status !== 'skipped')
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));

  // 0. Non-load / routine protocols (warmup, mobility, prehab, rehab, mental, tactics, technique, assessment)
  if (isRoutineProtocol(protocol)) {
    const latest = performedLogs[performedLogs.length - 1];
    return {
      protocolId: protocol.id,
      protocolName: protocol.name,
      category: protocol.category,
      domain: protocol.domain,
      action: 'routine',
      badgeLabel: 'Rutina',
      deltaSummary: 'Mantener rutina (sin lastre)',
      previousRpe: latest?.rpe,
      previousMaxPain: latest ? getMaxPain(latest) : undefined,
      previousSessionGrade: latest?.sessionGrade,
      lastLoggedAt: latest?.loggedAt,
      sampleCount: performedLogs.length,
      rationale:
        'Protocolo de calentamiento, técnica, movilidad, prehab o mental: no lleva progresión ni descarga mecánica en ±kg; prioriza calidad de ejecución.',
      citations: [CITATION_CONSUEGRA_31],
    };
  }

  if (performedLogs.length === 0) {
    return {
      protocolId: protocol.id,
      protocolName: protocol.name,
      category: protocol.category,
      domain: protocol.domain,
      action: 'baseline',
      badgeLabel: 'Línea base',
      deltaSummary: 'Registrar 1ª referencia',
      sampleCount: 0,
      rationale:
        'Aún no hay sesiones previas registradas para este protocolo. Ejecuta el bloque en el rango prescrito y anota RPE, lastre y dolor para activar la progresión automática.',
      citations: [CITATION_CONSUEGRA_31, CITATION_FEEHALLY_131],
    };
  }

  const latest = performedLogs[performedLogs.length - 1];
  const latestMs = Date.parse(latest.loggedAt);
  const refMs = resolveReferenceTimeMs(referenceDate);
  const daysSinceLatest =
    Number.isFinite(latestMs) && Number.isFinite(refMs)
      ? Math.max(0, (refMs - latestMs) / DAY_MS)
      : 0;
  const maxPain = getMaxPain(latest);
  const previousLoadKg = extractLoadKgForProtocol(latest, protocol.id, protocol.category);
  const isFinger = FINGER_CATEGORIES.has(protocol.category);
  const isPull = WEIGHTED_PULL_CATEGORIES.has(protocol.category);
  const isStrength = WEIGHTED_STRENGTH_CATEGORIES.has(protocol.category);
  const isWall = WALL_CLIMBING_CATEGORIES.has(protocol.category);
  const ceilingKg = getPhysiologicalCeilingKg(protocol.category, bodyWeightKg);

  const painTriggered = isPainTriggered(latest);
  const gradeDeloadTriggered = latest.sessionGrade === 'D' || latest.sessionGrade === 'F';

  // 1. DELOAD (highest safety priority — expires after 21 days so resolved niggles never freeze climber forever!)
  if (painTriggered || gradeDeloadTriggered) {
    const isStaleDeload = daysSinceLatest > 21;
    if (isStaleDeload) {
      const safeFloorKg = Math.max(-10, -Math.round(bodyWeightKg * 0.15));
      const reentryLoadKg =
        previousLoadKg !== undefined
          ? clampZodKg(Math.max(safeFloorKg, previousLoadKg - 2.5))
          : undefined;
      return {
        protocolId: protocol.id,
        protocolName: protocol.name,
        category: protocol.category,
        domain: protocol.domain,
        action: 'maintain',
        badgeLabel:
          reentryLoadKg !== undefined
            ? `Reaclimatar (${formatSignedKg(reentryLoadKg)})`
            : 'Reaclimatar (deload expirado)',
        deltaSummary:
          reentryLoadKg !== undefined
            ? `Re-entrada conservadora a ${formatSignedKg(reentryLoadKg)} (2 sesiones limpias)`
            : 'Re-entrada conservadora tras >21d (2 sesiones limpias)',
        recommendedLoadKg: reentryLoadKg,
        previousLoadKg,
        previousEdgeSizeMm: latest.edgeSizeMm,
        previousRpe: latest.rpe,
        previousMaxPain: maxPain,
        previousSessionGrade: latest.sessionGrade,
        lastLoggedAt: latest.loggedAt,
        sampleCount: performedLogs.length,
        rationale: `La incidencia previa de descarga tiene ${Math.round(daysSinceLatest)} días (>21 días) y ha expirado. Retoma con carga conservadora de reaclimatación durante ≥2 sesiones limpias sin dolor antes de volver a subir.`,
        consolidationNote:
          'Deload expirado (>21d): completa 2 sesiones limpias de reaclimatación (regla 24h sin dolor) antes de progresar.',
        citations: [CITATION_CHRISTOPHERSEN_515, CITATION_CHRISTOPHERSEN_534],
      };
    }

    const reasons: string[] = [];
    if (maxPain >= 3) reasons.push(`dolor registrado ${maxPain}/10 (≥3/10)`);
    if (latest.painBackToBaseline24h === false) reasons.push('dolor sin retorno a baseline en ≤24h');
    if (latest.pain24hFollowUp !== undefined && latest.pain24hFollowUp >= 3) {
      reasons.push(`dolor a 24h de ${latest.pain24hFollowUp}/10`);
    }
    if (gradeDeloadTriggered) reasons.push(`calificación de fatiga ${latest.sessionGrade}`);

    // Count consecutive recent pain-triggered sessions for clinical escalation
    let consecutivePainDeloads = 0;
    for (let i = performedLogs.length - 1; i >= 0; i--) {
      if (isPainTriggered(performedLogs[i])) consecutivePainDeloads++;
      else break;
    }

    let recommendedLoadKg: number | undefined;
    let deltaSummary = '-10% intensidad / -1 serie';
    let badgeLabel = 'Descargar -10% / -1 serie';
    let escalationNote: string | undefined;

    if (previousLoadKg !== undefined) {
      // Proportional deload floor: cut ~10-15% of added load (min 2.5 kg), floored at safe assisted minimum (-10 kg)
      const cutKg =
        previousLoadKg > 20
          ? Math.round((previousLoadKg * 0.15) * 2) / 2
          : 2.5;
      const safeFloorKg = Math.max(-10, -Math.round(bodyWeightKg * 0.15));
      recommendedLoadKg = clampZodKg(Math.max(safeFloorKg, previousLoadKg - cutKg));
      const actualDrop = Math.round((previousLoadKg - recommendedLoadKg) * 10) / 10;
      deltaSummary =
        actualDrop > 0
          ? `-${actualDrop} kg (objetivo ${formatSignedKg(recommendedLoadKg)})`
          : `Piso de descarga (${formatSignedKg(recommendedLoadKg)})`;
      badgeLabel = `Descargar (${formatSignedKg(recommendedLoadKg)})`;
    } else if (isFinger || isStrength) {
      deltaSummary = '-10% carga / -1 serie';
      badgeLabel = 'Descargar -10% / -1 serie';
    }

    if (consecutivePainDeloads >= 2) {
      badgeLabel = 'PARAR · Revisión clínica';
      escalationNote = `ALERTA CLÍNICA: ${consecutivePainDeloads} sesiones consecutivas con dolor/regla 24h fallida. Detener la carga pesada y consultar con fisioterapeuta/médico deportivo antes de retomar.`;
    }

    return {
      protocolId: protocol.id,
      protocolName: protocol.name,
      category: protocol.category,
      domain: protocol.domain,
      action: 'deload',
      badgeLabel,
      deltaSummary,
      recommendedLoadKg,
      previousLoadKg,
      previousEdgeSizeMm: latest.edgeSizeMm,
      previousRpe: latest.rpe,
      previousMaxPain: maxPain,
      previousSessionGrade: latest.sessionGrade,
      lastLoggedAt: latest.loggedAt,
      sampleCount: performedLogs.length,
      rationale: escalationNote
        ? `${escalationNote} Motivo: ${reasons.join(' y ')}.`
        : `Última sesión con ${reasons.join(' y ')}. Descargar carga mecánica de inmediato y verificar ausencia de dolor a las 24h antes de retomar progresión.`,
      consolidationNote: escalationNote,
      citations: [CITATION_CHRISTOPHERSEN_534, CITATION_HOUSE_267],
    };
  }

  // 1.5 RE-ACCLIMATIZATION GATE after any hiatus > 14 days (book_01 pp. 515-516, 526; book_07 p. 225)
  // Case A: Currently > 14 days since the last performed session -> require 2 re-acclimatization sessions before +kg
  if (daysSinceLatest > 14) {
    const cappedHiatusKg =
      previousLoadKg !== undefined ? clampZodKg(Math.min(ceilingKg, previousLoadKg)) : undefined;
    return {
      protocolId: protocol.id,
      protocolName: protocol.name,
      category: protocol.category,
      domain: protocol.domain,
      action: 'maintain',
      badgeLabel:
        cappedHiatusKg !== undefined
          ? `Reaclimatar ${formatSignedKg(cappedHiatusKg)} (0/2)`
          : 'Reaclimatar tras parón (>14d)',
      deltaSummary:
        cappedHiatusKg !== undefined
          ? `Mantener ${formatSignedKg(cappedHiatusKg)} (parón de ${Math.round(daysSinceLatest)}d: 0/2 sesiones)`
          : `Mantener carga tras parón de ${Math.round(daysSinceLatest)}d (0/2 sesiones)`,
      recommendedLoadKg: cappedHiatusKg,
      previousLoadKg,
      previousEdgeSizeMm: latest.edgeSizeMm,
      previousRpe: latest.rpe,
      previousMaxPain: maxPain,
      previousSessionGrade: latest.sessionGrade,
      lastLoggedAt: latest.loggedAt,
      sampleCount: performedLogs.length,
      rationale: `Han pasado ${Math.round(daysSinceLatest)} días (>14d) desde la última sesión de este protocolo. Exigidas ≥2 sesiones limpias de reaclimatación tendinosa antes de subir carga.`,
      consolidationNote:
        'Reaclimatación post-parón >14d (Climbing Bible pp. 515–516): completa 2 sesiones limpias en la carga actual antes de progresar.',
      citations: [CITATION_CHRISTOPHERSEN_515, CITATION_FEEHALLY_131],
    };
  }

  // Case B: A recent >14d hiatus occurred inside performedLogs -> enforce 2-session re-acclimatization (maintain) gate!
  let lastHiatusIdx = -1;
  for (let i = performedLogs.length - 1; i >= 1; i--) {
    const tCurr = Date.parse(performedLogs[i].loggedAt);
    const tPrev = Date.parse(performedLogs[i - 1].loggedAt);
    if (Number.isFinite(tCurr) && Number.isFinite(tPrev) && (tCurr - tPrev) / DAY_MS > 14) {
      lastHiatusIdx = i;
      break;
    }
  }
  if (lastHiatusIdx !== -1) {
    const postHiatusLogs = performedLogs.slice(lastHiatusIdx);
    const postHiatusClean = postHiatusLogs.filter(isCleanLog).length;
    const firstBackMs = Date.parse(postHiatusLogs[0].loggedAt);
    const postHiatusSpanDays =
      Number.isFinite(firstBackMs) && Number.isFinite(latestMs)
        ? Math.max(0, (latestMs - firstBackMs) / DAY_MS)
        : 0;
    // Block +kg progression until at least 2 re-acclimatization sessions have passed AND either 3rd session back or >=7d elapsed
    const stillReacclimating =
      postHiatusClean < 2 || (postHiatusClean === 2 && postHiatusSpanDays < 7);
    if (stillReacclimating) {
      const doneLabel = Math.min(2, postHiatusClean);
      const cappedHiatusKg =
        previousLoadKg !== undefined ? clampZodKg(Math.min(ceilingKg, previousLoadKg)) : undefined;
      return {
        protocolId: protocol.id,
        protocolName: protocol.name,
        category: protocol.category,
        domain: protocol.domain,
        action: 'maintain',
        badgeLabel:
          cappedHiatusKg !== undefined
            ? `Reaclimatar ${formatSignedKg(cappedHiatusKg)} (${doneLabel}/2)`
            : `Reaclimatar (${doneLabel}/2)`,
        deltaSummary:
          cappedHiatusKg !== undefined
            ? `Mantener ${formatSignedKg(cappedHiatusKg)} (reaclimatación ${doneLabel}/2 post-parón >14d)`
            : `Mantener carga (reaclimatación ${doneLabel}/2 post-parón >14d)`,
        recommendedLoadKg: cappedHiatusKg,
        previousLoadKg,
        previousEdgeSizeMm: latest.edgeSizeMm,
        previousRpe: latest.rpe,
        previousMaxPain: maxPain,
        previousSessionGrade: latest.sessionGrade,
        lastLoggedAt: latest.loggedAt,
        sampleCount: performedLogs.length,
        rationale: `Retorno tras parón >14 días (${doneLabel}/2 sesiones limpias de reaclimatación completadas${postHiatusSpanDays < 7 && postHiatusClean === 2 ? ' dentro de la 1.ª semana de vuelta' : ''}). Mantener carga actual sin añadir +kg para proteger tendones y poleas.`,
        consolidationNote:
          'Puerta de reaclimatación post-parón >14d (Climbing Bible pp. 515–516, 526): mantener carga hasta completar la fase de reaclimatación.',
        citations: [CITATION_CHRISTOPHERSEN_515, CITATION_FEEHALLY_131],
      };
    }
  }

  // 1.8 ROTATE STIMULUS: 10-session consolidation/rotation rule for finger/hangboard protocols (Feehally p. 146, 359; López p. 124)
  if (isFinger && performedLogs.length >= 10) {
    const nextSuggestion =
      protocol.id === 'max_hang_7_10s'
        ? 'min_edge_hang (MED) o long_max_hangs_20s / horst_max_weight_7_53'
        : protocol.id === 'min_edge_hang'
          ? 'max_hang_7_10s (MAW) o short_hard_hangs_5s / rfd_one_arm_levernier'
          : 'max_hang_7_10s (MAW) → min_edge_hang (MED) o cambio de regleta/agarre';
    return {
      protocolId: protocol.id,
      protocolName: protocol.name,
      category: protocol.category,
      domain: protocol.domain,
      action: 'rotate_stimulus',
      badgeLabel: `Rotar estímulo (${performedLogs.length} ses.)`,
      deltaSummary: `Rotar protocolo → ${nextSuggestion}`,
      recommendedLoadKg: previousLoadKg !== undefined ? clampZodKg(previousLoadKg) : undefined,
      previousLoadKg,
      previousEdgeSizeMm: latest.edgeSizeMm,
      previousRpe: latest.rpe,
      previousMaxPain: maxPain,
      previousSessionGrade: latest.sessionGrade,
      lastLoggedAt: latest.loggedAt,
      sampleCount: performedLogs.length,
      rationale: `Has acumulado ${performedLogs.length} sesiones (≥10) en ${protocol.name}. Regla de rotación de 10 sesiones (Feehally pp. 146, 359; López p. 124): cambia de estímulo hacia ${nextSuggestion} para superar la meseta neural y prevenir sobreuso repetitivo.`,
      consolidationNote: `Rotación recomendada tras ≥10 sesiones acumuladas: transicionar a ${nextSuggestion}.`,
      citations: [CITATION_FEEHALLY_146, CITATION_LOPEZ_MAW_MED],
    };
  }

  // 2. PROGRESS (requires >= 2 consecutive clean sessions at current load — Feehally/López consolidation)
  if (isCleanLog(latest)) {
    // Check physiological ceiling first for loaded protocols
    if ((isFinger || isStrength) && previousLoadKg !== undefined && previousLoadKg >= ceilingKg) {
      const clampedCeiling = clampZodKg(ceilingKg);
      return {
        protocolId: protocol.id,
        protocolName: protocol.name,
        category: protocol.category,
        domain: protocol.domain,
        action: 'maintain',
        badgeLabel: `Techo fisiológico (${formatSignedKg(clampedCeiling)})`,
        deltaSummary: isFinger
          ? `Mantener ${formatSignedKg(clampedCeiling)} (progresar -2 mm regleta o RFD)`
          : `Mantener ${formatSignedKg(clampedCeiling)} (progresar velocidad VL20 o unilateral)`,
        recommendedLoadKg: clampedCeiling,
        previousLoadKg,
        previousEdgeSizeMm: latest.edgeSizeMm,
        previousRpe: latest.rpe,
        previousMaxPain: maxPain,
        previousSessionGrade: latest.sessionGrade,
        lastLoggedAt: latest.loggedAt,
        sampleCount: performedLogs.length,
        rationale: `Carga actual (${formatSignedKg(previousLoadKg)}) alcanzó el techo fisiológico seguro (${formatSignedKg(clampedCeiling)}). Consolidar o cambiar estímulo (regleta más pequeña / RFD / unilateral) en lugar de añadir más lastre.`,
        consolidationNote:
          'Techo de seguridad aplicado (≤+60% PC dedos / ≤+75% PC tracción, máx. 50/60 kg).',
        citations: [CITATION_FEEHALLY_131, CITATION_CONSUEGRA_31],
      };
    }

    // Real 2-session consolidation check
    let consecutiveCleanAtLoad = 1;
    if (performedLogs.length >= 2) {
      const prev = performedLogs[performedLogs.length - 2];
      if (isCleanLog(prev)) {
        if (previousLoadKg !== undefined) {
          const prevLoadKg = extractLoadKgForProtocol(prev, protocol.id, protocol.category);
          if (prevLoadKg !== undefined && Math.abs(prevLoadKg - previousLoadKg) <= 0.5) {
            consecutiveCleanAtLoad = 2;
          }
        } else {
          consecutiveCleanAtLoad = 2;
        }
      }
    }

    if (consecutiveCleanAtLoad < 2) {
      const badgeLabel =
        previousLoadKg !== undefined
          ? `Consolidar ${formatSignedKg(previousLoadKg)} (1/2)`
          : 'Consolidar estímulo (1/2)';
      return {
        protocolId: protocol.id,
        protocolName: protocol.name,
        category: protocol.category,
        domain: protocol.domain,
        action: 'maintain',
        badgeLabel,
        deltaSummary:
          previousLoadKg !== undefined
            ? `Repetir ${formatSignedKg(previousLoadKg)} (1/2 sesiones limpias)`
            : 'Completar 2.ª sesión limpia antes de progresar',
        recommendedLoadKg: previousLoadKg !== undefined ? clampZodKg(previousLoadKg) : undefined,
        previousLoadKg,
        previousEdgeSizeMm: latest.edgeSizeMm,
        previousRpe: latest.rpe,
        previousMaxPain: maxPain,
        previousSessionGrade: latest.sessionGrade,
        lastLoggedAt: latest.loggedAt,
        sampleCount: performedLogs.length,
        rationale: `Sesión limpia (RPE ${latest.rpe}/10, dolor ${maxPain}/10). Regla de consolidación Feehally/López: completar al menos 2 sesiones limpias consecutivas en la carga actual antes de incrementar.`,
        consolidationNote:
          'Nota Feehally/López: 1/2 sesiones limpias consolidadas en la carga actual; repite una sesión más antes de subir.',
        citations: [CITATION_FEEHALLY_131, CITATION_CONSUEGRA_31],
      };
    }

    // Consolidated (>= 2 consecutive clean sessions at current load) -> PROGRESS!
    let recommendedLoadKg: number | undefined;
    let deltaSummary = '+1 paso / +5% control';
    let badgeLabel = 'Progresar +1 paso';

    if (isFinger) {
      const highRelativeLoad = previousLoadKg !== undefined && previousLoadKg >= bodyWeightKg * 0.45;
      const stepKg = highRelativeLoad ? 0.5 : 1.5;
      if (previousLoadKg !== undefined) {
        recommendedLoadKg = clampZodKg(Math.min(ceilingKg, previousLoadKg + stepKg));
        const actualStep = Math.round((recommendedLoadKg - previousLoadKg) * 10) / 10;
        deltaSummary = `+${actualStep} kg (objetivo ${formatSignedKg(recommendedLoadKg)})`;
        badgeLabel = `Progresar +${actualStep} kg (${formatSignedKg(recommendedLoadKg)})`;
      } else {
        deltaSummary = '+1–2 kg (o -1–2 mm regleta)';
        badgeLabel = 'Progresar +1.5 kg';
      }
    } else if (isPull || (isStrength && previousLoadKg !== undefined)) {
      const highRelativeLoad = previousLoadKg !== undefined && previousLoadKg >= bodyWeightKg * 0.5;
      const stepKg = highRelativeLoad ? 1.0 : 2.5;
      if (previousLoadKg !== undefined) {
        recommendedLoadKg = clampZodKg(Math.min(ceilingKg, previousLoadKg + stepKg));
        const actualStep = Math.round((recommendedLoadKg - previousLoadKg) * 10) / 10;
        deltaSummary = `+${actualStep} kg (objetivo ${formatSignedKg(recommendedLoadKg)})`;
        badgeLabel = `Progresar +${actualStep} kg (${formatSignedKg(recommendedLoadKg)})`;
      } else {
        deltaSummary = '+2.5 kg en carga externa';
        badgeLabel = 'Progresar +2.5 kg';
      }
    } else if (isWall) {
      deltaSummary = '+1 paso de grado / +1 problema';
      badgeLabel = 'Progresar +1 paso';
    } else {
      deltaSummary = '+1 rep controlada / mayor control';
      badgeLabel = 'Progresar +control';
    }

    return {
      protocolId: protocol.id,
      protocolName: protocol.name,
      category: protocol.category,
      domain: protocol.domain,
      action: 'progress',
      badgeLabel,
      deltaSummary,
      recommendedLoadKg,
      previousLoadKg,
      previousEdgeSizeMm: latest.edgeSizeMm,
      previousRpe: latest.rpe,
      previousMaxPain: maxPain,
      previousSessionGrade: latest.sessionGrade,
      lastLoggedAt: latest.loggedAt,
      sampleCount: performedLogs.length,
      rationale: `Consolidación verificada (2 sesiones limpias consecutivas, RPE ${latest.rpe}/10 ≤8.5 y dolor ${maxPain}/10 ≤1/10). Margen fisiológico para aplicar ${deltaSummary}.`,
      consolidationNote:
        'Consolidación verificada (≥2 sesiones limpias Feehally/López): aplica el incremento manteniendo calidad técnica y descanso completo.',
      citations: [CITATION_FEEHALLY_131, CITATION_CONSUEGRA_31],
    };
  }

  // 3. MAINTAIN (RPE 9-9.5 without pain, mild pain 2/10, partial status, or grade C)
  const maintainReasons: string[] = [];
  if (latest.rpe > 8.5) maintainReasons.push(`RPE alto (${latest.rpe}/10)`);
  if (maxPain === 2) maintainReasons.push('molestia leve 2/10');
  if (latest.status === 'partial') maintainReasons.push('sesión parcial');
  if (latest.sessionGrade === 'C') maintainReasons.push('fatiga moderada (nota C)');

  const badgeLabel =
    previousLoadKg !== undefined
      ? `Mantener ${formatSignedKg(previousLoadKg)}`
      : 'Mantener carga';

  return {
    protocolId: protocol.id,
    protocolName: protocol.name,
    category: protocol.category,
    domain: protocol.domain,
    action: 'maintain',
    badgeLabel,
    deltaSummary:
      previousLoadKg !== undefined
        ? `Mantener ${formatSignedKg(previousLoadKg)} y consolidar`
        : 'Mantener estímulo actual y consolidar',
    recommendedLoadKg: previousLoadKg !== undefined ? clampZodKg(previousLoadKg) : undefined,
    previousLoadKg,
    previousEdgeSizeMm: latest.edgeSizeMm,
    previousRpe: latest.rpe,
    previousMaxPain: maxPain,
    previousSessionGrade: latest.sessionGrade,
    lastLoggedAt: latest.loggedAt,
    sampleCount: performedLogs.length,
    rationale: `Última sesión con ${maintainReasons.join(', ') || 'estímulo exigente'}. Mantener la carga actual hasta completar ≥2 sesiones limpias con RPE ≤8.5 y dolor ≤1/10.`,
    consolidationNote: 'Consolidar la carga actual antes de subir (Feehally p. 131; Consuegra p. 31).',
    citations: [CITATION_FEEHALLY_131, CITATION_CONSUEGRA_31, CITATION_HOUSE_267],
  };
}

export interface ProgressionReport {
  byProtocol: Record<string, ProtocolProgressionSuggestion>;
  bySessionBlock: Record<string, ProtocolProgressionSuggestion>;
  summary: {
    progressCount: number;
    maintainCount: number;
    deloadCount: number;
    rotateCount: number;
    baselineCount: number;
    routineCount: number;
  };
}

export function computeProgressionReport(
  plan: MacrocyclePlan,
  logs: SessionLog[],
  protocolos: ProtocolV2[],
  bodyWeightKg = 70,
  referenceDate?: string | number
): ProgressionReport {
  const protocolMetaMap = new Map<string, ProgressionProtocolMeta>();
  for (const p of protocolos) {
    protocolMetaMap.set(p.id, {
      id: p.id,
      name: p.name,
      category: p.category,
      domain: p.domain,
    });
  }

  // Scope sessionMap strictly to the active plan so M1 `w1_d1` never collides with M2 `w1_d1`
  const sessionMap = new Map<string, PlannedSession>();
  const planProtocolIds = new Set<string>();
  for (const week of plan.microcycles) {
    for (const session of week.sessions) {
      sessionMap.set(`${plan.id}::${session.id}`, session);
      for (const block of session.blocks) {
        planProtocolIds.add(block.protocolId);
        if (!protocolMetaMap.has(block.protocolId)) {
          protocolMetaMap.set(block.protocolId, {
            id: block.protocolId,
            name: block.name,
            category: block.category,
            domain: block.domain,
          });
        }
      }
    }
  }

  // Also include any protocol explicitly referenced in logged exerciseEntries
  for (const log of logs) {
    for (const entry of log.exerciseEntries ?? []) {
      planProtocolIds.add(entry.protocolId);
      if (!protocolMetaMap.has(entry.protocolId)) {
        protocolMetaMap.set(entry.protocolId, {
          id: entry.protocolId,
          name: entry.title,
          category: 'finger_max',
          domain: 'climbing',
        });
      }
    }
  }

  // Group logs by protocolId
  const logsByProtocol = new Map<string, SessionLog[]>();
  const addLogToProtocol = (protocolId: string, log: SessionLog) => {
    const list = logsByProtocol.get(protocolId) ?? [];
    if (!list.includes(log)) {
      list.push(log);
      logsByProtocol.set(protocolId, list);
    }
  };

  for (const log of logs) {
    let matchedExplicit = false;
    if (log.exerciseEntries && log.exerciseEntries.length > 0) {
      for (const entry of log.exerciseEntries) {
        addLogToProtocol(entry.protocolId, log);
        matchedExplicit = true;
      }
    }

    const logPlanMatches = !log.planId || log.planId === 'active_plan' || log.planId === plan.id;
    const plannedSession = logPlanMatches ? sessionMap.get(`${plan.id}::${log.sessionId}`) : undefined;
    if (plannedSession) {
      for (const block of plannedSession.blocks) {
        addLogToProtocol(block.protocolId, log);
      }
    } else if (
      !matchedExplicit &&
      log.sessionId === 'free_session' &&
      (log.addedWeightKg !== undefined || log.edgeSizeMm !== undefined)
    ) {
      for (const pid of planProtocolIds) {
        const meta = protocolMetaMap.get(pid);
        if (meta && FINGER_CATEGORIES.has(meta.category)) {
          addLogToProtocol(pid, log);
        }
      }
    }
  }

  // Anchor reference date to explicit referenceDate, or latest log across ALL logs (simulation-safe), else Date.now()
  let effectiveRefDate: string | number | undefined = referenceDate;
  if (effectiveRefDate === undefined && logs.length > 0) {
    let maxLogMs = -Infinity;
    for (const l of logs) {
      if (l.status === 'skipped') continue;
      const t = Date.parse(l.loggedAt);
      if (Number.isFinite(t) && t > maxLogMs) maxLogMs = t;
    }
    if (Number.isFinite(maxLogMs)) {
      effectiveRefDate = maxLogMs;
    }
  }

  const byProtocol: Record<string, ProtocolProgressionSuggestion> = {};
  let progressCount = 0;
  let maintainCount = 0;
  let deloadCount = 0;
  let rotateCount = 0;
  let baselineCount = 0;
  let routineCount = 0;

  for (const pid of planProtocolIds) {
    const meta = protocolMetaMap.get(pid);
    if (!meta) continue;
    const suggestion = computeProtocolProgression(
      meta,
      logsByProtocol.get(pid) ?? [],
      bodyWeightKg,
      effectiveRefDate
    );
    byProtocol[pid] = suggestion;
    if (suggestion.action === 'progress') progressCount++;
    else if (suggestion.action === 'maintain') maintainCount++;
    else if (suggestion.action === 'deload') deloadCount++;
    else if (suggestion.action === 'rotate_stimulus') rotateCount++;
    else if (suggestion.action === 'routine') routineCount++;
    else baselineCount++;
  }

  const bySessionBlock: Record<string, ProtocolProgressionSuggestion> = {};
  for (const week of plan.microcycles) {
    for (const session of week.sessions) {
      for (const block of session.blocks) {
        const suggestion = byProtocol[block.protocolId];
        if (suggestion) {
          bySessionBlock[`${session.id}::${block.protocolId}`] = suggestion;
        }
      }
    }
  }

  return {
    byProtocol,
    bySessionBlock,
    summary: {
      progressCount,
      maintainCount,
      deloadCount,
      rotateCount,
      baselineCount,
      routineCount,
    },
  };
}
