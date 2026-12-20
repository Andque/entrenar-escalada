import { parseISO } from 'date-fns';
import { parseActivityDateString, normalizeActivityType } from './activityUtils';
import { GpxPoint } from '../schemas/activitySchema';

export interface MatadaStage {
  id: string;
  activityId: string;
  title: string;
  date: string;
  stageOrder: number;
  distanceKm: number;
  elevationGainM: number;
  durationMinutes: number;
  activity: any;
  track?: GpxPoint[];
  isVisible: boolean;
}

export interface MatadaEvent {
  id: string;
  startDate: string;
  endDate: string;
  matadaName: string;
  acts: any[];
  stages: MatadaStage[];
  totalDistanceKm: number;
  totalElevationGainM: number;
  totalDurationMinutes: number;
}

/**
 * Robust iterative sequence grouping function for contiguous multi-day Matada events.
 * Replaces recursive stack calls with an iterative loop O(N) to prevent stack overflow
 * on massive activity sets.
 */
export function groupMatadas(activities: any[]): MatadaEvent[] {
  if (!activities || !Array.isArray(activities)) return [];

  const matadaActs = activities.filter(a => a && a.isMatada && parseActivityDateString(a.date));
  if (matadaActs.length === 0) return [];

  // Sort activities chronologically by date then creation timestamp
  matadaActs.sort((a, b) => {
    const d = parseActivityDateString(a.date)!.localeCompare(parseActivityDateString(b.date)!);
    if (d !== 0) return d;
    const orderA = a.stageOrder ?? a.matadaStageOrder ?? 0;
    const orderB = b.stageOrder ?? b.matadaStageOrder ?? 0;
    if (orderA !== orderB) return orderA - orderB;
    const aCreated = a.createdAt || '';
    const bCreated = b.createdAt || '';
    return aCreated.localeCompare(bCreated);
  });

  const events: MatadaEvent[] = [];

  for (let i = 0; i < matadaActs.length; i++) {
    const act = matadaActs[i];
    const actDate = parseActivityDateString(act.date)!;
    const matadaName = (act.matadaName || '').trim();

    if (events.length === 0) {
      events.push({
        id: act.id,
        startDate: actDate,
        endDate: actDate,
        matadaName,
        acts: [act],
        stages: [],
        totalDistanceKm: 0,
        totalElevationGainM: 0,
        totalDurationMinutes: 0,
      });
      continue;
    }

    const lastEvent = events[events.length - 1];
    const lastActDate = parseISO(lastEvent.endDate);
    const currentActDate = parseISO(actDate);

    const diffTime = Math.abs(currentActDate.getTime() - lastActDate.getTime());
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

    const isSameDay = diffDays === 0;
    const isConsecutiveDay = diffDays === 1;
    const name1 = matadaName.toLowerCase();
    const name2 = lastEvent.matadaName.trim().toLowerCase();
    const hasSameName = name1 && name2 && name1 === name2;

    if (isSameDay) {
      if (name1 && name2 && name1 !== name2) {
        events.push({
          id: act.id,
          startDate: actDate,
          endDate: actDate,
          matadaName,
          acts: [act],
          stages: [],
          totalDistanceKm: 0,
          totalElevationGainM: 0,
          totalDurationMinutes: 0,
        });
      } else {
        lastEvent.acts.push(act);
        if (matadaName && !lastEvent.matadaName) {
          lastEvent.matadaName = matadaName;
        }
      }
    } else if (isConsecutiveDay && hasSameName) {
      lastEvent.acts.push(act);
      lastEvent.endDate = actDate;
    } else {
      events.push({
        id: act.id,
        startDate: actDate,
        endDate: actDate,
        matadaName,
        acts: [act],
        stages: [],
        totalDistanceKm: 0,
        totalElevationGainM: 0,
        totalDurationMinutes: 0,
      });
    }
  }

  // Populate structured stages with explicit stageOrder and calculated totals
  for (const event of events) {
    let totDist = 0;
    let totGain = 0;
    let totDur = 0;

    event.stages = event.acts.map((act, idx) => {
      const explicitOrder = act.stageOrder ?? act.matadaStageOrder ?? (idx + 1);
      const dist = act.distance || act.performance?.distanceKm || 0;
      const gain = act.elevationGain || act.performance?.elevationGainM || 0;
      const dur = act.durationMinutes || (act.duration ? Math.round(act.duration / 60) : 0);

      totDist += dist;
      totGain += gain;
      totDur += dur;

      return {
        id: `stage-${act.id}`,
        activityId: act.id,
        title: act.name || `Etapa ${explicitOrder}`,
        date: parseActivityDateString(act.date) || '',
        stageOrder: explicitOrder,
        distanceKm: dist,
        elevationGainM: gain,
        durationMinutes: dur,
        activity: act,
        track: Array.isArray(act.gpxTrack) ? act.gpxTrack : undefined,
        isVisible: true,
      };
    });

    event.totalDistanceKm = Math.round(totDist * 10) / 10;
    event.totalElevationGainM = Math.round(totGain);
    event.totalDurationMinutes = totDur;
  }

  return events;
}

