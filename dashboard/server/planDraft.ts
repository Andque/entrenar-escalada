import { parseGradeToIndex, shiftGrade } from './grades.js';
import { computePyramidDiagnostics } from './pyramidDiagnostics.js';
import type {
  CitationRef,
  ClimberProfile,
  ClimberTier,
  InjuryRuleV2,
  MacrocyclePlan,
  Mesocycle,
  Microcycle,
  OutdoorTripRequest,
  PlanDraftContext,
  PlannedSession,
  ProtocolV2,
  SessionBlock,
  SessionLog,
  SessionType,
  WeeklyCheckIn,
} from './types.js';

export type ProtocolDef = ProtocolV2;
export type InjuryRuleDef = InjuryRuleV2;
export type { PlanDraftContext };

const TIER_ORDER: Record<ClimberTier, number> = {
  novice: 0,
  intermediate: 1,
  advanced: 2,
  elite: 3,
};

const DAY_LABELS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const STATIC_MOBILITY_CATS = new Set(['mobility_flexibility', 'mobility', 'mobility_static', 'stretching']);

export function classifyClimberTier(profile: ClimberProfile): ClimberTier {
  const routeIdx = parseGradeToIndex(profile.currentRouteGrade, profile.routeScale);
  const boulderIdx = parseGradeToIndex(profile.currentBoulderGrade, profile.boulderScale);
  const maxIdx = Math.max(routeIdx, boulderIdx);

  if (profile.yearsClimbing < 1.5 || maxIdx <= 7) return 'novice'; // <= 6a+ / 6A+
  // Boulder >= 7C+/8A (Font idx >= 17, V10+) OR Route >= 8b+ (French idx >= 21) -> elite
  if (boulderIdx >= 17 || routeIdx >= 21) return 'elite';
  if (maxIdx >= 14) return 'advanced'; // 7b..8b route or 7B..7C boulder
  return 'intermediate'; // 6b..7a+ route or 6B..7A+ boulder
}

export function isYouthUnder16(profile: ClimberProfile): boolean {
  return (
    profile.ageCategory === 'youth_under_16' ||
    (profile.ageYears !== null && profile.ageYears !== undefined && profile.ageYears < 16)
  );
}

export function isYouth16To18(profile: ClimberProfile): boolean {
  return (
    profile.ageCategory === 'youth_16_18' ||
    (profile.ageYears !== null &&
      profile.ageYears !== undefined &&
      profile.ageYears >= 16 &&
      profile.ageYears < 18)
  );
}

export function isMaster50Plus(profile: ClimberProfile): boolean {
  return (
    profile.ageCategory === 'masters_50_plus' ||
    (profile.ageYears !== null && profile.ageYears !== undefined && profile.ageYears > 50)
  );
}

export function isProtocolAllowed(
  p: ProtocolDef,
  profile: ClimberProfile,
  tier: ClimberTier,
  forbiddenCategories: Set<string>,
  forbiddenProtocolIds: Set<string>
): boolean {
  if (TIER_ORDER[tier] < TIER_ORDER[p.minTier]) return false;
  if (profile.yearsClimbing < p.minYearsClimbing) return false;
  if (forbiddenCategories.has(p.category) || forbiddenProtocolIds.has(p.id)) return false;

  // Enforce protocol-level contraindicatedInjuries for active injuries (critical safety gate!)
  for (const inj of profile.injuries) {
    if (inj.status === 'active' && (p.contraindicatedInjuries ?? []).includes(inj.type)) {
      return false;
    }
  }

  // v2 age & growth-plate guardrails
  if (isYouthUnder16(profile)) {
    if (
      p.ageRestrictions?.youthForbidden ||
      p.category === 'campus' ||
      p.highTendonLoad ||
      p.id === 'limit_bouldering' ||
      p.id === 'board_hard_session' ||
      p.id === 'boulder_4x4_pe' ||
      p.id === 'lockoff_isometric' ||
      p.id === 'weighted_pullups_max'
    ) {
      return false;
    }
    if ((p.ageRestrictions?.minAge ?? 0) >= 16) return false;
  }
  if (isYouth16To18(profile)) {
    if (p.id === 'campus_double_dyno') return false;
    if ((p.ageRestrictions?.minAge ?? 0) >= 18) return false;
  }
  if (
    profile.ageYears !== null &&
    profile.ageYears !== undefined &&
    (p.ageRestrictions?.minAge ?? 0) > profile.ageYears
  ) {
    return false;
  }
  if (isMaster50Plus(profile)) {
    if (
      p.category === 'campus' ||
      p.id === 'one_arm_hang_prog' ||
      p.id === 'rfd_one_arm_levernier' ||
      p.id === 'complex_training_pap_reactive'
    ) {
      return false;
    }
  }

  for (const eq of p.requiredEquipment) {
    if (!profile.equipment.includes(eq)) {
      return false;
    }
  }
  return true;
}

function toBlock(p: ProtocolDef, targetGradeHint?: string, durationOverride?: number): SessionBlock {
  return {
    protocolId: p.id,
    name: p.name,
    domain: p.domain,
    category: p.category,
    energySystem: p.energySystem,
    durationMinutes: durationOverride ?? p.durationMinutes,
    sets: p.sets,
    reps: p.reps,
    workSeconds: p.workSeconds,
    restBetweenRepsSeconds: p.restBetweenRepsSeconds,
    restBetweenSetsSeconds: p.restBetweenSetsSeconds,
    intensityPrescription: p.intensityPrescription,
    edgeSizeMm: p.edgeSizeMm,
    gripTypes: p.gripTypes,
    targetGradeHint,
    coachingCues: p.coachingCues,
    citations: p.citations,
    sessionPlacement: p.sessionPlacement,
    stopCriterion: p.stopCriterion || undefined,
  };
}

function pushUniqueBlock(blocks: SessionBlock[], block: SessionBlock): void {
  if (!blocks.some((b) => b.protocolId === block.protocolId)) {
    blocks.push(block);
  }
}

function pickBest(
  protocols: ProtocolDef[],
  preferredIds: string[],
  profile: ClimberProfile,
  tier: ClimberTier,
  forbiddenCategories: Set<string>,
  forbiddenProtocolIds: Set<string>
): ProtocolDef | undefined {
  for (const id of preferredIds) {
    const found = protocols.find((p) => p.id === id);
    if (found && isProtocolAllowed(found, profile, tier, forbiddenCategories, forbiddenProtocolIds)) {
      return found;
    }
  }
  return undefined;
}

function chooseMaxSpacingSubset(sortedDays: number[], k: number): number[] {
  if (k <= 0) return [];
  if (sortedDays.length <= k) return sortedDays;
  if (k === 1) return [sortedDays[0]];
  if (k === 2) return [sortedDays[0], sortedDays[sortedDays.length - 1]];

  let best: number[] = sortedDays.slice(0, k);
  let bestScore: [number, number, number] = [-1, -1, -1];

  const current: number[] = [];
  const search = (startIdx: number) => {
    if (current.length === k) {
      let linearMinGap = Infinity;
      for (let i = 1; i < k; i++) {
        linearMinGap = Math.min(linearMinGap, current[i] - current[i - 1]);
      }
      const totalSpan = current[k - 1] - current[0];
      const circularMinGap = Math.min(linearMinGap, 7 - totalSpan);
      const firstGap = current[1] - current[0];
      const score: [number, number, number] = [circularMinGap, totalSpan, firstGap];
      if (
        score[0] > bestScore[0] ||
        (score[0] === bestScore[0] && score[1] > bestScore[1]) ||
        (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] > bestScore[2])
      ) {
        bestScore = score;
        best = [...current];
      }
      return;
    }
    const needed = k - current.length;
    for (let i = startIdx; i <= sortedDays.length - needed; i++) {
      current.push(sortedDays[i]);
      search(i + 1);
      current.pop();
    }
  };
  search(0);
  return best;
}

function selectDayIndices(
  profile: ClimberProfile,
  effectiveDaysPerWeek: number,
  preferPreWeekendClear = false
): number[] {
  const uniquePref = [...new Set(profile.preferredDaysOfWeek ?? [])]
    .filter((d) => d >= 1 && d <= 7)
    .sort((a, b) => a - b);

  if (uniquePref.length >= effectiveDaysPerWeek) {
    if (uniquePref.length === effectiveDaysPerWeek) {
      return uniquePref;
    }
    // Contiguous 4-day window (e.g. Mon-Thu [1,2,3,4]) with daysPerWeek=3 and strength enabled:
    // Mon Climbing · Tue Gym+PNF · Wed FULL REST · Thu Climbing (72h between climbing, 1 free day after gym; book_01 p. 515, book_04 p. 137, book_05 p. 452)
    if (
      effectiveDaysPerWeek === 3 &&
      uniquePref.length === 4 &&
      uniquePref[3] - uniquePref[0] === 3 &&
      profile.includeGeneralStrength
    ) {
      return [uniquePref[0], uniquePref[1], uniquePref[3]];
    }
    return chooseMaxSpacingSubset(uniquePref, effectiveDaysPerWeek);
  }
  if (preferPreWeekendClear) {
    // DUP rock season: keep Fri–Sun free/light so climber arrives >=48h fresh for weekend rock (book_05 pp. 454-459)
    const dupMaps: Record<number, number[]> = {
      2: [1, 4],
      3: profile.includeGeneralStrength ? [1, 2, 4] : [1, 3, 4],
      4: [1, 2, 3, 4],
      5: [1, 2, 3, 4, 5],
      6: [1, 2, 3, 4, 5, 6],
    };
    return dupMaps[effectiveDaysPerWeek] ?? [1, 2, 3, 4];
  }
  const maps: Record<number, number[]> = {
    2: [2, 6],
    3: [1, 3, 6],
    4: [1, 3, 5, 6],
    5: [1, 2, 4, 5, 7],
    6: [1, 2, 3, 5, 6, 7],
  };
  return maps[effectiveDaysPerWeek] ?? [1, 3, 5, 6];
}

const ENDURANCE_AMPK_CATS = new Set([
  'endurance_aerobic',
  'aerobic_climbing',
  'power_endurance',
  'anaerobic_pe',
  'finger_aerobic',
  'aerobic_general',
  'muscular_endurance',
  'finger_pe',
]);

function orderBlocksSafely(blocks: SessionBlock[]): SessionBlock[] {
  // Ensure warmup is always first, static mobility/cooldown always at the end,
  // finger_max/campus always precede long climbing blocks (>=25 min),
  // and endurance/AMPK categories (including finger_aerobic) always follow neural/technique blocks!
  const warmups: SessionBlock[] = [];
  const shortDrills: SessionBlock[] = [];
  const neuralMax: SessionBlock[] = [];
  const mainNeuralTech: SessionBlock[] = [];
  const enduranceAmpk: SessionBlock[] = [];
  const prehab: SessionBlock[] = [];
  const cooldownMob: SessionBlock[] = [];

  for (const b of blocks) {
    if (b.category === 'warmup' || b.sessionPlacement === 'warmup') {
      warmups.push(b);
    } else if (STATIC_MOBILITY_CATS.has(b.category) || b.sessionPlacement === 'cooldown') {
      cooldownMob.push(b);
    } else if (b.category === 'antagonist_prehab' || b.category === 'rehab') {
      prehab.push(b);
    } else if (b.category === 'finger_max' || b.category === 'campus') {
      neuralMax.push(b);
    } else if (
      (b.category === 'technique_drill' || b.category === 'mental_drill') &&
      b.durationMinutes <= 18
    ) {
      shortDrills.push(b);
    } else if (ENDURANCE_AMPK_CATS.has(b.category)) {
      enduranceAmpk.push(b);
    } else {
      mainNeuralTech.push(b);
    }
  }

  return [
    ...warmups,
    ...shortDrills,
    ...neuralMax,
    ...mainNeuralTech,
    ...enduranceAmpk,
    ...prehab,
    ...cooldownMob,
  ];
}

const FINGER_MAX_MIN_20_IDS = new Set([
  'max_hang_7_10s',
  'min_edge_hang',
  'short_hard_hangs_5s',
  'one_arm_hang_prog',
  'rfd_one_arm_levernier',
  'horst_max_weight_7_53',
  'long_max_hangs_20s',
]);

const GENERAL_STRENGTH_MIN_22_IDS = new Set([
  'general_strength_weights',
  'max_strength_alpinism_no_fail',
]);

const PE_PROTOCOL_IDS = new Set([
  'lead_route_intervals',
  'boulder_4x4_pe',
  'boulder_6x8_low_anaerobic',
  'active_wall_rest_intervals',
  'horst_repeaters_10_5',
  'repeaters_7_3',
  'campus_feet_on_mcclure',
  'bfr_kaatsu_climbing',
]);

function getPhysiologicalMinMinutes(block: SessionBlock, minWarmupMinutes: number): number {
  if (block.category === 'warmup' || block.sessionPlacement === 'warmup') {
    return minWarmupMinutes;
  }
  if (block.protocolId === 'arc_aerobic_cap') return 20; // book_08 p. 245 (>20 min continuous for capillarization)
  if (block.protocolId === 'threshold_intervals') return 22;
  if (FINGER_MAX_MIN_20_IDS.has(block.protocolId) || block.category === 'finger_max') return 20;
  if (GENERAL_STRENGTH_MIN_22_IDS.has(block.protocolId)) return 22;
  if (block.protocolId === 'lead_route_intervals' || block.protocolId === 'boulder_4x4_pe') return 22;
  return 10;
}

function getDropPriority(block: SessionBlock): number {
  // Higher number = dropped FIRST when trimming excess duration rather than slicing core blocks below physiological threshold
  if (block.category === 'warmup' || block.sessionPlacement === 'warmup') return -1;
  if (block.category === 'rehab') return -1;
  if (STATIC_MOBILITY_CATS.has(block.category) || block.sessionPlacement === 'cooldown') return 100;
  if (block.category === 'antagonist_prehab') return 90;
  if (block.category === 'mental_drill') return 80;
  if (block.category === 'technique_drill' && block.durationMinutes <= 18) return 70;
  if (block.category === 'core') return 60;
  return 10;
}

function scaleBlocksToTargetDuration(
  blocks: SessionBlock[],
  volumeMultiplier: number,
  maxMinutes: number,
  minWarmupMinutes: number,
  protectedProtocolIds?: Set<string>
): SessionBlock[] {
  if (blocks.length === 0) return blocks;
  let scaled = blocks.map((b) => {
    const isWarmup = b.category === 'warmup' || b.sessionPlacement === 'warmup';
    const isFixedShort =
      b.category === 'antagonist_prehab' ||
      b.category === 'rehab' ||
      b.category === 'mental_drill';
    const minPhys = getPhysiologicalMinMinutes(b, minWarmupMinutes);
    let nextDur: number;
    if (isWarmup) {
      nextDur = Math.max(minWarmupMinutes, b.durationMinutes);
    } else if (isFixedShort) {
      nextDur = Math.max(10, Math.round(b.durationMinutes * Math.max(0.75, Math.min(1.05, volumeMultiplier))));
    } else {
      nextDur = Math.max(minPhys, Math.round(b.durationMinutes * volumeMultiplier));
    }
    return { ...b, durationMinutes: nextDur };
  });

  // Cap total to maxMinutes by trimming longest non-warmup blocks down to physiological minimums first
  let total = scaled.reduce((s, b) => s + b.durationMinutes, 0);
  if (total > maxMinutes) {
    let excess = total - maxMinutes;
    const adjustable = scaled
      .map((b, i) => ({ b, i }))
      .filter(({ b }) => b.category !== 'warmup' && b.sessionPlacement !== 'warmup')
      .sort((a, b) => b.b.durationMinutes - a.b.durationMinutes);

    for (const item of adjustable) {
      if (excess <= 0) break;
      const minKeep = getPhysiologicalMinMinutes(item.b, minWarmupMinutes);
      const reducible = Math.max(0, item.b.durationMinutes - minKeep);
      const cut = Math.min(reducible, excess);
      scaled[item.i] = { ...item.b, durationMinutes: item.b.durationMinutes - cut };
      excess -= cut;
    }

    // If STILL over maxMinutes, drop secondary/accessory blocks cleanly instead of slicing core blocks below physiological minimum!
    total = scaled.reduce((s, b) => s + b.durationMinutes, 0);
    while (total > maxMinutes && scaled.length > 2) {
      let bestDropIdx = -1;
      let bestPriority = 0;
      for (let i = 0; i < scaled.length; i++) {
        const b = scaled[i];
        if (protectedProtocolIds?.has(b.protocolId)) continue;
        const prio = getDropPriority(b);
        if (prio > bestPriority) {
          bestPriority = prio;
          bestDropIdx = i;
        }
      }
      if (bestDropIdx === -1 || bestPriority < 60) break;
      scaled = scaled.filter((_, idx) => idx !== bestDropIdx);
      total = scaled.reduce((s, b) => s + b.durationMinutes, 0);
    }

    // Last-resort trim only if maxMinutes is extremely tight
    total = scaled.reduce((s, b) => s + b.durationMinutes, 0);
    if (total > maxMinutes && scaled.length > 0) {
      let remExcess = total - maxMinutes;
      for (let i = scaled.length - 1; i >= 0 && remExcess > 0; i--) {
        const b = scaled[i];
        const hardFloor = b.category === 'warmup' || b.sessionPlacement === 'warmup' ? minWarmupMinutes : 10;
        const cut = Math.min(Math.max(0, b.durationMinutes - hardFloor), remExcess);
        scaled[i] = { ...b, durationMinutes: b.durationMinutes - cut };
        remExcess -= cut;
      }
    }
  }

  return scaled;
}

function recomputeSessionMetrics(session: PlannedSession, protocols: ProtocolDef[]): PlannedSession {
  const ordered = orderBlocksSafely(session.blocks);
  const exactDur = ordered.reduce((s, b) => s + b.durationMinutes, 0);
  const htl = ordered.some((b) => Boolean(protocols.find((p) => p.id === b.protocolId)?.highTendonLoad));
  return {
    ...session,
    blocks: ordered,
    durationMinutes: exactDur,
    plannedLoad: Math.round(exactDur * session.targetRpe),
    highTendonLoad: htl,
  };
}

