import type {
  MacrocyclePlan,
  SessionLog,
  WeeklyCheckIn,
} from './types.js';

export type WatchImportSource =
  | 'intervals_icu'
  | 'fit_file'
  | 'csv_json_file'
  | 'health_connect';

export interface WatchDailyWellness {
  date: string; // YYYY-MM-DD
  sleepHours?: number;
  restingHrBpm?: number;
  overnightHrvMs?: number;
  source: WatchImportSource;
}

export interface WatchActivityMetric {
  id: string;
  date: string; // YYYY-MM-DD
  startedAt?: string;
  sport: string;
  name?: string;
  durationMinutes: number;
  avgHrBpm?: number;
  maxHrBpm?: number;
  isClimbing: boolean;
  source: WatchImportSource;
}

export interface WatchScientificAlert {
  code: 'WATCH_SLEEP_LOW' | 'WATCH_RHR_SPIKE' | 'WATCH_OPTICAL_HR_CAVEAT';
  severity: 'warning' | 'info';
  message: string;
  citations: string[];
}

export interface WatchImportSummary {
  source: WatchImportSource;
  importedWellnessDays: number;
  importedActivities: number;
  updatedLogsCount: number;
  updatedCheckInId: string | null;
  avgSleepHours7d: number | null;
  avgRestingHrBpm7d: number | null;
  avgOvernightHrvMs7d: number | null;
  alerts: WatchScientificAlert[];
  wellness: WatchDailyWellness[];
  activities: WatchActivityMetric[];
}

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31, 0, 0, 0);

const FIT_SPORT_LABELS: Record<number, string> = {
  0: 'generic',
  1: 'running',
  2: 'cycling',
  10: 'training',
  11: 'walking',
  17: 'hiking',
  31: 'rock_climbing',
  37: 'mountaineering',
  48: 'bouldering',
};

const CLIMBING_SPORT_TOKENS = [
  'climb',
  'escalad',
  'boulder',
  'bloque',
  'hangboard',
  'multipresa',
  'roca',
  'lead',
];

