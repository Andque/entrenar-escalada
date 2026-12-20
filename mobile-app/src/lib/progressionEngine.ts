import type {
  ExerciseItem,
  LiveProgressionAction,
  LiveProgressionAdvice,
  MasterPlanBlock,
  WorkoutLogEntry,
} from '../types.ts';

export interface ProgressionTargetDescriptor {
  id: string;
  category?: string;
  domain?: string;
  name?: string;
  highTendonLoad?: boolean;
}

type TargetInput = ExerciseItem | MasterPlanBlock | ProgressionTargetDescriptor;

function normalizeTarget(target: TargetInput): ProgressionTargetDescriptor {
  if ('protocolId' in target) {
    return {
      id: target.protocolId,
      category: target.category,
      domain: target.domain,
      name: target.name,
    };
  }
  return {
    id: target.id,
    category: target.category,
    domain: target.domain,
    name: target.name,
    highTendonLoad: target.highTendonLoad,
  };
}

const NON_LOAD_CATEGORIES = new Set<string>([
  'warmup',
  'cooldown',
  'mobility',
  'mobility_flexibility',
  'mobility_prehab',
  'prehab',
  'antagonist_prehab',
  'rehab',
  'mental',
  'mental_drill',
  'assessment',
  'technique',
  'technique_drill',
  'footwork',
  'movement_tactics',
]);

const NON_LOAD_ID_PREFIXES = [
  'warmup_',
  'cooldown_',
  'mob_',
  'mobility_',
  'flexibility_',
  'rehab_',
  'prehab_',
  'mental_',
  'antagonist_',
  'assessment_',
  'feehally_10_daily_stretches',
  'climbers_back_',
  'tendon_glides_',
  'pulley_progressive_rehab',
  'drill_',
  'footwork_',
  'move_',
];

export function isNonLoadProtocol(target: TargetInput): boolean {
  const desc = normalizeTarget(target);
  const cat = (desc.category || '').toLowerCase().trim();
  const domain = (desc.domain || '').toLowerCase().trim();
  const id = desc.id.toLowerCase().trim();

  if (NON_LOAD_CATEGORIES.has(cat)) return true;
  if (domain === 'mobility' || domain === 'prehab_mental') return true;
  if (NON_LOAD_ID_PREFIXES.some((prefix) => id.startsWith(prefix))) return true;
  return false;
}

type MovementFamily = 'finger' | 'pull_strength' | 'wall' | 'routine';

function classifyFamily(desc: ProgressionTargetDescriptor): MovementFamily {
  if (isNonLoadProtocol(desc)) return 'routine';

  const cat = (desc.category || '').toLowerCase();
  const id = desc.id.toLowerCase();

  if (
    cat.includes('finger') ||
    id.includes('hang') ||
    id.includes('repeater') ||
    id.includes('crimp') ||
    id.includes('pinch')
  ) {
    return 'finger';
  }
  if (
    cat === 'gym_pull_push' ||
    cat === 'gym_legs_posterior' ||
    cat === 'core_tension' ||
    cat === 'pull_max' ||
    cat === 'general_strength' ||
    cat === 'core' ||
    desc.domain === 'strength'
  ) {
    return 'pull_strength';
  }
  return 'wall';
}

function isBodyweightOrUnrelatedToSessionWeight(desc: ProgressionTargetDescriptor): boolean {
  const cat = (desc.category || '').toLowerCase();
  const id = desc.id.toLowerCase();
  if (
    cat === 'core' ||
    cat === 'core_tension' ||
    cat === 'general_strength' ||
    cat === 'gym_legs_posterior'
  ) {
    return true;
  }
  if (
    id.includes('nordic') ||
    id.includes('core') ||
    id.includes('plank') ||
    id.includes('hollow') ||
    id.includes('bodyweight') ||
    id.includes('pushup') ||
    id.includes('dip_bw') ||
    id.includes('posterior_chain')
  ) {
    return true;
  }
  return false;
}

