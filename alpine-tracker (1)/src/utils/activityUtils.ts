import { ACTIVITY_COLORS as DEFAULT_COLORS, hasMeaningfulGrade, isValidSent } from '../constants/activityTypes';
import { 
  detectClimbingStyles, 
  ClimbingStyleTag, 
  isStyleDetectionEnabled, 
  setStyleDetectionEnabled,
  getStyleDefinitionById,
  getAllStyleDefinitions,
  parseHighlightedText
} from './climbingStyleUtils';

export { 
  detectClimbingStyles,
  isStyleDetectionEnabled,
  setStyleDetectionEnabled,
  getStyleDefinitionById,
  getAllStyleDefinitions,
  parseHighlightedText
};
export type { ClimbingStyleTag };

/**
 * Safely parses any date format (string, Firebase Timestamp, Date object) to YYYY-MM-DD string
 */
export function parseActivityDateString(dateVal: any): string | null {
  if (!dateVal) return null;
  try {
    if (typeof dateVal === 'string') return dateVal.split('T')[0];
    if (typeof dateVal.toDate === 'function') return dateVal.toDate().toISOString().split('T')[0];
    return new Date(dateVal).toISOString().split('T')[0];
  } catch {
    return null;
  }
}

// Memoization cache for string normalization to avoid expensive regex and unicode operations on mobile devices
const normalizeCache = new Map<string, string>();
const MAX_NORMALIZE_CACHE_SIZE = 1200;

export function normalizeSearchString(str: string | undefined | null): string {
  if (!str) return '';
  const cached = normalizeCache.get(str);
  if (cached !== undefined) return cached;

  const result = str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, ' ')
    .trim();

  if (normalizeCache.size >= MAX_NORMALIZE_CACHE_SIZE) {
    // Evict oldest entries in batch to maintain fast O(1) performance without memory leaks
    const keysToDelete = Array.from(normalizeCache.keys()).slice(0, 250);
    for (const k of keysToDelete) normalizeCache.delete(k);
  }
  normalizeCache.set(str, result);
  return result;
}

/**
 * Recursive bounded Levenshtein edit distance with branch-and-bound pruning.
 * Computes whether two strings are within maxEdits with early branch termination O(k * min(M, N)).
 */
export function isWithinEditDistance(
  a: string, 
  b: string, 
  maxEdits: number,
  i: number = a.length,
  j: number = b.length,
  memo: Map<number, number> = new Map()
): boolean {
  // Base case: length difference alone exceeds allowable edits
  if (Math.abs(i - j) > maxEdits) return false;
  if (i === 0) return j <= maxEdits;
  if (j === 0) return i <= maxEdits;
  if (maxEdits < 0) return false;

  // Characters match at current position
  if (a.charAt(i - 1) === b.charAt(j - 1)) {
    return isWithinEditDistance(a, b, maxEdits, i - 1, j - 1, memo);
  }

  if (maxEdits === 0) return false;

  const stateKey = (i << 16) | (j << 4) | maxEdits;
  if (memo.has(stateKey)) {
    return memo.get(stateKey)! <= maxEdits;
  }

  // Recursive branch-and-bound exploration: substitution, insertion, deletion
  const withinSubstitution = isWithinEditDistance(a, b, maxEdits - 1, i - 1, j - 1, memo);
  if (withinSubstitution) {
    memo.set(stateKey, 0);
    return true;
  }

  const withinInsertion = isWithinEditDistance(a, b, maxEdits - 1, i, j - 1, memo);
  if (withinInsertion) {
    memo.set(stateKey, 0);
    return true;
  }

  const withinDeletion = isWithinEditDistance(a, b, maxEdits - 1, i - 1, j, memo);
  if (withinDeletion) {
    memo.set(stateKey, 0);
    return true;
  }

  memo.set(stateKey, maxEdits + 1);
  return false;
}