function isClimbingSport(sport: string, name?: string): boolean {
  const hay = `${sport} ${name ?? ''}`.toLowerCase();
  return CLIMBING_SPORT_TOKENS.some((tok) => hay.includes(tok));
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function normalizeYmd(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const direct = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (direct) return direct[1];
  const ms = Date.parse(trimmed);
  if (Number.isFinite(ms)) return new Date(ms).toISOString().slice(0, 10);
  return null;
}

/**
 * Zero-dependency binary parser for standard Garmin/COROS/Suunto/Wahoo `.FIT` files.
 * Decodes Session (globalMsgNum=18) and falls back to Record (globalMsgNum=20)
 * to extract workout start date, duration (min), avg/max HR (bpm), and sport.
 */
export function parseFitActivityBuffer(
  buf: Buffer,
  filename = 'activity.fit'
): WatchActivityMetric {
  if (!Buffer.isBuffer(buf) || buf.length < 14) {
    throw new Error('Archivo .FIT demasiado corto o inválido.');
  }
  const headerSize = buf.readUInt8(0);
  if (headerSize < 12 || headerSize > buf.length) {
    throw new Error(`Cabecera .FIT inválida (headerSize=${headerSize}).`);
  }
  const dataType = buf.subarray(8, 12).toString('ascii');
  if (dataType !== '.FIT') {
    throw new Error(`Firma .FIT inválida (se encontró "${dataType}").`);
  }
  const dataSize = buf.readUInt32LE(4);
  const dataEnd = Math.min(buf.length, headerSize + dataSize);

  interface FitFieldDef {
    fieldNum: number;
    size: number;
    baseType: number;
  }
  interface FitMsgDef {
    globalMsgNum: number;
    littleEndian: boolean;
    fields: FitFieldDef[];
    devFieldBytes: number;
  }

  const definitions = new Map<number, FitMsgDef>();
  let offset = headerSize;

  let sessionStartTs: number | null = null;
  let sessionElapsedSec: number | null = null;
  let sessionTimerSec: number | null = null;
  let sessionAvgHr: number | null = null;
  let sessionMaxHr: number | null = null;
  let sessionSportNum: number | null = null;

  let firstRecordTs: number | null = null;
  let lastRecordTs: number | null = null;
  let recordHrSum = 0;
  let recordHrCount = 0;
  let recordHrMax = 0;

  const readUint = (pos: number, size: number, le: boolean): number => {
    if (size === 1) return buf.readUInt8(pos);
    if (size === 2) return le ? buf.readUInt16LE(pos) : buf.readUInt16BE(pos);
    if (size === 4) return le ? buf.readUInt32LE(pos) : buf.readUInt32BE(pos);
    return 0;
  };

  while (offset < dataEnd) {
    const recHeader = buf.readUInt8(offset);
    offset += 1;

    const isCompressedTs = (recHeader & 0x80) !== 0;
    const isDefinition = !isCompressedTs && (recHeader & 0x40) !== 0;
    const hasDevData = !isCompressedTs && (recHeader & 0x20) !== 0;
    const localMsgType = isCompressedTs ? (recHeader >> 5) & 0x03 : recHeader & 0x0f;

    if (isDefinition) {
      if (offset + 5 > dataEnd) break;
      // reserved byte
      const arch = buf.readUInt8(offset + 1);
      const littleEndian = arch === 0;
      const globalMsgNum = littleEndian
        ? buf.readUInt16LE(offset + 2)
        : buf.readUInt16BE(offset + 2);
      const numFields = buf.readUInt8(offset + 4);
      offset += 5;

      const fields: FitFieldDef[] = [];
      for (let i = 0; i < numFields && offset + 3 <= dataEnd; i++) {
        fields.push({
          fieldNum: buf.readUInt8(offset),
          size: buf.readUInt8(offset + 1),
          baseType: buf.readUInt8(offset + 2),
        });
        offset += 3;
      }

      let devFieldBytes = 0;
      if (hasDevData && offset < dataEnd) {
        const numDevFields = buf.readUInt8(offset);
        offset += 1;
        for (let i = 0; i < numDevFields && offset + 3 <= dataEnd; i++) {
          devFieldBytes += buf.readUInt8(offset + 1);
          offset += 3;
        }
      }

      definitions.set(localMsgType, { globalMsgNum, littleEndian, fields, devFieldBytes });
      continue;
    }

    const def = definitions.get(localMsgType);
    if (!def) break;

    const totalRecordSize =
      def.fields.reduce((sum, f) => sum + f.size, 0) + def.devFieldBytes;
    if (offset + totalRecordSize > dataEnd) break;

    let fieldPos = offset;
    for (const f of def.fields) {
      if (def.globalMsgNum === 18) {
        // FIT Session message
        if (f.fieldNum === 2 && f.size === 4) {
          const val = readUint(fieldPos, 4, def.littleEndian);
          if (val !== 0xffffffff && val > 0) sessionStartTs = val;
        } else if (f.fieldNum === 5 && f.size === 1) {
          const val = readUint(fieldPos, 1, def.littleEndian);
          if (val !== 0xff) sessionSportNum = val;
        } else if (f.fieldNum === 7 && f.size === 4) {
          const val = readUint(fieldPos, 4, def.littleEndian);
          if (val !== 0xffffffff && val > 0) sessionElapsedSec = val / 1000;
        } else if (f.fieldNum === 8 && f.size === 4) {
          const val = readUint(fieldPos, 4, def.littleEndian);
          if (val !== 0xffffffff && val > 0) sessionTimerSec = val / 1000;
        } else if (f.fieldNum === 16 && f.size === 1) {
          const val = readUint(fieldPos, 1, def.littleEndian);
          if (val !== 0xff && val >= 30 && val <= 240) sessionAvgHr = val;
        } else if (f.fieldNum === 17 && f.size === 1) {
          const val = readUint(fieldPos, 1, def.littleEndian);
          if (val !== 0xff && val >= 30 && val <= 240) sessionMaxHr = val;
        }
      } else if (def.globalMsgNum === 20) {
        // FIT Record message (fallback if session message absent)
        if (f.fieldNum === 253 && f.size === 4) {
          const val = readUint(fieldPos, 4, def.littleEndian);
          if (val !== 0xffffffff && val > 0) {
            if (firstRecordTs === null || val < firstRecordTs) firstRecordTs = val;
            if (lastRecordTs === null || val > lastRecordTs) lastRecordTs = val;
          }
        } else if (f.fieldNum === 3 && f.size === 1) {
          const val = readUint(fieldPos, 1, def.littleEndian);
          if (val !== 0xff && val >= 30 && val <= 240) {
            recordHrSum += val;
            recordHrCount += 1;
            if (val > recordHrMax) recordHrMax = val;
          }
        }
      }
      fieldPos += f.size;
    }

    offset += totalRecordSize;
  }

  const startFitSec = sessionStartTs ?? firstRecordTs;
  const startedAt =
    startFitSec !== null
      ? new Date(FIT_EPOCH_MS + startFitSec * 1000).toISOString()
      : new Date().toISOString();
  const date = startedAt.slice(0, 10);

  const durationSec =
    sessionTimerSec ??
    sessionElapsedSec ??
    (firstRecordTs !== null && lastRecordTs !== null && lastRecordTs > firstRecordTs
      ? lastRecordTs - firstRecordTs
      : null);

  if (durationSec === null || durationSec <= 0) {
    throw new Error('No se encontró duración válida (ni mensaje Session ni Record) en el archivo .FIT.');
  }

  const avgHr =
    sessionAvgHr ?? (recordHrCount > 0 ? Math.round(recordHrSum / recordHrCount) : undefined);
  const maxHr = sessionMaxHr ?? (recordHrMax > 0 ? recordHrMax : undefined);
  const sport =
    sessionSportNum !== null ? FIT_SPORT_LABELS[sessionSportNum] ?? `sport_${sessionSportNum}` : 'climbing';

  return {
    id: `fit_${date}_${Math.round(durationSec)}`,
    date,
    startedAt,
    sport,
    name: filename.replace(/\.fit$/i, ''),
    durationMinutes: Math.max(1, Math.round(durationSec / 60)),
    avgHrBpm: avgHr,
    maxHrBpm: maxHr,
    isClimbing: isClimbingSport(sport, filename),
    source: 'fit_file',
  };
}

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

function toFiniteNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw.trim().replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

/**
 * Parses watch wellness/activity exports from CSV (Intervals.icu wellness.csv or generic)
 * or JSON (Health Connect snapshots, COROS/Garmin exports, or structured watch bundles).
 */
export function parseWatchCsvOrJson(
  rawText: string,
  source: WatchImportSource = 'csv_json_file'
): { wellness: WatchDailyWellness[]; activities: WatchActivityMetric[] } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('El contenido de importación del reloj está vacío.');
  }

  const wellness: WatchDailyWellness[] = [];
  const activities: WatchActivityMetric[] = [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as unknown;
    const obj =
      !Array.isArray(parsed) && parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : null;

    const rawWellness: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(obj?.wellness)
        ? obj.wellness
        : Array.isArray(obj?.sleepSessions)
          ? obj.sleepSessions
          : obj && (obj.sleepHours !== undefined || obj.restingHrBpm !== undefined || obj.restingHR !== undefined)
            ? [obj]
            : [];

    const rawActivities: unknown[] = Array.isArray(obj?.activities)
      ? obj.activities
      : Array.isArray(obj?.exerciseSessions)
        ? obj.exerciseSessions
        : obj && (obj.durationMinutes !== undefined || obj.moving_time !== undefined)
          ? [obj]
          : [];

    for (const item of rawWellness) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const date = normalizeYmd(
        String(r.date ?? r.id ?? r.recordedAt ?? r.startTime ?? r.endTime ?? '')
      );
      if (!date) continue;

      const sleepSecs = toFiniteNumber(r.sleepSecs ?? r.sleepSeconds ?? r.durationSeconds);
      const sleepHrsDirect = toFiniteNumber(
        r.sleepHours ?? r.sleepHoursLastNight ?? r.sleep ?? r.avgSleepHours
      );
      const sleepHours =
        sleepHrsDirect !== undefined
          ? clamp(round1(sleepHrsDirect), 0, 16)
          : sleepSecs !== undefined
            ? clamp(round1(sleepSecs / 3600), 0, 16)
            : undefined;

      const rhr = toFiniteNumber(
        r.restingHrBpm ?? r.restingHR ?? r.morningRhrBpm ?? r.rhrBpm ?? r.rhr
      );
      const hrv = toFiniteNumber(r.overnightHrvMs ?? r.hrv ?? r.hrvMs ?? r.avgOvernightHrvMs);

      if (sleepHours !== undefined || rhr !== undefined || hrv !== undefined) {
        wellness.push({
          date,
          sleepHours,
          restingHrBpm: rhr !== undefined && rhr >= 25 && rhr <= 140 ? Math.round(rhr) : undefined,
          overnightHrvMs: hrv !== undefined && hrv > 0 && hrv <= 300 ? round1(hrv) : undefined,
          source,
        });
      }

      // Also support flat arrays carrying activity duration alongside wellness on the same row
      const flatDurMin = toFiniteNumber(r.durationMinutes ?? r.duration_min);
      if (flatDurMin !== undefined && flatDurMin > 0 && !obj?.activities && !obj?.exerciseSessions) {
        const sport = String(r.sport ?? r.type ?? 'climbing');
        const name = typeof r.name === 'string' ? r.name : undefined;
        const avgHr = toFiniteNumber(r.avgHrBpm ?? r.average_heartrate ?? r.avg_hr_bpm);
        const maxHr = toFiniteNumber(r.maxHrBpm ?? r.max_heartrate ?? r.max_hr_bpm);
        activities.push({
          id: String(r.id ?? `watch_${date}_${Math.round(flatDurMin)}`),
          date,
          sport,
          name,
          durationMinutes: Math.max(1, Math.round(flatDurMin)),
          avgHrBpm: avgHr !== undefined ? Math.round(avgHr) : undefined,
          maxHrBpm: maxHr !== undefined ? Math.round(maxHr) : undefined,
          isClimbing: isClimbingSport(sport, name),
          source,
        });
      }
    }

    for (const item of rawActivities) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const date = normalizeYmd(
        String(r.date ?? r.start_date_local ?? r.startTime ?? r.startedAt ?? '')
      );
      if (!date) continue;
      const durMinDirect = toFiniteNumber(r.durationMinutes ?? r.duration_min);
      const durSecs = toFiniteNumber(r.moving_time ?? r.elapsed_time ?? r.durationSeconds);
      const durationMinutes =
        durMinDirect !== undefined
          ? Math.max(1, Math.round(durMinDirect))
          : durSecs !== undefined && durSecs > 0
            ? Math.max(1, Math.round(durSecs / 60))
            : undefined;
      if (!durationMinutes) continue;
      const sport = String(r.sport ?? r.type ?? r.exerciseType ?? 'climbing');
      const name = typeof r.name === 'string' ? r.name : typeof r.title === 'string' ? r.title : undefined;
      const avgHr = toFiniteNumber(r.avgHrBpm ?? r.average_heartrate ?? r.avg_hr_bpm);
      const maxHr = toFiniteNumber(r.maxHrBpm ?? r.max_heartrate ?? r.max_hr_bpm);
      activities.push({
        id: String(r.id ?? `watch_${date}_${durationMinutes}`),
        date,
        startedAt: typeof r.start_date_local === 'string' ? r.start_date_local : undefined,
        sport,
        name,
        durationMinutes,
        avgHrBpm: avgHr !== undefined && avgHr >= 30 && avgHr <= 240 ? Math.round(avgHr) : undefined,
        maxHrBpm: maxHr !== undefined && maxHr >= 30 && maxHr <= 240 ? Math.round(maxHr) : undefined,
        isClimbing: isClimbingSport(sport, name),
        source,
      });
    }

    return { wellness, activities };
  }

  // CSV mode (supports Intervals.icu wellness.csv or generic watch CSV)
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV inválido: debe incluir cabecera y al menos una fila de datos.');
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxOf = (...names: string[]) => headers.findIndex((h) => names.includes(h));

  const dateIdx = idxOf('date', 'id', 'fecha', 'day');
  if (dateIdx === -1) {
    throw new Error('CSV inválido: falta columna de fecha (`date` o `id`).');
  }
  const sleepHoursIdx = idxOf('sleep_hours', 'sleephours', 'sleep', 'sueno', 'sueño');
  const sleepSecsIdx = idxOf('sleepsecs', 'sleep_secs', 'sleep_seconds');
  const rhrIdx = idxOf('restinghr', 'resting_hr', 'rhr_bpm', 'rhr', 'morning_rhr_bpm', 'pulso_reposo');
  const hrvIdx = idxOf('hrv', 'hrv_ms', 'overnight_hrv_ms', 'hrvsdnn');
  const durIdx = idxOf('duration_min', 'durationminutes', 'duracion_min', 'minutes');
  const avgHrIdx = idxOf('avg_hr_bpm', 'avghrbpm', 'average_heartrate', 'avg_hr');
  const maxHrIdx = idxOf('max_hr_bpm', 'maxhrbpm', 'max_heartrate', 'max_hr');
  const sportIdx = idxOf('sport', 'type', 'actividad');
  const nameIdx = idxOf('name', 'title', 'sesion');

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const date = normalizeYmd(cols[dateIdx]);
    if (!date) continue;

    const sleepRaw = sleepHoursIdx >= 0 ? toFiniteNumber(cols[sleepHoursIdx]) : undefined;
    const sleepSecsRaw = sleepSecsIdx >= 0 ? toFiniteNumber(cols[sleepSecsIdx]) : undefined;
    const sleepHours =
      sleepRaw !== undefined
        ? clamp(round1(sleepRaw > 24 ? sleepRaw / 3600 : sleepRaw), 0, 16)
        : sleepSecsRaw !== undefined
          ? clamp(round1(sleepSecsRaw / 3600), 0, 16)
          : undefined;

    const rhr = rhrIdx >= 0 ? toFiniteNumber(cols[rhrIdx]) : undefined;
    const hrv = hrvIdx >= 0 ? toFiniteNumber(cols[hrvIdx]) : undefined;
    if (sleepHours !== undefined || rhr !== undefined || hrv !== undefined) {
      wellness.push({
        date,
        sleepHours,
        restingHrBpm: rhr !== undefined && rhr >= 25 && rhr <= 140 ? Math.round(rhr) : undefined,
        overnightHrvMs: hrv !== undefined && hrv > 0 && hrv <= 300 ? round1(hrv) : undefined,
        source,
      });
    }

    const durMin = durIdx >= 0 ? toFiniteNumber(cols[durIdx]) : undefined;
    if (durMin !== undefined && durMin > 0) {
      const sport = sportIdx >= 0 && cols[sportIdx] ? cols[sportIdx] : 'climbing';
      const name = nameIdx >= 0 && cols[nameIdx] ? cols[nameIdx] : undefined;
      const avgHr = avgHrIdx >= 0 ? toFiniteNumber(cols[avgHrIdx]) : undefined;
      const maxHr = maxHrIdx >= 0 ? toFiniteNumber(cols[maxHrIdx]) : undefined;
      activities.push({
        id: `csv_${date}_${i}_${Math.round(durMin)}`,
        date,
        sport,
        name,
        durationMinutes: Math.max(1, Math.round(durMin)),
        avgHrBpm: avgHr !== undefined && avgHr >= 30 && avgHr <= 240 ? Math.round(avgHr) : undefined,
        maxHrBpm: maxHr !== undefined && maxHr >= 30 && maxHr <= 240 ? Math.round(maxHr) : undefined,
        isClimbing: isClimbingSport(sport, name),
        source,
      });
    }
  }

  return { wellness, activities };
}

