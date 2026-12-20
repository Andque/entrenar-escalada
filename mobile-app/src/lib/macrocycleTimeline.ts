import type {
  ExerciseItem,
  MacrocyclePhaseId,
  MacrocyclePlanMobile,
  MesocycleBlock,
} from '../types.ts';
import { estimateSessionDurationMinutes } from './planEngine.ts';

export interface MacrocycleGanttBlock {
  mesoId: string;
  name: string;
  phaseId: MacrocyclePhaseId | 'deload';
  weeksCount: number;
  startWeek: number; // 1-based
  endWeek: number; // 1-based inclusive
  widthPct: number;
  colorHex: string;
  isDeload: boolean;
  isCurrent: boolean;
  isPast: boolean;
}

export interface MacrocycleTimelineInfo {
  totalWeeks: number;
  startDateIso: string; // YYYY-MM-DD
  endDateIso: string; // YYYY-MM-DD
  targetDateIso?: string;
  targetName?: string;
  anchorMode: 'start' | 'target';
  currentWeekNumber: number; // clamped 1..totalWeeks
  rawWeekOffset: number; // can be <=0 if not started yet, or >totalWeeks if finished
  status: 'upcoming' | 'active' | 'completed';
  weeksRemaining: number;
  currentMesocycleId: string;
  isRetestMilestoneWeek: boolean;
  retestReason?: string;
  ganttBlocks: MacrocycleGanttBlock[];
}

export interface WeeklyCoachSummary {
  sessionCount: number;
  totalMinutes: number;
  totalHoursLabel: string;
  highTendonCount: number;
  tendonStatus: 'ok' | 'caution' | 'high';
  qualityCounts: Array<{ label: string; count: number; colorHex: string }>;
}

const PHASE_COLORS: Record<MacrocyclePhaseId | 'deload', string> = {
  base_accumulation: '#1d85e1',
  hypertrophy_conditioning: '#ea580c',
  max_strength: '#ff9500',
  power_rfd: '#eb5757',
  power_endurance_pe: '#212b46',
  peak_taper: '#10b981',
  all_year_prehab_mobility: '#7c3aed',
  deload: '#14b8a6',
};

function toIsoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalDateMs(isoYmd: string): number {
  const [y, m, d] = isoYmd.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return Date.now();
  return new Date(y, m - 1, d).getTime();
}

export function formatShortDateEs(isoYmd: string): string {
  const ms = parseLocalDateMs(isoYmd);
  const d = new Date(ms);
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
}