/**
 * Calculates Levenshtein edit distance using single-row memory O(min(N, M)).
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const s1 = a.length < b.length ? a : b;
  const s2 = a.length < b.length ? b : a;

  let prevRow = new Int32Array(s1.length + 1);
  let currRow = new Int32Array(s1.length + 1);

  for (let i = 0; i <= s1.length; i++) {
    prevRow[i] = i;
  }

  for (let j = 1; j <= s2.length; j++) {
    currRow[0] = j;
    const char2 = s2.charCodeAt(j - 1);

    for (let i = 1; i <= s1.length; i++) {
      const cost = s1.charCodeAt(i - 1) === char2 ? 0 : 1;
      currRow[i] = Math.min(
        prevRow[i] + 1,       // deletion
        currRow[i - 1] + 1,   // insertion
        prevRow[i - 1] + cost // substitution
      );
    }

    const temp = prevRow;
    prevRow = currRow;
    currRow = temp;
  }

  return prevRow[s1.length];
}

export function fuzzyMatch(target: string | undefined | null, query: string | undefined | null): boolean {
  if (!target || !query) return false;
  
  const tNorm = normalizeSearchString(target);
  const qNorm = normalizeSearchString(query);
  
  if (!tNorm || !qNorm) return false;
  
  // 1. Unidirectional substring match: target must contain the whole query
  if (tNorm.includes(qNorm)) return true;
  
  // 2. Split into words and do word-by-word matching
  const tWords = tNorm.split(' ').filter(Boolean);
  const qWords = qNorm.split(' ').filter(Boolean);
  
  if (qWords.length === 0) return false;

  // Each word in the query must match at least one word in the target
  return qWords.every(qw => {
    const qwClean = qw.replace(/[^a-z0-9]/g, '');
    if (!qwClean) return false;
    
    return tWords.some(tw => {
      const twClean = tw.replace(/[^a-z0-9]/g, '');
      if (!twClean) return false;
      
      // Target word contains the query word (e.g. query "pedr" matches "pedriza")
      if (twClean.includes(qwClean)) return true;
      
      // Prefix matching for short queries
      if (qwClean.length < 3) {
        if (twClean.startsWith(qwClean)) return true;
      }
      
      // Recursive bounded edit distance with early pruning
      if (qwClean.length >= 3 && twClean.length >= 3) {
        const threshold = qwClean.length <= 5 ? 1 : 2;
        return isWithinEditDistance(twClean, qwClean, threshold);
      }
      return false;
    });
  });
}

const SEARCH_STOP_WORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'en', 'al', 'a', 'y', 'e', 'o', 'u',
  'por', 'para', 'con', 'sin', 'sobre', 'un', 'una', 'unos', 'unas',
  'the', 'of', 'in', 'at', 'on', 'for', 'with', 'and', 'or', 'to',
  'd', 'l', 'els', 'les', 'amb', 'per', 'des', 'du', 'dans', 'sur', 'avec',
  'durante', 'entre', 'desde', 'hasta', 'ano', 'año', 'year', 'annee', 'année',
  'companero', 'compañero', 'partner', 'socio'
]);

const MONTH_NAMES_MAP: Record<number, string[]> = {
  1: ['enero', 'january', 'janvier', '01'],
  2: ['febrero', 'february', 'fevrier', 'février', '02'],
  3: ['marzo', 'march', 'mars', '03'],
  4: ['abril', 'april', 'avril', '04'],
  5: ['mayo', 'may', 'mai', '05'],
  6: ['junio', 'june', 'juin', '06'],
  7: ['julio', 'july', 'juillet', '07'],
  8: ['agosto', 'august', 'aout', 'août', '08'],
  9: ['septiembre', 'september', 'septembre', '09'],
  10: ['octubre', 'october', 'octobre', '10'],
  11: ['noviembre', 'november', 'novembre', '11'],
  12: ['diciembre', 'december', 'decembre', 'décembre', '12']
};

/**
 * Safely extracts an ISO date string (YYYY-MM-DD) from an activity object.
 */
export function getActivityIsoDate(activity: any): string {
  if (!activity) return '';
  const raw = activity.date || activity.targetDate;
  if (!raw) return '';
  if (typeof raw === 'string') {
    const clean = raw.trim();
    if (clean.includes('T')) return clean.split('T')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
    const d = new Date(clean);
    if (!isNaN(d.getTime())) {
      return d.toISOString().split('T')[0];
    }
    return clean.split(' ')[0];
  }
  if (typeof raw.toDate === 'function') {
    try {
      return raw.toDate().toISOString().split('T')[0];
    } catch {
      // ignore
    }
  }
  if (typeof raw.seconds === 'number') {
    try {
      return new Date(raw.seconds * 1000).toISOString().split('T')[0];
    } catch {
      // ignore
    }
  }
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return raw.toISOString().split('T')[0];
  }
  return String(raw).split('T')[0];
}

/**
 * Extracts all unique companion names and their frequencies from activities.
 */