function isExplicitWeightedBlock(desc: ProgressionTargetDescriptor): boolean {
  const cat = (desc.category || '').toLowerCase();
  const id = desc.id.toLowerCase();
  return (
    cat === 'finger_max' ||
    cat === 'finger_pe' ||
    cat === 'finger_strength' ||
    cat === 'pull_max' ||
    id.includes('max_hang') ||
    id.includes('weighted_pullup') ||
    id.includes('weighted_pull') ||
    id.includes('repeater')
  );
}

export function parseLoadKg(loadText?: string, fallbackAddedKg?: number): number | null {
  if (loadText && loadText.trim()) {
    const trimmed = loadText.trim();
    if (/^(bw|pc|peso corporal|0\s*kg)$/i.test(trimmed)) return 0;

    // Match explicit kg token (e.g. "+18 kg", "-5kg", "12.5 kg", "BW +10 kg")
    const kgMatch = trimmed.match(/([+-]?\d+(?:[.,]\d+)?)\s*kg\b/i);
    if (kgMatch) {
      const parsed = Number(kgMatch[1].replace(',', '.'));
      if (Number.isFinite(parsed)) return parsed;
    }

    // Match standalone signed/unsigned number (e.g. "+18", "-5", "12.5") without grade or mm suffix
    const standaloneMatch = trimmed.match(/^([+-]?\d+(?:[.,]\d+)?)$/);
    if (standaloneMatch) {
      const parsed = Number(standaloneMatch[1].replace(',', '.'));
      if (Number.isFinite(parsed)) return parsed;
    }
  }

  if (typeof fallbackAddedKg === 'number' && Number.isFinite(fallbackAddedKg)) {
    return fallbackAddedKg;
  }
  return null;
}

export function formatSignedKg(kg: number): string {
  const rounded = Math.round(kg * 2) / 2;
  if (rounded === 0) return '0 kg (PC)';
  const numStr = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return rounded > 0 ? `+${numStr} kg` : `${numStr} kg`;
}

interface MatchedLogRecord {
  log: WorkoutLogEntry;
  completed: boolean;
  loadUsed?: string;
  loadKg: number | null;
}

function findAllMatchingLogs(
  desc: ProgressionTargetDescriptor,
  logs: WorkoutLogEntry[]
): MatchedLogRecord[] {
  const targetId = desc.id;
  if (!targetId || logs.length === 0) return [];

  const sorted = [...logs].sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt));
  const disallowSessionWeightFallback = isBodyweightOrUnrelatedToSessionWeight(desc);
  const results: MatchedLogRecord[] = [];

  for (const log of sorted) {
    if (Array.isArray(log.exerciseEntries) && log.exerciseEntries.length > 0) {
      const hit = log.exerciseEntries.find((entry) => {
        const entryProtoId = (entry as { protocolId?: string }).protocolId;
        return entry.exerciseId === targetId || entryProtoId === targetId;
      });
      if (hit) {
        const hitLoad = hit.loadUsed?.trim() || undefined;
        // Prevent session-level addedWeightKg / loadUsed from bleeding onto bodyweight or unrelated blocks
        const canUseSessionFallback =
          !hitLoad &&
          !disallowSessionWeightFallback &&
          isExplicitWeightedBlock(desc) &&
          log.exerciseEntries.filter((e) =>
            isExplicitWeightedBlock({ id: e.exerciseId })
          ).length <= 1;

        const effectiveLoadStr = hitLoad || (canUseSessionFallback ? log.loadUsed?.trim() : undefined);
        const fallbackKg = canUseSessionFallback ? log.addedWeightKg : undefined;

        results.push({
          log,
          completed: hit.completed !== false,
          loadUsed: effectiveLoadStr,
          loadKg: parseLoadKg(effectiveLoadStr, fallbackKg),
        });
        continue;
      }
    }

    if (log.exerciseId === targetId) {
      const loadStr = log.loadUsed?.trim() || undefined;
      const fallbackKg = disallowSessionWeightFallback ? undefined : log.addedWeightKg;
      results.push({
        log,
        completed: true,
        loadUsed: loadStr,
        loadKg: parseLoadKg(loadStr, fallbackKg),
      });
    }
  }

  return results;
}