export function computeMacrocycleTimeline(
  plan: MacrocyclePlanMobile,
  nowMs: number = Date.now()
): MacrocycleTimelineInfo {
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const totalWeeks = Math.max(
    1,
    plan.mesocycles.reduce((acc, m) => acc + Math.max(1, m.weeksCount || 1), 0)
  );

  const anchorMode: 'start' | 'target' = plan.targetDate ? 'target' : 'start';
  let startMs: number;
  let endMs: number;

  if (plan.targetDate) {
    endMs = parseLocalDateMs(plan.targetDate);
    startMs = endMs - totalWeeks * weekMs;
  } else if (plan.startDate) {
    startMs = parseLocalDateMs(plan.startDate);
    endMs = startMs + totalWeeks * weekMs;
  } else {
    const createdMs = Date.parse(plan.createdAt);
    startMs = Number.isFinite(createdMs) ? parseLocalDateMs(toIsoDate(createdMs)) : parseLocalDateMs(toIsoDate(nowMs));
    endMs = startMs + totalWeeks * weekMs;
  }

  const todayMidnightMs = parseLocalDateMs(toIsoDate(nowMs));
  const rawWeekOffset = Math.floor((todayMidnightMs - startMs) / weekMs) + 1;
  const status: MacrocycleTimelineInfo['status'] =
    rawWeekOffset < 1 ? 'upcoming' : rawWeekOffset > totalWeeks ? 'completed' : 'active';
  const currentWeekNumber = Math.max(1, Math.min(totalWeeks, rawWeekOffset));
  const weeksRemaining = Math.max(0, Math.ceil((endMs - todayMidnightMs) / weekMs));

  let cursorWeek = 1;
  let currentMesocycleId = plan.mesocycles[0]?.id || '';
  let isRetestMilestoneWeek = false;
  let retestReason: string | undefined;

  const ganttBlocks: MacrocycleGanttBlock[] = plan.mesocycles.map((m) => {
    const w = Math.max(1, m.weeksCount || 1);
    const startWeek = cursorWeek;
    const endWeek = cursorWeek + w - 1;
    cursorWeek += w;

    const isCurrent = status === 'active' && currentWeekNumber >= startWeek && currentWeekNumber <= endWeek;
    const isPast = status === 'completed' || (status === 'active' && currentWeekNumber > endWeek);
    if (isCurrent) {
      currentMesocycleId = m.id;
      if (m.isDeload && currentWeekNumber === endWeek) {
        isRetestMilestoneWeek = true;
        retestReason =
          'Fin de semana de descarga: momento ideal para repetir Tests (20 mm / Dominada / Hollow) fresco antes del siguiente bloque.';
      } else if (!m.isDeload && w >= 4 && currentWeekNumber === endWeek) {
        isRetestMilestoneWeek = true;
        retestReason =
          'Última semana de un bloque de 4+ semanas: re-evalúa tus marcas tras 2–3 días suaves (Hörst / Consuegra).';
      }
    }

    const phaseKey = m.isDeload ? 'deload' : m.phaseId;
    return {
      mesoId: m.id,
      name: m.name,
      phaseId: m.phaseId,
      weeksCount: w,
      startWeek,
      endWeek,
      widthPct: Math.round((w / totalWeeks) * 1000) / 10,
      colorHex: PHASE_COLORS[phaseKey] || '#64748b',
      isDeload: Boolean(m.isDeload),
      isCurrent,
      isPast,
    };
  });

  return {
    totalWeeks,
    startDateIso: toIsoDate(startMs),
    endDateIso: toIsoDate(endMs),
    targetDateIso: plan.targetDate,
    targetName: plan.targetName,
    anchorMode,
    currentWeekNumber,
    rawWeekOffset,
    status,
    weeksRemaining,
    currentMesocycleId,
    isRetestMilestoneWeek,
    retestReason,
    ganttBlocks,
  };
}

export function computeWeeklyCoachSummary(
  meso: MesocycleBlock,
  exercisesById: Map<string, ExerciseItem>
): WeeklyCoachSummary {
  let totalMinutes = 0;
  let highTendonCount = 0;
  const buckets: Record<string, { label: string; count: number; colorHex: string }> = {
    fingers: { label: 'Dedos', count: 0, colorHex: '#ff9500' },
    power: { label: 'Potencia', count: 0, colorHex: '#eb5757' },
    endurance: { label: 'Resistencia', count: 0, colorHex: '#1d85e1' },
    gym_core: { label: 'Gym/Core', count: 0, colorHex: '#ea580c' },
    mobility: { label: 'Mov./Téc.', count: 0, colorHex: '#7c3aed' },
  };

  for (const ses of meso.sessions) {
    const resolved = ses.exerciseIds
      .map((id) => exercisesById.get(id))
      .filter((e): e is ExerciseItem => Boolean(e));
    if (resolved.length === 0) continue;
    totalMinutes += estimateSessionDurationMinutes(resolved);
    if (resolved.some((e) => e.highTendonLoad)) {
      highTendonCount += 1;
    }
    const primary = resolved.find((e) => e.category !== 'mobility_prehab') || resolved[0];
    if (primary.category === 'finger_strength') buckets.fingers.count += 1;
    else if (primary.category === 'power_rfd') buckets.power.count += 1;
    else if (primary.category === 'endurance') buckets.endurance.count += 1;
    else if (
      primary.category === 'gym_pull_push' ||
      primary.category === 'gym_legs_posterior' ||
      primary.category === 'core_tension'
    ) {
      buckets.gym_core.count += 1;
    } else {
      buckets.mobility.count += 1;
    }
  }

  const hours = Math.floor(totalMinutes / 60);
  const remMins = totalMinutes % 60;
  const totalHoursLabel = hours > 0 ? `${hours}h ${remMins}m` : `${totalMinutes}m`;
  const tendonStatus: WeeklyCoachSummary['tendonStatus'] =
    highTendonCount >= 4 ? 'high' : highTendonCount === 3 ? 'caution' : 'ok';

  return {
    sessionCount: meso.sessions.length,
    totalMinutes,
    totalHoursLabel,
    highTendonCount,
    tendonStatus,
    qualityCounts: Object.values(buckets).filter((b) => b.count > 0),
  };
}
