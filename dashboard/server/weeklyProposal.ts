import { computeProgressionReport } from './progression.js';
import type {
  ClimberProfile,
  MacrocyclePlan,
  ProtocolV2,
  SessionBlock,
  SessionLog,
  WeeklyAdjustmentProposal,
  WeeklyCheckIn,
  WeeklyProposalChange,
  WeeklyProposalTrigger,
} from './types.js';
import { runPlanValidator } from './validatorRunner.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const FINGER_LOAD_CATEGORIES = new Set(['finger_max', 'finger_pe', 'finger_aerobic']);
const PULL_LOAD_CATEGORIES = new Set(['pull_max']);
const HIGH_TENDON_CATEGORIES = new Set(['finger_max', 'finger_pe', 'campus', 'power_boulder']);

function getLoadCeilingKg(category: string, bodyWeightKg: number): number {
  const bw = Math.max(40, Math.min(120, Number.isFinite(bodyWeightKg) ? bodyWeightKg : 70));
  if (FINGER_LOAD_CATEGORIES.has(category)) {
    return Math.min(50, Math.round(bw * 0.6 * 10) / 10);
  }
  if (PULL_LOAD_CATEGORIES.has(category)) {
    return Math.min(60, Math.round(bw * 0.75 * 10) / 10);
  }
  return Math.min(80, Math.round(bw * 10) / 10);
}

function roundHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

function formatSignedKg(val: number): string {
  return val >= 0 ? `+${val} kg` : `${val} kg`;
}