export function extractCompanionsFromActivities(activities: any[]): { name: string; count: number }[] {
  if (!Array.isArray(activities)) return [];
  const map = new Map<string, { name: string; count: number }>();
  
  activities.forEach(act => {
    const raw = [act.partners, act.ropePartners].filter(Boolean).join(',');
    if (!raw) return;
    raw.split(/[,;\n]+/).forEach(p => {
      const clean = p.trim();
      if (!clean || clean.length < 2) return;
      const key = normalizeSearchString(clean);
      if (!key) return;
      const existing = map.get(key);
      if (existing) {
        existing.count++;
      } else {
        map.set(key, { name: clean, count: 1 });
      }
    });
  });

  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Extracts all unique zones/areas/crags/ranges and their frequencies from activities.
 */
export function extractZonesFromActivities(activities: any[]): { name: string; count: number }[] {
  if (!Array.isArray(activities)) return [];
  const map = new Map<string, { name: string; count: number }>();
  
  activities.forEach(act => {
    const candidates: string[] = [];
    if (typeof act.location === 'string' && act.location.trim()) {
      candidates.push(act.location.trim());
    } else if (act.location && typeof act.location === 'object') {
      const loc = act.location;
      if (loc.area) candidates.push(loc.area);
      if (loc.crag) candidates.push(loc.crag);
      if (loc.escuela) candidates.push(loc.escuela);
      if (loc.zone) candidates.push(loc.zone);
      if (loc.range) candidates.push(loc.range);
      if (loc.massif) candidates.push(loc.massif);
      if (loc.town) candidates.push(loc.town);
    }
    if (act.area) candidates.push(act.area);
    if (act.range) candidates.push(act.range);
    if (act.town) candidates.push(act.town);

    candidates.forEach(c => {
      const clean = c.trim();
      if (!clean || clean.length < 2) return;
      const key = normalizeSearchString(clean);
      if (!key) return;
      const existing = map.get(key);
      if (existing) {
        existing.count++;
      } else {
        map.set(key, { name: clean, count: 1 });
      }
    });
  });

  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Extracts all distinct years from activities, sorted descending.
 */
export function extractYearsFromActivities(activities: any[]): number[] {
  if (!Array.isArray(activities)) return [];
  const yearsSet = new Set<number>();
  activities.forEach(act => {
    const iso = getActivityIsoDate(act);
    if (iso) {
      const y = parseInt(iso.split('-')[0], 10);
      if (!isNaN(y) && y > 1900 && y < 2100) {
        yearsSet.add(y);
      }
    }
  });
  return Array.from(yearsSet).sort((a, b) => b - a);
}

const ACTIVITY_TYPE_SYNONYMS: Record<string, string[]> = {
  'clasica': ['trad', 'escalada clasica', 'escalada clásica', 'escalada', 'via', 'vias', 'vía', 'vías', 'ruta', 'rutas', 'multilargo', 'pared'],
  'multilargo': ['multi-pitch', 'multipitch', 'pared', 'escalada', 'via', 'vias', 'vía', 'vías', 'ruta', 'rutas', 'largo', 'largos'],
  'deportiva': ['sport', 'escalada deportiva', 'escalada', 'via', 'vias', 'vía', 'vías', 'ruta', 'rutas', 'escuela'],
  'alpinismo': ['alpinism', 'montanismo', 'montañismo', 'montana', 'montaña', 'alpin', 'mountaineering', 'cima', 'pico', 'arista', 'cresta'],
  'esquidetravesia': ['skimo', 'travesia', 'travesía', 'esqui', 'esquí', 'ski', 'esqui de travesia', 'esquí de travesía', 'esqui montana'],
  'esquialpino': ['esqui', 'esquí', 'ski', 'alpino', 'pista'],
  'andar': ['senderismo', 'trekking', 'hiking', 'caminar', 'caminata', 'trail', 'paseo', 'hike'],
  'bicicleta': ['bici', 'btt', 'mtb', 'ciclismo', 'cycling', 'bike', 'mountain bike'],
  'bloque': ['boulder', 'bouldering', 'bloques', 'escalada'],
  'psicobloc': ['deep water solo', 'dws', 'escalada'],
  'hielo': ['ice', 'cascada', 'cascadas', 'escalada en hielo', 'hielo alpino'],
  'artificial': ['aid', 'aid climbing', 'artificiale', 'escalada artificial', 'artifo'],
  'drytooling': ['dry tooling', 'drytool'],
  'mixto': ['mixed', 'mixta'],
  'viaferrata': ['ferrata', 'via ferrata', 'vía ferrata'],
  'ferrata': ['ferrata', 'via ferrata', 'vía ferrata'],
  'cresta': ['arista', 'ridge', 'crestas', 'alpinismo']
};

export function tokenMatchesField(fieldVal: string | undefined | null, token: string): boolean {
  if (!fieldVal || !token) return false;
  const fNorm = normalizeSearchString(fieldVal);
  const qNorm = normalizeSearchString(token);
  if (!fNorm || !qNorm) return false;

  // Direct substring check
  if (fNorm.includes(qNorm)) return true;

  // Preserve + in grades (e.g. 6a+, V+)
  const qClean = qNorm.replace(/[^a-z0-9+]/g, '');
  if (!qClean) return false;

  const fWords = fNorm.split(' ').filter(Boolean);
  return fWords.some(fw => {
    const fwClean = fw.replace(/[^a-z0-9+]/g, '');
    if (!fwClean) return false;

    if (fwClean.includes(qClean)) return true;
    if (qClean.length < 3 && fwClean.startsWith(qClean)) return true;

    if (qClean.length >= 3 && fwClean.length >= 3) {
      // If one has '+' and the other doesn't for grades, do not fuzzy match
      const qHasPlus = qClean.includes('+');
      const fwHasPlus = fwClean.includes('+');
      if (qHasPlus !== fwHasPlus && (/\d[a-c]?\+?/i.test(qClean) || /\d[a-c]?\+?/i.test(fwClean))) {
        return false;
      }
      const threshold = qClean.length <= 5 ? 1 : 2;
      return isWithinEditDistance(fwClean, qClean, threshold);
    }
    return false;
  });
}

export function activityMatchesSearch(activity: any, query: string): boolean {
  if (!query || !query.trim()) return true;
  if (!activity) return false;

  const queryTrimmed = query.trim();
  const qNorm = normalizeSearchString(queryTrimmed);
  if (!qNorm) return true;

  // Check if query contains year range, e.g. "2020-2024", "del 2022 al 2024", "2022 a 2024", "desde 2022 hasta 2024"
  const yearRangeRegex = /(?:del\s+|desde\s+)?(\b\d{4}\b)\s*(?:-|–|—|al\s+|a\s+|hasta\s+|to\s+)(\b\d{4}\b)/i;
  const rangeMatch = queryTrimmed.match(yearRangeRegex);
  let effectiveQuery = queryTrimmed;

  if (rangeMatch) {
    const y1 = parseInt(rangeMatch[1], 10);
    const y2 = parseInt(rangeMatch[2], 10);
    const startYear = Math.min(y1, y2);
    const endYear = Math.max(y1, y2);

    const isoDate = getActivityIsoDate(activity);
    if (isoDate) {
      const actYear = parseInt(isoDate.split('-')[0], 10);
      if (isNaN(actYear) || actYear < startYear || actYear > endYear) {
        return false;
      }
    } else {
      return false;
    }
    // Remove the matched range from the text query so remaining tokens match other fields (location, partner, etc.)
    effectiveQuery = queryTrimmed.replace(rangeMatch[0], ' ').trim();
  }

  // Collect all searchable fields for this activity
  const fields: string[] = [];

  if (activity.name) fields.push(String(activity.name));
  if (activity.activityName) fields.push(String(activity.activityName));
  if (activity.title) fields.push(String(activity.title));
  if (activity.comment) fields.push(String(activity.comment));
  if (activity.comentario) fields.push(String(activity.comentario));
  if (activity.notes) fields.push(String(activity.notes));
  if (activity.description) fields.push(String(activity.description));
  if (activity.partners) fields.push(String(activity.partners));
  if (activity.ropePartners) fields.push(String(activity.ropePartners));

  // Activity type and synonyms
  if (activity.type || activity.activityType) {
    const rawType = String(activity.type || activity.activityType);
    fields.push(rawType);
    const normalizedType = normalizeActivityType(rawType);
    fields.push(normalizedType);
    const key = normalizeSearchString(rawType).replace(/[^a-z0-9]/g, '');
    if (ACTIVITY_TYPE_SYNONYMS[key]) {
      fields.push(...ACTIVITY_TYPE_SYNONYMS[key]);
    }
  }

  // Status-related keywords (projects, planned, logged)
  if (activity.status === 'Planned') {
    fields.push('proyecto', 'proyectos', 'planeado', 'planeada', 'planeados', 'planeadas', 'plan', 'planes', 'project', 'projects', 'planned', 'via', 'vias', 'vía', 'vías');
  } else if (activity.status === 'Logged') {
    fields.push('realizada', 'realizado', 'completada', 'completado', 'logged');
  }

  // Helper to add location string
  const addLocStr = (val: any) => {
    if (typeof val === 'string' && val.trim()) {
      fields.push(val.trim());
    }
  };

  // Location fields (thorough extraction of all properties and labels)
  if (typeof activity.location === 'string') {
    fields.push(activity.location);
  } else if (activity.location && typeof activity.location === 'object') {
    const loc = activity.location;
    Object.values(loc).forEach(val => {
      if (typeof val === 'string' && val.trim()) {
        fields.push(val.trim());
      }
    });

    // Sector
    if (loc.sector) {
      fields.push('sector', 'sectores', `sector ${loc.sector}`);
    }

    // Escuela / Crag / Area
    const areaVal = loc.area || loc.crag || loc.escuela || loc.zone || loc.pico;
    if (areaVal) {
      fields.push('area', 'zona', 'zonas', 'escuela', 'escuelas', 'crag', `escuela ${areaVal}`, `zona ${areaVal}`);
    }

    // Pueblo / Town / Localidad
    const townVal = loc.town || loc.pueblo || loc.village || loc.city || loc.localidad;
    if (townVal) {
      fields.push('pueblo', 'pueblos', 'localidad', 'ciudad', `pueblo ${townVal}`, `localidad ${townVal}`);
    }

    // Municipio / Municipality
    const muniVal = loc.municipality || loc.municipio || loc.range;
    if (muniVal) {
      fields.push('municipio', 'municipios', `municipio ${muniVal}`);
    }

    // Macizo / Range / Sierra / Cordillera
    const rangeVal = loc.range || loc.mountainRange || loc.massif || loc.macizo || loc.sierra || loc.cordillera;
    if (rangeVal) {
      fields.push('cordillera', 'macizo', 'macizos', 'sierra', 'montana', 'montaña', `macizo ${rangeVal}`, `sierra ${rangeVal}`);
    }

    // País / Country
    const countryVal = loc.country || loc.pais || loc.nation || loc.region;
    if (countryVal) {
      fields.push('pais', 'país', `pais ${countryVal}`, `país ${countryVal}`);
    }
  }

  // Root level location fallback if any
  addLocStr(activity.sector);
  addLocStr(activity.area);
  addLocStr(activity.town);
  addLocStr(activity.pueblo);
  addLocStr(activity.municipality);
  addLocStr(activity.municipio);
  addLocStr(activity.range);
  addLocStr(activity.macizo);
  addLocStr(activity.massif);
  addLocStr(activity.country);
  addLocStr(activity.pais);

  // Technical fields
  if (activity.technical) {
    const tech = activity.technical;
    if (tech.grade) fields.push(String(tech.grade));
    if (tech.style) fields.push(String(tech.style));
    if (tech.rockType) fields.push(String(tech.rockType));
    if (tech.sent) fields.push(String(tech.sent));
    if (tech.pitches) {
      fields.push(`${tech.pitches} largos`, `${tech.pitches}l`, `${tech.pitches} largo`);
    }
  }

  // Reference URLs / Croquis / Topos
  if (activity.referenceUrl || activity.croquisUrl) {
    if (activity.referenceUrl) fields.push(String(activity.referenceUrl));
    if (activity.croquisUrl) fields.push(String(activity.croquisUrl));
    fields.push('croquis', 'topo', 'topos', 'enlace', 'link', 'web');
  }

  // Dates (year, formatted dates, month names)
  const isoDate = getActivityIsoDate(activity);
  if (isoDate) {
    fields.push(isoDate);
    const parts = isoDate.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      fields.push(y);
      fields.push(`${d}/${m}/${y}`);
      fields.push(`${d}-${m}-${y}`);
      const monthNum = parseInt(m, 10);
      if (MONTH_NAMES_MAP[monthNum]) {
        fields.push(...MONTH_NAMES_MAP[monthNum]);
      }
    }
  } else {
    const dStr = String(activity.date || activity.targetDate || '');
    if (dStr) {
      fields.push(dStr);
      const parts = dStr.split(/[-/]/);
      if (parts.length >= 1 && parts[0].length === 4) {
        fields.push(parts[0]);
      }
      if (parts.length >= 3) {
        fields.push(`${parts[2]}/${parts[1]}/${parts[0]}`);
        fields.push(`${parts[2]}-${parts[1]}-${parts[0]}`);
      }
    }
  }

  if (activity.tags) {
    if (Array.isArray(activity.tags)) {
      fields.push(...activity.tags.map((t: any) => String(t)));
    } else if (typeof activity.tags === 'string') {
      fields.push(activity.tags);
    }
  }

  // Also include detected climbing styles (e.g. "Fisura", "Offwidth", "Diedro", etc.)
  const detectedStyles = detectClimbingStyles(activity);
  for (const style of detectedStyles) {
    fields.push(style.label);
    fields.push(style.id);
  }

  // 1. Direct whole-phrase match on concatenated text
  const combinedText = fields.join(' ');
  const combinedNorm = normalizeSearchString(combinedText);
  if (combinedNorm.includes(qNorm)) return true;
  if (effectiveQuery && combinedNorm.includes(normalizeSearchString(effectiveQuery))) return true;

  // 2. Tokenized multi-word search with stop words tolerance
  const rawTokens = effectiveQuery.split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) return true;

  // Separate content tokens from stop words
  const contentTokens = rawTokens.filter(t => !SEARCH_STOP_WORDS.has(normalizeSearchString(t)));
  const tokensToMatch = contentTokens.length > 0 ? contentTokens : rawTokens;

  return tokensToMatch.every(token => {
    const tokenNorm = normalizeSearchString(token);
    if (!tokenNorm) return true;

    // Fast check: is this token found anywhere in the combined text?
    if (combinedNorm.includes(tokenNorm)) return true;

    // Deep check across each field with fuzzy matching
    return fields.some(field => tokenMatchesField(field, token));
  });
}