/**
 * Parses and returns a numeric score for any climbing or mountaineering grade (French sport,
 * Roman numeral, Boulder, Alpine) to allow precise comparison and ranking.
 */
export function parseGradeScore(gradeStr: string): number {
  if (!gradeStr) return -1;
  const cleaned = gradeStr.trim().toLowerCase();

  // Standard French / Sport grades: e.g. 6a+, 7b, 8c+
  const frenchMatch = cleaned.match(/^([1-9])\s*([abc])?\s*(\+)?$/);
  if (frenchMatch) {
    const num = parseInt(frenchMatch[1], 10);
    const letter = frenchMatch[2] || 'a';
    const plus = frenchMatch[3] ? 0.5 : 0;
    const letterVal = letter === 'c' ? 0.66 : letter === 'b' ? 0.33 : 0;
    return num * 10 + letterVal * 10 + (plus ? 1.5 : 0);
  }

  // Roman numerals: I, II, III, IV, V, VI, VII, VIII, IX, X
  const romanMap: Record<string, number> = {
    'i': 10, 'ii': 20, 'iii': 30, 'iv': 40, 'iv+': 45,
    'v-': 48, 'v': 50, 'v+': 55, 'vi-': 58, 'vi': 60, 'vi+': 65,
    'vii-': 68, 'vii': 70, 'vii+': 75, 'viii-': 78, 'viii': 80, 'viii+': 85,
    'ix-': 88, 'ix': 90, 'ix+': 95, 'x': 100
  };
  if (romanMap[cleaned]) {
    return romanMap[cleaned];
  }

  // Alpine grades
  const alpineMap: Record<string, number> = {
    'f': 20, 'pd-': 28, 'pd': 30, 'pd+': 35,
    'ad-': 38, 'ad': 40, 'ad+': 45,
    'd-': 48, 'd': 50, 'd+': 55,
    'md-': 58, 'md': 60, 'md+': 65,
    'ed-': 68, 'ed': 70, 'ed+': 75, 'ed1': 70, 'ed2': 75, 'ed3': 80, 'ab': 85
  };
  if (alpineMap[cleaned]) {
    return alpineMap[cleaned];
  }

  // Fallback: number extraction
  const numMatch = cleaned.match(/\d+/);
  if (numMatch) {
    return parseInt(numMatch[0], 10) * 10 + (cleaned.includes('+') ? 2 : 0);
  }

  return 0;
}

export function compareClimbingGrades(a: string, b: string): number {
  const scoreA = parseGradeScore(a);
  const scoreB = parseGradeScore(b);
  if (scoreA !== scoreB) {
    return scoreA - scoreB;
  }
  return a.localeCompare(b);
}

export interface MatadaDisciplineSummary {
  type: string;
  normalizedType: string;
  count: number;
  distanceKm: number;
  elevationGainM: number;
  elevationLossM: number;
  durationMinutes: number;
  maxGrade?: string;
  percentDistance: number;
  percentDuration: number;
}