export interface FetchIntervalsParams {
  athleteId: string;
  apiKey: string;
  oldestYmd: string;
  newestYmd: string;
  fetchImpl?: typeof fetch;
}

/**
 * Fetches daily wellness (sleep, resting HR, HRV) and activities (duration, avg/max HR)
 * from the official Intervals.icu Open API (supports COROS, Garmin, Polar, Suunto, Wahoo).
 * Credentials come solely from env vars or user request and are never hardcoded or persisted.
 */
export async function fetchIntervalsWatchMetrics(
  params: FetchIntervalsParams
): Promise<{ wellness: WatchDailyWellness[]; activities: WatchActivityMetric[] }> {
  const athleteId = params.athleteId.trim();
  const apiKey = params.apiKey.trim();
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(athleteId)) {
    throw new Error('INTERVALS_ATHLETE_ID inválido (formato esperado ej. i12345 o 0).');
  }
  if (!apiKey) {
    throw new Error('Falta INTERVALS_API_KEY para consultar Intervals.icu.');
  }
  const oldest = normalizeYmd(params.oldestYmd);
  const newest = normalizeYmd(params.newestYmd);
  if (!oldest || !newest) {
    throw new Error('Fechas oldest/newest inválidas (formato YYYY-MM-DD).');
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const authHeader = `Basic ${Buffer.from(`API_KEY:${apiKey}`, 'utf-8').toString('base64')}`;
  const headers = {
    Authorization: authHeader,
    Accept: 'application/json',
  };

  const base = `https://intervals.icu/api/v1/athlete/${encodeURIComponent(athleteId)}`;
  const [wellnessRes, activitiesRes] = await Promise.all([
    fetchFn(`${base}/wellness?oldest=${oldest}&newest=${newest}`, { headers }),
    fetchFn(`${base}/activities?oldest=${oldest}&newest=${newest}`, { headers }),
  ]);

  if (!wellnessRes.ok) {
    throw new Error(`Intervals.icu /wellness respondió HTTP ${wellnessRes.status}. Revisa Athlete ID y API Key.`);
  }
  if (!activitiesRes.ok) {
    throw new Error(`Intervals.icu /activities respondió HTTP ${activitiesRes.status}.`);
  }

  const rawWellness = (await wellnessRes.json()) as unknown[];
  const rawActivities = (await activitiesRes.json()) as unknown[];

  return parseWatchCsvOrJson(
    JSON.stringify({ wellness: rawWellness, activities: rawActivities }),
    'intervals_icu'
  );
}