const DEFAULT_TYPE_MAP: Readonly<Record<string, string>> = {
  'multilargo': 'Multilargo',
  'multipitch': 'Multilargo',
  'multi': 'Multilargo',
  'clasica': 'Clásica',
  'escaladaclasica': 'Clásica',
  'multilargosinequipar': 'Clásica',
  'trad': 'Clásica',
  'tradclimbing': 'Clásica',
  'deportiva': 'Deportiva',
  'escaladadeportiva': 'Deportiva',
  'escalada': 'Deportiva',
  'climbing': 'Deportiva',
  'climb': 'Deportiva',
  'sportclimbing': 'Deportiva',
  'alpinismo': 'Alpinismo',
  'alpine': 'Alpinismo',
  'alpin': 'Alpinismo',
  'mountaineering': 'Alpinismo',
  'esquidetravesia': 'Esquí de travesía',
  'travesia': 'Esquí de travesía',
  'skitouring': 'Esquí de travesía',
  'skitour': 'Esquí de travesía',
  'ski': 'Esquí de travesía',
  'esqui': 'Esquí de travesía',
  'esquialpino': 'Esquí alpino',
  'esquipista': 'Esquí alpino',
  'alpineskiing': 'Esquí alpino',
  'andar': 'Andar',
  'carrera': 'Andar',
  'running': 'Andar',
  'caminata': 'Andar',
  'senderismo': 'Andar',
  'hiking': 'Andar',
  'walking': 'Andar',
  'artificial': 'Artificial',
  'escaladaartificial': 'Artificial',
  'escaladaartifiicial': 'Artificial',
  'aid': 'Artificial',
  'aidclimbing': 'Artificial',
  'hielo': 'Hielo',
  'ice': 'Hielo',
  'iceclimbing': 'Hielo',
  'drytooling': 'Dry tooling',
  'dry': 'Dry tooling',
  'mixto': 'Mixto',
  'mixed': 'Mixto',
  'mixedclimbing': 'Mixto',
  'psicobloc': 'Psicobloc',
  'deepwatersolo': 'Psicobloc',
  'bloque': 'Bloque',
  'boulder': 'Bloque',
  'bouldering': 'Bloque',
  'bicicleta': 'Bicicleta',
  'ciclismo': 'Bicicleta',
  'bici': 'Bicicleta',
  'cycling': 'Bicicleta',
  'biking': 'Bicicleta',
  'ride': 'Bicicleta',
  'mtb': 'Bicicleta',
  'btt': 'Bicicleta',
  'natacion': 'Other',
  'swimming': 'Other',
  'gimnasio': 'Other',
  'gym': 'Other',
  'fitness': 'Other',
  'padel': 'Other',
  'garmin': 'Other',
  'guia': 'Other',
  'guias': 'Other',
  'topo': 'Other',
  'topos': 'Other',
  'guide': 'Other',
  'other': 'Other',
  'otro': 'Other'
};