export interface MatadaSummaryData {
  eventName: string;
  totalActivities: number;
  totalDistanceKm: number;
  totalElevationGainM: number;
  totalElevationLossM: number;
  totalDurationMinutes: number;
  maxGradeInfo: { grade: string; activityName: string; activityId: string } | null;
  disciplines: MatadaDisciplineSummary[];
}

export function calculateMatadaSummary(event: MatadaEvent | { matadaName?: string; acts?: any[] } | null): MatadaSummaryData | null {
  if (!event || !event.acts || event.acts.length === 0) return null;

  let totalDist = 0;
  let totalGain = 0;
  let totalLoss = 0;
  let totalDur = 0;

  const discMap: Record<string, {
    type: string;
    normalizedType: string;
    count: number;
    distanceKm: number;
    elevationGainM: number;
    elevationLossM: number;
    durationMinutes: number;
    grades: string[];
  }> = {};

  const allGrades: Array<{ grade: string; activityName: string; activityId: string }> = [];

  for (const act of event.acts) {
    const actType = act.type || 'Escalada';
    const norm = normalizeActivityType(actType);

    const dist = act.distance || act.performance?.distanceKm || 0;
    const gain = act.elevationGain || act.performance?.elevationGainM || 0;
    const loss = act.elevationLoss || act.performance?.elevationLossM || 0;
    const dur = act.durationMinutes || (act.duration ? Math.round(act.duration / 60) : (act.performance?.durationMinutes || (act.performance?.movingTimeSec ? Math.round(act.performance.movingTimeSec / 60) : 0)));

    totalDist += dist;
    totalGain += gain;
    totalLoss += loss;
    totalDur += dur;

    // Check climbing grades
    const grade = (act.technical?.grade || act.grade || act.difficulty || '').trim();
    if (grade && grade !== '-') {
      allGrades.push({ grade, activityName: act.name || '', activityId: act.id });
    }

    if (!discMap[norm]) {
      discMap[norm] = {
        type: actType,
        normalizedType: norm,
        count: 0,
        distanceKm: 0,
        elevationGainM: 0,
        elevationLossM: 0,
        durationMinutes: 0,
        grades: []
      };
    }

    discMap[norm].count += 1;
    discMap[norm].distanceKm += dist;
    discMap[norm].elevationGainM += gain;
    discMap[norm].elevationLossM += loss;
    discMap[norm].durationMinutes += dur;
    if (grade && grade !== '-') {
      discMap[norm].grades.push(grade);
    }
  }

  // Max grade calculation
  let maxGradeInfo: { grade: string; activityName: string; activityId: string } | null = null;
  if (allGrades.length > 0) {
    const sorted = [...allGrades].sort((a, b) => compareClimbingGrades(a.grade, b.grade));
    maxGradeInfo = sorted[sorted.length - 1];
  }

  const disciplines: MatadaDisciplineSummary[] = Object.values(discMap).map(d => {
    let maxGrade: string | undefined;
    if (d.grades.length > 0) {
      const sortedGrades = [...d.grades].sort((a, b) => compareClimbingGrades(a, b));
      maxGrade = sortedGrades[sortedGrades.length - 1];
    }
    const percentDistance = totalDist > 0 ? Math.round((d.distanceKm / totalDist) * 100) : 0;
    const percentDuration = totalDur > 0 ? Math.round((d.durationMinutes / totalDur) * 100) : 0;
    return {
      type: d.type,
      normalizedType: d.normalizedType,
      count: d.count,
      distanceKm: Math.round(d.distanceKm * 10) / 10,
      elevationGainM: Math.round(d.elevationGainM),
      elevationLossM: Math.round(d.elevationLossM),
      durationMinutes: d.durationMinutes,
      maxGrade,
      percentDistance,
      percentDuration
    };
  });

  return {
    eventName: event.matadaName || 'Matada',
    totalActivities: event.acts.length,
    totalDistanceKm: Math.round(totalDist * 10) / 10,
    totalElevationGainM: Math.round(totalGain),
    totalElevationLossM: Math.round(totalLoss),
    totalDurationMinutes: totalDur,
    maxGradeInfo,
    disciplines
  };
}