function computeMaxPain(log: WorkoutLogEntry): number {
  return Math.max(
    log.fingerPain || 0,
    log.elbowPain || 0,
    log.shoulderPain || 0,
    log.lowerBackKneePain || 0,
    log.pain24hFollowUp || 0
  );
}

function isCleanForConsolidation(rec: MatchedLogRecord): boolean {
  const pain = computeMaxPain(rec.log);
  return (
    rec.completed &&
    rec.log.rpe <= 8.5 &&
    pain <= 1 &&
    rec.log.painBackToBaseline24h !== false &&
    rec.log.sessionGrade !== 'C' &&
    rec.log.sessionGrade !== 'D' &&
    rec.log.sessionGrade !== 'F'
  );
}

/**
 * Pure session-to-session live progression advisor.
 * Grounded in:
 * - Climbing Bible p. 534 (24h pain baseline & >=3/10 tissue protection)
 * - House & Johnston pp. 95-96, 267-277 (Session Grade A-F & submax VL20/RIR)
 * - Consuegra pp. 142-150 & Eva López MAW (+1-2 kg micro-loading & 2-session consolidation)
 * - Hörst pp. 240-248 (progressive overload on strength & wall steps)
 */
export function computeLiveProgressionAdvice(
  target: TargetInput,
  workoutLogs: WorkoutLogEntry[],
  bodyWeightKg: number = 68,
  nowMs?: number
): LiveProgressionAdvice {
  const desc = normalizeTarget(target);
  const family = classifyFamily(desc);
  const matches = findAllMatchingLogs(desc, workoutLogs);
  const latest = matches[0] || null;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const latestAnyLogMs = workoutLogs.reduce((maxTs, entry) => {
    const ts = Date.parse(entry.loggedAt);
    return Number.isFinite(ts) && ts > maxTs ? ts : maxTs;
  }, 0);
  const refNowMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs)
      ? nowMs
      : Math.max(Date.now(), latestAnyLogMs);

  // 0. Non-load categories (warmup, mobility, prehab, rehab, mental, cooldown, unweighted technique)
  if (family === 'routine') {
    return {
      action: 'routine',
      badgeLabel: 'Rutina / Técnica',
      deltaSummary: 'Calidad técnica y control (sin progresión ±kg)',
      rationale:
        'Protocolo de calentamiento, movilidad, prehab, técnica sin lastre o mental. No aplica sobrecarga ni descarga mecánica de ±kg; prioriza rango limpio y cero dolor.',
      citation: 'Feehally pp. 285–295 · Climbing Bible pp. 520–534',
      ...(latest
        ? {
            basedOnLogAt: latest.log.loggedAt,
            lastRpe: latest.log.rpe,
            lastPain: computeMaxPain(latest.log),
            lastLoadUsed: latest.loadUsed,
          }
        : {}),
    };
  }

  if (!latest) {
    return {
      action: 'baseline',
      badgeLabel: 'Línea base',
      deltaSummary: 'Prescripción base (sin historial)',
      rationale:
        'Aún no hay registros previos de este protocolo. Ejecuta la prescripción base y registra carga + RPE + dolor para activar la progresión automática.',
      citation: 'Consuegra pp. 142–150 · House & Johnston pp. 95–96',
    };
  }

  const { log, completed, loadUsed, loadKg } = latest;
  const maxPain = computeMaxPain(log);
  const failed24h = log.painBackToBaseline24h === false;
  const poorGrade = log.sessionGrade === 'D' || log.sessionGrade === 'F';
  const flatGradeC = log.sessionGrade === 'C';

  const latestTs = Date.parse(log.loggedAt);
  const daysSinceLatest = Number.isFinite(latestTs)
    ? Math.max(0, (refNowMs - latestTs) / DAY_MS)
    : 0;
  const prevMatch = matches[1] || null;
  const prevTs = prevMatch ? Date.parse(prevMatch.log.loggedAt) : NaN;
  const gapBeforeLatestDays =
    Number.isFinite(latestTs) && Number.isFinite(prevTs)
      ? Math.max(0, (latestTs - prevTs) / DAY_MS)
      : 0;
  const completedSessionCount = matches.filter((m) => m.completed).length;

  const safeBw = Number.isFinite(bodyWeightKg) && bodyWeightKg >= 35 ? bodyWeightKg : 68;
  // Physiological ceiling: <= +60% BW and hard-capped at <= +60 kg (well below Zod max 80 kg)
  const maxAddedKg = Math.min(60, Math.round(safeBw * 0.6 * 2) / 2);
  // Safe assisted floor for deloads
  const minAddedKg = -Math.min(35, Math.round(safeBw * 0.4));

  // 1. DELOAD: clinical pain >=3/10, 24h baseline failure, or session grade D/F
  //    Expire stale deload signals older than 21 days so resolved niggles never freeze progression forever.
  if (maxPain >= 3 || failed24h || poorGrade) {
    if (daysSinceLatest > 21) {
      const keepLabel = loadKg !== null ? formatSignedKg(loadKg) : undefined;
      return {
        action: 'maintain',
        badgeLabel: 'Reaclimatar (0/2)',
        deltaSummary: keepLabel
          ? `Retomar ${keepLabel} (descarga >21 d expirada)`
          : 'Retomar carga conservadora (descarga >21 d expirada)',
        rationale: `La señal previa de descarga tiene ${Math.floor(daysSinceLatest)} días (>21 días) y ha expirado. Retoma progresivamente durante 2 sesiones limpias de reaclimatación antes de subir carga.`,
        citation: 'Climbing Bible pp. 515–516, 534 · Consuegra pp. 142–150',
        basedOnLogAt: log.loggedAt,
        lastRpe: log.rpe,
        lastPain: maxPain,
        lastLoadUsed: loadUsed,
        suggestedTargetKg: loadKg ?? undefined,
        suggestedTargetLabel: keepLabel,
        deloadExpired: true,
        reacclimatizationPending: true,
        sessionCount: completedSessionCount,
      };
    }

    const reasons: string[] = [];
    if (maxPain >= 3) reasons.push(`dolor ${maxPain}/10 (≥3/10)`);
    if (failed24h) reasons.push('dolor no volvió a baseline en 24h');
    if (poorGrade) reasons.push(`nota de sesión ${log.sessionGrade}`);

    // Count consecutive pain-related deload triggers
    let consecutivePainDeloads = 0;
    for (const rec of matches) {
      if (computeMaxPain(rec.log) >= 3 || rec.log.painBackToBaseline24h === false) {
        consecutivePainDeloads += 1;
      } else {
        break;
      }
    }

    let suggestedTargetKg: number | undefined;
    let suggestedTargetLabel: string | undefined;

    if (loadKg !== null && (family === 'finger' || family === 'pull_strength')) {
      const totalLoad = safeBw + loadKg;
      const proportionalDrop = Math.round((totalLoad * 0.9 - safeBw) * 2) / 2;
      const steppedDrop = Math.min(loadKg - 2.5, proportionalDrop);
      suggestedTargetKg = Math.max(minAddedKg, Math.round(steppedDrop * 2) / 2);
      suggestedTargetLabel = formatSignedKg(suggestedTargetKg);
    }

    const escalation =
      consecutivePainDeloads >= 2
        ? ' STOP: ≥2 sesiones seguidas con dolor → suspende sobrecarga y consulta fisioterapeuta.'
        : '';

    const deltaSummary =
      consecutivePainDeloads >= 2
        ? 'STOP y revisión clínica (≥2 descargas por dolor)'
        : suggestedTargetLabel
          ? `-10% / -2.5 kg → ${suggestedTargetLabel} y -1 serie`
          : family === 'finger' || family === 'pull_strength'
            ? '-2.5 kg / -10% carga y -1 serie'
            : '-10% volumen / -1 serie';

    return {
      action: 'deload',
      badgeLabel: consecutivePainDeloads >= 2 ? 'STOP / Revisar' : 'Descargar',
      deltaSummary,
      rationale: `Última sesión con ${reasons.join(' + ')}. Aplica descarga inmediata para proteger tejido y recuperar frescura neural.${escalation}`,
      citation: 'Climbing Bible p. 534 (Regla 24h) · House & Johnston pp. 95–96 (Escala A–F)',
      basedOnLogAt: log.loggedAt,
      lastRpe: log.rpe,
      lastPain: maxPain,
      lastLoadUsed: loadUsed,
      suggestedTargetKg,
      suggestedTargetLabel,
      consecutivePainDeloads,
      sessionCount: completedSessionCount,
    };
  }

  // 1b. 10-SESSION STIMULUS ROTATION RULE (Feehally p. 146; López-Rivera MAW -> MED)
  if (family === 'finger' && completedSessionCount >= 10) {
    const keepLabel = loadKg !== null ? formatSignedKg(loadKg) : undefined;
    const isMinEdge = desc.id.toLowerCase().includes('min_edge');
    return {
      action: 'rotate_stimulus',
      badgeLabel: `Rotar estímulo (${completedSessionCount} ses.)`,
      deltaSummary: isMinEdge
        ? 'Cambiar MED → MAW 18–20 mm o agarre abierto/pinza'
        : 'Cambiar MAW → MED (regleta mínima) o ángulo de agarre',
      rationale: `Has alcanzado ${completedSessionCount} sesiones en este protocolo de dedos (umbral ≥10 sesiones de consolidación, Feehally p. 146). Rota el estímulo (MAW → MED o cambio de agarre/protocolo) para seguir progresando sin estancamiento.`,
      citation: 'Feehally p. 146 (Regla 10 sesiones) · Consuegra p. 124 (MAW → MED)',
      basedOnLogAt: log.loggedAt,
      lastRpe: log.rpe,
      lastPain: maxPain,
      lastLoadUsed: loadUsed,
      suggestedTargetKg: loadKg ?? undefined,
      suggestedTargetLabel: keepLabel,
      rotationRecommended: true,
      sessionCount: completedSessionCount,
    };
  }

  // 1c. HIATUS > 14 DAYS -> 2-SESSION RE-ACCLIMATIZATION GATE before allowing +kg progression
  const isLoadBearingKg = family === 'finger' || family === 'pull_strength' || loadKg !== null;
  if (isLoadBearingKg && daysSinceLatest > 14) {
    const keepLabel = loadKg !== null ? formatSignedKg(loadKg) : undefined;
    return {
      action: 'maintain',
      badgeLabel: 'Reaclimatar (0/2)',
      deltaSummary: keepLabel
        ? `Mantener ${keepLabel} (reaclimatar tras ${Math.floor(daysSinceLatest)} d)`
        : `Mantener carga (reaclimatar tras ${Math.floor(daysSinceLatest)} d)`,
      rationale: `Llevas ${Math.floor(daysSinceLatest)} días (>14 días) sin registrar este protocolo. Completa 2 sesiones limpias de reaclimatación tendinosa antes de volver a subir +kg.`,
      citation: 'Climbing Bible pp. 515–516, 526 · House & Johnston p. 225',
      basedOnLogAt: log.loggedAt,
      lastRpe: log.rpe,
      lastPain: maxPain,
      lastLoadUsed: loadUsed,
      suggestedTargetKg: loadKg ?? undefined,
      suggestedTargetLabel: keepLabel,
      reacclimatizationPending: true,
      sessionCount: completedSessionCount,
    };
  }

  if (isLoadBearingKg && prevMatch !== null && gapBeforeLatestDays > 14) {
    const keepLabel = loadKg !== null ? formatSignedKg(loadKg) : undefined;
    return {
      action: 'maintain',
      badgeLabel: 'Reaclimatar (1/2)',
      deltaSummary: keepLabel
        ? `Mantener ${keepLabel} (reaclimatar 1/2 tras parón)`
        : 'Mantener carga (reaclimatar 1/2 tras parón)',
      rationale: `1ª sesión de vuelta tras un parón de ${Math.floor(gapBeforeLatestDays)} días (>14 días). Completa una 2ª sesión limpia de reaclimatación antes de subir +kg.`,
      citation: 'Climbing Bible pp. 515–516, 526 · House & Johnston p. 225',
      basedOnLogAt: log.loggedAt,
      lastRpe: log.rpe,
      lastPain: maxPain,
      lastLoadUsed: loadUsed,
      suggestedTargetKg: loadKg ?? undefined,
      suggestedTargetLabel: keepLabel,
      reacclimatizationPending: true,
      sessionCount: completedSessionCount,
    };
  }

  // 2. GRADE C -> MAINTAIN (never progress on Grade C!)
  if (flatGradeC) {
    const keepLabel = loadKg !== null ? formatSignedKg(loadKg) : undefined;
    return {
      action: 'maintain',
      badgeLabel: 'Mantener',
      deltaSummary: keepLabel ? `Mantener ${keepLabel} (nota C)` : 'Mantener carga y series actuales',
      rationale:
        'Sesión plana (Nota C) en el último registro: consolida sin subir carga hasta recuperar sensación A/B.',
      citation: 'House & Johnston pp. 95–96 (Escala A–F)',
      basedOnLogAt: log.loggedAt,
      lastRpe: log.rpe,
      lastPain: maxPain,
      lastLoadUsed: loadUsed,
      suggestedTargetKg: loadKg ?? undefined,
      suggestedTargetLabel: keepLabel,
    };
  }

  // 3. PROGRESS CANDIDATE: RPE <= 8.5, completed sets, pain <= 1/10, Grade A/B (not C/D/F)
  if (log.rpe <= 8.5 && completed && maxPain <= 1) {

    // 3a. Physiological ceiling check (<= +60% BW and <= +60 kg)
    if (loadKg !== null && loadKg >= maxAddedKg) {
      const capLabel = formatSignedKg(maxAddedKg);
      return {
        action: 'maintain',
        badgeLabel: 'Techo seguro',
        deltaSummary:
          family === 'finger'
            ? `Techo ${capLabel} (≤+60% PC) · pasar a -2 mm regleta`
            : `Techo ${capLabel} (≤+60% PC) · variar estímulo`,
        rationale: `Has alcanzado el techo fisiológico seguro (${capLabel}, ≤+60% PC / máx +60 kg). Prioriza menor regleta, tiempo bajo tensión o transferencia a pared en lugar de añadir más lastre.`,
        citation: 'Consuegra pp. 142–150 · Eva López (MAW/MED)',
        basedOnLogAt: log.loggedAt,
        lastRpe: log.rpe,
        lastPain: maxPain,
        lastLoadUsed: loadUsed,
        suggestedTargetKg: maxAddedKg,
        suggestedTargetLabel: capLabel,
        ceilingReached: true,
      };
    }

    // 3b. 2-session consolidation gate before bumping +kg (Feehally / Eva López)
    if (isLoadBearingKg) {
      const prev = matches[1] || null;
      const prevClean = prev ? isCleanForConsolidation(prev) : false;
      const sameOrConsolidatedLoad =
        prev !== null &&
        prevClean &&
        (loadKg === null || prev.loadKg === null || Math.abs(loadKg - prev.loadKg) <= 1.0 || loadKg < prev.loadKg);

      if (!sameOrConsolidatedLoad) {
        const keepLabel = loadKg !== null ? formatSignedKg(loadKg) : undefined;
        return {
          action: 'maintain',
          badgeLabel: 'Consolidar (1/2)',
          deltaSummary: keepLabel
            ? `Mantener ${keepLabel} (consolidar 1/2 sesiones)`
            : 'Mantener carga (consolidar 1/2 sesiones)',
          rationale: `1 sesión limpia registrada (RPE ${log.rpe}/10, dolor ${maxPain}/10). Completa una 2ª sesión sólida en la misma carga antes de subir +kg (regla de consolidación 2 sesiones).`,
          citation: 'Feehally · Eva López (MAW 18mm · consolidación 2 sesiones)',
          basedOnLogAt: log.loggedAt,
          lastRpe: log.rpe,
          lastPain: maxPain,
          lastLoadUsed: loadUsed,
          suggestedTargetKg: loadKg ?? undefined,
          suggestedTargetLabel: keepLabel,
          consolidationPending: true,
        };
      }
    }

    // Compute concrete micro-step and numeric suggested target kg
    const highLoadZone = loadKg !== null && safeBw + loadKg >= safeBw * 1.5;
    const stepKg =
      family === 'finger'
        ? highLoadZone
          ? 1
          : 1.5
        : family === 'pull_strength'
          ? highLoadZone
            ? 1
            : 2.5
          : 1.5;

    let suggestedTargetKg: number | undefined;
    let suggestedTargetLabel: string | undefined;
    if (loadKg !== null && (family === 'finger' || family === 'pull_strength')) {
      suggestedTargetKg = Math.min(maxAddedKg, Math.round((loadKg + stepKg) * 2) / 2);
      suggestedTargetLabel = formatSignedKg(suggestedTargetKg);
    }

    let deltaSummary = '+1 paso en pared / +1 subgrado';
    let citation = 'Hörst pp. 240–248 · Hague & Hunter pp. 291–307';

    if (family === 'finger') {
      deltaSummary = suggestedTargetLabel
        ? `+${stepKg} kg → ${suggestedTargetLabel} (o -2 mm regleta)`
        : '+1–2 kg (o -2 mm regleta)';
      citation = 'Consuegra pp. 142–150 · Eva López (MAW 18mm)';
    } else if (family === 'pull_strength') {
      deltaSummary = suggestedTargetLabel
        ? `+${stepKg} kg → ${suggestedTargetLabel} (o +1 rep limpia VL20)`
        : '+2.5 kg (o +1 rep limpia VL20)';
      citation = 'House & Johnston pp. 267–277 · Consuegra pp. 31–32';
    }

    return {
      action: 'progress',
      badgeLabel: 'Subir carga',
      deltaSummary,
      rationale: isLoadBearingKg
        ? `2 sesiones limpias consolidadas (RPE ${log.rpe}/10, dolor ${maxPain}/10). Listo para microprogresión${suggestedTargetLabel ? ` a ${suggestedTargetLabel}` : ''}.`
        : `Última sesión completada con margen (RPE ${log.rpe}/10, dolor ${maxPain}/10). Listo para progresar.`,
      citation,
      basedOnLogAt: log.loggedAt,
      lastRpe: log.rpe,
      lastPain: maxPain,
      lastLoadUsed: loadUsed,
      suggestedTargetKg,
      suggestedTargetLabel,
    };
  }

  // 4. MAINTAIN: RPE 9-9.5 with no/minimal pain, incomplete sets, or mild pain (2/10)
  const keepLabel = loadKg !== null ? formatSignedKg(loadKg) : undefined;
  const maintainReason = !completed
    ? 'No se completaron todas las series en la última sesión.'
    : maxPain === 2
      ? 'Molestia leve (2/10) en la última sesión: consolida sin añadir carga.'
      : `Esfuerzo alto en la última sesión (RPE ${log.rpe}/10, zona 9–9.5): mantén carga hasta bajar a RPE ≤8.5 con técnica limpia.`;

  return {
    action: 'maintain',
    badgeLabel: 'Mantener',
    deltaSummary: keepLabel ? `Mantener ${keepLabel}` : 'Mantener carga y series actuales',
    rationale: maintainReason,
    citation: 'House & Johnston pp. 267–277 · Consuegra pp. 31–32 (VL20 / RIR 2–3)',
    basedOnLogAt: log.loggedAt,
    lastRpe: log.rpe,
    lastPain: maxPain,
    lastLoadUsed: loadUsed,
    suggestedTargetKg: loadKg ?? undefined,
    suggestedTargetLabel: keepLabel,
  };
}

export function getProgressionBadgeClasses(action: LiveProgressionAction): string {
  switch (action) {
    case 'progress':
      return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    case 'deload':
      return 'border-rose-300 bg-rose-50 text-rose-900';
    case 'rotate_stimulus':
      return 'border-violet-300 bg-violet-50 text-violet-900';
    case 'maintain':
      return 'border-amber-300 bg-amber-50 text-amber-900';
    case 'routine':
      return 'border-slate-200 bg-slate-50 text-slate-500';
    case 'baseline':
    default:
      return 'border-slate-200 bg-slate-50 text-slate-600';
  }
}