const normalizedTypeCache = new Map<string, string>();
const NON_CLIMBING_TYPES_SET = new Set(['Andar', 'Bicicleta', 'Esquí alpino', 'Esquí de travesía']);

export function normalizeActivityType(rawType: any, customTypes?: { id: string, name: string }[]): string {
  if (!rawType || typeof rawType !== 'string') return 'Other';
  
  const hasCustom = Array.isArray(customTypes) && customTypes.length > 0;
  if (!hasCustom) {
    const cached = normalizedTypeCache.get(rawType);
    if (cached !== undefined) return cached;
  }

  if (hasCustom) {
    const rawClean = rawType.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
    const matchedCustom = customTypes.find(ct => {
      if (!ct || typeof ct !== 'object') return false;
      const ctClean = ct.name ? ct.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim() : '';
      return ctClean === rawClean || (ct.name && ct.name.toLowerCase() === rawType.toLowerCase());
    });
    if (matchedCustom) return matchedCustom.name;
  }

  const normalizedRaw = rawType.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, '').trim();
  const result = DEFAULT_TYPE_MAP[normalizedRaw] || rawType;

  if (!hasCustom) {
    if (normalizedTypeCache.size >= 500) {
      normalizedTypeCache.clear();
    }
    normalizedTypeCache.set(rawType, result);
  }

  return result;
}