export function generateDraftPlan(
  profile: ClimberProfile,
  protocols: ProtocolDef[],
  injuryRules: Record<string, InjuryRuleDef>,
  context?: PlanDraftContext
): MacrocyclePlan {
  const tier = classifyClimberTier(profile);
  const totalWeeks = profile.planWeeks ?? 12;
  const youthU16 = isYouthUnder16(profile);
  const youth1618 = isYouth16To18(profile);
  const master50 = isMaster50Plus(profile);
  const isSportLead = profile.primaryDiscipline === 'sport_lead' || profile.goalType === 'sport_lead';
  const isBoulderFocus = profile.primaryDiscipline === 'boulder' || profile.goalType === 'boulder';

  // --- Context-aware M1 -> M2 telemetry (backward-compatible when omitted) ---
  const benchmarks = context?.benchmarks ?? [];
  const sends = context?.sends ?? [];
  const previousPlan = context?.previousPlan ?? null;
  const recentLogs = context?.recentLogs ?? [];
  const pyramidDiagnostics =
    context?.pyramidDiagnostics ?? (sends.length > 0 ? computePyramidDiagnostics(sends, profile) : null);

  const latestBmVal = (type: string): number | undefined => {
    const list = benchmarks
      .filter((b) => b.testType === type)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    return list[list.length - 1]?.value;
  };
  const fingerMaxPctBw = latestBmVal('max_hang_20mm_7s_pct_bw');
  const pullPctBw = latestBmVal('weighted_pullup_pct_bw');
  const maxBwPullups = latestBmVal('max_bw_pullups');

  const hasStrongFingers120 =
    (fingerMaxPctBw !== undefined && fingerMaxPctBw >= 120) || tier === 'advanced' || tier === 'elite';
  const hasStrongFingers125 =
    (fingerMaxPctBw !== undefined && fingerMaxPctBw >= 125) || tier === 'elite';
  const hasStrongPull =
    (pullPctBw !== undefined && pullPctBw >= 130) || (maxBwPullups !== undefined && maxBwPullups >= 15);

  const prevPlanRanMaw = Boolean(
    previousPlan?.microcycles.some((wk) =>
      wk.sessions.some((s) => s.blocks.some((b) => b.protocolId === 'max_hang_7_10s'))
    )
  );
  const prevLogsMawCount = recentLogs.filter(
    (l) =>
      l.status !== 'skipped' &&
      Boolean(l.exerciseEntries?.some((e) => e.protocolId === 'max_hang_7_10s'))
  ).length;
  const hasPreviousPlanRollover = Boolean(previousPlan);

  const activePyramidDiag = pyramidDiagnostics
    ? pyramidDiagnostics.primaryDiscipline === 'boulder'
      ? pyramidDiagnostics.boulder
      : pyramidDiagnostics.route
    : null;
  const primaryBottleneck = pyramidDiagnostics?.primaryBottleneck;
  const underrepStyles = activePyramidDiag?.underrepresentedStyles ?? [];
  const hasOnsightMentalGap =
    primaryBottleneck === 'onsight_mental_gap' || Boolean(activePyramidDiag?.onsightMentalFlag);
  const hasStyleAsymmetry =
    primaryBottleneck === 'style_asymmetry' || underrepStyles.length > 0;
  const hasNarrowBase = primaryBottleneck === 'narrow_base';
  const hasFlatCeiling = primaryBottleneck === 'flat_ceiling';
  const projectStyle = profile.projectStyle;
  const needsMentalLadder =
    profile.limiters.includes('mental') ||
    (profile.mentalProfile?.fallComfortLevel ?? 3) <= 2 ||
    hasOnsightMentalGap;

  // --- External load computation (bike commuting, ski touring, trail, etc.; book_07 pp. 54, 224) ---
  const otherSports = profile.externalLoad?.otherSports ?? [];
  const externalTotalHours = otherSports.reduce((sum, s) => sum + (s.hoursPerWeek || 0), 0);
  const externalWeightedHours = otherSports.reduce(
    (sum, s) =>
      sum + (s.hoursPerWeek || 0) * (s.intensity === 'high' ? 1.5 : s.intensity === 'moderate' ? 1.0 : 0.5),
    0
  );
  const hasHighExternalLoad = externalTotalHours >= 5 || externalWeightedHours >= 4.5;
  const hasLowerBodyExternalSport = otherSports.some((s) =>
    /esqu|ski|bici|bike|cycl|trail|run|corr|trek|alpin|mtb|monta/i.test(s.name)
  );
  const externalVolumeScale =
    externalTotalHours >= 7 || externalWeightedHours >= 5
      ? 0.88
      : hasHighExternalLoad
        ? 0.92
        : 1.0;

  // --- Outdoor rock season / upcoming trip within 4 weeks -> DUP trigger (book_05 pp. 457-459) ---
  const planStartIso = new Date().toISOString().slice(0, 10);
  const planStartMs = Date.parse(`${planStartIso}T00:00:00Z`);
  const hasUpcomingTripWithin4Weeks = (profile.outdoorCalendar?.upcomingTrips ?? []).some((t) => {
    const startMs = Date.parse(`${t.startDate.slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(startMs)) return false;
    const diffDays = (startMs - planStartMs) / 86_400_000;
    return diffDays >= -2 && diffDays <= 28;
  });

  const forbiddenCategories = new Set<string>();
  const forbiddenProtocolIds = new Set<string>();
  const requiredPrehabIds = new Set<string>();
  const safetyConstraintsApplied: string[] = [];

  if (youthU16) {
    forbiddenCategories.add('campus');
    forbiddenCategories.add('finger_max');
    forbiddenCategories.add('finger_pe');
    forbiddenProtocolIds.add('limit_bouldering');
    forbiddenProtocolIds.add('board_hard_session');
    forbiddenProtocolIds.add('boulder_4x4_pe');
    forbiddenProtocolIds.add('lockoff_isometric');
    forbiddenProtocolIds.add('weighted_pullups_max');
    forbiddenProtocolIds.add('max_strength_alpinism_no_fail');
    for (const p of protocols) {
      if (p.ageRestrictions?.youthForbidden || (p.ageRestrictions?.minAge ?? 0) >= 16 || p.highTendonLoad) {
        forbiddenProtocolIds.add(p.id);
      }
    }
    safetyConstraintsApplied.push(
      'Protección epifisaria (<16 años): prohibidos campus board, double dynos, MAW/MED, multipresa lastrada, bloque al límite, 4×4 y bloqueos isométricos; máx. 4 días/sem, foco técnico/lúdico y sueño 9–10h (Climbing Bible pp. 568–570; Practical p. 241; Consuegra p. 126; Hörst pp. 481–492).'
    );
  } else if (youth1618) {
    forbiddenProtocolIds.add('campus_double_dyno');
    safetyConstraintsApplied.push(
      'Juvenil 16–18 años: prohibidos Double Dynos hasta ≥18 años; vigilancia estricta de cualquier molestia en articulación PIP (Hörst p. 491).'
    );
  } else if (master50) {
    forbiddenCategories.add('campus');
    forbiddenProtocolIds.add('one_arm_hang_prog');
    forbiddenProtocolIds.add('rfd_one_arm_levernier');
    forbiddenProtocolIds.add('complex_training_pap_reactive');
    safetyConstraintsApplied.push(
      'Escalador >50 años: calentamiento obligatorio ≥30 min, evitados campus dinámico y 1 brazo; sin días intensos consecutivos (Hörst pp. 479–481).'
    );
  }

  if (tier === 'novice' || profile.yearsClimbing < 1.5) {
    forbiddenCategories.add('campus');
    forbiddenProtocolIds.add('max_hang_7_10s');
    forbiddenProtocolIds.add('min_edge_hang');
    forbiddenProtocolIds.add('one_arm_hang_prog');
    forbiddenProtocolIds.add('horst_max_weight_7_53');
    forbiddenProtocolIds.add('full_crimp_3stage_prog');
    forbiddenProtocolIds.add('drill_inward_arcs_dynos');
    forbiddenProtocolIds.add('limit_bouldering');
    forbiddenProtocolIds.add('boulder_4x4_pe');
    forbiddenProtocolIds.add('lockoff_isometric');
    safetyConstraintsApplied.push(
      'Principiante (<1.5 años o ≤6a+): prohibidos campus board, dinámicos explosivos y max hangs lastrados; prioridad a técnica, movilidad y base aeróbica (Consuegra p. 126; Feehally p. 101).'
    );
  }

  let hasActivePulleyOrEpiphysis = false;
  let hasRecoveringOrActiveElbow = false;
  for (const inj of profile.injuries) {
    const rule = injuryRules[inj.type];
    if (!rule) continue;
    if (
      (inj.type === 'pulley_a2_a4' || inj.type === 'youth_epiphysis_growth_plate') &&
      inj.status === 'active'
    ) {
      hasActivePulleyOrEpiphysis = true;
    }
    if (inj.type === 'elbow_tendinopathy' && (inj.status === 'active' || inj.status === 'recovering')) {
      hasRecoveringOrActiveElbow = true;
      forbiddenProtocolIds.add('weighted_pullups_max');
      forbiddenProtocolIds.add('lockoff_isometric');
    }
    for (const cat of rule.forbiddenCategories[inj.status] ?? []) forbiddenCategories.add(cat);
    for (const pid of rule.forbiddenProtocolIds[inj.status] ?? []) forbiddenProtocolIds.add(pid);
    for (const req of rule.requiredPrehabProtocolIds[inj.status] ?? []) requiredPrehabIds.add(req);
    const msg = rule.safetyMessage[inj.status] ?? rule.gripRestrictions[inj.status];
    if (msg) safetyConstraintsApplied.push(msg);
  }

  if (hasRecoveringOrActiveElbow) {
    safetyConstraintsApplied.push(
      'Codo en recuperación/activo: bloqueadas dominadas lastradas máximas y bloqueos isométricos; incluidos excéntricos lentos y antagonistas de muñeca.'
    );
  }

  if (hasHighExternalLoad) {
    safetyConstraintsApplied.push(
      `Carga externa elevada (${externalTotalHours.toFixed(1)}h/sem en otros deportes): volumen indoor ajustado (${Math.round((1 - externalVolumeScale) * 100)}% recorte), tren inferior sin fallo (RIR 2–3) y sin apilar Nordic sobre fuerza máxima (House & Johnston pp. 54, 224; Climbing Bible pp. 517–519).`
    );
  }
  if (hasPreviousPlanRollover) {
    safetyConstraintsApplied.push(
      'Transición M1→M2 activa: insertado Microciclo 1 de Ajuste/Transición (~0.78× volumen, Consuegra p. 249) para eliminar picos ACWR >1.30 tras el tapering previo.'
    );
  }

  const unlockMedSequence =
    !youthU16 &&
    !hasActivePulleyOrEpiphysis &&
    tier === 'advanced' &&
    (hasStrongFingers125 || prevPlanRanMaw || prevLogsMawCount >= 8) &&
    !forbiddenProtocolIds.has('min_edge_hang') &&
    !forbiddenCategories.has('finger_max');

  const isDupRockSeason =
    !hasActivePulleyOrEpiphysis &&
    tier !== 'novice' &&
    !youthU16 &&
    (profile.outdoorCalendar?.typicalWeekendOutdoor === true || hasUpcomingTripWithin4Weeks);

  // Selección de modelo de periodización (cambia estructura real, no solo texto)
  let modelId = 'block_conjugate';
  let modelName = 'Periodización por Bloques (ATR + Conjugada 80/20)';
  let modelRationale =
    'Combina Acumulación técnica/aeróbica, Transformación en fuerza máxima/potencia y Realización con tapering, manteniendo dosis mínima conjugada 80/20 de dedos (≤14 d) y aeróbico (≤21 d) (Consuegra pp. 246-252; Mobråten pp. 594-614, 642).';
  let modelCitations: CitationRef[] = [
    {
      sourceId: 'book_04_science_of_climbing',
      chapter: 'Ch. 10: ATR Block Periodisation',
      pages: '246-252',
      rationale: 'Periodización por bloques para picos de rendimiento en 8-16 semanas.',
    },
    {
      sourceId: 'book_01_climbing_bible_technical',
      chapter: 'Ch. 6: Linear + Conjugate Periodisation',
      pages: '594-599, 612, 642',
      rationale: 'Distribución 80/20 anti-desentrenamiento y orden semanal según carga neural.',
    },
  ];

  if (hasActivePulleyOrEpiphysis || tier === 'novice' || youthU16) {
    modelId = 'foundation_skill';
    modelName = youthU16
      ? 'Desarrollo Técnico Juvenil, Movilidad y Protección Epifisaria'
      : 'Base Técnica, Fuerza Estructural y Seguridad Tendinosa';
    modelRationale =
      'Prioriza eficiencia técnica, movilidad, fuerza general protectora y carga tendinosa progresiva sin picos de riesgo.';
    modelCitations = [
      {
        sourceId: 'book_08_self_coached_climber',
        chapter: 'Ch. 6 & 13: Skill Acquisition',
        pages: '214-215, 319-324',
        rationale: 'Práctica de movimiento en estado fresco antes que sobrecarga física.',
      },
      {
        sourceId: youthU16 ? 'book_03_climbing_bible_practical' : 'ehiogu_2023',
        chapter: youthU16 ? 'Ch. 3: Youth Strength & Safety' : 'Pulley Rehabilitation',
        pages: youthU16 ? '183, 231-241' : 'DOI 10.1249/JSR.0000000000001107',
        rationale: youthU16
          ? 'Técnica lúdica y volumen controlado protegiendo placas de crecimiento.'
          : 'Carga progresiva controlada para remodelado de colágeno.',
      },
    ];
  } else if (isDupRockSeason) {
    modelId = 'dup_rock_season';
    modelName = 'Periodización Ondulante Diaria — Temporada de Roca (DUP)';
    modelRationale =
      'Ondulación diaria (DUP, Hörst pp. 457–459 Tabla 10.1): alterna estímulos cada semana (Fuerza/Potencia fresca → Gimnasio estructural sin fallo → PE/Proyecto → Aeróbico/Técnica suave pre-roca) garantizando ≥48h de frescura antes del fin de semana en roca.';
    modelCitations = [
      {
        sourceId: 'book_05_training_for_climbing',
        chapter: 'Ch. 10: Daily Undulating Periodization (Table 10.1)',
        pages: '454-459',
        rationale: 'DUP mantiene fuerza máxima, aeróbico y PE en temporada de roca sin fatigar antes del fin de semana.',
      },
      {
        sourceId: 'book_01_climbing_bible_technical',
        chapter: 'Ch. 6: Conjugate 80/20 & Anti-Detraining',
        pages: '596-599, 642',
        rationale: 'Mantenimiento semanal de fuerza digital (≤14 d) y aeróbico evitando desentrenamiento.',
      },
    ];
  } else if (profile.goalType === 'multipitch_endurance' || profile.primaryDiscipline === 'alpine') {
    modelId = 'aerobic_alpinism';
    modelName = 'Periodización Aeróbica Progresiva y Resistencia Muscular (ME)';
    modelRationale =
      'Base aeróbica Z1 + fuerza máxima sin fallo (85-90% 1RM) + conversión a resistencia muscular específica (House & Johnston pp. 65-82, 267-287).';
    modelCitations = [
      {
        sourceId: 'book_07_new_alpinism',
        chapter: 'Ch. 2 & 8: Aerobic Base & ME',
        pages: '65-82, 267-287',
        rationale: 'Construcción aeróbica Z1 y conversión a resistencia muscular.',
      },
    ];
  } else if (profile.goalType === 'sport_lead' || profile.goalType === 'general_improvement') {
    modelId = 'linear_hybrid';
    modelName = 'Periodización Lineal Híbrida (4-3-2-1 Conjugada 80/20)';
    modelRationale =
      'Progresión ordenada desde base aeróbica/técnica hacia fuerza máxima, fuerza-resistencia corta (≤2 sem) y tapering de 2 semanas con mantenimiento conjugado 80/20 (Hörst pp. 454-457; Consuegra pp. 255-256).';
    modelCitations = [
      {
        sourceId: 'book_05_training_for_climbing',
        chapter: 'Ch. 10: 4-3-2-1 Cycle',
        pages: '454-457',
        rationale: 'Ciclo 4-3-2-1 adaptado con fuerza general, mantenimiento digital y aeróbico continuos.',
      },
    ];
  }

  if (unlockMedSequence) {
    modelRationale +=
      ' Secuencia MAW→MED activada (regleta mínima MED para dedos avanzados ≥125% PC o post-MAW; Consuegra p. 124).';
  }
  if (hasOnsightMentalGap) {
    modelRationale +=
      ' Enfoque activo contra brecha A Vista/Mental (escalera mental de 3 etapas + lectura a vista; Ilgner pp. 391–405).';
  }
  if (hasStyleAsymmetry || projectStyle === 'overhang_power') {
    modelRationale += ` Corrección de asimetría/estilo objetivo (${projectStyle ?? underrepStyles.join('/')}) integrada en bloques principales.`;
  }
  if (hasNarrowBase) {
    modelRationale += ' Prioridad a ensanchar base piramidal 1-2-4-8 en Acumulación.';
  } else if (hasFlatCeiling) {
    modelRationale += ' Prioridad a elevar techo máximo (bloque límite / board / proyecto) en Transformación.';
  }

  // Construir mesociclos con Tapering real de 2 semanas cuando planWeeks >= 10
  let w1: number;
  let w2: number;
  let w3: number;
  let w4: number;
  if (totalWeeks >= 10) {
    w4 = 2;
    w3 = Math.min(3, Math.max(2, Math.round((totalWeeks - w4) * 0.22)));
    const rem = totalWeeks - w3 - w4;
    w1 = Math.ceil(rem / 2);
    w2 = rem - w1;
  } else {
    w4 = 1;
    w3 = Math.max(1, Math.round(totalWeeks * 0.25));
    const rem = totalWeeks - w3 - w4;
    w1 = Math.max(2, Math.ceil(rem / 2));
    w2 = Math.max(1, rem - w1);
  }

  const meso2Phase: Mesocycle['phaseType'] =
    youthU16 || tier === 'novice' ? 'base_aerobic_skill' : 'max_strength';
  const meso3Phase: Mesocycle['phaseType'] =
    youthU16 || tier === 'novice' || hasActivePulleyOrEpiphysis ? 'base_aerobic_skill' : 'power_pe';

  const mesocycles: Mesocycle[] = [
    {
      id: 'meso_1',
      order: 1,
      name: hasActivePulleyOrEpiphysis
        ? 'Rehabilitación y Patrones Técnicos'
        : 'Acumulación: Base Aeróbica, Técnica y Fuerza Estructural',
      phaseType: hasActivePulleyOrEpiphysis ? 'rehab_foundation' : 'base_aerobic_skill',
      startWeek: 1,
      endWeek: w1,
      primaryFocus: 'Técnica precisa, capilarización, fuerza general y movilidad articular',
      description: 'Construye economía de movimiento, base aeróbica y equilibrio estructural sin fatiga neural máxima.',
      citations: [modelCitations[0]],
    },
    {
      id: 'meso_2',
      order: 2,
      name: youthU16
        ? 'Desarrollo Técnico II: Variedad de Movimiento y Estabilidad'
        : tier === 'novice'
          ? 'Consolidación Técnica II: Volumen Variado y Core'
          : 'Transformación I: Fuerza Máxima de Dedos, Tracción y Fuerza General',
      phaseType: meso2Phase,
      startWeek: w1 + 1,
      endWeek: w1 + w2,
      primaryFocus:
        youthU16 || tier === 'novice'
          ? 'Coordinación variada, pies precisos, resistencia aeróbica y estabilidad'
          : 'Reclutamiento neural (<12s), bloque/board duro y fuerza máxima sin fallo',
      description:
        youthU16 || tier === 'novice'
          ? 'Amplía repertorio motriz, lectura de muro y resistencia base protegiendo tendones y crecimiento.'
          : 'Eleva el techo de fuerza específica y general respetando ≥48h entre cargas tendinosas altas.',
      citations: [
        {
          sourceId: 'book_04_science_of_climbing',
          chapter: 'Ch. 8: MAW & VL20',
          pages: '124-137',
          rationale: 'Fuerza máxima con descansos completos (3-5 min) y pérdida de velocidad ≤20%.',
        },
      ],
    },
    {
      id: 'meso_3',
      order: 3,
      name:
        youthU16 || tier === 'novice'
          ? 'Consolidación III: Fluidez, Lectura y Continuidad Controlada'
          : hasActivePulleyOrEpiphysis
            ? 'Retorno Progresivo: Resistencia Aeróbica y Técnica en Presas Amplias'
            : isBoulderFocus
              ? 'Transformación II: Potencia, Plafón y Tensión en Bloque'
              : 'Transformación II: Fuerza-Resistencia Específica y Transferencia a Vía',
      phaseType: meso3Phase,
      startWeek: w1 + w2 + 1,
      endWeek: w1 + w2 + w3,
      primaryFocus:
        youthU16 || tier === 'novice'
          ? 'Pirámides submáximas, eficiencia de pies y calma mental sin sobrecarga tendinosa'
          : hasActivePulleyOrEpiphysis
            ? 'Volumen aeróbico sin dolor (≤2/10), mano abierta y prehab completo'
            : isBoulderFocus
              ? 'Potencia aláctica, RFD, system board y bloques en estilo objetivo'
              : 'Series en vía, repeaters y tolerancia a la congestión manteniendo fuerza',
      description: 'Transfiere la fuerza y técnica ganadas a las demandas específicas de tu objetivo.',
      citations: [
        {
          sourceId: 'book_05_training_for_climbing',
          chapter: 'Ch. 10: Power-Endurance Cap',
          pages: '455-456',
          rationale: 'Fase anaeróbica láctica acotada para evitar sobreentrenamiento.',
        },
      ],
    },
    {
      id: 'meso_4',
      order: 4,
      name: 'Realización y Tapering Progresivo',
      phaseType: 'peak_taper',
      startWeek: w1 + w2 + w3 + 1,
      endWeek: totalWeeks,
      primaryFocus: 'Reducción progresiva de volumen (-35% a -50%) manteniendo chispa neural y frescura',
      description: 'Supercompensación física y enfoque mental para rendir en roca o evaluación.',
      citations: [
        {
          sourceId: 'book_04_science_of_climbing',
          chapter: 'Ch. 10: Tapering',
          pages: '238-239',
          rationale: 'Recorte progresivo de volumen 41-60% manteniendo intensidad mejora rendimiento ~2%.',
        },
      ],
    },
  ];

  const effectiveDays = youthU16 ? Math.min(4, profile.daysPerWeek) : profile.daysPerWeek;
  const days = selectDayIndices(profile, effectiveDays, isDupRockSeason);
  const easyRouteHint = shiftGrade(profile.currentRouteGrade, profile.routeScale, -3);
  const modRouteHint = shiftGrade(profile.currentRouteGrade, profile.routeScale, -1);
  const modBoulderHint = shiftGrade(profile.currentBoulderGrade, profile.boulderScale, -2);
  const hardBoulderHint = shiftGrade(profile.currentBoulderGrade, profile.boulderScale, 0);
  const styleSuffix =
    projectStyle === 'overhang_power' || underrepStyles.includes('overhang') || underrepStyles.includes('dynamic')
      ? ' · énfasis desplome/dinámicos'
      : projectStyle === 'slab_technical' || underrepStyles.includes('slab')
        ? ' · énfasis placa técnica y pies'
        : projectStyle === 'vertical_crimps'
          ? ' · énfasis regletas verticales'
          : projectStyle === 'endurance_resistance'
            ? ' · énfasis continuidad/resistencia'
            : '';
  const onsightCueHint = hasOnsightMentalGap
    ? `${modRouteHint} (a vista sin ensayar · lectura 2 min desde el suelo${styleSuffix})`
    : `${modRouteHint}${styleSuffix}`;
  const minWarmupMinutes = master50 ? 30 : 18;
  const requiredPrehabList = [...requiredPrehabIds];

  // Healthy >= intermediate climbers keep finger_max maintenance gap <= 14 days (book_01 p. 642; book_02 p. 114)
  const canScheduleFingerMaintenance =
    !youthU16 &&
    !hasActivePulleyOrEpiphysis &&
    tier !== 'novice' &&
    !forbiddenCategories.has('finger_max');

  const pickFingerMaxProtocol = (isMaintenanceTouch: boolean): ProtocolDef | undefined => {
    if (!canScheduleFingerMaintenance) return undefined;
    const candidates =
      tier === 'elite'
        ? isMaintenanceTouch
          ? ['short_hard_hangs_5s', 'min_edge_hang', 'one_arm_hang_prog', 'max_hang_7_10s', 'finger_curls_portable']
          : ['one_arm_hang_prog', 'rfd_one_arm_levernier', 'min_edge_hang', 'max_hang_7_10s', 'finger_curls_portable']
        : unlockMedSequence
          ? isMaintenanceTouch
            ? ['min_edge_hang', 'short_hard_hangs_5s', 'max_hang_7_10s', 'finger_curls_portable']
            : ['min_edge_hang', 'max_hang_7_10s', 'finger_curls_portable']
          : isMaintenanceTouch
            ? ['max_hang_7_10s', 'short_hard_hangs_5s', 'finger_curls_portable']
            : ['max_hang_7_10s', 'finger_curls_portable'];
    return pickBest(protocols, candidates, profile, tier, forbiddenCategories, forbiddenProtocolIds);
  };

  // Progressive 4-level Motor Learning (book_08 pp. 212-216) & 3-stage Mental Ladder (book_06 pp. 391-405)
  const pickProgressiveDrillOrMental = (
    mesoOrder: number,
    week: number,
    slotIdx: number,
    preferMental: boolean,
    isPeDay: boolean
  ): { protocol?: ProtocolDef; hint?: string; extraCues?: string[] } => {
    if (preferMental) {
      if (mesoOrder === 1) {
        const p = pickBest(
          protocols,
          (slotIdx + week) % 2 === 0
            ? ['mental_breath_soft_eyes', 'mental_thinkbox_playbox_routines', 'mental_visualization_dual_mode']
            : ['mental_thinkbox_playbox_routines', 'mental_breath_soft_eyes', 'mental_visualization_dual_mode'],
          profile,
          tier,
          forbiddenCategories,
          forbiddenProtocolIds
        );
        return {
          protocol: p,
          hint: `${easyRouteHint} · Etapa Mental 1 (respiración + Thinkbox/Playbox)`,
          extraCues: [
            'Etapa 1 Mental (Rock Warrior’s Way): respiración audible en chapajes y separación Thinkbox (análisis) / Playbox (acción).',
          ],
        };
      }
      if (mesoOrder === 2) {
        const p = pickBest(
          protocols,
          (slotIdx + week) % 2 === 0
            ? ['mental_progressive_falling', 'mental_appropriate_risk_abc', 'mental_thinkbox_playbox_routines']
            : ['mental_appropriate_risk_abc', 'mental_progressive_falling', 'mental_thinkbox_playbox_routines'],
          profile,
          tier,
          forbiddenCategories,
          forbiddenProtocolIds
        );
        return {
          protocol: p,
          hint: `${modRouteHint} · Etapa Mental 2 (caídas progresivas Etapa B Lead + evaluación ABC)`,
          extraCues: [
            'Etapa 2 Mental (Rock Warrior’s Way pp. 398–402): caídas progresivas Etapa B en lead (al seguro → +1–2 movs en zona yes-fall limpia) y clasificación de riesgo A/B/C.',
          ],
        };
      }
      if (mesoOrder === 3) {
        const p = pickBest(
          protocols,
          (slotIdx + week) % 2 === 0
            ? ['mental_rock_warrior_7_steps', 'mental_progressive_falling', 'mental_visualization_dual_mode']
            : ['mental_visualization_dual_mode', 'mental_rock_warrior_7_steps', 'mental_thinkbox_playbox_routines'],
          profile,
          tier,
          forbiddenCategories,
          forbiddenProtocolIds
        );
        return {
          protocol: p,
          hint: `${modRouteHint} · Etapa Mental 3 (7 Pasos Rock Warrior + compromiso en crux)`,
          extraCues: [
            'Etapa 3 Mental (Rock Warrior’s Way pp. 391–405): aplicar los 7 Pasos completos y compromiso total en el crux sin dudar.',
          ],
        };
      }
      const p = pickBest(
        protocols,
        slotIdx === 0
          ? ['mental_visualization_dual_mode', 'mental_rock_warrior_7_steps']
          : ['mental_rock_warrior_7_steps', 'mental_visualization_dual_mode', 'mental_thinkbox_playbox_routines'],
        profile,
        tier,
        forbiddenCategories,
        forbiddenProtocolIds
      );
      return {
        protocol: p,
        hint: `${modRouteHint} · Etapa Mental Pico (visualización dual + 7 Pasos en rendimiento)`,
      };
    }

    // Technical Motor Learning by meso.order (book_08 pp. 212-216)
    if (mesoOrder === 1) {
      const cands =
        week % 2 === 1
          ? ['drill_silent_feet_glue_hands', 'drill_footwork_precision_edging', 'drill_straight_arms_press']
          : ['drill_footwork_precision_edging', 'drill_silent_feet_glue_hands', 'drill_straight_arms_press'];
      return {
        protocol: pickBest(protocols, cands, profile, tier, forbiddenCategories, forbiddenProtocolIds),
        hint: `${easyRouteHint} · Nivel Motor 1–2 (precisión de pies y brazos estirados${styleSuffix})`,
      };
    }
    if (mesoOrder === 2) {
      const wantsDynamic =
        !isPeDay &&
        (projectStyle === 'overhang_power' ||
          underrepStyles.includes('dynamic') ||
          underrepStyles.includes('overhang') ||
          slotIdx === 0);
      const cands = wantsDynamic
        ? ['drill_inward_arcs_dynos', 'drill_twist_flag_dropknee', 'drill_find_rest_clipping_efficiency']
        : ['drill_twist_flag_dropknee', 'drill_find_rest_clipping_efficiency', 'drill_straight_arms_press'];
      return {
        protocol: pickBest(protocols, cands, profile, tier, forbiddenCategories, forbiddenProtocolIds),
        hint: `${modRouteHint} · Nivel Motor 3 Submáximo (arcos internos, twist-lock y ejecución limpia${styleSuffix})`,
      };
    }
    // Meso 3 & 4: Level 4 Performance (compatible with PE!)
    const cands = isPeDay
      ? ['drill_find_rest_clipping_efficiency', 'drill_redpoint_onsight_tactics', 'drill_twist_flag_dropknee']
      : ['drill_redpoint_onsight_tactics', 'drill_find_rest_clipping_efficiency', 'drill_twist_flag_dropknee'];
    return {
      protocol: pickBest(protocols, cands, profile, tier, forbiddenCategories, forbiddenProtocolIds),
      hint: `${modRouteHint} · Nivel Motor 4 Rendimiento (táctica a vista/encadene y reposos eficientes${styleSuffix})`,
    };
  };

  const microcycles: Microcycle[] = [];
  for (let week = 1; week <= totalWeeks; week++) {
    const meso = mesocycles.find((m) => week >= m.startWeek && week <= m.endWeek) ?? mesocycles[0];
    const isTaper = meso.phaseType === 'peak_taper';
    const isDeload = week % 4 === 0 || isTaper;
    const isTransitionWeek1 = hasPreviousPlanRollover && week === 1 && !isTaper;
    const cyclePos = (week - 1) % 4;
    // Smooth 3:1 wave; M1->M2 rollover starts with Adjustment/Transition W1 (0.78x, book_04 p. 249) to prevent ACWR >1.30!
    const stepMultipliers = hasPreviousPlanRollover
      ? [0.78, 0.9, 1.0, 0.72]
      : [0.88, 0.96, 1.04, 0.72];
    let volumeMultiplier: number;
    if (isTaper) {
      const taperSpan = Math.max(1, meso.endWeek - meso.startWeek + 1);
      const taperPos = week - meso.startWeek;
      volumeMultiplier =
        taperSpan >= 2 ? (taperPos === 0 ? 0.64 : 0.48) : 0.55;
    } else if (isTransitionWeek1) {
      volumeMultiplier = Number((0.78 * externalVolumeScale).toFixed(2));
    } else {
      volumeMultiplier = Number((stepMultipliers[cyclePos] * externalVolumeScale).toFixed(2));
    }

    const sessions: PlannedSession[] = [];
    let prevHadHighTendon = false;
    let prevHadPe = false;
    let peSessionsThisWeek = 0;
    let prevTargetRpe = 0;
    let prevDayOfWeek = -10;
    let consecutiveClimbingDays = 0;
    let scheduledStrengthThisWeek = false;
    const isContiguous4Day = days.length === 4 && days[3] - days[0] === 3;
    const scheduledPrehabsThisWeek = new Set<string>();

    days.forEach((dayOfWeek, idx) => {
      const dayLabel = DAY_LABELS[dayOfWeek - 1];
      const blocks: SessionBlock[] = [];
      let sessionType: SessionType = 'climbing';
      let title = '';
      let focus = '';
      let targetRpe = 7;

      const isConsecutiveDay = dayOfWeek - prevDayOfWeek === 1;
      if (!isConsecutiveDay) {
        consecutiveClimbingDays = 0;
      }
      const nextDayOfWeek = idx + 1 < days.length ? days[idx + 1] : 99;
      const isSandwichedBetweenClimbingDays = isConsecutiveDay && nextDayOfWeek - dayOfWeek === 1;
      const wrapsToNextMonday = dayOfWeek === 7 && days.includes(1);
      const masterNeedsEasyDay = master50 && isConsecutiveDay && prevTargetRpe >= 7.5;
      const isLastDayOfWeek = idx === days.length - 1;
      const isPreWeekendLightSlot =
        isDupRockSeason &&
        ((isLastDayOfWeek && effectiveDays >= 4) || dayOfWeek === 5);

      const warmupP = pickBest(
        protocols,
        isTaper
          ? ['warmup_training_vs_performance_day', 'warmup_progressive_standard']
          : youthU16
            ? ['warmup_youth_playful_base', 'warmup_progressive_standard']
            : tier === 'elite' && isBoulderFocus
              ? ['warmup_dynamic_activation_board', 'warmup_progressive_standard']
              : ['warmup_progressive_standard', 'warmup_dynamic_activation_board'],
        profile,
        tier,
        forbiddenCategories,
        forbiddenProtocolIds
      );

      // Guard against >=3 consecutive climbing days on ANY layout (including Sun->Mon wrap)
      const wouldCreateSunMonTriple =
        wrapsToNextMonday &&
        (consecutiveClimbingDays >= 1 || (days.includes(2) && !profile.includeGeneralStrength));
      const hitsConsecutiveClimbingCap =
        (isConsecutiveDay && consecutiveClimbingDays >= 2) || wouldCreateSunMonTriple;

      // In a contiguous 4-day window (e.g. Mon-Thu [1,2,3,4]):
      // Mon=Climbing, Tue=Gym (or mobility_recovery if !includeGeneralStrength), Wed=mobility_recovery (RPE 3.5, 0 climbing, 0 weights), Thu=Climbing -> 72h tendon gap & 0 consecutive climbing days!
      const isContiguous4MidRecovery =
        isContiguous4Day && (idx === 2 || (idx === 1 && !profile.includeGeneralStrength));

      const isDedicatedStrengthDay =
        !isContiguous4MidRecovery &&
        profile.includeGeneralStrength &&
        ((effectiveDays >= 4 && idx === 1) ||
          (effectiveDays === 3 && idx === 1) ||
          (hitsConsecutiveClimbingCap && !scheduledStrengthThisWeek && !isTaper));
      const isDedicatedMobilityOrRecovery =
        isContiguous4MidRecovery ||
        (profile.includeMobilityWork && effectiveDays >= 5 && idx === 3) ||
        (hitsConsecutiveClimbingCap && !isDedicatedStrengthDay);

      if (isDedicatedMobilityOrRecovery) {
        sessionType = 'mobility_recovery';
        if (isContiguous4MidRecovery || hitsConsecutiveClimbingCap) {
          const isTaperW2 = isTaper && week === meso.endWeek;
          title = isContiguous4MidRecovery
            ? 'Recuperación Activa: Movilidad, Prehab y PNF Suave (Sin Escalada)'
            : 'Descarga Activa: Movilidad PNF y Prehab (Corte Anti-Sobreuso)';
          focus =
            '72h de recuperación tendinosa entre escaladas: movilidad articular, prehab escapular y SMR/PNF sin pesas ni muro';
          targetRpe = 3.5;

          const prehabId =
            requiredPrehabList.length > 0
              ? requiredPrehabList[idx % requiredPrehabList.length]
              : 'shoulder_scapular_prehab';
          const prehabP = pickBest(
            protocols,
            [prehabId, 'shoulder_scapular_prehab', 'antagonist_wrist_forearm'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          const mainMob = pickBest(
            protocols,
            week % 2 === 1
              ? ['mobility_hip_dynamic_static', 'mobility_thoracic_shoulder_pnf', 'feehally_10_daily_stretches']
              : ['mobility_thoracic_shoulder_pnf', 'mobility_hip_dynamic_static', 'feehally_10_daily_stretches'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          const finishMob = pickBest(
            protocols,
            ['feehally_10_daily_stretches', 'flexibility_forearm_posterior'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          if (prehabP) {
            pushUniqueBlock(blocks, toBlock(prehabP, undefined, isTaperW2 ? 10 : 12));
            if (requiredPrehabIds.has(prehabP.id)) scheduledPrehabsThisWeek.add(prehabP.id);
          }
          if (mainMob) pushUniqueBlock(blocks, toBlock(mainMob, undefined, isTaperW2 ? 12 : 14));
          if (finishMob) pushUniqueBlock(blocks, toBlock(finishMob, undefined, 10));
        } else {
          title = 'Movilidad PNF, Elasticidad y Base Aeróbica Suave';
          focus = 'Recuperación activa, cadera/torácica PNF y prehab sin carga tendinosa';
          targetRpe = 4.5;

          const hipMob = pickBest(
            protocols,
            ['mobility_hip_dynamic_static', 'feehally_10_daily_stretches'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          const thorMob = pickBest(
            protocols,
            ['mobility_thoracic_shoulder_pnf', 'climbers_back_postural_correction'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          const aeroZ1 = pickBest(
            protocols,
            ['aerobic_general_zone1'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          if (thorMob) pushUniqueBlock(blocks, toBlock(thorMob));
          if (hipMob) pushUniqueBlock(blocks, toBlock(hipMob));
          if (aeroZ1 && !isDeload) pushUniqueBlock(blocks, toBlock(aeroZ1, undefined, 25));
        }
      } else if (isDedicatedStrengthDay) {
        // Smart Tapering Cut (book_04 pp. 237-239): eliminate heavy weights in peak_taper (W11-W12)!
        if (isTaper) {
          const taperPos = week - meso.startWeek;
          sessionType = 'mobility_recovery';
          title =
            taperPos === 0
              ? 'Tapering Sem 1: Activación Escapular y Movilidad PNF (Sin Pesas)'
              : 'Tapering Sem 2: Soltura Articular y Descarga Activa Pre-Pico';
          focus = 'Eliminación de pesas generales en tapering conservando rango articular y frescura neural';
          targetRpe = taperPos === 0 ? 4.5 : 4.0;

          const scapP = pickBest(
            protocols,
            ['shoulder_scapular_prehab', 'antagonist_wrist_forearm'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          const mobP = pickBest(
            protocols,
            taperPos === 0
              ? ['mobility_thoracic_shoulder_pnf', 'mobility_hip_dynamic_static', 'feehally_10_daily_stretches']
              : ['feehally_10_daily_stretches', 'mobility_hip_dynamic_static'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          if (scapP) pushUniqueBlock(blocks, toBlock(scapP, undefined, 12));
          if (requiredPrehabList.length > 0) {
            const reqId = requiredPrehabList[idx % requiredPrehabList.length];
            const reqP = pickBest(protocols, [reqId], profile, tier, forbiddenCategories, forbiddenProtocolIds);
            if (reqP) {
              pushUniqueBlock(blocks, toBlock(reqP, undefined, 12));
              scheduledPrehabsThisWeek.add(reqP.id);
            }
          }
          if (profile.includeMobilityWork && mobP) {
            pushUniqueBlock(blocks, toBlock(mobP, undefined, taperPos === 0 ? 18 : 14));
          }
        } else {
          sessionType = 'strength_conditioning';
          title =
            isDeload || masterNeedsEasyDay || isTransitionWeek1
              ? 'Fuerza General Ligera (Sin Fallo) + Elasticidad y Antagonistas'
              : hasHighExternalLoad
                ? 'Fuerza General Concisa (RIR 2–3, Carga Externa Integrada) + PNF'
                : 'Fuerza General (Pesas/Anillas), Core y Elasticidad';
          focus = hasHighExternalLoad
            ? 'Tren superior/antagonistas y piernas moderadas sin fallo compatibles con deportes externos'
            : 'Cadena posterior, empujes antagonistas, core de tensión y movilidad estática/PNF';
          targetRpe = isDeload || masterNeedsEasyDay || isTransitionWeek1 ? 5.5 : hasHighExternalLoad ? 6.5 : 7.0;

          const genStrength = pickBest(
            protocols,
            meso.phaseType === 'max_strength' && !masterNeedsEasyDay
              ? ['max_strength_alpinism_no_fail', 'general_strength_weights', 'general_strength_bodyweight_rings']
              : ['general_strength_weights', 'general_strength_bodyweight_rings'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          // Avoid 3 consecutive days of heavy pulling (Mon board/MAW -> Tue weighted_pullups_max -> Wed MAW/lead)
          // AND omit redundant heavy pull-ups when pull benchmark is already strong (book_01 p. 515; book_02 p. 254)
          const allowWeightedPullOnStrengthDay =
            !isDeload &&
            !isTransitionWeek1 &&
            !masterNeedsEasyDay &&
            !youthU16 &&
            !hasRecoveringOrActiveElbow &&
            !isSandwichedBetweenClimbingDays &&
            !hasStrongPull &&
            !isDupRockSeason;
          const pullP = allowWeightedPullOnStrengthDay
            ? pickBest(
                protocols,
                ['weighted_pullups_max', 'lockoff_isometric'],
                profile,
                tier,
                forbiddenCategories,
                forbiddenProtocolIds
              )
            : undefined;
          const coreCandidates =
            hasStyleAsymmetry || projectStyle === 'overhang_power'
              ? ['core_climbing_tension', 'front_lever_progression_ladder', 'scotts_killer_core']
              : ['core_climbing_tension', 'scotts_killer_core', 'front_lever_progression_ladder'];
          const coreP = pickBest(
            protocols,
            coreCandidates,
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          const postChain = pickBest(
            protocols,
            ['nordic_posterior_chain', 'lower_back_knee_prehab'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          const mobP = pickBest(
            protocols,
            week % 2 === 1
              ? ['mobility_hip_dynamic_static', 'mobility_thoracic_shoulder_pnf', 'feehally_10_daily_stretches']
              : ['mobility_thoracic_shoulder_pnf', 'mobility_hip_dynamic_static', 'feehally_10_daily_stretches'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );

          // Real external load trimming: cap lower-body gym duration & NEVER stack Nordic onto max_strength_alpinism_no_fail!
          const genDur = isDeload
            ? 22
            : hasHighExternalLoad || hasLowerBodyExternalSport
              ? 24
              : 28;
          if (genStrength) {
            const genBlock = toBlock(genStrength, undefined, genDur);
            if (hasHighExternalLoad || hasLowerBodyExternalSport) {
              genBlock.reps =
                '2–3×4–5 reps (VL20 / RIR 2–3 sin fallo): volumen de piernas recortado 25–30% por carga deportiva externa';
            }
            pushUniqueBlock(blocks, genBlock);
          }
          if (pullP) pushUniqueBlock(blocks, toBlock(pullP, undefined, 16));
          if (
            postChain &&
            !isDeload &&
            !hasHighExternalLoad &&
            !hasLowerBodyExternalSport &&
            genStrength?.id !== 'general_strength_weights' &&
            genStrength?.id !== 'max_strength_alpinism_no_fail'
          ) {
            pushUniqueBlock(blocks, toBlock(postChain, undefined, 16));
          }
          if (coreP) pushUniqueBlock(blocks, toBlock(coreP, undefined, 14));

          if (requiredPrehabList.length > 0) {
            const reqId = requiredPrehabList[idx % requiredPrehabList.length];
            const reqP = pickBest(protocols, [reqId], profile, tier, forbiddenCategories, forbiddenProtocolIds);
            if (reqP) {
              pushUniqueBlock(blocks, toBlock(reqP, undefined, 12));
              scheduledPrehabsThisWeek.add(reqP.id);
            }
          }
          if (profile.includeMobilityWork && mobP) pushUniqueBlock(blocks, toBlock(mobP, undefined, 16));
        }
      } else {
        const isFirstHardSlot =
          !wrapsToNextMonday &&
          !isPreWeekendLightSlot &&
          (idx === 0 ||
            (idx === 2 && !(isConsecutiveDay && prevHadHighTendon)) ||
            (isContiguous4Day && idx === 3 && meso.phaseType === 'power_pe'));
        const allowHighTendon =
          !isDeload &&
          !masterNeedsEasyDay &&
          !youthU16 &&
          !(isConsecutiveDay && prevHadHighTendon) &&
          isFirstHardSlot;
        const isAerobicMaintenanceDay =
          !isTaper &&
          (isPreWeekendLightSlot ||
            (effectiveDays >= 4 && isLastDayOfWeek && !(isContiguous4Day && meso.phaseType === 'power_pe')) ||
            (effectiveDays === 3 &&
              idx === 2 &&
              meso.phaseType !== 'power_pe' &&
              (week % 2 === 0 || meso.phaseType === 'base_aerobic_skill')));

        if (warmupP) {
          pushUniqueBlock(blocks, toBlock(warmupP, undefined, master50 ? 30 : warmupP.durationMinutes));
        }

        // Progressive Technical (4-Level Motor Learning) or Mental (3-Stage Falling + 7 Steps) block
        const preferMentalSlot =
          needsMentalLadder && (idx >= 2 || (effectiveDays <= 3 && idx === 0 && week % 2 === 0));
        const willBePeSlot =
          !isDeload &&
          !isTaper &&
          !isAerobicMaintenanceDay &&
          !masterNeedsEasyDay &&
          !(isConsecutiveDay && prevHadPe) &&
          peSessionsThisWeek < 2 &&
          ((meso.phaseType === 'power_pe' && !isBoulderFocus && idx === 2) ||
            (isDupRockSeason && idx === 2 && meso.order >= 2 && !isTransitionWeek1));

        const drillChoice = pickProgressiveDrillOrMental(
          meso.order,
          week,
          idx,
          preferMentalSlot,
          willBePeSlot
        );
        if (drillChoice.protocol && !(isTaper && week === meso.endWeek && isLastDayOfWeek)) {
          const dBlock = toBlock(drillChoice.protocol, drillChoice.hint ?? easyRouteHint, 14);
          if (drillChoice.extraCues && drillChoice.extraCues.length > 0) {
            dBlock.coachingCues = [...drillChoice.extraCues, ...dBlock.coachingCues.slice(0, 2)];
          }
          pushUniqueBlock(blocks, dBlock);
        }

        if (meso.phaseType === 'rehab_foundation') {
          const rehabP = pickBest(
            protocols,
            [...requiredPrehabList, 'tendon_hangs_long', 'arc_aerobic_cap', 'volume_mileage_boulders'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          if (rehabP) {
            pushUniqueBlock(blocks, toBlock(rehabP, easyRouteHint));
            if (requiredPrehabIds.has(rehabP.id)) scheduledPrehabsThisWeek.add(rehabP.id);
          }
          const easyClimb = pickBest(
            protocols,
            isSportLead
              ? ['arc_aerobic_cap', 'drill_find_rest_clipping_efficiency', 'volume_mileage_boulders']
              : ['volume_mileage_boulders', 'arc_aerobic_cap'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          if (easyClimb) pushUniqueBlock(blocks, toBlock(easyClimb, easyRouteHint, 25));
          title = 'Escalada Técnica Controlada y Carga Tendinosa Segura';
          focus = 'Precisión de pies, agarre abierto sin dolor (≤2/10) y prehab específico';
          targetRpe = 5.5;
        } else if (isTaper) {
          // Smart Tapering (W11 -35% -> W12 -50%): crisp neural spark in W11 Mon (keeps finger_max gap <= 14d!),
          // physiological ARC >= 20m on W11 Thu, and pure light mobility/recovery on W12 Thu (NO 11-min junk ARC!)
          const taperPos = week - meso.startWeek;
          if (taperPos >= 1 && isLastDayOfWeek && effectiveDays >= 4) {
            // W12 final day: pure light mobility & active rest pre-peak (removes warmup + junk 11m ARC)
            blocks.length = 0;
            sessionType = 'mobility_recovery';
            const hipMob = pickBest(
              protocols,
              ['mobility_hip_dynamic_static', 'feehally_10_daily_stretches'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            const dailyMob = pickBest(
              protocols,
              ['feehally_10_daily_stretches', 'flexibility_forearm_posterior'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (hipMob) pushUniqueBlock(blocks, toBlock(hipMob, undefined, 14));
            if (dailyMob) pushUniqueBlock(blocks, toBlock(dailyMob, undefined, 12));
            title = 'Tapering (Sem 2): Movilidad Suave y Descanso Activo Pre-Pico';
            focus = 'Máxima supercompensación y frescura total ≥48–72h antes del objetivo';
            targetRpe = 3.5;
          } else {
            // W11 Mon: brief crisp neural finger spark (keeps finger_max gap <= 14d across W10->W11->W12->M2 W1!)
            if (taperPos === 0 && idx === 0 && canScheduleFingerMaintenance && !masterNeedsEasyDay) {
              const sparkFinger = pickFingerMaxProtocol(true);
              if (sparkFinger) {
                const fBlk = toBlock(sparkFinger, undefined, 20);
                fBlk.sets = 3;
                fBlk.intensityPrescription =
                  'Toque neural breve de tapering (3 series frescas @ 85–90%, 3 min descanso, cero fatiga residual)';
                pushUniqueBlock(blocks, fBlk);
              }
            }
            const peakDur = taperPos === 0 ? 26 : 22;
            const peakCandidates =
              idx === 0
                ? isSportLead
                  ? ['drill_redpoint_onsight_tactics', 'boulder_pyramids']
                  : ['board_hard_session', 'limit_bouldering', 'boulder_pyramids']
                : isLastDayOfWeek
                  ? ['arc_aerobic_cap', 'volume_mileage_boulders']
                  : isSportLead
                    ? ['drill_redpoint_onsight_tactics', 'boulder_pyramids']
                    : ['boulder_pyramids', 'volume_mileage_boulders'];
            const peakP = pickBest(
              protocols,
              peakCandidates,
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (peakP) {
              const dur = peakP.id === 'arc_aerobic_cap' ? Math.max(22, peakDur) : peakDur;
              pushUniqueBlock(
                blocks,
                toBlock(peakP, isSportLead ? onsightCueHint : hardBoulderHint, dur)
              );
            }
            title =
              idx === 0
                ? `Tapering (Sem ${taperPos + 1}): Chispa Neural Breve`
                : isLastDayOfWeek
                  ? `Tapering (Sem ${taperPos + 1}): Flujo Aeróbico Suave`
                  : `Tapering (Sem ${taperPos + 1}): Pegues Frescos de Calidad`;
            focus =
              taperPos === 0
                ? 'Recorte de volumen ~35%, manteniendo frescura neuromuscular y sin pesas generales'
                : 'Recorte de volumen ~50%, máxima supercompensación previa a objetivo';
            targetRpe = idx === 0 ? (taperPos === 0 ? 7.0 : 6.0) : isLastDayOfWeek ? 5.0 : 6.5;
          }
        } else if (isDupRockSeason && !isDeload) {
          // REAL DUP (book_05 pp. 457-459 Table 10.1):
          // Mon (idx 0) = Strength/Power (finger_max + board/boulder)
          // Tue (idx 1) = Structural strength (handled above)
          // Wed (idx 2) = PE / Specific Project Transfer (<=1x/wk PE, never back-to-back!)
          // Thu/Fri (isPreWeekendLightSlot) = Technical/Aerobic Maintenance (ARC >= 22m, RPE <= 6.0, NO HTL >=48h pre-rock)
          if (idx === 0) {
            const fingerP = pickFingerMaxProtocol(meso.order === 1 || isTransitionWeek1);
            const wallCands =
              projectStyle === 'overhang_power' || hasStyleAsymmetry || hasFlatCeiling
                ? ['board_hard_session', 'limit_bouldering', 'boulder_pyramids']
                : isSportLead && meso.order === 1
                  ? ['boulder_pyramids', 'drill_redpoint_onsight_tactics', 'board_hard_session']
                  : ['board_hard_session', 'limit_bouldering', 'boulder_pyramids'];
            const wallP = pickBest(protocols, wallCands, profile, tier, forbiddenCategories, forbiddenProtocolIds);
            if (fingerP) {
              const fBlk = toBlock(fingerP, undefined, 20);
              if (meso.order === 1 || isTransitionWeek1) fBlk.sets = 3;
              pushUniqueBlock(blocks, fBlk);
            }
            if (wallP) {
              pushUniqueBlock(
                blocks,
                toBlock(
                  wallP,
                  wallP.id === 'drill_redpoint_onsight_tactics' ? onsightCueHint : `${hardBoulderHint}${styleSuffix}`,
                  30
                )
              );
            }
            if ((hasStyleAsymmetry || projectStyle === 'overhang_power') && !isTransitionWeek1) {
              const wallCore = pickBest(
                protocols,
                ['wall_core_tension_drills'],
                profile,
                tier,
                forbiddenCategories,
                forbiddenProtocolIds
              );
              if (wallCore) pushUniqueBlock(blocks, toBlock(wallCore, undefined, 14));
            }
            title = isTransitionWeek1
              ? 'DUP Ajuste Sem 1: Activación Neural de Dedos y Bloque Controlado'
              : unlockMedSequence && meso.order >= 2
                ? 'DUP Día Fuerza/Potencia: Regleta Mínima (MED) + Board/Bloque'
                : 'DUP Día Fuerza/Potencia: Dedos Frescos + Board/Bloque';
            focus = 'Estímulo neural fresco (Fuerza/Potencia) al inicio de semana en temporada de roca';
            targetRpe = isTransitionWeek1 ? 6.5 : master50 ? 7.5 : 8.0;
          } else if (isPreWeekendLightSlot || isAerobicMaintenanceDay) {
            const aeroP = pickBest(
              protocols,
              ['arc_aerobic_cap', 'threshold_intervals', 'volume_mileage_boulders'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (aeroP) {
              pushUniqueBlock(
                blocks,
                toBlock(aeroP, `${easyRouteHint} · flujo aeróbico suave pre-roca (<25% MVC)`, 26)
              );
            }
            title = 'DUP Pre-Roca (≥48h): Aeróbico Suave (ARC) y Técnica Ligera';
            focus = 'Mantenimiento aeróbico continuo sin fatiga tendinosa para llegar 100% fresco a roca';
            targetRpe = 5.5;
          } else {
            // Mid-week (Wed): PE / Project Transfer (capped <=1x/wk outside power_pe, <=2x/wk inside power_pe)
            const canUsePe = !(isConsecutiveDay && prevHadPe) && peSessionsThisWeek < (meso.phaseType === 'power_pe' ? 2 : 1);
            const midCands =
              canUsePe && meso.order >= 2 && !isTransitionWeek1
                ? isSportLead
                  ? ['lead_route_intervals', 'drill_redpoint_onsight_tactics', 'threshold_intervals']
                  : ['boulder_4x4_pe', 'boulder_6x8_low_anaerobic', 'boulder_pyramids']
                : isSportLead
                  ? ['drill_redpoint_onsight_tactics', 'threshold_intervals', 'arc_aerobic_cap']
                  : ['boulder_pyramids', 'volume_mileage_boulders', 'arc_aerobic_cap'];
            const midP = pickBest(protocols, midCands, profile, tier, forbiddenCategories, forbiddenProtocolIds);
            if (midP) {
              pushUniqueBlock(
                blocks,
                toBlock(midP, isSportLead ? onsightCueHint : `${modBoulderHint}${styleSuffix}`, 34)
              );
              if (PE_PROTOCOL_IDS.has(midP.id) || midP.category === 'power_endurance') {
                peSessionsThisWeek++;
              }
            }
            title =
              midP && (PE_PROTOCOL_IDS.has(midP.id) || midP.category === 'power_endurance')
                ? 'DUP Día PE/Proyecto: Transferencia Específica a Vía/Bloque'
                : 'DUP Día Técnico/Proyecto: Lectura a Vista y Eficiencia';
            focus = 'Transferencia específica al proyecto/roca respetando ≥48h de descanso pre-fin de semana';
            targetRpe = isTransitionWeek1 ? 6.5 : master50 ? 7.0 : 7.5;
          }
        } else if (meso.phaseType === 'base_aerobic_skill') {
          // 80/20 Conjugated Anti-Detraining: healthy >= intermediate gets 1x/wk fresh finger_max on Day 0 (non-deload)
          // instead of regressing strong fingers (>=120% BW) to novice 24mm tendon_hangs_long!
          if (idx === 0 && !isDeload && canScheduleFingerMaintenance && !masterNeedsEasyDay) {
            const maintFinger = pickFingerMaxProtocol(true);
            if (maintFinger) {
              const fBlk = toBlock(maintFinger, undefined, 20);
              fBlk.sets = isTransitionWeek1 || week === 1 ? 3 : 4;
              pushUniqueBlock(blocks, fBlk);
            }
            const baseWallCands =
              hasNarrowBase
                ? ['boulder_pyramids', 'drill_redpoint_onsight_tactics']
                : isSportLead
                  ? ['drill_redpoint_onsight_tactics', 'boulder_pyramids']
                  : ['boulder_pyramids', 'board_hard_session'];
            const baseWallP = pickBest(
              protocols,
              baseWallCands,
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (baseWallP) {
              pushUniqueBlock(
                blocks,
                toBlock(
                  baseWallP,
                  baseWallP.id === 'drill_redpoint_onsight_tactics'
                    ? onsightCueHint
                    : `${modBoulderHint}${styleSuffix}`,
                  30
                )
              );
            }
            title = isTransitionWeek1
              ? 'Ajuste M2 Sem 1: Mantenimiento Neural de Dedos y Técnica Limpia'
              : 'Mantenimiento Neural de Dedos (80/20) + Pirámide / Lectura';
            focus = 'Preservar fuerza máxima digital (≤14d) en estado fresco sin fatiga láctica';
            targetRpe = isTransitionWeek1 ? 6.5 : 7.0;
          } else {
            const baseCandidates =
              meso.order === 3
                ? isSportLead
                  ? ['drill_redpoint_onsight_tactics', 'threshold_intervals', 'arc_aerobic_cap', 'volume_mileage_boulders']
                  : ['boulder_pyramids_1_2_4_8', 'boulder_pyramids', 'volume_mileage_boulders', 'arc_aerobic_cap']
                : meso.order === 2
                  ? idx === 0
                    ? isSportLead
                      ? ['drill_redpoint_onsight_tactics', 'boulder_pyramids', 'volume_mileage_boulders']
                      : ['boulder_pyramids', 'boulder_pyramids_1_2_4_8', 'volume_mileage_boulders']
                    : ['threshold_intervals', 'arc_aerobic_cap', 'volume_mileage_boulders']
                  : idx === 0
                    ? hasStrongFingers120
                      ? ['boulder_pyramids', 'boulder_pyramids_1_2_4_8', 'volume_mileage_boulders']
                      : ['tendon_hangs_long', 'boulder_pyramids', 'volume_mileage_boulders']
                    : isLastDayOfWeek || isAerobicMaintenanceDay
                      ? ['arc_aerobic_cap', 'threshold_intervals', 'volume_mileage_boulders']
                      : isSportLead
                        ? ['threshold_intervals', 'arc_aerobic_cap', 'drill_redpoint_onsight_tactics', 'volume_mileage_boulders']
                        : ['arc_aerobic_cap', 'volume_mileage_boulders', 'boulder_pyramids'];

            const baseP = pickBest(
              protocols,
              baseCandidates,
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (baseP) {
              pushUniqueBlock(
                blocks,
                toBlock(
                  baseP,
                  isSportLead ? (baseP.id === 'drill_redpoint_onsight_tactics' ? onsightCueHint : easyRouteHint) : modBoulderHint,
                  32
                )
              );
            }
            title =
              meso.order === 3
                ? 'Continuidad Técnica, Pirámides y Lectura de Vía/Bloque'
                : meso.order === 2
                  ? 'Variedad Gestual, Ritmo y Base Aeróbica'
                  : idx === 0
                    ? 'Técnica, Pirámide Submáxima y Salud Tendinosa'
                    : 'Capacidad Aeróbica (ARC / Umbral) y Eficiencia';
            focus = 'Economía de movimiento y capilarización sin congestión límite';
            targetRpe = isDeload || masterNeedsEasyDay || isTransitionWeek1 ? 5.5 : meso.order >= 2 ? 7.0 : 6.5;
          }
        } else if (meso.phaseType === 'max_strength') {
          if (allowHighTendon && !isAerobicMaintenanceDay) {
            const fingerP = pickFingerMaxProtocol(false);
            const wallCandidates =
              tier === 'elite' && isBoulderFocus
                ? ['board_hard_session', 'system_wall_hypertrophy_recruitment', 'limit_bouldering', 'boulder_pyramids']
                : isSportLead && idx === 2
                  ? ['drill_redpoint_onsight_tactics', 'board_hard_session', 'boulder_pyramids']
                  : projectStyle === 'overhang_power' || hasStyleAsymmetry || hasFlatCeiling
                    ? ['board_hard_session', 'limit_bouldering', 'boulder_pyramids']
                    : ['board_hard_session', 'limit_bouldering', 'boulder_pyramids'];

            const wallP = pickBest(
              protocols,
              wallCandidates,
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            // Max fingers ALWAYS placed BEFORE main wall climbing!
            if (fingerP) pushUniqueBlock(blocks, toBlock(fingerP, undefined, 20));
            if (wallP) {
              pushUniqueBlock(
                blocks,
                toBlock(
                  wallP,
                  isSportLead && wallP.id === 'drill_redpoint_onsight_tactics'
                    ? onsightCueHint
                    : `${hardBoulderHint}${styleSuffix}`,
                  34
                )
              );
            }
            if ((hasStyleAsymmetry || projectStyle === 'overhang_power') && idx === 0) {
              const wallCore = pickBest(
                protocols,
                ['wall_core_tension_drills'],
                profile,
                tier,
                forbiddenCategories,
                forbiddenProtocolIds
              );
              if (wallCore) pushUniqueBlock(blocks, toBlock(wallCore, undefined, 14));
            }
            title =
              tier === 'elite' && isBoulderFocus
                ? 'Fuerza Máxima Élite (Dedos) + System Board / Bloque Límite'
                : unlockMedSequence
                  ? isSportLead && idx === 2
                    ? 'Regleta Mínima MED (Fresco) + Pegues de Calidad en Vía'
                    : 'Secuencia MAW→MED (Regleta Mínima) + Board / Bloque Límite'
                  : isSportLead && idx === 2
                    ? 'Multipresa Máxima (Fresco) + Pegues de Calidad en Vía'
                    : 'Fuerza Máxima de Dedos y Bloque al Límite';
            focus = 'Reclutamiento neural (<12s) fresco antes del muro con descansos completos 3-5 min';
            targetRpe = master50 ? 7.5 : 8.0;
          } else {
            // Guaranteed weekly aerobic maintenance (eliminates 47-day aerobic gap!)
            const secCandidates = isAerobicMaintenanceDay
              ? ['arc_aerobic_cap', 'threshold_intervals', 'volume_mileage_boulders']
              : isSportLead
                ? ['threshold_intervals', 'arc_aerobic_cap', 'volume_mileage_boulders']
                : ['arc_aerobic_cap', 'volume_mileage_boulders', 'boulder_pyramids'];
            const secP = pickBest(
              protocols,
              secCandidates,
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (secP) {
              pushUniqueBlock(
                blocks,
                toBlock(secP, isSportLead ? easyRouteHint : modBoulderHint, Math.max(24, 30))
              );
            }
            title = isDeload || masterNeedsEasyDay ? 'Descarga Técnica y Flujo Aeróbico' : 'Mantenimiento Aeróbico (80/20) y Técnica';
            focus = 'Mantener capilarización y economía de movimiento (hueco aeróbico ≤14d)';
            targetRpe = isDeload || masterNeedsEasyDay ? 5.5 : 6.5;
          }
        } else if (meso.phaseType === 'power_pe') {
          if (isAerobicMaintenanceDay || (isConsecutiveDay && prevHadPe) || peSessionsThisWeek >= 2) {
            // Guaranteed weekly aerobic maintenance + hard cap on PE (<=2x/wk, NEVER back-to-back!)
            const aeroP = pickBest(
              protocols,
              ['arc_aerobic_cap', 'threshold_intervals', 'volume_mileage_boulders'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (aeroP) {
              pushUniqueBlock(
                blocks,
                toBlock(aeroP, `${easyRouteHint} · recuperación aeróbica activa (<25% MVC)`, 26)
              );
            }
            title = 'Mantenimiento Aeróbico (ARC) y Recuperación Láctica';
            focus = 'Preservar densidad mitocondrial y evitar días consecutivos de PE láctica';
            targetRpe = 6.0;
          } else if (allowHighTendon && isBoulderFocus) {
            // Boulder focus: keep power_boulder on Mon + finger_max maintenance (gap <=14d) without campus+finger conflict!
            const powerP = pickBest(
              protocols,
              idx === 0 && canScheduleFingerMaintenance
                ? tier === 'elite'
                  ? ['one_arm_hang_prog', 'min_edge_hang', 'max_hang_7_10s', 'campus_bumps_vl20']
                  : unlockMedSequence
                    ? ['min_edge_hang', 'max_hang_7_10s', 'campus_bumps_vl20']
                    : ['max_hang_7_10s', 'campus_bumps_vl20', 'board_hard_session']
                : tier === 'elite'
                  ? ['campus_bumps_vl20', 'rfd_one_arm_levernier', 'campus_laddering', 'board_hard_session']
                  : ['campus_bumps_vl20', 'board_hard_session', 'limit_bouldering', 'boulder_pyramids'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            const boardFollowUp = pickBest(
              protocols,
              ['board_hard_session', 'system_wall_hypertrophy_recruitment', 'limit_bouldering', 'boulder_pyramids'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (powerP) pushUniqueBlock(blocks, toBlock(powerP, hardBoulderHint, 20));
            if (boardFollowUp && boardFollowUp.id !== powerP?.id) {
              pushUniqueBlock(blocks, toBlock(boardFollowUp, `${hardBoulderHint}${styleSuffix}`, 34));
            }
            title =
              powerP?.category === 'finger_max'
                ? 'Mantenimiento Neural de Dedos (80/20) + Plafón / Bloque Específico'
                : 'Potencia Explosiva (RFD) + Plafón / Bloque Específico';
            focus = 'Reclutamiento neural / RFD fresco + transferencia inmediata a bloque duro';
            targetRpe = master50 ? 7.5 : 8.0;
          } else if (idx === 0 && canScheduleFingerMaintenance && !isDeload && !masterNeedsEasyDay) {
            // Sport Lead W9-W10 Mon: fresh finger_max maintenance touch (<=14d gap!) + quality wall (NO PE on same day!)
            const maintFinger = pickFingerMaxProtocol(true);
            if (maintFinger) {
              const fBlk = toBlock(maintFinger, undefined, 20);
              fBlk.sets = 3;
              pushUniqueBlock(blocks, fBlk);
            }
            const wallP = pickBest(
              protocols,
              isSportLead
                ? ['drill_redpoint_onsight_tactics', 'boulder_pyramids', 'board_hard_session']
                : ['boulder_pyramids', 'board_hard_session'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (wallP) {
              pushUniqueBlock(
                blocks,
                toBlock(wallP, isSportLead ? onsightCueHint : `${modBoulderHint}${styleSuffix}`, 30)
              );
            }
            title = 'Mantenimiento Neural de Dedos (80/20) + Calidad en Vía/Bloque';
            focus = 'Mantener techo neural digital (≤14d) antes de las series lácticas del Miércoles';
            targetRpe = master50 ? 7.0 : 7.5;
          } else {
            // Dedicated PE session (strictly <=2x/wk and NEVER back-to-back!)
            const peCandidates = isSportLead
              ? [
                  'lead_route_intervals',
                  'threshold_intervals',
                  'active_wall_rest_intervals',
                  'drill_redpoint_onsight_tactics',
                  'boulder_4x4_pe',
                  'arc_aerobic_cap',
                  'volume_mileage_boulders',
                ]
              : [
                  'boulder_6x8_low_anaerobic',
                  'boulder_4x4_pe',
                  'active_wall_rest_intervals',
                  'boulder_pyramids',
                  'volume_mileage_boulders',
                  'arc_aerobic_cap',
                ];
            const peP = pickBest(
              protocols,
              peCandidates,
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (peP) {
              pushUniqueBlock(
                blocks,
                toBlock(peP, isSportLead ? `${modRouteHint}${styleSuffix}` : `${modBoulderHint}${styleSuffix}`, 36)
              );
              if (PE_PROTOCOL_IDS.has(peP.id) || peP.category === 'power_endurance') {
                peSessionsThisWeek++;
              }
            }
            title =
              isDeload || masterNeedsEasyDay
                ? 'Descarga Activa y Respiración'
                : isSportLead
                  ? 'Fuerza-Resistencia en Vía Deportiva'
                  : 'Fuerza-Resistencia Específica en Bloque';
            focus = 'Tolerancia a la congestión manteniendo técnica limpia (sin días PE consecutivos)';
            targetRpe = isDeload || masterNeedsEasyDay ? 5.5 : master50 ? 7.5 : 8.0;
          }
        }

        // Required injury prehab injection: rotate ALL requiredPrehabIds without duplicating!
        if (sessionType !== 'mobility_recovery') {
          if (requiredPrehabList.length > 0) {
            const reqId = requiredPrehabList[idx % requiredPrehabList.length];
            const reqP = pickBest(
              protocols,
              [reqId, 'antagonist_wrist_forearm'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (reqP) {
              pushUniqueBlock(blocks, toBlock(reqP, undefined, 12));
              scheduledPrehabsThisWeek.add(reqP.id);
            }
          } else if (effectiveDays <= 2 && profile.includeGeneralStrength && !isTaper) {
            sessionType = 'hybrid';
            const antP = pickBest(
              protocols,
              ['general_strength_bodyweight_rings', 'antagonist_wrist_forearm'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (antP) pushUniqueBlock(blocks, toBlock(antP, undefined, 15));
          } else {
            const antP = pickBest(
              protocols,
              ['antagonist_wrist_forearm'],
              profile,
              tier,
              forbiddenCategories,
              forbiddenProtocolIds
            );
            if (antP) pushUniqueBlock(blocks, toBlock(antP, undefined, 10));
          }
        }

        // On the last session of the week, guarantee ANY remaining unscheduled requiredPrehabId is included!
        if (idx === days.length - 1 && requiredPrehabList.length > 0) {
          for (const reqId of requiredPrehabList) {
            if (!scheduledPrehabsThisWeek.has(reqId)) {
              const missingP = pickBest(
                protocols,
                [reqId],
                profile,
                tier,
                forbiddenCategories,
                forbiddenProtocolIds
              );
              if (missingP) {
                pushUniqueBlock(blocks, toBlock(missingP, undefined, 10));
                scheduledPrehabsThisWeek.add(missingP.id);
              }
            }
          }
        }

        if (profile.includeMobilityWork && sessionType !== 'mobility_recovery') {
          const mobTarget = pickBest(
            protocols,
            profile.limiters.includes('mobility_flexibility')
              ? ['feehally_10_daily_stretches', 'mobility_hip_dynamic_static']
              : ['flexibility_forearm_posterior', 'feehally_10_daily_stretches'],
            profile,
            tier,
            forbiddenCategories,
            forbiddenProtocolIds
          );
          if (mobTarget) {
            pushUniqueBlock(
              blocks,
              toBlock(mobTarget, undefined, profile.limiters.includes('mobility_flexibility') ? 14 : 11)
            );
          }
        }
      }

      // Scale individual block durations respecting physiological minimums & keep EXACT duration sync!
      const ordered = orderBlocksSafely(blocks);
      const blockScaleFactor =
        sessionType === 'mobility_recovery' && (isContiguous4MidRecovery || hitsConsecutiveClimbingCap)
          ? Math.max(0.88, Math.min(1.05, volumeMultiplier))
          : volumeMultiplier;
      const scaledBlocks = scaleBlocksToTargetDuration(
        ordered,
        blockScaleFactor,
        profile.minutesPerSession,
        sessionType === 'climbing' || sessionType === 'hybrid' ? minWarmupMinutes : 10,
        requiredPrehabIds
      );
      const durationMinutes = scaledBlocks.reduce((s, b) => s + b.durationMinutes, 0);
      const hasHighTendon = scaledBlocks.some((b) => {
        const def = protocols.find((p) => p.id === b.protocolId);
        return Boolean(def?.highTendonLoad);
      });
      const hasPeBlock = scaledBlocks.some(
        (b) => PE_PROTOCOL_IDS.has(b.protocolId) || b.category === 'power_endurance' || b.category === 'finger_pe'
      );

      prevHadHighTendon = hasHighTendon;
      prevHadPe = hasPeBlock;
      prevTargetRpe = targetRpe;
      prevDayOfWeek = dayOfWeek;
      if (sessionType === 'climbing' || sessionType === 'hybrid') {
        consecutiveClimbingDays = isConsecutiveDay ? consecutiveClimbingDays + 1 : 1;
      } else {
        consecutiveClimbingDays = 0;
      }
      if (sessionType === 'strength_conditioning') {
        scheduledStrengthThisWeek = true;
      }

      const safetyNotes: string[] = [];
      if (hasHighTendon) {
        safetyNotes.push('Dejar mínimo 48h antes de otra carga alta de dedos/campus.');
      }
      if (master50) {
        safetyNotes.push('Calentamiento extendido ≥30 min y sin días intensos consecutivos (>50 años).');
      }
      if (profile.includeMobilityWork && sessionType !== 'mobility_recovery') {
        safetyNotes.push('Estiramientos estáticos largos (>8s) solo al finalizar la sesión.');
      }
      if (youthU16) {
        safetyNotes.push('Tolerancia CERO a dolor/inflamación en articulación PIP (<16 años).');
      }
      if (hasHighExternalLoad && sessionType === 'strength_conditioning') {
        safetyNotes.push('Carga externa ≥5h/sem: tren inferior al 70–75% sin fallo (RIR 2–3) para proteger piernas.');
      }
      if (isDupRockSeason && isPreWeekendLightSlot) {
        safetyNotes.push('DUP temporada de roca: sesión ligera ≥48h antes del fin de semana para llegar fresco a roca.');
      }

      sessions.push({
        id: `w${week}_d${dayOfWeek}`,
        dayOfWeek,
        dayLabel,
        sessionType,
        title,
        focus,
        durationMinutes,
        targetRpe,
        plannedLoad: Math.round(durationMinutes * targetRpe),
        highTendonLoad: hasHighTendon,
        warmupCues:
          sessionType === 'strength_conditioning'
            ? ['5-8 min movilidad dinámica articular + 1 serie ligera de activación escapular.']
            : sessionType === 'mobility_recovery'
              ? ['5-10 min paseo/bici suave o foam roller (8-10 pasadas) antes de estirar.']
              : [
                  master50
                    ? 'Calentamiento extendido ≥30 min progresivo: movilidad dinámica (<8s) + activación escapular.'
                    : '10 min movilidad dinámica (<8s por estiramiento: cosaca, rotaciones, puente torácico).',
                  '≥100 movimientos fáciles en pared progresando gradualmente antes de pasos intensos.',
                ],
        blocks: scaledBlocks,
        safetyNotes,
      });
    });

    const targetLoad = sessions.reduce((s, sess) => s + sess.plannedLoad, 0);
    microcycles.push({
      weekNumber: week,
      mesocycleId: meso.id,
      isDeload,
      targetLoad,
      volumeMultiplier,
      intensityFocus: isTaper
        ? `Tapering progresivo (${Math.round((1 - volumeMultiplier) * 100)}% recorte volumen, sin pesas)`
        : isTransitionWeek1
          ? 'Ajuste/Transición Sem 1 post-macrociclo (~0.78× volumen, book_04 p. 249)'
          : isDeload
            ? 'Semana de descarga: asimilación y movilidad'
            : meso.primaryFocus,
      sessions,
    });
  }

  // Smooth any accidental inter-week spike (e.g. non-deload > +25% vs prev non-deload, or deload rebound > +65%)
  // and guarantee genuine progressive taper drop (W11 <= -35% of peak, W12 <= -48% of peak & strictly < W11)
  let peakNonDeloadLoad = 0;
  let prevNonDeloadLoad = 0;
  for (let i = 0; i < microcycles.length; i++) {
    const wk = microcycles[i];
    const meso = mesocycles.find((m) => m.id === wk.mesocycleId);
    const prevWk = i > 0 ? microcycles[i - 1] : null;
    const prevMeso = prevWk ? mesocycles.find((m) => m.id === prevWk.mesocycleId) : null;

    if (!wk.isDeload && meso?.phaseType !== 'peak_taper') {
      const capFromPrevNonDeload =
        prevNonDeloadLoad > 0 && prevMeso?.phaseType !== 'rehab_foundation'
          ? Math.round(prevNonDeloadLoad * 1.24)
          : Infinity;
      const capFromDeloadRebound =
        prevWk && prevWk.isDeload ? Math.round(prevWk.targetLoad * 1.65) : Infinity;
      const maxAllowed = Math.min(capFromPrevNonDeload, capFromDeloadRebound);

      if (Number.isFinite(maxAllowed) && wk.targetLoad > maxAllowed && wk.targetLoad > 0) {
        const ratio = maxAllowed / wk.targetLoad;
        wk.sessions = wk.sessions.map((s) => {
          const nextBlocks = scaleBlocksToTargetDuration(
            s.blocks,
            Math.max(0.75, ratio),
            profile.minutesPerSession,
            s.sessionType === 'climbing' || s.sessionType === 'hybrid' ? minWarmupMinutes : 10,
            requiredPrehabIds
          );
          const nextDur = nextBlocks.reduce((sum, b) => sum + b.durationMinutes, 0);
          const nextRpe =
            nextDur * s.targetRpe > s.plannedLoad * ratio
              ? Math.max(5.0, Number((s.targetRpe - 0.5).toFixed(1)))
              : s.targetRpe;
          return {
            ...s,
            blocks: nextBlocks,
            durationMinutes: nextDur,
            targetRpe: nextRpe,
            plannedLoad: Math.round(nextDur * nextRpe),
          };
        });
        wk.targetLoad = wk.sessions.reduce((sum, s) => sum + s.plannedLoad, 0);
      }

      prevNonDeloadLoad = wk.targetLoad;
      peakNonDeloadLoad = Math.max(peakNonDeloadLoad, wk.targetLoad);
    } else if (meso?.phaseType === 'peak_taper' && peakNonDeloadLoad > 0) {
      const taperPos = weekPosInMeso(wk.weekNumber, meso);
      const targetMax =
        taperPos === 0
          ? Math.round(peakNonDeloadLoad * 0.64)
          : Math.min(
              Math.round(peakNonDeloadLoad * 0.5),
              prevWk ? Math.round(prevWk.targetLoad * 0.84) : Math.round(peakNonDeloadLoad * 0.5)
            );
      if (wk.targetLoad > targetMax && wk.targetLoad > 0) {
        const ratio = targetMax / wk.targetLoad;
        wk.sessions = wk.sessions.map((s) => {
          const nextBlocks = scaleBlocksToTargetDuration(
            s.blocks,
            Math.max(0.65, ratio),
            profile.minutesPerSession,
            s.sessionType === 'climbing' || s.sessionType === 'hybrid' ? minWarmupMinutes : 10,
            requiredPrehabIds
          );
          const nextDur = nextBlocks.reduce((sum, b) => sum + b.durationMinutes, 0);
          const nextRpe = Math.max(4.0, Number((s.targetRpe * Math.min(1, ratio + 0.08)).toFixed(1)));
          return {
            ...s,
            blocks: nextBlocks,
            durationMinutes: nextDur,
            targetRpe: nextRpe,
            plannedLoad: Math.round(nextDur * nextRpe),
          };
        });
        wk.targetLoad = wk.sessions.reduce((sum, s) => sum + s.plannedLoad, 0);
      }
    }
  }

  // Attach explicit numeric addedWeightKg to weighted finger/pull blocks (capped to progression.ts ceilings)
  const bwKg = Math.max(40, Math.min(120, profile.bodyWeightKg ?? 70));
  const fingerCeilingKg = Math.min(50, Math.round(bwKg * 0.6 * 10) / 10);
  const pullCeilingKg = Math.min(60, Math.round(bwKg * 0.75 * 10) / 10);
  const weightedFingerIds = new Set([
    'max_hang_7_10s',
    'short_hard_hangs_5s',
    'horst_max_weight_7_53',
    'long_max_hangs_20s',
    'hit_max_strength_wall',
  ]);
  const weightedPullIds = new Set(['weighted_pullups_max']);
  const fingerBmPct = context?.benchmarks
    ?.filter((b) => b.testType === 'max_hang_20mm_7s_pct_bw')
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
    .pop()?.value;
  const pullBmPct = context?.benchmarks
    ?.filter((b) => b.testType === 'weighted_pullup_pct_bw')
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
    .pop()?.value;
  const baseFingerKg =
    fingerBmPct !== undefined
      ? Math.max(0, Math.round(((fingerBmPct - 100) / 100) * bwKg * 0.88 * 2) / 2)
      : tier === 'elite'
        ? Math.round(bwKg * 0.3 * 2) / 2
        : tier === 'advanced'
          ? Math.round(bwKg * 0.2 * 2) / 2
          : Math.round(bwKg * 0.1 * 2) / 2;
  const basePullKg =
    pullBmPct !== undefined
      ? Math.max(0, Math.round(((pullBmPct - 100) / 100) * bwKg * 0.85 * 2) / 2)
      : tier === 'elite'
        ? Math.round(bwKg * 0.35 * 2) / 2
        : tier === 'advanced'
          ? Math.round(bwKg * 0.25 * 2) / 2
          : Math.round(bwKg * 0.15 * 2) / 2;

  for (const wk of microcycles) {
    const deloadFactor = wk.isDeload ? 0.85 : 1.0;
    for (const sess of wk.sessions) {
      for (const blk of sess.blocks) {
        if (blk.addedWeightKg !== undefined) continue;
        const textKgMatch = blk.intensityPrescription.match(/([+-]?\d+(?:[.,]\d+)?)\s*kg\b/i);
        const parsedTextKg = textKgMatch ? Number(textKgMatch[1].replace(',', '.')) : undefined;
        if (weightedFingerIds.has(blk.protocolId)) {
          const rawKg = parsedTextKg ?? Math.round(baseFingerKg * deloadFactor * 2) / 2;
          blk.addedWeightKg = Math.min(fingerCeilingKg, Math.round(rawKg * 10) / 10);
        } else if (weightedPullIds.has(blk.protocolId)) {
          const rawKg = parsedTextKg ?? Math.round(basePullKg * deloadFactor * 2) / 2;
          blk.addedWeightKg = Math.min(pullCeilingKg, Math.round(rawKg * 10) / 10);
        } else if (
          parsedTextKg !== undefined &&
          (blk.category === 'finger_max' || blk.category === 'finger_pe' || blk.category === 'pull_max')
        ) {
          const cap = blk.category === 'pull_max' ? pullCeilingKg : fingerCeilingKg;
          blk.addedWeightKg = Math.min(cap, Math.round(parsedTextKg * 10) / 10);
        }
      }
    }
  }

  const externalLoadNotes = (profile.externalLoad?.otherSports ?? []).map(
    (s) => `${s.name}: ${s.hoursPerWeek}h/sem (${s.intensity})${s.notes ? ` — ${s.notes}` : ''}`
  );

  return {
    schemaVersion: 2,
    id: `plan_${Date.now()}`,
    profileId: profile.id,
    title: profile.isTemplate
      ? 'Plantilla de Referencia — Escalada, Fuerza y Elasticidad (12 sem)'
      : `Plan ${profile.name} (${totalWeeks} semanas)`,
    isDraftTemplate: profile.isTemplate,
    createdAt: new Date().toISOString(),
    startDate: new Date().toISOString().slice(0, 10),
    totalWeeks,
    climberTier: tier,
    primaryDiscipline: profile.primaryDiscipline,
    periodizationModelId: modelId,
    periodizationModelName: modelName,
    periodizationRationale: modelRationale,
    safetyConstraintsApplied,
    externalLoadNotes: externalLoadNotes.length > 0 ? externalLoadNotes : undefined,
    taperStrategy:
      'Tapering progresivo de 2 semanas (-35% en primera semana y -50% en semana pico, manteniendo chispa breve y 2 días de descanso previos; Consuegra pp. 237-239, Climbing Bible pp. 597-599).',
    mesocycles,
    microcycles,
    modelCitations,
    adaptationHistory: [],
  };
}

function weekPosInMeso(weekNumber: number, meso: Mesocycle): number {
  return Math.max(0, weekNumber - meso.startWeek);
}

export interface ClinicalAdjustmentContext {
  joint?: 'finger' | 'elbow' | 'shoulder' | 'lower_back_knee' | 'general';
  logs?: SessionLog[];
  latestCheckIn?: WeeklyCheckIn | null;
}

function inferAffectedJoint(context?: ClinicalAdjustmentContext): 'finger' | 'elbow' | 'shoulder' | 'lower_back_knee' | 'general' {
  if (context?.joint) return context.joint;
  const recentLogs = (context?.logs ?? []).slice(-4);
  const maxFinger = recentLogs.reduce((m, l) => Math.max(m, l.fingerPain ?? 0), 0);
  const maxElbow = recentLogs.reduce((m, l) => Math.max(m, l.elbowPain ?? 0), 0);
  const maxShoulder = recentLogs.reduce((m, l) => Math.max(m, l.shoulderPain ?? 0), 0);
  const maxBackKnee = recentLogs.reduce((m, l) => Math.max(m, l.lowerBackKneePain ?? 0), 0);

  const notes = (context?.latestCheckIn?.persistentPainNotes ?? '').toLowerCase();
  if (notes.includes('codo') || notes.includes('elbow') || notes.includes('epicondil') || notes.includes('epitrocl')) {
    return 'elbow';
  }
  if (notes.includes('hombro') || notes.includes('shoulder') || notes.includes('manguito')) {
    return 'shoulder';
  }
  if (notes.includes('rodilla') || notes.includes('lumbar') || notes.includes('espalda')) {
    return 'lower_back_knee';
  }
  if (notes.includes('dedo') || notes.includes('polea') || notes.includes('a2') || notes.includes('a4') || notes.includes('finger')) {
    return 'finger';
  }

  const maxAll = Math.max(maxFinger, maxElbow, maxShoulder, maxBackKnee);
  if (maxAll >= 2) {
    if (maxElbow === maxAll && maxElbow > maxFinger) return 'elbow';
    if (maxShoulder === maxAll && maxShoulder > maxFinger) return 'shoulder';
    if (maxBackKnee === maxAll && maxBackKnee > maxFinger) return 'lower_back_knee';
    if (maxFinger === maxAll) return 'finger';
  }
  return 'general';
}

function trimWeekToMaxLoad(
  wk: Microcycle,
  maxLoad: number,
  protocols: ProtocolDef[]
): void {
  if (wk.targetLoad <= maxLoad || wk.targetLoad <= 0 || maxLoad <= 0) return;
  const ratio = maxLoad / wk.targetLoad;
  wk.sessions = wk.sessions.map((sess) => {
    const minWarmup = sess.blocks[0]?.category === 'warmup' ? Math.min(20, sess.blocks[0].durationMinutes) : 10;
    const nextBlocks = scaleBlocksToTargetDuration(
      sess.blocks,
      Math.max(0.6, Math.min(0.95, ratio)),
      Math.max(30, Math.round(sess.durationMinutes * Math.max(0.65, ratio + 0.05))),
      minWarmup
    );
    const nextDur = nextBlocks.reduce((sum, b) => sum + b.durationMinutes, 0);
    let nextRpe = sess.targetRpe;
    if (nextDur * nextRpe > sess.plannedLoad * ratio) {
      const targetRpeCalc = (sess.plannedLoad * ratio) / Math.max(1, nextDur);
      nextRpe = Math.max(3.5, Math.min(sess.targetRpe, Number(targetRpeCalc.toFixed(1))));
    }
    return recomputeSessionMetrics(
      {
        ...sess,
        blocks: nextBlocks,
        targetRpe: nextRpe,
      },
      protocols
    );
  });
  wk.targetLoad = wk.sessions.reduce((sum, s) => sum + s.plannedLoad, 0);
  // Final exact RPE nudge if physiological block floors kept load slightly above maxLoad
  if (wk.targetLoad > maxLoad && wk.targetLoad > 0) {
    const finalRatio = maxLoad / wk.targetLoad;
    wk.sessions = wk.sessions.map((sess) => {
      const nextRpe = Math.max(3.0, Number((sess.targetRpe * finalRatio).toFixed(1)));
      return recomputeSessionMetrics({ ...sess, targetRpe: nextRpe }, protocols);
    });
    wk.targetLoad = wk.sessions.reduce((sum, s) => sum + s.plannedLoad, 0);
  }
}

function enforcePostAdaptationLoadSafety(
  plan: MacrocyclePlan,
  protocols: ProtocolDef[]
): void {
  const mesoById = new Map(plan.mesocycles.map((m) => [m.id, m]));
  let prevNonDeloadLoad = 0;
  let prevNonDeloadPhase = '';
  let peakNonDeloadLoad = 0;

  for (let i = 0; i < plan.microcycles.length; i++) {
    const wk = plan.microcycles[i];
    const meso = mesoById.get(wk.mesocycleId);
    const phase = meso?.phaseType ?? '';
    const prevWk = i > 0 ? plan.microcycles[i - 1] : null;
    const prevMeso = prevWk ? mesoById.get(prevWk.mesocycleId) : null;
    const prevPhase = prevMeso?.phaseType ?? '';

    if (!wk.isDeload && phase !== 'peak_taper' && wk.targetLoad > 0) {
      const exemptRehab = prevNonDeloadPhase === 'rehab_foundation' && phase !== 'rehab_foundation';
      const capNonDeload =
        !exemptRehab && prevNonDeloadLoad > 0 ? Math.round(prevNonDeloadLoad * 1.3) : Infinity;
      const exemptRehabDeload = prevPhase === 'rehab_foundation' && phase !== 'rehab_foundation';
      const capRebound =
        !exemptRehabDeload && prevWk && prevWk.isDeload && prevWk.targetLoad > 0
          ? Math.round(prevWk.targetLoad * 1.9)
          : Infinity;
      const cap = Math.min(capNonDeload, capRebound);
      if (Number.isFinite(cap) && wk.targetLoad > cap) {
        trimWeekToMaxLoad(wk, cap, protocols);
      }
      prevNonDeloadLoad = wk.targetLoad;
      prevNonDeloadPhase = phase;
      peakNonDeloadLoad = Math.max(peakNonDeloadLoad, wk.targetLoad);
    } else if (phase === 'peak_taper') {
      wk.volumeMultiplier = Math.min(wk.volumeMultiplier, 0.65);
      const isSecondOrLaterTaper = prevWk && prevPhase === 'peak_taper' && prevWk.mesocycleId === wk.mesocycleId;
      const peakCap = peakNonDeloadLoad > 0 ? Math.round(peakNonDeloadLoad * (isSecondOrLaterTaper ? 0.55 : 0.66)) : Infinity;
      const monotonicCap =
        isSecondOrLaterTaper && prevWk && prevWk.targetLoad > 0
          ? Math.round(prevWk.targetLoad * 0.85)
          : Infinity;
      const cap = Math.min(peakCap, monotonicCap);
      if (Number.isFinite(cap) && wk.targetLoad > cap) {
        trimWeekToMaxLoad(wk, cap, protocols);
      }
      if (isSecondOrLaterTaper && prevWk) {
        wk.volumeMultiplier = Math.min(
          wk.volumeMultiplier,
          Number(Math.max(0.35, prevWk.volumeMultiplier * 0.82).toFixed(2))
        );
      }
    }
  }
}

export function applyClinicalAdjustmentToPlan(
  plan: MacrocyclePlan,
  flagId: string,
  fromWeek: number,
  protocols: ProtocolDef[],
  context?: ClinicalAdjustmentContext
): MacrocyclePlan {
  const nextPlan: MacrocyclePlan = JSON.parse(JSON.stringify(plan)) as MacrocyclePlan;
  const affectedWeeks: number[] = [];
  let summary = '';
  let citations: CitationRef[] = [];

  const safeHang = protocols.find((p) => p.id === 'tendon_hangs_long');
  const safePulley = protocols.find((p) => p.id === 'pulley_progressive_rehab');
  const safeElbow = protocols.find((p) => p.id === 'elbow_eccentric_rehab');
  const safeShoulder = protocols.find((p) => p.id === 'shoulder_scapular_prehab');
  const safeAntag = protocols.find((p) => p.id === 'antagonist_wrist_forearm');
  const safeDrill = protocols.find((p) => p.id === 'drill_silent_feet_glue_hands');
  const safeArc = protocols.find((p) => p.id === 'arc_aerobic_cap');
  const safePyramids = protocols.find((p) => p.id === 'boulder_pyramids');
  const safeTactics = protocols.find((p) => p.id === 'drill_redpoint_onsight_tactics');
  const safeMob =
    protocols.find((p) => p.id === 'feehally_10_daily_stretches') ??
    protocols.find((p) => p.id === 'mobility_hip_dynamic_static');
  const mesoById = new Map(nextPlan.mesocycles.map((m) => [m.id, m]));

  if (
    flagId === 'tendon_pain_alert' ||
    flagId === 'pain_24h_baseline_alert' ||
    flagId === 'checkin_pain_24h_alert'
  ) {
    const joint = inferAffectedJoint(context);
    const preFlareNonDeload = nextPlan.microcycles
      .filter((w) => w.weekNumber < fromWeek && !w.isDeload && mesoById.get(w.mesocycleId)?.phaseType !== 'peak_taper')
      .map((w) => w.targetLoad);
    const preFlareRefLoad =
      preFlareNonDeload.length > 0 ? preFlareNonDeload[preFlareNonDeload.length - 1] : 0;

    for (const wk of nextPlan.microcycles) {
      const meso = mesoById.get(wk.mesocycleId);
      // Phase 1 & 2 (W and W+1): Full joint-specific unloading + rehab
      if (wk.weekNumber >= fromWeek && wk.weekNumber <= fromWeek + 1) {
        affectedWeeks.push(wk.weekNumber);
        wk.isDeload = true;
        wk.volumeMultiplier = Math.min(wk.volumeMultiplier, 0.68);
        for (let si = 0; si < wk.sessions.length; si++) {
          const sess = wk.sessions[si];
          const updatedBlocks: SessionBlock[] = [];
          for (const b of sess.blocks) {
            const def = protocols.find((p) => p.id === b.protocolId);
            const isElbowTrigger =
              (joint === 'elbow' || joint === 'general') &&
              (b.protocolId === 'weighted_pullups_max' ||
                b.protocolId === 'lockoff_isometric' ||
                b.category === 'pull_max' ||
                b.category === 'campus' ||
                b.protocolId === 'one_arm_hang_prog' ||
                (joint === 'elbow' &&
                  (b.protocolId === 'lead_route_intervals' ||
                    b.protocolId === 'board_hard_session' ||
                    b.protocolId === 'limit_bouldering' ||
                    b.protocolId === 'boulder_4x4_pe' ||
                    b.protocolId === 'horst_repeaters_10_5' ||
                    b.protocolId === 'repeaters_7_3' ||
                    b.protocolId === 'system_wall_hypertrophy_recruitment' ||
                    b.protocolId === 'max_hang_7_10s' ||
                    b.protocolId === 'min_edge_hang' ||
                    b.protocolId === 'short_hard_hangs_5s')));
            const isFingerTrigger =
              (joint === 'finger' || joint === 'general') &&
              (Boolean(def?.highTendonLoad) ||
                b.category === 'finger_max' ||
                b.category === 'finger_pe' ||
                b.category === 'campus' ||
                b.protocolId === 'limit_bouldering' ||
                b.protocolId === 'board_hard_session' ||
                b.protocolId === 'boulder_4x4_pe' ||
                b.protocolId === 'boulder_6x8_low_anaerobic' ||
                b.protocolId === 'active_wall_rest_intervals' ||
                b.protocolId === 'lead_route_intervals' ||
                b.protocolId === 'horst_repeaters_10_5' ||
                b.protocolId === 'repeaters_7_3' ||
                (joint === 'finger' &&
                  b.protocolId === 'drill_redpoint_onsight_tactics' &&
                  b.durationMinutes >= 30));
            const isShoulderTrigger =
              joint === 'shoulder' &&
              (b.category === 'campus' ||
                b.category === 'pull_max' ||
                b.protocolId === 'general_strength_bodyweight_rings' ||
                b.protocolId === 'drill_inward_arcs_dynos' ||
                b.protocolId === 'one_arm_hang_prog');

            if (isElbowTrigger) {
              const rep =
                b.category === 'power_endurance' || b.category === 'power_boulder'
                  ? safeArc ?? safeDrill ?? safeElbow
                  : safeElbow ?? safeAntag ?? safeDrill;
              if (rep) {
                const dur =
                  rep.id === 'arc_aerobic_cap'
                    ? Math.max(20, Math.round(b.durationMinutes * 0.65))
                    : Math.max(12, Math.round(b.durationMinutes * 0.75));
                pushUniqueBlock(updatedBlocks, toBlock(rep, undefined, dur));
              }
            } else if (isFingerTrigger) {
              const rep =
                b.category.startsWith('finger') && (safePulley ?? safeHang)
                  ? (safePulley ?? safeHang)
                  : safeArc ?? safeDrill ?? safeHang;
              if (rep) {
                const dur =
                  rep.id === 'arc_aerobic_cap'
                    ? Math.max(20, Math.round(b.durationMinutes * 0.7))
                    : Math.max(15, Math.round(b.durationMinutes * 0.75));
                pushUniqueBlock(updatedBlocks, toBlock(rep, undefined, dur));
              }
            } else if (isShoulderTrigger) {
              const rep = safeShoulder ?? safeDrill;
              if (rep) pushUniqueBlock(updatedBlocks, toBlock(rep, undefined, Math.max(12, Math.round(b.durationMinutes * 0.75))));
            } else {
              const minKeep = getPhysiologicalMinMinutes(b, b.category === 'warmup' ? b.durationMinutes : 10);
              const keepDur =
                b.category === 'warmup'
                  ? b.durationMinutes
                  : Math.max(minKeep, Math.round(b.durationMinutes * 0.8));
              pushUniqueBlock(updatedBlocks, { ...b, durationMinutes: keepDur });
            }
          }

          // Inject elbow_eccentric_rehab 3x/wk (book_04 p. 218; book_01 p. 555)
          if (joint === 'elbow' && safeElbow && si < 3) {
            pushUniqueBlock(updatedBlocks, toBlock(safeElbow, undefined, 14));
          } else if (joint === 'shoulder' && safeShoulder && si < 2) {
            pushUniqueBlock(updatedBlocks, toBlock(safeShoulder, undefined, 14));
          } else if (joint === 'finger' && safePulley && si === 0) {
            pushUniqueBlock(updatedBlocks, toBlock(safePulley, undefined, 15));
          }

          sess.blocks = updatedBlocks;
          sess.targetRpe = Math.max(4, Number((sess.targetRpe - 1.5).toFixed(1)));
          const note =
            joint === 'elbow'
              ? 'Ajustado por alerta de codo: suprimidos pull_max/board/PE/max hangs y añadido excéntrico lento 3×/sem.'
              : joint === 'finger'
                ? 'Ajustado por alerta digital (regla 24h): suprimidos max hangs, campus, repeaters, bloque límite y vías límite.'
                : 'Ajustado por alerta tendinosa: carga reducida y sin alta carga en dedos ni tracción máxima.';
          if (!sess.safetyNotes.includes(note)) sess.safetyNotes.push(note);
          wk.sessions[si] = recomputeSessionMetrics(sess, protocols);
        }
        wk.targetLoad = wk.sessions.reduce((s, x) => s + x.plannedLoad, 0);
      } else if (wk.weekNumber === fromWeek + 2 && meso?.phaseType !== 'peak_taper') {
        // Phase 3 (W+2): Mandatory progressive return ramp (<=85% load, no immediate jump back to 4x4/repeaters/board/pull_max!)
        affectedWeeks.push(wk.weekNumber);
        wk.volumeMultiplier = Math.min(wk.volumeMultiplier, 0.85);
        wk.intensityFocus = `Rampa de retorno clínico (≤85% carga) — ${wk.intensityFocus}`;
        const returnBlockedIds = new Set([
          'boulder_4x4_pe',
          'horst_repeaters_10_5',
          'repeaters_7_3',
          'weighted_pullups_max',
          'lockoff_isometric',
          'board_hard_session',
          'limit_bouldering',
          'campus_laddering',
          'campus_bumps_vl20',
          'campus_double_dyno',
          'lead_route_intervals',
        ]);
        for (let si = 0; si < wk.sessions.length; si++) {
          const sess = wk.sessions[si];
          const updatedBlocks: SessionBlock[] = [];
          for (const b of sess.blocks) {
            if (returnBlockedIds.has(b.protocolId) || b.category === 'campus' || b.category === 'pull_max') {
              const rep =
                b.category === 'finger_pe'
                  ? safeHang ?? safePulley ?? safeDrill
                  : b.category === 'pull_max'
                    ? (joint === 'elbow' ? safeElbow : safeAntag) ?? safeDrill
                    : safeTactics ?? safePyramids ?? safeArc ?? safeDrill;
              if (rep) {
                const dur =
                  rep.id === 'arc_aerobic_cap'
                    ? Math.max(20, Math.round(b.durationMinutes * 0.8))
                    : Math.max(15, Math.round(b.durationMinutes * 0.8));
                pushUniqueBlock(updatedBlocks, toBlock(rep, undefined, dur));
              }
            } else {
              const minKeep = getPhysiologicalMinMinutes(b, b.category === 'warmup' ? b.durationMinutes : 10);
              const keepDur =
                b.category === 'warmup'
                  ? b.durationMinutes
                  : Math.max(minKeep, Math.round(b.durationMinutes * 0.85));
              pushUniqueBlock(updatedBlocks, { ...b, durationMinutes: keepDur });
            }
          }
          if (joint === 'elbow' && safeElbow && si < 2) {
            pushUniqueBlock(updatedBlocks, toBlock(safeElbow, undefined, 12));
          } else if (joint === 'finger' && safePulley && si === 0) {
            pushUniqueBlock(updatedBlocks, toBlock(safePulley, undefined, 12));
          }
          sess.blocks = updatedBlocks;
          sess.targetRpe = Math.max(5.0, Number((sess.targetRpe - 0.5).toFixed(1)));
          const rampNote =
            'Semana W+2 de retorno clínico progresivo (≤85% carga, RPE -0.5, sin 4×4/repeaters/board límite ni dominadas máximas).';
          if (!sess.safetyNotes.includes(rampNote)) sess.safetyNotes.push(rampNote);
          wk.sessions[si] = recomputeSessionMetrics(sess, protocols);
        }
        wk.targetLoad = wk.sessions.reduce((s, x) => s + x.plannedLoad, 0);
        if (preFlareRefLoad > 0 && wk.targetLoad > Math.round(preFlareRefLoad * 0.85)) {
          trimWeekToMaxLoad(wk, Math.round(preFlareRefLoad * 0.85), protocols);
        }
      }
    }
    summary =
      joint === 'elbow'
        ? 'Rampa clínica de codo (3 fases) aplicada: suprimidas dominadas máximas/board/PE/max hangs, añadido excéntrico lento 3×/sem y retorno progresivo W+2 ≤85%.'
        : flagId === 'pain_24h_baseline_alert' || flagId === 'checkin_pain_24h_alert'
          ? 'Regla 24h (3 fases) aplicada: suprimidas cargas tendinosas altas 2 semanas + rampa de retorno W+2 ≤85%.'
          : 'Rampa clínica tendinosa (3 fases) aplicada: descarga articular 2 semanas + retorno progresivo W+2 ≤85%.';
    citations = [
      {
        sourceId: 'book_01_climbing_bible_technical',
        chapter: 'Ch. 5: Pain Monitoring, 24h Rule & Gradual Return',
        pages: '533-534, 540-560',
        rationale: 'Descargar carga articular y reintroducir progresivamente en W+2 sin saltos bruscos.',
      },
      {
        sourceId: 'book_04_science_of_climbing',
        chapter: 'Ch. 8: Epicondylitis & Tendon Rehab',
        pages: '217-218',
        rationale: 'Protocolo excéntrico lento 3×/sem para epicondilitis y preservación del tapering.',
      },
    ];
  } else if (
    flagId === 'acwr_spike_alert' ||
    flagId === 'fatigue_grade_af_alert' ||
    flagId === 'morning_rhr_spike_alert' ||
    flagId === 'checkin_fatigue_af_alert'
  ) {
    const wk = nextPlan.microcycles.find((w) => w.weekNumber === fromWeek) ?? nextPlan.microcycles[0];
    if (wk) {
      affectedWeeks.push(wk.weekNumber);
      wk.isDeload = true;
      wk.volumeMultiplier = 0.65;
      wk.intensityFocus =
        flagId === 'fatigue_grade_af_alert' || flagId === 'checkin_fatigue_af_alert'
          ? 'Descarga obligatoria por fatiga acumulada (escala A–F)'
          : flagId === 'morning_rhr_spike_alert'
            ? 'Descarga autonómica por elevación de pulso matutino (+10%)'
            : 'Descarga anticipada por pico ACWR (>1.35)';
      wk.sessions = wk.sessions.map((sess) => {
        const nextBlocks: SessionBlock[] = [];
        for (const b of sess.blocks) {
          const def = protocols.find((p) => p.id === b.protocolId);
          if (
            (flagId === 'fatigue_grade_af_alert' || flagId === 'checkin_fatigue_af_alert') &&
            (def?.highTendonLoad || b.category === 'campus' || b.category === 'finger_max')
          ) {
            if (safeDrill) pushUniqueBlock(nextBlocks, toBlock(safeDrill, undefined, 15));
          } else {
            const nextDur =
              b.category === 'warmup'
                ? b.durationMinutes
                : Math.max(10, Math.round(b.durationMinutes * 0.65));
            pushUniqueBlock(nextBlocks, { ...b, durationMinutes: nextDur });
          }
        }
        const nextSess = {
          ...sess,
          blocks: nextBlocks,
          targetRpe: Math.max(4, Number((sess.targetRpe - 1).toFixed(1))),
        };
        return recomputeSessionMetrics(nextSess, protocols);
      });
      wk.targetLoad = wk.sessions.reduce((s, x) => s + x.plannedLoad, 0);
    }
    summary =
      flagId === 'fatigue_grade_af_alert' || flagId === 'checkin_fatigue_af_alert'
        ? 'Adelantada semana de descarga (-35% volumen, sin cargas al límite) por alerta en escala de fatiga A–F (House & Johnston).'
        : 'Adelantada semana de descarga (-35% volumen) para normalizar carga aguda/crónica.';
    citations = [
      flagId === 'fatigue_grade_af_alert' ||
      flagId === 'checkin_fatigue_af_alert' ||
      flagId === 'morning_rhr_spike_alert'
        ? {
            sourceId: 'book_07_new_alpinism',
            chapter: 'Ch. 3: Fatigue Monitoring (A-F & RHR)',
            pages: '94-96',
            rationale: 'Cortar carga ante fatiga sostenida antes de sobreentrenamiento.',
          }
        : {
            sourceId: 'gabbett_2016',
            chapter: 'ACWR Load Spikes',
            pages: 'PMID 26755866 | DOI 10.1136/bjsports-2015-095788',
            rationale: 'Evitar picos >1.3–1.5 reduce riesgo de lesión por sobreuso.',
          },
    ];
  } else if (flagId === 'checkin_coros_recovery_alert') {
    const wk = nextPlan.microcycles.find((w) => w.weekNumber === fromWeek) ?? nextPlan.microcycles[0];
    if (wk) {
      affectedWeeks.push(wk.weekNumber);
      wk.volumeMultiplier = Number((wk.volumeMultiplier * 0.8).toFixed(2));
      wk.intensityFocus = 'Ajuste autonómico (COROS / sueño bajo): volumen -20% y control RPE';
      wk.sessions = wk.sessions.map((sess) => {
        const nextBlocks = sess.blocks.map((b) => ({
          ...b,
          sets: b.sets && b.sets >= 3 ? b.sets - 1 : b.sets,
          durationMinutes:
            b.category === 'warmup'
              ? b.durationMinutes
              : Math.max(10, Math.round(b.durationMinutes * 0.8)),
        }));
        const nextNotes = sess.safetyNotes.includes(
          'Recuperación autonómica baja (COROS/sueño): -1 serie en bloques principales y prioridad a ≥8h sueño.'
        )
          ? sess.safetyNotes
          : [
              ...sess.safetyNotes,
              'Recuperación autonómica baja (COROS/sueño): -1 serie en bloques principales y prioridad a ≥8h sueño.',
            ];
        return recomputeSessionMetrics(
          {
            ...sess,
            blocks: nextBlocks,
            targetRpe: Math.max(4.5, Number((sess.targetRpe - 0.5).toFixed(1))),
            safetyNotes: nextNotes,
          },
          protocols
        );
      });
      wk.targetLoad = wk.sessions.reduce((s, x) => s + x.plannedLoad, 0);
    }
    summary = 'Ajuste por baja recuperación autonómica (COROS/sueño): volumen -20%, -1 serie en bloques clave y RPE -0.5.';
    citations = [
      {
        sourceId: 'book_07_new_alpinism',
        chapter: 'Ch. 3: Sleep, HRV & Recovery Monitoring',
        pages: '94-99',
        rationale: 'Reducir volumen ante recuperación autonómica baja evita sobreentrenamiento.',
      },
    ];
  } else if (flagId === 'checkin_skin_alert') {
    const wk = nextPlan.microcycles.find((w) => w.weekNumber === fromWeek) ?? nextPlan.microcycles[0];
    const abrasiveIds = new Set([
      'min_edge_hang',
      'short_hard_hangs_5s',
      'board_hard_session',
      'limit_bouldering',
      'campus_laddering',
      'campus_bumps_vl20',
      'campus_double_dyno',
    ]);
    if (wk) {
      affectedWeeks.push(wk.weekNumber);
      wk.sessions = wk.sessions.map((sess) => {
        const nextBlocks: SessionBlock[] = [];
        for (const b of sess.blocks) {
          if (abrasiveIds.has(b.protocolId) || b.category === 'campus') {
            const rep = b.category.startsWith('finger') ? safeHang ?? safeDrill : safeDrill ?? safeArc;
            if (rep) pushUniqueBlock(nextBlocks, toBlock(rep, undefined, Math.max(15, Math.round(b.durationMinutes * 0.85))));
          } else {
            pushUniqueBlock(nextBlocks, b);
          }
        }
        const skinNote = 'Protección de piel (Check-In ≤2/5): sustituidos bloques abrasivos/campus por madera/romos/técnica.';
        const nextNotes = sess.safetyNotes.includes(skinNote) ? sess.safetyNotes : [...sess.safetyNotes, skinNote];
        return recomputeSessionMetrics(
          {
            ...sess,
            blocks: nextBlocks,
            targetRpe: Math.max(5, Number((sess.targetRpe - 0.5).toFixed(1))),
            safetyNotes: nextNotes,
          },
          protocols
        );
      });
      wk.targetLoad = wk.sessions.reduce((s, x) => s + x.plannedLoad, 0);
    }
    summary = 'Protocolo de protección de piel aplicado: retirados campus/board abrasivo/micro-regletas por madera y técnica.';
    citations = [
      {
        sourceId: 'book_02_beastmaking',
        chapter: 'Ch. 4 & 12: Skin Care & Hold Friction',
        pages: '68-72, 246-250',
        rationale: 'Proteger yemas finas o dañadas evita grietas profundas y pérdida de semanas de entrenamiento.',
      },
    ];
  } else if (flagId === 'youth_u16_guardrail') {
    const youthForbiddenIds = new Set([
      'limit_bouldering',
      'board_hard_session',
      'boulder_4x4_pe',
      'lockoff_isometric',
      'weighted_pullups_max',
      'max_hang_7_10s',
      'min_edge_hang',
      'horst_repeaters_10_5',
      'repeaters_7_3',
    ]);
    for (const wk of nextPlan.microcycles) {
      if (wk.weekNumber >= fromWeek) {
        affectedWeeks.push(wk.weekNumber);
        wk.sessions = wk.sessions.map((sess) => {
          const nextBlocks: SessionBlock[] = [];
          for (const b of sess.blocks) {
            const def = protocols.find((p) => p.id === b.protocolId);
            if (
              def?.highTendonLoad ||
              def?.ageRestrictions?.youthForbidden ||
              b.category === 'campus' ||
              b.category === 'finger_max' ||
              b.category === 'finger_pe' ||
              youthForbiddenIds.has(b.protocolId)
            ) {
              const rep = safeDrill ?? safeArc;
              if (rep) pushUniqueBlock(nextBlocks, toBlock(rep, undefined, Math.max(15, Math.min(25, b.durationMinutes))));
            } else {
              pushUniqueBlock(nextBlocks, b);
            }
          }
          const youthNote = 'Guardrail epifisario <16 aplicado: eliminada toda carga tendinosa alta, campus y lastre.';
          const nextNotes = sess.safetyNotes.includes(youthNote) ? sess.safetyNotes : [...sess.safetyNotes, youthNote];
          return recomputeSessionMetrics(
            {
              ...sess,
              blocks: nextBlocks,
              targetRpe: Math.min(7, sess.targetRpe),
              safetyNotes: nextNotes,
            },
            protocols
          );
        });
        wk.targetLoad = wk.sessions.reduce((s, x) => s + x.plannedLoad, 0);
      }
    }
    summary = 'Guardrail epifisario (<16 años) aplicado: eliminados campus, multipresa, bloque límite y cargas pesadas en semanas restantes.';
    citations = [
      {
        sourceId: 'book_01_climbing_bible_technical',
        chapter: 'Ch. 5: Young Climbers & Epiphyseal Plates',
        pages: '568-571',
        rationale: 'Tolerancia cero a cargas epifisarias peligrosas en menores de 16 años.',
      },
    ];
  } else if (flagId === 'mobility_deficit_flag') {
    if (safeMob) {
      for (const wk of nextPlan.microcycles) {
        if (wk.weekNumber >= fromWeek && wk.weekNumber <= fromWeek + 1) {
          affectedWeeks.push(wk.weekNumber);
          const targetSess = wk.sessions[0];
          if (targetSess && !targetSess.blocks.some((b) => b.protocolId === safeMob.id)) {
            targetSess.blocks.push(toBlock(safeMob, undefined, 15));
            wk.sessions[0] = recomputeSessionMetrics(targetSess, protocols);
          }
          wk.targetLoad = wk.sessions.reduce((s, x) => s + x.plannedLoad, 0);
        }
      }
    }
    summary = 'Añadido bloque de elasticidad/movilidad (15 min post-sesión) en las próximas 2 semanas.';
    citations = [
      {
        sourceId: 'book_02_beastmaking',
        chapter: 'Ch. 15: Flexibility & Mobility',
        pages: '285-288',
        rationale: '≥10-15 min diarios de movilidad post-sesión.',
      },
    ];
  }

  // Always preserve monotonic tapering (W11 > W12) and prevent inter-week load spikes/rebounds!
  if (affectedWeeks.length > 0) {
    enforcePostAdaptationLoadSafety(nextPlan, protocols);
    nextPlan.adaptationHistory = [
      ...(nextPlan.adaptationHistory ?? []),
      {
        id: `adapt_${Date.now()}`,
        appliedAt: new Date().toISOString(),
        flagId,
        summary,
        affectedWeeks,
        citations,
      },
    ];
  }

  return nextPlan;
}

export interface OutdoorTripResult {
  plan: MacrocyclePlan;
  affectedWeeks: number[];
  affectedSessionIds: string[];
  summary: string;
}

export function applyOutdoorTripToPlan(
  plan: MacrocyclePlan,
  trip: OutdoorTripRequest,
  protocols: ProtocolDef[]
): OutdoorTripResult {
  const nextPlan: MacrocyclePlan = JSON.parse(JSON.stringify(plan)) as MacrocyclePlan;
  const dayMs = 86_400_000;
  const planStartMs = Date.parse(`${plan.startDate.slice(0, 10)}T00:00:00Z`);
  const startDow = new Date(planStartMs).getUTCDay() || 7; // 1=Mon..7=Sun
  const tripStartMs = Date.parse(`${trip.startDate.slice(0, 10)}T00:00:00Z`);
  const tripEndMs = Math.max(tripStartMs, Date.parse(`${trip.endDate.slice(0, 10)}T00:00:00Z`));
  const tripDays = Math.round((tripEndMs - tripStartMs) / dayMs) + 1;
  const isLongTrip = tripDays >= 4;
  // Scale post-trip tendon & skin protection to 72-96h (4 days) for trips >=4 days (book_07 p. 525; book_02 pp. 68-72)
  const postTripWindowDays = isLongTrip ? 4 : 2;
  const postTripHoursLabel = isLongTrip ? '72–96h' : '48h';

  const tripLabel =
    trip.label?.trim() ||
    (trip.tripType === 'outdoor_rock'
      ? 'Salida a Roca'
      : trip.tripType === 'ski_touring'
        ? 'Esquí de Travesía'
        : 'Viaje');

  const safeDrill = protocols.find((p) => p.id === 'drill_silent_feet_glue_hands');
  const safeArc = protocols.find((p) => p.id === 'arc_aerobic_cap');
  const safeMob =
    protocols.find((p) => p.id === 'feehally_10_daily_stretches') ??
    protocols.find((p) => p.id === 'mobility_hip_dynamic_static');
  const safeHip = protocols.find((p) => p.id === 'mobility_hip_dynamic_static') ?? safeMob;
  const safeCore = protocols.find((p) => p.id === 'core_climbing_tension');
  const safeAntag = protocols.find((p) => p.id === 'antagonist_wrist_forearm');
  const safePortableFinger = protocols.find((p) => p.id === 'finger_curls_portable');
  const perfWarmup = protocols.find((p) => p.id === 'warmup_training_vs_performance_day');
  const planHadFingerMax = plan.microcycles.some((w) =>
    w.sessions.some((s) => s.blocks.some((b) => b.category === 'finger_max'))
  );
  const planHasWeightsEquipment = plan.microcycles.some((w) =>
    w.sessions.some((s) =>
      s.blocks.some(
        (b) =>
          b.protocolId === 'general_strength_weights' ||
          b.protocolId === 'max_strength_alpinism_no_fail' ||
          b.protocolId === 'weighted_pullups_max' ||
          b.protocolId === 'finger_curls_portable'
      )
    )
  );

  const abrasiveOrHeavyIds = new Set([
    'campus_laddering',
    'campus_bumps_vl20',
    'campus_double_dyno',
    'board_hard_session',
    'system_wall_hypertrophy_recruitment',
    'limit_bouldering',
    'min_edge_hang',
    'short_hard_hangs_5s',
    'boulder_4x4_pe',
    'horst_repeaters_10_5',
    'repeaters_7_3',
    'max_hang_7_10s',
  ]);
  const heavyLegIds = new Set([
    'max_strength_alpinism_no_fail',
    'general_strength_weights',
    'nordic_posterior_chain',
    'hill_sprints_leg_power',
    'water_jug_carries_me',
  ]);

  const affectedWeeksSet = new Set<number>();
  const duringTripWeeks = new Set<number>();
  const postTripWeeks = new Set<number>();
  const affectedSessionIds: string[] = [];
  const trimFactor = trip.intensity === 'high' ? 0.6 : 0.65;

  for (const wk of nextPlan.microcycles) {
    let weekModified = false;
    let weekHasDuringTrip = false;
    let weekHasPostTrip = false;

    wk.sessions = wk.sessions.map((sess) => {
      const offsetDays = (wk.weekNumber - 1) * 7 + (sess.dayOfWeek - startDow);
      const sessMs = planStartMs + offsetDays * dayMs;

      const isPreTrip48h = sessMs >= tripStartMs - 2 * dayMs && sessMs < tripStartMs;
      const isDuringTrip = sessMs >= tripStartMs && sessMs <= tripEndMs;
      const isPostTripWindow = sessMs > tripEndMs && sessMs <= tripEndMs + postTripWindowDays * dayMs;

      if (!isPreTrip48h && !isDuringTrip && !isPostTripWindow) {
        return sess;
      }

      weekModified = true;
      if (isDuringTrip) weekHasDuringTrip = true;
      if (isPostTripWindow) weekHasPostTrip = true;
      affectedWeeksSet.add(wk.weekNumber);
      affectedSessionIds.push(sess.id);

      const nextBlocks: SessionBlock[] = [];
      let nextSessionType = sess.sessionType;
      let nextTitle = sess.title;
      let nextFocus = sess.focus;
      let nextRpe = sess.targetRpe;
      const nextNotes = [...sess.safetyNotes];

      if (isDuringTrip) {
        if (trip.tripType === 'outdoor_rock') {
          if (perfWarmup) pushUniqueBlock(nextBlocks, toBlock(perfWarmup, undefined, 20));
          if (safeMob) pushUniqueBlock(nextBlocks, toBlock(safeMob, undefined, 15));
          nextTitle = `${tripLabel}: Activación en Roca y Estiramiento Post-Día`;
          nextFocus = 'Calentamiento progresivo en roca y regeneración de piel/movilidad';
          nextRpe = 5.5;
          nextNotes.push(`Modo ${tripLabel} (${trip.startDate}–${trip.endDate}): sustituida sesión indoor por activación/recuperación de roca.`);
        } else {
          nextSessionType = 'mobility_recovery';
          if (safeHip) pushUniqueBlock(nextBlocks, toBlock(safeHip, undefined, 18));
          if (safeMob) pushUniqueBlock(nextBlocks, toBlock(safeMob, undefined, 12));
          nextTitle = `${tripLabel}: Movilidad de Cadera y Recuperación Activa`;
          nextFocus = 'Descarga muscular/tendinosa compatible con viaje o esquí de travesía';
          nextRpe = 4.0;
          nextNotes.push(`Modo ${tripLabel} (${trip.startDate}–${trip.endDate}): sesión indoor sustituida por movilidad y recuperación.`);
        }
      } else if (isPreTrip48h) {
        for (const b of sess.blocks) {
          const def = protocols.find((p) => p.id === b.protocolId);
          const stripForSkinOrNeural =
            abrasiveOrHeavyIds.has(b.protocolId) || b.category === 'campus' || Boolean(def?.highTendonLoad);
          const stripForSkiLegs = trip.tripType === 'ski_touring' && heavyLegIds.has(b.protocolId);

          if (stripForSkiLegs) {
            if (safeCore) pushUniqueBlock(nextBlocks, toBlock(safeCore, undefined, 15));
          } else if (stripForSkinOrNeural) {
            if (safeDrill) pushUniqueBlock(nextBlocks, toBlock(safeDrill, undefined, 15));
          } else {
            const minKeep = getPhysiologicalMinMinutes(b, b.category === 'warmup' ? b.durationMinutes : 10);
            const nextDur =
              b.category === 'warmup'
                ? b.durationMinutes
                : Math.max(minKeep, Math.round(b.durationMinutes * trimFactor));
            pushUniqueBlock(nextBlocks, { ...b, durationMinutes: nextDur });
          }
        }
        if (nextBlocks.length === 0 && safeMob) {
          pushUniqueBlock(nextBlocks, toBlock(safeMob, undefined, 15));
        }
        nextTitle = `Pre-${tripLabel} (Micro-Taper 48h): ${sess.title}`;
        nextFocus = 'Protección de piel, frescura tendinosa y recorte ~35% de volumen previo a salida';
        nextRpe = Math.max(4.5, Number((sess.targetRpe - 1.5).toFixed(1)));
        nextNotes.push(
          `Pre-salida 48h (${tripLabel}): eliminados campus/board abrasivo/carga máxima y volumen recortado ~35% para llegar fresco.`
        );
      } else if (isPostTripWindow) {
        for (const b of sess.blocks) {
          const def = protocols.find((p) => p.id === b.protocolId);
          const stripTendon =
            Boolean(def?.highTendonLoad) ||
            abrasiveOrHeavyIds.has(b.protocolId) ||
            b.category === 'campus' ||
            b.category === 'finger_max' ||
            b.category === 'finger_pe';
          const stripLegs = trip.tripType === 'ski_touring' && heavyLegIds.has(b.protocolId);

          if (stripLegs) {
            if (safeHip) pushUniqueBlock(nextBlocks, toBlock(safeHip, undefined, 15));
          } else if (stripTendon) {
            const rep = safeArc ?? safeDrill ?? safeAntag;
            if (rep) {
              pushUniqueBlock(
                nextBlocks,
                toBlock(rep, undefined, rep.id === 'arc_aerobic_cap' ? 22 : 16)
              );
            }
          } else {
            const minKeep = getPhysiologicalMinMinutes(b, b.category === 'warmup' ? b.durationMinutes : 10);
            const nextDur =
              b.category === 'warmup'
                ? b.durationMinutes
                : Math.max(minKeep, Math.round(b.durationMinutes * trimFactor));
            pushUniqueBlock(nextBlocks, { ...b, durationMinutes: nextDur });
          }
        }
        if (safeAntag && nextSessionType !== 'mobility_recovery') {
          pushUniqueBlock(nextBlocks, toBlock(safeAntag, undefined, 12));
        }
        nextTitle = `Post-${tripLabel} (Descarga ${postTripHoursLabel}): ${sess.title}`;
        nextFocus = `Descarga tendinosa/piel ${postTripHoursLabel} y recuperación aeróbica post-salida`;
        nextRpe = Math.max(4.5, Number((sess.targetRpe - 1.5).toFixed(1)));
        nextNotes.push(
          `Post-salida ${postTripHoursLabel} (${tripLabel}): suprimida alta carga tendinosa/multipresa para asimilar el desgaste externo y regenerar piel/tendones.`
        );
      }

      return recomputeSessionMetrics(
        {
          ...sess,
          sessionType: nextSessionType,
          title: nextTitle,
          focus: nextFocus,
          targetRpe: nextRpe,
          blocks: nextBlocks,
          safetyNotes: [...new Set(nextNotes)],
        },
        protocols
      );
    });

    if (weekModified) {
      if (isLongTrip && weekHasDuringTrip) {
        // Long trip (>=4d): mark trip week as deload indoor so resuming training NEVER triggers WEEKLY_LOAD_SPIKE!
        wk.isDeload = true;
        wk.volumeMultiplier = Math.min(wk.volumeMultiplier, 0.65);
        duringTripWeeks.add(wk.weekNumber);
      }
      if (isLongTrip && weekHasPostTrip && !weekHasDuringTrip) {
        wk.volumeMultiplier = Math.min(wk.volumeMultiplier, 0.8);
        postTripWeeks.add(wk.weekNumber);
      }
      wk.targetLoad = wk.sessions.reduce((sum, s) => sum + s.plannedLoad, 0);
      wk.intensityFocus = `${wk.intensityFocus} · Ajustado por ${tripLabel} (${trip.startDate}–${trip.endDate})`;
    }
  }

  // Ensure progressive post-trip ramp week & 0 validator errors/warnings (no WEEKLY_LOAD_SPIKE, REBOUND_HIGH, or DETRAINING_GAP_FINGER!)
  if (affectedWeeksSet.size > 0) {
    if (isLongTrip && duringTripWeeks.size > 0) {
      const lastTripWkNum = Math.max(...duringTripWeeks);
      const nextWk = nextPlan.microcycles.find((w) => w.weekNumber === lastTripWkNum + 1);
      const tripWk = nextPlan.microcycles.find((w) => w.weekNumber === lastTripWkNum);
      if (nextWk && tripWk && !nextWk.isDeload) {
        // If 72-96h post-trip stripping removed all finger_max from a healthy intermediate+ post-trip ramp week,
        // add a skin-friendly non-HTL portable finger reactivation at >=96h post-trip (last climbing session)
        // to prevent >21d finger detraining gaps (book_01 p. 642; book_03 pp. 160-161).
        const nextWkHasFingerMax = nextWk.sessions.some((s) =>
          s.blocks.some((b) => b.category === 'finger_max')
        );
        if (planHadFingerMax && !nextWkHasFingerMax) {
          const lastClimbIdx = [...nextWk.sessions]
            .map((s, idx) => ({ s, idx }))
            .reverse()
            .find(({ s }) => {
              const offsetDays = (nextWk.weekNumber - 1) * 7 + (s.dayOfWeek - startDow);
              const sessMs = planStartMs + offsetDays * dayMs;
              return (
                (s.sessionType === 'climbing' || s.sessionType === 'hybrid') &&
                sessMs >= tripEndMs + 4 * dayMs
              );
            });
          if (lastClimbIdx && safePortableFinger && planHasWeightsEquipment) {
            const targetSess = nextWk.sessions[lastClimbIdx.idx];
            const reactBlock = toBlock(safePortableFinger, undefined, 20);
            reactBlock.intensityPrescription =
              'Reactivación digital post-viaje (≥96h, madera suave, 1–2 RIR, sin carga abrasiva en yemas)';
            const updatedBlocks = [...targetSess.blocks];
            pushUniqueBlock(updatedBlocks, reactBlock);
            nextWk.sessions[lastClimbIdx.idx] = recomputeSessionMetrics(
              { ...targetSess, blocks: updatedBlocks },
              protocols
            );
            nextWk.targetLoad = nextWk.sessions.reduce((sum, s) => sum + s.plannedLoad, 0);
          } else {
            nextWk.isDeload = true;
          }
        }
        const safePostTripMax = Math.round(tripWk.targetLoad * 1.85);
        if (nextWk.targetLoad > safePostTripMax && safePostTripMax > 0) {
          trimWeekToMaxLoad(nextWk, safePostTripMax, protocols);
        }
        affectedWeeksSet.add(nextWk.weekNumber);
      }
    }
    enforcePostAdaptationLoadSafety(nextPlan, protocols);
  }

  const affectedWeeks = [...affectedWeeksSet].sort((a, b) => a - b);
  const summary =
    affectedSessionIds.length > 0
      ? `Modo ${tripLabel} (${trip.startDate} → ${trip.endDate}, ${tripDays}d, intensidad ${trip.intensity}): micro-taper 48h previo (-35% vol, sin campus/board abrasivo)${isLongTrip ? ', semana de viaje marcada como descarga indoor' : ''} y descarga tendinosa/piel ${postTripHoursLabel} posterior en ${affectedSessionIds.length} sesión(es).`
      : `Modo ${tripLabel} (${trip.startDate} → ${trip.endDate}) registrado; ninguna sesión del calendario actual caía en la ventana ±${postTripHoursLabel}.`;

  nextPlan.adaptationHistory = [
    ...(nextPlan.adaptationHistory ?? []),
    {
      id: `trip_${Date.now()}`,
      appliedAt: new Date().toISOString(),
      flagId: 'outdoor_trip_mode',
      summary,
      affectedWeeks,
      citations: [
        {
          sourceId: 'book_04_science_of_climbing',
          chapter: 'Ch. 10: Micro-Tapering & Peak Readiness',
          pages: '237-239',
          rationale: 'Recorte breve de volumen previo a salidas clave mantiene frescura neural y evita fatiga residual.',
        },
        {
          sourceId: 'book_02_beastmaking',
          chapter: 'Ch. 4 & 12: Skincare & Outdoor Trip Preparation',
          pages: '68-72, 246-250',
          rationale: 'Evitar presas abrasivas y max hangs 48–96h antes/después preserva la piel para rendir en roca.',
        },
        {
          sourceId: 'book_07_new_alpinism',
          chapter: 'Ch. 11: Post-Trip Active Recovery',
          pages: '525',
          rationale: 'Tras viajes largos ≥4 días se requieren 3–4 días de recuperación activa y rampa progresiva de retorno.',
        },
      ],
    },
  ];

  return {
    plan: nextPlan,
    affectedWeeks,
    affectedSessionIds,
    summary,
  };
}