export interface MergeWatchMetricsInput {
  source: WatchImportSource;
  wellness: WatchDailyWellness[];
  activities: WatchActivityMetric[];
  logs: SessionLog[];
  checkins: WeeklyCheckIn[];
  plan: MacrocyclePlan;
  overwriteExisting?: boolean;
}

/**
 * Merges watch duration, sleep, and resting HR / HRV into existing SessionLogs and the
 * latest WeeklyCheckIn without EVER mutating training/plan.json.
 * Recalculates sRPE (Foster et al., 2001) when actualDurationMinutes is updated.
 */
export function mergeWatchMetricsIntoTrainingState(input: MergeWatchMetricsInput): {
  logs: SessionLog[];
  checkins: WeeklyCheckIn[];
  summary: WatchImportSummary;
} {
  const nextLogs: SessionLog[] = input.logs.map((l) => ({ ...l }));
  const nextCheckIns: WeeklyCheckIn[] = input.checkins.map((c) => ({
    ...c,
    corosMetrics: c.corosMetrics ? { ...c.corosMetrics } : undefined,
  }));

  const wellnessByDate = new Map<string, WatchDailyWellness>();
  for (const w of input.wellness) {
    wellnessByDate.set(w.date, w);
  }

  const activitiesByDate = new Map<string, WatchActivityMetric[]>();
  for (const a of input.activities) {
    const arr = activitiesByDate.get(a.date) ?? [];
    arr.push(a);
    activitiesByDate.set(a.date, arr);
  }

  let updatedLogsCount = 0;
  let hasExerciseHr = false;

  for (const log of nextLogs) {
    const logDate = normalizeYmd(log.loggedAt);
    if (!logDate) continue;
    let touched = false;

    const dayWellness = wellnessByDate.get(logDate);
    if (dayWellness) {
      if (
        dayWellness.sleepHours !== undefined &&
        (input.overwriteExisting || log.sleepHoursLastNight === undefined)
      ) {
        log.sleepHoursLastNight = dayWellness.sleepHours;
        touched = true;
      }
      if (
        dayWellness.restingHrBpm !== undefined &&
        (input.overwriteExisting || log.morningRhrBpm === undefined)
      ) {
        log.morningRhrBpm = dayWellness.restingHrBpm;
        touched = true;
      }
    }

    const dayActs = activitiesByDate.get(logDate) ?? [];
    if (dayActs.length > 0) {
      const climbingActs = dayActs.filter((a) => a.isClimbing);
      const primaryAct = climbingActs[0] ?? dayActs[0];
      if (
        primaryAct &&
        (primaryAct.isClimbing || log.sessionType === 'climbing' || dayActs.length === 1)
      ) {
        if (input.overwriteExisting || !log.actualDurationMinutes || log.actualDurationMinutes === 0) {
          log.actualDurationMinutes = clamp(primaryAct.durationMinutes, 1, 300);
          log.srpeLoad = Math.round(log.actualDurationMinutes * log.rpe);
          touched = true;
        }
        if (primaryAct.avgHrBpm !== undefined) {
          hasExerciseHr = true;
          const hrTag = `[Reloj ${primaryAct.source}: ${primaryAct.durationMinutes} min · FC med ${primaryAct.avgHrBpm} bpm${
            primaryAct.maxHrBpm ? ` / máx ${primaryAct.maxHrBpm} bpm` : ''
          }]`;
          if (!log.externalActivityNotes || !log.externalActivityNotes.includes(hrTag)) {
            log.externalActivityNotes = log.externalActivityNotes
              ? `${log.externalActivityNotes} | ${hrTag}`
              : hrTag;
            touched = true;
          }
        }
      }
    }

    if (touched) updatedLogsCount += 1;
  }

  // Rolling 7-day wellness averages for WeeklyCheckIn.corosMetrics & clinical trend alerts
  const sortedWellness = input.wellness.slice().sort((a, b) => a.date.localeCompare(b.date));
  const recent7 = sortedWellness.slice(-7);
  const sleepVals = recent7.map((w) => w.sleepHours).filter((v): v is number => v !== undefined);
  const rhrVals = recent7.map((w) => w.restingHrBpm).filter((v): v is number => v !== undefined);
  const hrvVals = recent7.map((w) => w.overnightHrvMs).filter((v): v is number => v !== undefined);

  const avgSleepHours7d =
    sleepVals.length > 0
      ? round1(sleepVals.reduce((s, v) => s + v, 0) / sleepVals.length)
      : null;
  const avgRestingHrBpm7d =
    rhrVals.length > 0 ? Math.round(rhrVals.reduce((s, v) => s + v, 0) / rhrVals.length) : null;
  const avgOvernightHrvMs7d =
    hrvVals.length > 0 ? round1(hrvVals.reduce((s, v) => s + v, 0) / hrvVals.length) : null;

  const alerts: WatchScientificAlert[] = [];
  if (avgSleepHours7d !== null && avgSleepHours7d < 6.5) {
    alerts.push({
      code: 'WATCH_SLEEP_LOW',
      severity: 'warning',
      message: `Sueño medio importado (${avgSleepHours7d} h/noche) por debajo del umbral operativo de 6.5 h. Revisa la propuesta semanal antes de subir volumen/intensidad.`,
      citations: [
        'Walsh et al. 2021 (BJSM, DOI 10.1136/bjsports-2020-102025: <7 h habitual eleva susceptibilidad a enfermedad)',
        'Milewski et al. 2014 (PMID 25028798: estudio en adolescentes <8 h; extrapolación conservadora)',
        'Criterio operativo: alerta <6.5 h/noche',
      ],
    });
  }

  // RHR spike check (>10% above prior baseline across last 2 days; House & Johnston book_07 pp. 94-95)
  const allRhrHistory = [
    ...nextLogs
      .map((l) => l.morningRhrBpm)
      .filter((v): v is number => typeof v === 'number' && v > 0),
    ...sortedWellness
      .map((w) => w.restingHrBpm)
      .filter((v): v is number => typeof v === 'number' && v > 0),
  ];
  if (allRhrHistory.length >= 5) {
    const baseline =
      allRhrHistory.slice(0, -2).reduce((s, v) => s + v, 0) / (allRhrHistory.length - 2);
    const lastTwo = allRhrHistory.slice(-2);
    if (baseline > 0 && lastTwo.every((v) => v > baseline * 1.1)) {
      alerts.push({
        code: 'WATCH_RHR_SPIKE',
        severity: 'warning',
        message: `Pulso basal matutino elevado (${lastTwo.join(' / ')} bpm > +10% sobre baseline ${round1(baseline)} bpm durante 2+ días): posible fatiga autonómica o enfermedad.`,
        citations: ['book_07_new_alpinism pp. 94-95'],
      });
    }
  }

  if (hasExerciseHr || input.activities.some((a) => a.avgHrBpm !== undefined)) {
    alerts.push({
      code: 'WATCH_OPTICAL_HR_CAVEAT',
      severity: 'info',
      message:
        'Pulso durante escalada registrado solo como contexto: el sensor óptico de muñeca sufre artefactos por contracción isométrica del antebrazo; prioriza sRPE (duración × RPE), sueño y pulso basal matutino.',
      citations: ['foster_2001', 'book_07_new_alpinism pp. 94-95'],
    });
  }

  // Update latest WeeklyCheckIn if one exists (do not fabricate an unapproved check-in grade)
  let updatedCheckInId: string | null = null;
  if (
    nextCheckIns.length > 0 &&
    (avgSleepHours7d !== null || avgRestingHrBpm7d !== null || avgOvernightHrvMs7d !== null)
  ) {
    const latest = nextCheckIns[nextCheckIns.length - 1];
    const extNonClimb = input.activities
      .filter((a) => !a.isClimbing)
      .map((a) => `${a.date} ${a.sport} (${a.durationMinutes} min)`)
      .slice(-5)
      .join(', ');
    latest.corosMetrics = {
      ...latest.corosMetrics,
      avgSleepHours: avgSleepHours7d ?? latest.corosMetrics?.avgSleepHours,
      restingHrBpm: avgRestingHrBpm7d ?? latest.corosMetrics?.restingHrBpm,
      avgOvernightHrvMs: avgOvernightHrvMs7d ?? latest.corosMetrics?.avgOvernightHrvMs,
      externalActivitiesSummary: extNonClimb || latest.corosMetrics?.externalActivitiesSummary,
    };
    if (avgSleepHours7d !== null && (input.overwriteExisting || latest.sleepAvgHours === undefined)) {
      latest.sleepAvgHours = avgSleepHours7d;
    }
    updatedCheckInId = latest.id;
  }

  return {
    logs: nextLogs,
    checkins: nextCheckIns,
    summary: {
      source: input.source,
      importedWellnessDays: input.wellness.length,
      importedActivities: input.activities.length,
      updatedLogsCount,
      updatedCheckInId,
      avgSleepHours7d,
      avgRestingHrBpm7d,
      avgOvernightHrvMs7d,
      alerts,
      wellness: sortedWellness,
      activities: input.activities,
    },
  };
}