export const CLIMBING_OR_VERTICAL_TYPES = new Set([
  'Clásica', 'Deportiva', 'Multilargo', 'Bloque', 'Psicobloc', 'Artificial', 'Hielo', 'Dry tooling', 'Mixto', 'Vía ferrata'
]);

/**
 * Checks if an activity type corresponds to climbing or vertical disciplines (like ice, aid, mixed, boulders).
 * Used to omit distance (km) display which is not relevant for vertical sports.
 */
export function isClimbingOrVerticalType(rawType: any, customTypes?: { id: string, name: string }[]): boolean {
  if (!rawType) return false;
  const normalized = normalizeActivityType(rawType, customTypes);
  if (CLIMBING_OR_VERTICAL_TYPES.has(normalized)) return true;

  const clean = String(rawType)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, '');

  return [
    'clasica', 'deportiva', 'multilargo', 'bloque', 'boulder', 'psicobloc',
    'artificial', 'hielo', 'drytooling', 'drytool', 'mixto',
    'viaferrata', 'ferrata', 'escalada', 'escaladaenhielo', 'escaladadeportiva', 'escaladaclasica'
  ].includes(clean);
}

export function resolveActivityGrade(activity: any): string | null {
  if (!activity) return null;
  const rawGrade = activity.technical?.grade || activity.grade || activity.difficulty;
  if (hasMeaningfulGrade(rawGrade)) {
    return String(rawGrade).trim();
  }
  return null;
}

export function resolveActivitySent(activity: any): string | null {
  if (!activity) return null;
  const rawSent = activity.technical?.sent || activity.sent;
  if (isValidSent(rawSent)) {
    return String(rawSent).trim();
  }
  return null;
}