function extractKgFromText(text?: string | null): number | null {
  if (!text) return null;
  const m = text.match(/([+-]?\d+(?:[.,]\d+)?)\s*kg\b/i);
  if (!m) return null;
  const parsed = Number(m[1].replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function resolveBlockLoadKg(block: SessionBlock): number | null {
  if (typeof block.addedWeightKg === 'number' && Number.isFinite(block.addedWeightKg)) {
    return block.addedWeightKg;
  }
  return extractKgFromText(block.intensityPrescription);
}

function syncLoadInPrescription(prescription: string, nextKg: number): string {
  const signed = formatSignedKg(nextKg);
  if (/([+-]?\d+(?:[.,]\d+)?)\s*kg\b/i.test(prescription)) {
    return prescription.replace(/([+-]?\d+(?:[.,]\d+)?)\s*kg\b/i, signed);
  }
  return `${prescription} (${signed})`;
}

function recalcSessionAndWeek(plan: MacrocyclePlan): void {
  for (const wk of plan.microcycles) {
    for (const sess of wk.sessions) {
      const blocksSum = sess.blocks.reduce((acc, b) => acc + (b.durationMinutes || 0), 0);
      if (blocksSum > 0) {
        sess.durationMinutes = Math.round(blocksSum);
      }
      sess.plannedLoad = Math.round(sess.durationMinutes * sess.targetRpe);
    }
    wk.targetLoad = wk.sessions.reduce((acc, s) => acc + s.plannedLoad, 0);
  }
}

function buildPrehabBlockFromProtocol(
  proto: ProtocolV2 | undefined,
  fallbackId: string,
  durationMinutes: number,
  reasonNote: string
): SessionBlock {
  if (proto) {
    return {
      protocolId: proto.id,
      name: proto.name,
      domain: proto.domain,
      category: proto.category,
      energySystem: proto.energySystem,
      durationMinutes: Math.max(10, Math.min(25, Math.round(durationMinutes))),
      sets: proto.sets ?? 2,
      reps: proto.reps ?? '2x12',
      intensityPrescription: `Sin dolor (<=2/10) · ${reasonNote}`,
      gripTypes: ['open_hand'],
      coachingCues: [...(proto.coachingCues ?? []), reasonNote],
      citations: proto.citations,
      sessionPlacement: 'cooldown',
    };
  }
  return {
    protocolId: fallbackId,
    name: 'Descarga y movilidad articular controlada',
    domain: 'mobility',
    category: 'antagonist_prehab',
    energySystem: 'recovery',
    durationMinutes: Math.max(10, Math.min(25, Math.round(durationMinutes))),
    sets: 2,
    reps: '2x12',
    intensityPrescription: `Sin dolor (<=2/10) · ${reasonNote}`,
    gripTypes: ['open_hand'],
    coachingCues: [reasonNote],
    citations: [
      {
        sourceId: 'book_01_climbing_bible_technical',
        chapter: 'Ch. 5: Injury Prevention & Load Management',
        pages: '523-524, 534',
        rationale: 'Descarga ante dolor clinico >=4/10',
      },
    ],
    sessionPlacement: 'cooldown',
  };
}

function pickRehabProtocolId(
  maxFinger: number,
  maxElbow: number,
  maxShoulder: number
): string {
  if (maxFinger >= maxElbow && maxFinger >= maxShoulder) {
    return 'tendon_glides_lumbricals';
  }
  if (maxElbow >= maxShoulder) {
    return 'antagonist_wrist_forearm';
  }
  return 'shoulder_scapular_prehab';
}

export interface GenerateWeeklyProposalOptions {
  referenceDate?: Date;
  skipValidation?: boolean;
}

/**
 * Generates a reviewable next-week adjustment proposal from recent logs & check-ins.
 * NEVER mutates `plan`; returns a deep-cloned `candidatePlan`, explicit `changes[]`
 * ("what changes and why" with scientific citations), and `validar_plan.py` preview.
 */
export function generateWeeklyAdjustmentProposal(
  plan: MacrocyclePlan,
  profile: ClimberProfile,
  logs: SessionLog[],
  checkins: WeeklyCheckIn[],
  protocolos: ProtocolV2[],
  options: GenerateWeeklyProposalOptions = {}
): WeeklyAdjustmentProposal | null {
  if (!plan || !Array.isArray(plan.microcycles) || plan.microcycles.length === 0) {
    return null;
  }

  const protoMap = new Map<string, ProtocolV2>(protocolos.map((p) => [p.id, p]));
  const planLogs = logs
    .filter((l) => !l.planId || l.planId === 'active_plan' || l.planId === plan.id)
    .slice()
    .sort((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt));

  if (planLogs.length === 0 && checkins.length === 0) {
    return null;
  }

  const latestLogMs = planLogs.reduce((mx, l) => {
    const t = Date.parse(l.loggedAt);
    return Number.isFinite(t) && t > mx ? t : mx;
  }, 0);
  const refDate = options.referenceDate ?? (latestLogMs > 0 ? new Date(latestLogMs) : new Date());
  const refMs = refDate.getTime();
  const refYmd = refDate.toISOString().slice(0, 10);

  const recent7dLogs = planLogs.filter((l) => {
    const t = Date.parse(l.loggedAt);
    if (!Number.isFinite(t)) return true;
    const diffDays = (refMs - t) / DAY_MS;
    return diffDays >= -0.5 && diffDays <= 7.5;
  });

  const maxLoggedWeek = planLogs.reduce(
    (mx, l) => Math.max(mx, Math.max(1, Math.min(plan.totalWeeks, l.weekNumber || 1))),
    1
  );
  const targetWeekNumber = Math.min(plan.totalWeeks, maxLoggedWeek < plan.totalWeeks ? maxLoggedWeek + 1 : maxLoggedWeek);

  const maxFingerPain7d = recent7dLogs.reduce((m, l) => Math.max(m, l.fingerPain ?? 0), 0);
  const maxElbowPain7d = recent7dLogs.reduce((m, l) => Math.max(m, l.elbowPain ?? 0), 0);
  const maxShoulderPain7d = recent7dLogs.reduce((m, l) => Math.max(m, l.shoulderPain ?? 0), 0);
  const maxOtherPain7d = recent7dLogs.reduce((m, l) => Math.max(m, l.lowerBackKneePain ?? 0), 0);
  const maxAnyPain7d = Math.max(maxFingerPain7d, maxElbowPain7d, maxShoulderPain7d, maxOtherPain7d);

  const pain24hFailed =
    recent7dLogs.some(
      (l) => l.painBackToBaseline24h === false || (typeof l.pain24hFollowUp === 'number' && l.pain24hFollowUp >= 3)
    ) ||
    checkins.slice(-1).some((c) => c.pain24hIssues === true);

  const sleepVals = recent7dLogs
    .map((l) => l.sleepHoursLastNight)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  const latestCheckIn = checkins.length > 0 ? checkins[checkins.length - 1] : null;
  if (
    sleepVals.length === 0 &&
    typeof latestCheckIn?.sleepAvgHours === 'number' &&
    latestCheckIn.sleepAvgHours > 0
  ) {
    sleepVals.push(latestCheckIn.sleepAvgHours);
  }
  const avgSleepHours7d =
    sleepVals.length > 0
      ? Math.round((sleepVals.reduce((s, v) => s + v, 0) / sleepVals.length) * 10) / 10
      : null;
  const minSleepHours7d = sleepVals.length > 0 ? Math.min(...sleepVals) : null;

  const recentGradesAF = recent7dLogs
    .map((l) => l.sessionGrade)
    .filter((g): g is NonNullable<SessionLog['sessionGrade']> => Boolean(g));
  const hasDFGrade =
    recentGradesAF.some((g) => g === 'D' || g === 'F') ||
    latestCheckIn?.overallGradeAF === 'D' ||
    latestCheckIn?.overallGradeAF === 'F';
  let consecutiveC = 0;
  let maxConsecutiveC = 0;
  for (const g of recentGradesAF) {
    if (g === 'C') {
      consecutiveC += 1;
      maxConsecutiveC = Math.max(maxConsecutiveC, consecutiveC);
    } else {
      consecutiveC = 0;
    }
  }

  // Secondary ACWR signal (with Impellizzeri 2020 caveat)
  const datedLoads = planLogs
    .map((l) => ({
      ms: Date.parse(l.loggedAt),
      srpe: l.srpeLoad ?? Math.round((l.actualDurationMinutes || 0) * (l.rpe || 0)),
    }))
    .filter((x) => Number.isFinite(x.ms));
  let acwr: number | null = null;
  if (datedLoads.length >= 4) {
    const spanDays = (refMs - datedLoads[0].ms) / DAY_MS;
    if (spanDays >= 14) {
      const acute7d = datedLoads
        .filter((x) => refMs - x.ms >= 0 && refMs - x.ms < 7 * DAY_MS)
        .reduce((s, x) => s + x.srpe, 0);
      const effectiveWeeks = spanDays < 21 ? Math.min(4, Math.max(1, Math.floor(spanDays / 7) + 1)) : 4;
      const chronic28d =
        datedLoads
          .filter((x) => refMs - x.ms >= 0 && refMs - x.ms < 28 * DAY_MS)
          .reduce((s, x) => s + x.srpe, 0) / effectiveWeeks;
      if (chronic28d > 0) {
        acwr = Math.round((acute7d / chronic28d) * 100) / 100;
      }
    }
  }

  const candidatePlan: MacrocyclePlan = JSON.parse(JSON.stringify(plan)) as MacrocyclePlan;
  const triggers: WeeklyProposalTrigger[] = [];
  const changes: WeeklyProposalChange[] = [];
  let changeCounter = 0;
  const pushChange = (c: Omit<WeeklyProposalChange, 'id'>) => {
    changeCounter += 1;
    changes.push({ id: `chg_${changeCounter}`, ...c });
  };

  const targetWeek = candidatePlan.microcycles.find((m) => m.weekNumber === targetWeekNumber);
  if (!targetWeek) return null;
  const targetMeso = candidatePlan.mesocycles.find((m) => m.id === targetWeek.mesocycleId);

  const completedSessionIds = new Set(
    planLogs.filter((l) => l.status !== 'skipped').map((l) => l.sessionId)
  );
  const bwKg = profile.bodyWeightKg ?? 70;

  // Baseline finger load from recent/prior logs + completed/prior sessions
  const baselineFingerByPid = new Map<string, number>();
  let baselineFingerOverall: number | null = null;
  for (const log of planLogs) {
    for (const ex of log.exerciseEntries ?? []) {
      const pid = ex.protocolId || '';
      const proto = protoMap.get(pid);
      if (proto && FINGER_LOAD_CATEGORIES.has(proto.category)) {
        const kg = extractKgFromText(ex.loadUsed);
        if (kg !== null) {
          baselineFingerByPid.set(pid, kg);
          baselineFingerOverall = kg;
        }
      }
    }
    if (typeof log.addedWeightKg === 'number' && Number.isFinite(log.addedWeightKg)) {
      baselineFingerOverall = log.addedWeightKg;
    }
  }
  for (const wk of candidatePlan.microcycles) {
    if (wk.weekNumber > maxLoggedWeek) continue;
    for (const sess of wk.sessions) {
      if (wk.weekNumber === maxLoggedWeek && !completedSessionIds.has(sess.id)) continue;
      for (const blk of sess.blocks) {
        const cat = blk.category || protoMap.get(blk.protocolId)?.category || '';
        if (FINGER_LOAD_CATEGORIES.has(cat)) {
          const kg = resolveBlockLoadKg(blk);
          if (kg !== null) {
            if (!baselineFingerByPid.has(blk.protocolId)) {
              baselineFingerByPid.set(blk.protocolId, kg);
            }
            if (baselineFingerOverall === null) baselineFingerOverall = kg;
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------
  // PRIORITY 1: Clinical pain >= 4/10 in last 7 days
  // ------------------------------------------------------------------
  if (maxAnyPain7d >= 4) {
    const painCite = [
      'book_01_climbing_bible_technical pp. 523-524, 534',
      'book_05_training_for_climbing pp. 349, 563, 601',
      'ehiogu_2023 (DOI 10.1016/j.ptsp.2023.01.007)',
      'Silbernagel et al. 2007 (AJSM, DOI 10.1177/0363546506298279)',
      'Criterio operativo: ventana clínica fija de 7 días y recorte de volumen -35%',
    ];
    triggers.push({
      code: 'PAIN_HIGH_7D',
      severity: 'danger',
      title: `Dolor clínico >=4/10 en los últimos 7 días (máx. ${maxAnyPain7d}/10)`,
      evidence: `Dedos ${maxFingerPain7d}/10 · Codo ${maxElbowPain7d}/10 · Hombro ${maxShoulderPain7d}/10 · Otros ${maxOtherPain7d}/10.`,
      citations: painCite,
    });

    const rehabProtoId = pickRehabProtocolId(maxFingerPain7d, maxElbowPain7d, maxShoulderPain7d);
    const rehabProto = protoMap.get(rehabProtoId);

    // Strip highTendonLoad on targetWeek AND all remaining uncompleted sessions so validar_plan.py Rule (d) passes
    for (const wk of candidatePlan.microcycles) {
      if (wk.weekNumber < maxLoggedWeek) continue;
      let weekTouched = false;
      for (const sess of wk.sessions) {
        if (wk.weekNumber === maxLoggedWeek && completedSessionIds.has(sess.id)) continue;
        const hasHtlBlock = sess.blocks.some(
          (b) =>
            HIGH_TENDON_CATEGORIES.has(b.category) ||
            Boolean(protoMap.get(b.protocolId)?.highTendonLoad)
        );
        const isTargetWeek = wk.weekNumber === targetWeekNumber;
        if (!sess.highTendonLoad && !hasHtlBlock && !isTargetWeek) continue;

        if (sess.highTendonLoad || hasHtlBlock) {
          const prevFlag = String(sess.highTendonLoad);
          sess.highTendonLoad = false;
          weekTouched = true;
          pushChange({
            weekNumber: wk.weekNumber,
            sessionId: sess.id,
            sessionTitle: sess.title,
            field: 'highTendonLoad',
            before: prevFlag,
            after: 'false',
            reason: `Dolor >=4/10 en los últimos 7 días (máx. ${maxAnyPain7d}/10): se retira carga tendinosa alta para proteger tejido y cumplir la regla clínica.`,
            citations: painCite,
          });

          const nextBlocks: SessionBlock[] = [];
          let addedRehab = false;
          for (const blk of sess.blocks) {
            const p = protoMap.get(blk.protocolId);
            const isHtl = HIGH_TENDON_CATEGORIES.has(blk.category) || Boolean(p?.highTendonLoad);
            if (isHtl) {
              if (!addedRehab) {
                const replacement = buildPrehabBlockFromProtocol(
                  rehabProto,
                  rehabProtoId,
                  Math.max(12, Math.round(blk.durationMinutes * 0.65)),
                  `Sustitución por dolor ${maxAnyPain7d}/10`
                );
                nextBlocks.push(replacement);
                addedRehab = true;
                pushChange({
                  weekNumber: wk.weekNumber,
                  sessionId: sess.id,
                  sessionTitle: sess.title,
                  protocolId: blk.protocolId,
                  field: 'blocks',
                  before: `${blk.name} (${blk.protocolId}, ${blk.durationMinutes} min)`,
                  after: `${replacement.name} (${replacement.protocolId}, ${replacement.durationMinutes} min)`,
                  reason: `Sustituir estímulo de alta tensión tendinosa por descarga/prehab específica sin dolor (<=2/10).`,
                  citations: painCite,
                });
              } else {
                pushChange({
                  weekNumber: wk.weekNumber,
                  sessionId: sess.id,
                  sessionTitle: sess.title,
                  protocolId: blk.protocolId,
                  field: 'blocks',
                  before: `${blk.name} (${blk.protocolId}, ${blk.durationMinutes} min)`,
                  after: 'Eliminado temporalmente por descarga clínica',
                  reason: `Evitar acumulación de tensión tendinosa mientras persiste dolor >=4/10.`,
                  citations: painCite,
                });
              }
            } else {
              nextBlocks.push(blk);
            }
          }
          sess.blocks = nextBlocks;
        }

        if (isTargetWeek && sess.targetRpe > 5) {
          const prevRpe = sess.targetRpe;
          sess.targetRpe = 5;
          weekTouched = true;
          pushChange({
            weekNumber: wk.weekNumber,
            sessionId: sess.id,
            sessionTitle: sess.title,
            field: 'targetRpe',
            before: `RPE ${prevRpe}/10`,
            after: 'RPE 5/10',
            reason: `Limitar intensidad subjetiva a RPE <=5/10 durante la semana de descarga clínica.`,
            citations: painCite,
          });
        }
      }
      if (wk.weekNumber === targetWeekNumber && weekTouched && !wk.isDeload) {
        wk.isDeload = true;
      }
    }
  }
  // ------------------------------------------------------------------
  // PRIORITY 2: Moderate pain 3/10 OR 24h pain rule failed
  // ------------------------------------------------------------------
  else if (maxAnyPain7d >= 3 || pain24hFailed) {
    const modCite = [
      'book_01_climbing_bible_technical pp. 523-524, 534',
      'ehiogu_2023 (DOI 10.1016/j.ptsp.2023.01.007)',
      'Silbernagel et al. 2007 (AJSM, DOI 10.1177/0363546506298279)',
      'Criterio operativo: descarga -10% (mín. -2.5 kg), -1 serie y bloqueo de subidas de dedos',
    ];
    triggers.push({
      code: pain24hFailed ? 'PAIN_24H_RULE_FAILED' : 'PAIN_MODERATE_3_7D',
      severity: 'warning',
      title: pain24hFailed
        ? 'Fallo de la Regla de 24 h (dolor no volvió a baseline)'
        : `Dolor moderado 3/10 en últimos 7 días (dedos ${maxFingerPain7d}/10, codo ${maxElbowPain7d}/10, hombro ${maxShoulderPain7d}/10)`,
      evidence: `Umbral de seguridad tendinosa >2/10 excedido: se congela toda subida de carga en dedos y se aplica descarga técnica en semana ${targetWeekNumber}.`,
      citations: modCite,
    });

    for (const wk of candidatePlan.microcycles) {
      if (wk.weekNumber < maxLoggedWeek) continue;
      const isTargetWeek = wk.weekNumber === targetWeekNumber;
      for (const sess of wk.sessions) {
        if (wk.weekNumber === maxLoggedWeek && completedSessionIds.has(sess.id)) continue;
        for (const blk of sess.blocks) {
          const cat = blk.category || protoMap.get(blk.protocolId)?.category || '';
          if (!FINGER_LOAD_CATEGORIES.has(cat)) continue;

          const currentKg = resolveBlockLoadKg(blk);
          const baseKg =
            baselineFingerByPid.get(blk.protocolId) ?? baselineFingerOverall ?? currentKg;

          if (isTargetWeek && currentKg !== null) {
            const cutKg = Math.max(2.5, roundHalf(Math.abs(currentKg) * 0.1));
            const reducedKg = roundHalf(Math.min(baseKg ?? currentKg, currentKg) - cutKg);
            const prevLabel = formatSignedKg(currentKg);
            blk.addedWeightKg = reducedKg;
            blk.intensityPrescription = syncLoadInPrescription(blk.intensityPrescription, reducedKg);
            pushChange({
              weekNumber: wk.weekNumber,
              sessionId: sess.id,
              sessionTitle: sess.title,
              protocolId: blk.protocolId,
              field: 'addedWeightKg',
              before: prevLabel,
              after: formatSignedKg(reducedKg),
              reason: `Dolor 3/10 o regla 24 h activada: reducción del ~10% (mín. -2.5 kg) respecto a baseline para aliviar estrés en poleas/tendones.`,
              citations: modCite,
            });
          } else if (!isTargetWeek && currentKg !== null && baseKg !== null && currentKg > baseKg) {
            // Clamp later weeks so remaining finger load never rises above baseline while 3/10 pain is active
            const prevLabel = formatSignedKg(currentKg);
            blk.addedWeightKg = baseKg;
            blk.intensityPrescription = syncLoadInPrescription(blk.intensityPrescription, baseKg);
            pushChange({
              weekNumber: wk.weekNumber,
              sessionId: sess.id,
              sessionTitle: sess.title,
              protocolId: blk.protocolId,
              field: 'addedWeightKg',
              before: prevLabel,
              after: formatSignedKg(baseKg),
              reason: `Congelar subida de carga de dedos sobre baseline (${formatSignedKg(baseKg)}) hasta resolver molestia 3/10.`,
              citations: modCite,
            });
          }

          if (isTargetWeek && typeof blk.sets === 'number' && blk.sets > 2) {
            const prevSets = blk.sets;
            blk.sets = Math.max(2, blk.sets - 1);
            pushChange({
              weekNumber: wk.weekNumber,
              sessionId: sess.id,
              sessionTitle: sess.title,
              protocolId: blk.protocolId,
              field: 'sets',
              before: `${prevSets} series`,
              after: `${blk.sets} series`,
              reason: `Reducir volumen de dedos (-1 serie) para recuperar tolerancia tendinosa sin perder estímulo neuromuscular.`,
              citations: modCite,
            });
          }
        }
      }
    }
  }
  // ------------------------------------------------------------------
  // PRIORITY 3: Sleep deficit (<6.5h) OR acute fatigue (D/F or >=3 C) OR ACWR > 1.35
  // ------------------------------------------------------------------
  else if (
    (avgSleepHours7d !== null && avgSleepHours7d < 6.5) ||
    (minSleepHours7d !== null && minSleepHours7d < 6.0) ||
    hasDFGrade ||
    maxConsecutiveC >= 3 ||
    (acwr !== null && acwr > 1.35)
  ) {
    const sleepLow =
      (avgSleepHours7d !== null && avgSleepHours7d < 6.5) ||
      (minSleepHours7d !== null && minSleepHours7d < 6.0);
    const fatigueHigh = hasDFGrade || maxConsecutiveC >= 3;
    const acwrHigh = acwr !== null && acwr > 1.35;

    const recoveryCitations: string[] = [];
    if (sleepLow) {
      recoveryCitations.push(
        'Walsh et al. 2021 (BJSM, DOI 10.1136/bjsports-2020-102025: <7 h habitual aumenta susceptibilidad a enfermedad)',
        'Milewski et al. 2014 (J Pediatr Orthop, PMID 25028798: <8 h en adolescentes asoció 1.7x lesiones; extrapolación conservadora)',
        'Criterio operativo: alerta <6.5 h/noche y recorte -20% volumen / -1 RPE'
      );
      triggers.push({
        code: 'SLEEP_DEFICIT_7D',
        severity: 'warning',
        title: `Déficit de sueño en últimos 7 días (media ${avgSleepHours7d ?? minSleepHours7d} h, mín. ${minSleepHours7d ?? avgSleepHours7d} h)`,
        evidence: `Sueño por debajo del umbral operativo de 6.5 h/noche; se recorta volumen e intensidad de la semana ${targetWeekNumber}.`,
        citations: recoveryCitations.slice(),
      });
    }
    if (fatigueHigh) {
      const fCite = ['book_07_new_alpinism pp. 95-96 (escala A-F de fatiga)'];
      recoveryCitations.push(...fCite);
      triggers.push({
        code: hasDFGrade ? 'FATIGUE_GRADE_DF' : 'FATIGUE_CONSECUTIVE_C',
        severity: 'warning',
        title: hasDFGrade
          ? `Fatiga aguda detectada (sesión D/F en escala A–F)`
          : `${maxConsecutiveC} sesiones consecutivas con nota C`,
        evidence: `Notas recientes: [${recentGradesAF.join(', ')}]. House & Johnston recomiendan reducir volumen o insertar descarga.`,
        citations: fCite,
      });
    }
    if (acwrHigh) {
      const aCite = [
        'book_01_climbing_bible_technical pp. 517-519; gabbett_2016',
        'Nota metodológica: Impellizzeri et al. 2020 (IJSPP, PMID 32502973) advierte acoplamiento matemático del ACWR; usado solo como señal secundaria revisable.',
      ];
      recoveryCitations.push(...aCite);
      triggers.push({
        code: 'ACWR_ADVISORY_HIGH',
        severity: 'info',
        title: `Señal secundaria de pico de carga (ACWR ${acwr})`,
        evidence: `Ratio carga aguda/crónica >1.35. Se propone suavizar el volumen de la semana ${targetWeekNumber} sujeto a tu aprobación.`,
        citations: aCite,
      });
    }

    for (const sess of targetWeek.sessions) {
      if (sess.sessionType === 'mobility_recovery') continue;
      let trimmedBlock = false;
      for (const blk of sess.blocks) {
        if (blk.category === 'warmup') continue;
        if (typeof blk.sets === 'number' && blk.sets >= 4) {
          const prevSets = blk.sets;
          blk.sets = blk.sets - 1;
          trimmedBlock = true;
          pushChange({
            weekNumber: targetWeek.weekNumber,
            sessionId: sess.id,
            sessionTitle: sess.title,
            protocolId: blk.protocolId,
            field: 'sets',
            before: `${prevSets} series`,
            after: `${blk.sets} series`,
            reason: `Recorte conservador de volumen (-1 serie) por recuperación comprometida (sueño/fatiga/carga).`,
            citations: recoveryCitations,
          });
        } else if (blk.durationMinutes >= 20) {
          const prevDur = blk.durationMinutes;
          blk.durationMinutes = Math.max(15, Math.round(blk.durationMinutes * 0.8));
          trimmedBlock = true;
          pushChange({
            weekNumber: targetWeek.weekNumber,
            sessionId: sess.id,
            sessionTitle: sess.title,
            protocolId: blk.protocolId,
            field: 'durationMinutes',
            before: `${prevDur} min`,
            after: `${blk.durationMinutes} min`,
            reason: `Recorte de volumen ~20% para proteger calidad neuromuscular y recuperación.`,
            citations: recoveryCitations,
          });
        }
      }
      if (sess.targetRpe > 5 && (trimmedBlock || sess.targetRpe >= 7)) {
        const prevRpe = sess.targetRpe;
        sess.targetRpe = Math.max(5, sess.targetRpe - 1);
        pushChange({
          weekNumber: targetWeek.weekNumber,
          sessionId: sess.id,
          sessionTitle: sess.title,
          field: 'targetRpe',
          before: `RPE ${prevRpe}/10`,
          after: `RPE ${sess.targetRpe}/10`,
          reason: `Bajar exigencia objetiva (-1 RPE) para consolidar recuperación antes de volver a progresar.`,
          citations: recoveryCitations,
        });
      }
    }
  }
  // ------------------------------------------------------------------
  // PRIORITY 4: Clean consolidation -> conservative micro-progression
  // ------------------------------------------------------------------
  else if (
    !targetWeek.isDeload &&
    targetMeso?.phaseType !== 'peak_taper' &&
    maxAnyPain7d <= 1 &&
    !pain24hFailed &&
    (avgSleepHours7d === null || avgSleepHours7d >= 7.0)
  ) {
    const cleanRecent = recent7dLogs.filter(
      (l) =>
        l.status === 'completed' &&
        (l.fingerPain ?? 0) <= 1 &&
        (l.elbowPain ?? 0) <= 1 &&
        (l.shoulderPain ?? 0) <= 1 &&
        l.rpe <= 8.5 &&
        (!l.sessionGrade || l.sessionGrade === 'A' || l.sessionGrade === 'B')
    );

    const progReport = computeProgressionReport(plan, planLogs, protocolos, bwKg, refMs);
    const progCite = [
      'book_04_science_of_climbing pp. 31, 124-126',
      'book_02_beastmaking p. 131',
      'lopez_rivera_2012',
      'Criterio operativo: micro-progresión +1.5 kg dedos / +2.5 kg tracción bajo techos +60% PC (50 kg) y +75% PC (60 kg)',
    ];

    if (cleanRecent.length >= 2 || progReport.summary.progressCount > 0) {
      for (const sess of targetWeek.sessions) {
        for (const blk of sess.blocks) {
          const cat = blk.category || protoMap.get(blk.protocolId)?.category || '';
          const isFinger = FINGER_LOAD_CATEGORIES.has(cat);
          const isPull = PULL_LOAD_CATEGORIES.has(cat);
          if (!isFinger && !isPull) continue;

          const currentKg = resolveBlockLoadKg(blk);
          if (currentKg === null) continue;

          const suggestion = progReport.byProtocol[blk.protocolId];
          const step = isFinger ? 1.5 : 2.5;
          const ceilingKg = getLoadCeilingKg(cat, bwKg);
          const targetKg =
            suggestion?.action === 'progress' && typeof suggestion.recommendedLoadKg === 'number'
              ? Math.min(ceilingKg, roundHalf(suggestion.recommendedLoadKg))
              : Math.min(ceilingKg, roundHalf(currentKg + step));

          if (targetKg > currentKg + 0.01) {
            const prevLabel = formatSignedKg(currentKg);
            blk.addedWeightKg = targetKg;
            blk.intensityPrescription = syncLoadInPrescription(blk.intensityPrescription, targetKg);
            pushChange({
              weekNumber: targetWeek.weekNumber,
              sessionId: sess.id,
              sessionTitle: sess.title,
              protocolId: blk.protocolId,
              field: 'addedWeightKg',
              before: prevLabel,
              after: formatSignedKg(targetKg),
              reason: `Consolidación limpia (${cleanRecent.length} sesiones recientes sin dolor <=1/10, RPE <=8.5${avgSleepHours7d !== null ? `, sueño ${avgSleepHours7d} h` : ''}): micro-progresión segura bajo techo fisiológico (${ceilingKg} kg).`,
              citations: progCite,
            });
          }
        }
      }
      if (changes.length > 0) {
        triggers.push({
          code: 'CLEAN_CONSOLIDATION_PROGRESS',
          severity: 'info',
          title: `Consolidación limpia -> micro-progresión propuesta en semana ${targetWeekNumber}`,
          evidence: `${cleanRecent.length} sesión(es) recientes con dolor <=1/10, RPE <=8.5${avgSleepHours7d !== null ? ` y sueño medio ${avgSleepHours7d} h` : ''}.`,
          citations: progCite,
        });
      }
    }
  }

  recalcSessionAndWeek(candidatePlan);

  const validation = options.skipValidation
    ? undefined
    : runPlanValidator(candidatePlan, profile, logs, { asOf: refYmd });

  const summary =
    changes.length > 0
      ? `Propuesta para Semana ${targetWeekNumber}: ${changes.length} cambio(s) sugerido(s) por ${triggers.map((t) => t.title).join('; ')}. Pendiente de tu aprobación y validación.`
      : `Semana ${targetWeekNumber}: sin cambios necesarios tras revisar los registros recientes (mantener plan actual).`;

  return {
    schemaVersion: 2,
    id: `prop_w${targetWeekNumber}_${Date.now().toString(36)}`,
    planId: plan.id,
    generatedAt: new Date().toISOString(),
    sourceWeekNumber: maxLoggedWeek,
    targetWeekNumber,
    status: 'pending',
    summary,
    metricsSnapshot: {
      logsAnalyzed7d: recent7dLogs.length,
      maxFingerPain7d,
      maxElbowPain7d,
      maxShoulderPain7d,
      maxOtherPain7d,
      avgSleepHours7d,
      minSleepHours7d,
      pain24hFailed,
      recentGradesAF,
      acwr,
    },
    triggers,
    changes,
    candidatePlan,
    validation,
  };
}