export function resolveActivityType(activity: any, customTypes: any[] = []): string {
  if (!activity) return 'Other';
  const raw = activity.type || activity.activityType || activity.sport || activity.sport_type;
  if (raw && typeof raw === 'string' && raw.trim() !== '') {
    const trimmed = raw.trim();
    if (Array.isArray(customTypes) && customTypes.length > 0) {
      const custom = customTypes.find(ct => 
        ct?.name && ct.name.toLowerCase().trim() === trimmed.toLowerCase()
      );
      if (custom) return custom.name;
    }
    const normalized = normalizeActivityType(trimmed, customTypes);
    if (normalized !== 'Other') {
      return normalized;
    }
    return trimmed;
  }

  // Infer type if technical climbing details exist
  const hasGrade = Boolean(activity.technical?.grade || activity.grade || activity.difficulty);
  const pitches = activity.technical?.pitches;
  if (typeof pitches === 'number' && pitches > 1) {
    return 'Multilargo';
  }
  if (hasGrade || activity.technical?.attempts || activity.technical?.sent || activity.technical?.style) {
    return 'Deportiva';
  }

  return 'Other';
}

export function getActivityColor(type: string | undefined | null, customTypes: any[] = [], customColors: Record<string, string> = {}) {
  if (!type || typeof type !== 'string') return DEFAULT_COLORS['Other'];
  const trimmed = type.trim();
  if (customColors && customColors[trimmed]) {
    return customColors[trimmed];
  }
  const custom = customTypes.find(ct => ct?.name && ct.name.toLowerCase().trim() === trimmed.toLowerCase());
  if (custom && custom.color) return custom.color;

  if (DEFAULT_COLORS[trimmed]) {
    return DEFAULT_COLORS[trimmed];
  }

  const normalized = normalizeActivityType(trimmed, customTypes);
  if (normalized && DEFAULT_COLORS[normalized]) {
    return DEFAULT_COLORS[normalized];
  }

  return DEFAULT_COLORS['Other'];
}

export function getTranslatedType(type: string | undefined | null, t: any, customTypes: any[] = []) {
  if (!type || typeof type !== 'string' || type.trim() === '') {
    return t ? t('other', 'Otro') : 'Otro';
  }
  const trimmed = type.trim();

  // 1. Custom types match
  if (Array.isArray(customTypes) && customTypes.length > 0) {
    const custom = customTypes.find(ct => 
      ct?.name && ct.name.toLowerCase().trim() === trimmed.toLowerCase()
    );
    if (custom) return custom.name;
  }

  const keyMap: Record<string, string> = {
    'Multilargo': 'multilargo',
    'Clásica': 'clasica',
    'Deportiva': 'deportiva',
    'Alpinismo': 'alpinismo',
    'Esquí de travesía': 'travesia',
    'Esquí alpino': 'esquiPista',
    'Andar': 'andar',
    'Artificial': 'artificial',
    'Hielo': 'hielo',
    'Dry tooling': 'dryTooling',
    'Mixto': 'mixto',
    'Psicobloc': 'psicobloc',
    'Bloque': 'bloque',
    'Bicicleta': 'bicicleta',
    'Other': 'other',
    'Otro': 'other'
  };

  // 2. Direct keyMap match
  if (keyMap[trimmed]) {
    return t ? t(keyMap[trimmed], trimmed) : trimmed;
  }

  // 3. Normalized standard type match
  const normalized = normalizeActivityType(trimmed, customTypes);
  if (normalized && normalized !== 'Other' && keyMap[normalized]) {
    return t ? t(keyMap[normalized], normalized) : normalized;
  }

  // 4. Custom or user-specified name
  if (trimmed.toLowerCase() !== 'other' && trimmed.toLowerCase() !== 'otro') {
    return trimmed;
  }

  return t ? t('other', 'Otro') : 'Otro';
}

export function formatLocationString(loc: any): string {
  if (!loc) return '';
  
  const parts = [];
  
  if (loc.sector) {
    parts.push(loc.sector);
  }
  
  const middle = [];
  if (loc.area) middle.push(loc.area);
  if (loc.town) middle.push(loc.town);
  if (middle.length > 0) {
    parts.push(`(${middle.join(' / ')})`);
  }
  
  const end = [];
  if (loc.range) end.push(loc.range);
  if (loc.country) end.push(loc.country);
  if (end.length > 0) {
    parts.push(`(${end.join(' - ')})`);
  }
  
  return parts.join(' ');
}

export interface LocationInfo {
  sector?: string;
  area?: string;
  town?: string;
  range?: string;
  country?: string;
  lat?: number | null;
  lng?: number | null;
}

export function findBestHistoricalLocationMatch(
  currentLocation: LocationInfo,
  activities: any[],
  excludeActivityId?: string
): { location: LocationInfo; matchLevel: string } | null {
  if (!activities?.length) return null;

  const cur = {
    sector: normalizeSearchString(currentLocation.sector),
    area: normalizeSearchString(currentLocation.area),
    town: normalizeSearchString(currentLocation.town),
    country: normalizeSearchString(currentLocation.country)
  };

  // Skip if there is no location info to match on
  if (!cur.sector && !cur.area && !cur.town && !cur.country) return null;

  // Filter activities with valid numeric coordinates
  const validActs = activities.filter(a => {
    if (excludeActivityId && a.id === excludeActivityId) return false;
    const l = a.location;
    return l && typeof l.lat === 'number' && !isNaN(l.lat) && typeof l.lng === 'number' && !isNaN(l.lng);
  });

  if (!validActs.length) return null;

  // Ordered match criteria (from most specific to broadest fallback).
  // When cur.sector is specified, do NOT fall back to an area/town match from a *different* sector.
  const noConflictingSector = (l: any) => !cur.sector || !l.sector || l.sector === cur.sector;

  const matchCriteria = [
    { level: 'sector_area_town_country', check: (l: any) => cur.sector && cur.area && cur.town && cur.country && l.sector === cur.sector && l.area === cur.area && l.town === cur.town && l.country === cur.country },
    { level: 'sector_area_town', check: (l: any) => cur.sector && cur.area && cur.town && l.sector === cur.sector && l.area === cur.area && l.town === cur.town },
    { level: 'sector_area', check: (l: any) => cur.sector && cur.area && l.sector === cur.sector && l.area === cur.area },
    { level: 'sector', check: (l: any) => cur.sector && cur.sector.length >= 2 && l.sector === cur.sector },
    { level: 'area_town_country', check: (l: any) => cur.area && cur.town && cur.country && l.area === cur.area && l.town === cur.town && l.country === cur.country && noConflictingSector(l) },
    { level: 'area_town', check: (l: any) => cur.area && cur.town && l.area === cur.area && l.town === cur.town && noConflictingSector(l) },
    { level: 'area_country', check: (l: any) => cur.area && cur.country && l.area === cur.area && l.country === cur.country && noConflictingSector(l) },
    { level: 'area', check: (l: any) => cur.area && cur.area.length >= 2 && l.area === cur.area && noConflictingSector(l) },
    { level: 'town_country', check: (l: any) => cur.town && cur.country && cur.town.length >= 3 && l.town === cur.town && l.country === cur.country && noConflictingSector(l) }
  ];

  // Pre-normalize valid activities locations once
  const preparedActs = validActs.map(a => ({
    original: a.location,
    norm: {
      sector: normalizeSearchString(a.location.sector),
      area: normalizeSearchString(a.location.area),
      town: normalizeSearchString(a.location.town),
      country: normalizeSearchString(a.location.country)
    }
  }));

  for (const criterion of matchCriteria) {
    const found = preparedActs.find(item => criterion.check(item.norm));
    if (found) {
      return { location: found.original, matchLevel: criterion.level };
    }
  }

  return null;
}

/**
 * Recursively removes all `undefined` values from an object or array.
 * Firestore throws a runtime error (e.g. WriteBatch.set called with invalid data. Unsupported field value: undefined)
 * whenever any field or nested field has a value of `undefined`.
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) {
    return data;
  }

  if (typeof data === 'number') {
    return (Number.isFinite(data) ? data : 0) as unknown as T;
  }

  if (Array.isArray(data)) {
    return data.map(item => sanitizeForFirestore(item)) as unknown as T;
  }

  if (typeof data === 'object') {
    // Preserve special non-plain objects like Date, Blob, etc.
    if (data instanceof Date || (typeof (data as any).toDate === 'function')) {
      return data;
    }

    const clean: Record<string, any> = {};
    for (const [key, value] of Object.entries(data as Record<string, any>)) {
      if (value !== undefined) {
        clean[key] = sanitizeForFirestore(value);
      }
    }
    return clean as T;
  }

  return data;
}

/**
 * Determines whether two activities correspond to the same climbing route or project.
 * Matches when route names are equivalent and sectors / areas (crags) do not conflict.
 */
export function isSameClimbingRoute(
  a: { name?: string; type?: string; location?: any; technical?: any } | null | undefined,
  b: { name?: string; type?: string; location?: any; technical?: any } | null | undefined
): boolean {
  if (!a || !b) return false;
  const nameA = normalizeSearchString(a.name);
  const nameB = normalizeSearchString(b.name);
  if (!nameA || !nameB || nameA !== nameB) return false;

  // Sectors comparison: if both present, they must match
  const secA = normalizeSearchString(a.location?.sector);
  const secB = normalizeSearchString(b.location?.sector);
  if (secA && secB && secA !== secB) return false;

  // Area / Town (Escuela / Crag) comparison: if both present, they must match
  const areaA = normalizeSearchString(a.location?.area || a.location?.town);
  const areaB = normalizeSearchString(b.location?.area || b.location?.town);
  if (areaA && areaB && areaA !== areaB) return false;

  // Prevent matching climbing routes with non-vertical sports (e.g. running or cycling with same name)
  const isAClimbing = !NON_CLIMBING_TYPES_SET.has(normalizeActivityType(a.type || ''));
  const isBClimbing = !NON_CLIMBING_TYPES_SET.has(normalizeActivityType(b.type || ''));
  if (isAClimbing !== isBClimbing) return false;

  return true;
}


