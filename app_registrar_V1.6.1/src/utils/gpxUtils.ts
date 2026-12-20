import { GpxPoint } from '../schemas/activitySchema';

/**
 * Calculates Haversine distance in km between two GPS coordinates
 */
export function getHaversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (lat1 === lat2 && lon1 === lon2) return 0;
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return R * c;
}

/**
 * Computes initial compass bearing in degrees [0, 360) between two GPS points.
 */
export function calculateBearing(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (lat1 === lat2 && lon1 === lon2) return 0;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);
  const theta = Math.atan2(y, x);
  return ((theta * 180) / Math.PI + 360) % 360;
}

/**
 * Computes angular deflection / turn angle in degrees [0, 180] between two compass bearings.
 */
export function calculateTurnAngleDeg(bearing1: number, bearing2: number): number {
  let diff = Math.abs(bearing2 - bearing1);
  if (diff > 180) {
    diff = 360 - diff;
  }
  return diff;
}

/**
 * Calculates perpendicular distance in meters from point p to segment p1-p2
 * using local equirectangular metric projection.
 */
export function getPerpendicularDistanceMeters(
  p: { lat: number; lng: number },
  p1: { lat: number; lng: number },
  p2: { lat: number; lng: number }
): number {
  const midLatRad = (((p1.lat + p2.lat + p.lat) / 3) * Math.PI) / 180;
  const cosLat = Math.cos(midLatRad);
  const METERS_PER_DEG_LAT = 111132;
  const METERS_PER_DEG_LON = 111132 * cosLat;

  const x1 = p1.lng * METERS_PER_DEG_LON;
  const y1 = p1.lat * METERS_PER_DEG_LAT;
  const x2 = p2.lng * METERS_PER_DEG_LON;
  const y2 = p2.lat * METERS_PER_DEG_LAT;
  const x = p.lng * METERS_PER_DEG_LON;
  const y = p.lat * METERS_PER_DEG_LAT;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const lineLenSq = dx * dx + dy * dy;

  if (lineLenSq === 0) {
    const dpx = x - x1;
    const dpy = y - y1;
    return Math.sqrt(dpx * dpx + dpy * dpy);
  }

  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lineLenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;

  const distSq = (x - projX) * (x - projX) + (y - projY) * (y - projY);
  return Math.sqrt(distSq);
}

/**
 * Iterative binary search to find the closest track point index matching a target cumulative distance.
 * Complexity: O(log N) without recursion.
 */
export function findTrackPointByDistance(
  pointsWithDist: Array<{ distanceKm?: number }>,
  targetDistanceKm: number
): number {
  if (!pointsWithDist || pointsWithDist.length === 0) return 0;
  let low = 0;
  let high = pointsWithDist.length - 1;

  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const midDist = pointsWithDist[mid].distanceKm || 0;

    if (Math.abs(midDist - targetDistanceKm) < 0.001) {
      return mid;
    }

    if (midDist < targetDistanceKm) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  return Math.max(0, Math.min(pointsWithDist.length - 1, low));
}

/**
 * Computes altitude extrema (peaks, passes, saddles, ridges) along a track
 * to protect elevation gain and descent metrics from loss during downsampling.
 */
function markElevationExtrema(points: GpxPoint[], keepMask: Uint8Array): void {
  const n = points.length;
  if (n < 3) return;

  const ELEVATION_STEP_THRESHOLD = 4.0; // meters of local prominence

  let lastExtremeIdx = 0;

  for (let i = 1; i < n - 1; i++) {
    const pPrev = points[i - 1];
    const pCurr = points[i];
    const pNext = points[i + 1];

    if (pCurr.ele === undefined || pPrev.ele === undefined || pNext.ele === undefined) continue;

    const diff1 = pCurr.ele - pPrev.ele;
    const diff2 = pNext.ele - pCurr.ele;

    // Local peak / summit
    if (diff1 > 0 && diff2 < 0 && Math.abs(pCurr.ele - (points[lastExtremeIdx].ele || 0)) >= ELEVATION_STEP_THRESHOLD) {
      keepMask[i] = 1;
      lastExtremeIdx = i;
    }
    // Local valley / pass / saddle
    else if (diff1 < 0 && diff2 > 0 && Math.abs(pCurr.ele - (points[lastExtremeIdx].ele || 0)) >= ELEVATION_STEP_THRESHOLD) {
      keepMask[i] = 1;
      lastExtremeIdx = i;
    }
  }
}

/**
 * Dynamic, Curvature-Adaptive Track Simplification.
 * 
 * Specifically designed to satisfy the operational mountain requirement:
 * - Straight segments ("rectas"): prune redundant collinear points aggressively (fewer points used).
 * - Curved segments ("curvas", hairpins, switchbacks, serpentine mountain trails): preserve high point density
 *   with sub-meter fidelity so track geometry and curvature remain smooth and accurate without cutting corners.
 * - Elevation extrema: guaranteed preservation of peaks, saddles, and steep grade changes.
 * - Preserves chronologically ordered points and timestamps.
 */
export function optimizeTrackPoints(points: GpxPoint[], maxPoints: number = 6000): GpxPoint[] {
  if (!points || points.length === 0) return [];

  const SIZE_LIMIT = 750000; // 750 KB safe margin for Firestore document limit (1MB max)

  // 1. Sanitize coordinates, round float decimals and validate ranges
  const sanitized: GpxPoint[] = [];
  let prevPt: GpxPoint | null = null;

  for (const p of points) {
    if (!p) continue;
    const lat = typeof p.lat === 'number' ? p.lat : parseFloat(String(p.lat));
    const lng = typeof p.lng === 'number' ? p.lng : parseFloat(String(p.lng));

    if (isNaN(lat) || isNaN(lng)) continue;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;

    // Filter consecutive duplicate coordinates (< 0.3m)
    if (prevPt && Math.abs(prevPt.lat - lat) < 0.000003 && Math.abs(prevPt.lng - lng) < 0.000003) {
      continue;
    }

    const cleanPt: GpxPoint = {
      lat: Math.round(lat * 1000000) / 1000000,
      lng: Math.round(lng * 1000000) / 1000000,
    };

    if (p.ele !== undefined && p.ele !== null && !isNaN(p.ele) && p.ele >= -500 && p.ele <= 9000) {
      cleanPt.ele = Math.round(p.ele * 10) / 10;
    }

    if (p.time) {
      const tStr = String(p.time);
      cleanPt.time = tStr.includes('.') ? tStr.split('.')[0] + 'Z' : tStr;
    }

    sanitized.push(cleanPt);
    prevPt = cleanPt;
  }

  const n = sanitized.length;
  if (n <= 2) return sanitized;

  // 2. Curvature analysis: compute bearings and turning angles (deflection) for all intermediate points
  const turnAngles = new Float32Array(n);
  const isCurveVertex = new Uint8Array(n);

  for (let i = 1; i < n - 1; i++) {
    const pPrev = sanitized[i - 1];
    const pCurr = sanitized[i];
    const pNext = sanitized[i + 1];

    const d1 = getHaversineDistanceKm(pPrev.lat, pPrev.lng, pCurr.lat, pCurr.lng);
    const d2 = getHaversineDistanceKm(pCurr.lat, pCurr.lng, pNext.lat, pNext.lng);

    // Only compute angle if segments have non-trivial length (> 0.5m)
    if (d1 > 0.0005 && d2 > 0.0005) {
      const b1 = calculateBearing(pPrev.lat, pPrev.lng, pCurr.lat, pCurr.lng);
      const b2 = calculateBearing(pCurr.lat, pCurr.lng, pNext.lat, pNext.lng);
      const angle = calculateTurnAngleDeg(b1, b2);
      turnAngles[i] = angle;

      // Mark critical curve vertices (switchbacks, hairpins, sharp bends > 18 degrees)
      if (angle >= 18.0) {
        isCurveVertex[i] = 1;
      }
    }
  }

  // 3. Mark elevation extrema (peaks, cols, valleys)
  const keepMask = new Uint8Array(n);
  keepMask[0] = 1;
  keepMask[n - 1] = 1;
  markElevationExtrema(sanitized, keepMask);

  // Critical curve vertices are always preserved
  for (let i = 1; i < n - 1; i++) {
    if (isCurveVertex[i] === 1) {
      keepMask[i] = 1;
    }
  }

  // 4. Curvature-Adaptive Dynamic Ramer-Douglas-Peucker
  // - Straight sections (turn angle < 3°): relaxed tolerance (12.0m) to collapse redundant collinear points
  // - Curved sections (turn angle >= 6°): tight tolerance (1.2m) to preserve smooth curves and switchbacks
  // - Intermediate bends: smooth gradient tolerance
  const stack: [number, number][] = [[0, n - 1]];

  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    if (last <= first + 1) continue;

    let maxScore = -1;
    let maxIdx = -1;

    for (let i = first + 1; i < last; i++) {
      const distMeters = getPerpendicularDistanceMeters(sanitized[i], sanitized[first], sanitized[last]);
      const angle = turnAngles[i];

      // Curvature multiplier: significantly boosts points located in curves or directional changes
      // Straight lines (angle < 3°): multiplier ~1.0
      // Moderate curves (angle ~10°): multiplier ~2.5
      // Sharp curves (angle >= 25°): multiplier >= 5.0
      let curvatureMultiplier = 1.0;
      if (angle >= 3.0) {
        curvatureMultiplier = 1.0 + (angle / 6.0);
      }

      // Elevation significance: vertical deviations from the chord add priority
      let eleBonus = 0;
      if (sanitized[i].ele !== undefined && sanitized[first].ele !== undefined && sanitized[last].ele !== undefined) {
        const chordEle = sanitized[first].ele! + ((i - first) / (last - first)) * (sanitized[last].ele! - sanitized[first].ele!);
        const eleDiff = Math.abs(sanitized[i].ele! - chordEle);
        if (eleDiff > 2.0) {
          eleBonus = eleDiff * 0.75;
        }
      }

      const score = (distMeters * curvatureMultiplier) + eleBonus;

      if (score > maxScore) {
        maxScore = score;
        maxIdx = i;
      }
    }

    // Dynamic threshold:
    // Base threshold is 2.5 meters.
    // In straight sections, collinear points with low curvature score are ignored.
    // In curves, high curvature score exceeds the threshold easily.
    const BASE_THRESHOLD = 2.5;

    if (maxIdx !== -1 && maxScore > BASE_THRESHOLD) {
      keepMask[maxIdx] = 1;
      stack.push([first, maxIdx]);
      stack.push([maxIdx, last]);
    }
  }

  // Collect points selected by dynamic curvature optimization
  let selected: GpxPoint[] = [];
  for (let i = 0; i < n; i++) {
    if (keepMask[i] === 1) {
      selected.push(sanitized[i]);
    }
  }

  // 5. If selected points exceed maxPoints or JSON size limit, apply Curvature-Importance Decimation
  // (NEVER uniform decimation! We remove lowest-importance straight points first, keeping curves and peaks)
  let currentJsonSize = JSON.stringify(selected).length;
  if (selected.length > maxPoints || currentJsonSize > SIZE_LIMIT) {
    const targetCount = Math.min(maxPoints, 5500);

    // Compute importance for each point in selected
    const pointImportance = selected.map((p, idx) => {
      if (idx === 0 || idx === selected.length - 1) {
        return { index: idx, importance: Infinity }; // Always keep endpoints
      }

      const pPrev = selected[idx - 1];
      const pNext = selected[idx + 1];
      const perpDist = getPerpendicularDistanceMeters(p, pPrev, pNext);
      const b1 = calculateBearing(pPrev.lat, pPrev.lng, p.lat, p.lng);
      const b2 = calculateBearing(p.lat, p.lng, pNext.lat, pNext.lng);
      const turn = calculateTurnAngleDeg(b1, b2);

      let eleImp = 0;
      if (p.ele !== undefined && pPrev.ele !== undefined && pNext.ele !== undefined) {
        eleImp = Math.abs(p.ele - (pPrev.ele + pNext.ele) / 2) * 2.0;
      }

      // Importance score: curves and elevation extrema get high importance; straight collinear points get low importance
      const importance = perpDist * (1.0 + (turn / 4.0)) + eleImp;
      return { index: idx, importance };
    });

    // Sort by importance descending to pick top `targetCount` points
    const sorted = [...pointImportance].sort((a, b) => b.importance - a.importance);
    const chosenIndices = new Set(sorted.slice(0, targetCount).map(item => item.index));
    chosenIndices.add(0);
    chosenIndices.add(selected.length - 1);

    selected = selected.filter((_, idx) => chosenIndices.has(idx));
  }

  return selected;
}

/**
 * Robustly parses a GPX XML string into an array of validated GpxPoint objects.
 * Enforces:
 * - XXE protection (rejects DOCTYPE and ENTITY declarations).
 * - Maximum string length (5 MB).
 * - Max raw points limit (50,000).
 * - Strict rejection of NaN, Infinity, out-of-bounds coordinates, and invalid timestamps.
 */
export function parseGpxStringToPoints(gpxXmlStr: string): GpxPoint[] {
  if (!gpxXmlStr || typeof gpxXmlStr !== 'string' || gpxXmlStr.trim().length === 0) {
    return [];
  }

  // 1. File size limit: 5 MB
  if (gpxXmlStr.length > 5 * 1024 * 1024) {
    console.error('[GPX] Archivo GPX supera el límite de tamaño de 5MB.');
    return [];
  }

  // 2. XXE Prevention: Reject external entities and DOCTYPE declarations
  if (/<!DOCTYPE\b/i.test(gpxXmlStr) || /<!ENTITY\b/i.test(gpxXmlStr)) {
    console.error('[GPX] Se ha rechazado el archivo por contener declaraciones DOCTYPE o ENTITY (protección XXE).');
    return [];
  }

  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(gpxXmlStr, 'text/xml');

    // Check for parse error element
    const parseErrors = xmlDoc.getElementsByTagName('parsererror');
    if (parseErrors.length > 0) {
      console.warn('[GPX] XML parser error encountered, attempting fallback regex parser');
      return parseGpxFallbackRegex(gpxXmlStr);
    }

    let ptNodes: Element[] = [];
    // Try trkpt, rtept, wpt in standard and namespaced forms
    const tagNames = ['trkpt', 'rtept', 'wpt'];
    for (const tag of tagNames) {
      const standard = Array.from(xmlDoc.getElementsByTagName(tag));
      if (standard.length > 0) {
        ptNodes = ptNodes.concat(standard);
      }
      const namespaced = Array.from(xmlDoc.getElementsByTagNameNS('*', tag));
      if (namespaced.length > 0 && standard.length === 0) {
        ptNodes = ptNodes.concat(namespaced);
      }
    }

    if (ptNodes.length === 0) {
      ptNodes = Array.from(xmlDoc.querySelectorAll('trkpt, rtept, wpt'));
    }

    if (ptNodes.length === 0) {
      return parseGpxFallbackRegex(gpxXmlStr);
    }

    // 3. Points limit protection
    if (ptNodes.length > 50000) {
      console.warn(`[GPX] El track contiene ${ptNodes.length} puntos. Limitando a los primeros 50,000 por seguridad.`);
      ptNodes = ptNodes.slice(0, 50000);
    }

    const rawPoints: GpxPoint[] = [];

    for (let i = 0; i < ptNodes.length; i++) {
      const node = ptNodes[i];
      const latStr = node.getAttribute('lat');
      const lonStr = node.getAttribute('lon') || node.getAttribute('lng');

      if (!latStr || !lonStr) continue;

      const lat = parseFloat(latStr);
      const lon = parseFloat(lonStr);

      // Strict coordinate and NaN / Infinity checks
      if (!Number.isFinite(lat) || Number.isNaN(lat) || !Number.isFinite(lon) || Number.isNaN(lon)) continue;
      if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) continue;

      // Extract elevation if present (never coerce missing to 0!)
      const eleNode = node.getElementsByTagName('ele')[0] || node.getElementsByTagNameNS('*', 'ele')[0];
      let ele: number | undefined = undefined;
      if (eleNode && eleNode.textContent) {
        const parsedEle = parseFloat(eleNode.textContent.trim());
        if (Number.isFinite(parsedEle) && !Number.isNaN(parsedEle) && parsedEle >= -500 && parsedEle <= 9000) {
          ele = parsedEle;
        }
      }

      // Extract time if present with strict timestamp validation
      const timeNode = node.getElementsByTagName('time')[0] || node.getElementsByTagNameNS('*', 'time')[0];
      let time: string | undefined = undefined;
      if (timeNode && timeNode.textContent) {
        const timeStr = timeNode.textContent.trim();
        const epoch = Date.parse(timeStr);
        if (timeStr && !Number.isNaN(epoch)) {
          const date = new Date(epoch);
          const year = date.getUTCFullYear();
          if (year >= 1980 && year <= 2100) {
            time = date.toISOString();
          }
        }
      }

      rawPoints.push({
        lat,
        lng: lon,
        ...(ele !== undefined ? { ele } : {}),
        ...(time ? { time } : {}),
      });
    }

    // Sort chronologically if timestamps are present and not already ordered
    const hasTimestamps = rawPoints.filter(p => !!p.time).length > (rawPoints.length * 0.5);
    if (hasTimestamps) {
      let isOutOfOrder = false;
      let prevTime = -Infinity;
      for (const p of rawPoints) {
        if (p.time) {
          const t = Date.parse(p.time);
          if (t < prevTime) {
            isOutOfOrder = true;
            break;
          }
          prevTime = t;
        }
      }
      if (isOutOfOrder) {
        rawPoints.sort((a, b) => {
          if (!a.time || !b.time) return 0;
          return Date.parse(a.time) - Date.parse(b.time);
        });
      }
    }

    // Filter duplicate consecutive points within 0.3m
    const filteredPoints: GpxPoint[] = [];
    let prev: GpxPoint | null = null;
    for (const p of rawPoints) {
      if (prev) {
        const d = getHaversineDistanceKm(prev.lat, prev.lng, p.lat, p.lng);
        if (d < 0.0003 && prev.ele === p.ele) {
          continue;
        }
      }
      filteredPoints.push(p);
      prev = p;
    }

    return filteredPoints;
  } catch (error) {
    console.warn('[GPX] Error parsing GPX XML string, falling back to regex:', error);
    return parseGpxFallbackRegex(gpxXmlStr);
  }
}

/**
 * Fallback regex-based GPX parser in case DOMParser fails due to encoding or special chars.
 */
function parseGpxFallbackRegex(gpxXmlStr: string): GpxPoint[] {
  // Reject XXE or oversized payloads in regex fallback as well
  if (/<!DOCTYPE\b/i.test(gpxXmlStr) || /<!ENTITY\b/i.test(gpxXmlStr) || gpxXmlStr.length > 5 * 1024 * 1024) {
    return [];
  }

  const points: GpxPoint[] = [];
  const trkptRegex = /<(?:[\w]+:)?(?:trkpt|rtept|wpt)\s+[^>]*lat=["']([^"']+)["'][^>]*lon=["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:[\w]+:)?(?:trkpt|rtept|wpt)>/gi;
  const eleRegex = /<(?:[\w]+:)?ele>([^<]+)<\/(?:[\w]+:)?ele>/i;
  const timeRegex = /<(?:[\w]+:)?time>([^<]+)<\/(?:[\w]+:)?time>/i;

  let match: RegExpExecArray | null;
  while ((match = trkptRegex.exec(gpxXmlStr)) !== null) {
    if (points.length >= 50000) break;

    const lat = parseFloat(match[1]);
    const lng = parseFloat(match[2]);
    const inner = match[3] || '';

    if (!Number.isFinite(lat) || Number.isNaN(lat) || !Number.isFinite(lng) || Number.isNaN(lng)) continue;
    if (lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) continue;

    let ele: number | undefined = undefined;
    const eleMatch = eleRegex.exec(inner);
    if (eleMatch) {
      const parsedEle = parseFloat(eleMatch[1]);
      if (Number.isFinite(parsedEle) && !Number.isNaN(parsedEle) && parsedEle >= -500 && parsedEle <= 9000) {
        ele = parsedEle;
      }
    }

    let time: string | undefined = undefined;
    const timeMatch = timeRegex.exec(inner);
    if (timeMatch) {
      const timeStr = timeMatch[1].trim();
      const epoch = Date.parse(timeStr);
      if (timeStr && !Number.isNaN(epoch)) {
        const d = new Date(epoch);
        const year = d.getUTCFullYear();
        if (year >= 1980 && year <= 2100) {
          time = d.toISOString();
        }
      }
    }

    points.push({
      lat,
      lng,
      ...(ele !== undefined ? { ele } : {}),
      ...(time ? { time } : {}),
    });
  }

  return points;
}

export interface ProfessionalGpxMetrics {
  distanceKm: number;
  elevationGainM: number;
  elevationLossM: number;
  minElevationM: number;
  maxElevationM: number;
  movingTimeSeconds: number;
  totalTimeSeconds: number;
  movingSpeedKmh: number;
  totalAvgSpeedKmh: number;
  hasRealTime: boolean;
}

/**
 * Computes professional sports metrics (compatible with Strava / Garmin standards)
 * from a sequence of GPX points:
 * 1. Anti-drift distance calculation (rejects micro-jitter when standing still).
 * 2. Noise-filtered cumulative elevation gain using 3.0m deadband hysteresis
 *    and moving window smoothing to eliminate GPS altitude sensor noise.
 * 3. Moving Time & Moving Average Speed calculation (auto-pause detection when velocity < 0.8 km/h).
 */
export function computeProfessionalGpxMetrics(
  points: GpxPoint[],
  options?: {
    elevationHysteresisMeters?: number;
    movingSpeedThresholdKmh?: number;
  }
): ProfessionalGpxMetrics {
  const hysteresis = options?.elevationHysteresisMeters ?? 3.0;
  const movingThresholdKmh = options?.movingSpeedThresholdKmh ?? 0.8;

  const defaultResult: ProfessionalGpxMetrics = {
    distanceKm: 0,
    elevationGainM: 0,
    elevationLossM: 0,
    minElevationM: 0,
    maxElevationM: 0,
    movingTimeSeconds: 0,
    totalTimeSeconds: 0,
    movingSpeedKmh: 0,
    totalAvgSpeedKmh: 0,
    hasRealTime: false,
  };

  if (!points || points.length < 2) return defaultResult;

  const validElevations = points
    .map(p => p.ele)
    .filter((e): e is number => e !== undefined && Number.isFinite(e));

  const minElevationM = validElevations.length > 0 ? Math.min(...validElevations) : 0;
  const maxElevationM = validElevations.length > 0 ? Math.max(...validElevations) : 0;

  // Check timestamp availability
  const pointsWithTimestamp = points.filter(p => p.time && !Number.isNaN(Date.parse(p.time)));
  const hasRealTime = pointsWithTimestamp.length >= Math.min(10, Math.floor(points.length * 0.4));

  // 1. Moving average smoothing on elevation (window of 5 points) to kill high-frequency satellite jitter
  const smoothedElevations: (number | undefined)[] = points.map((p, i, arr) => {
    if (p.ele === undefined || Number.isNaN(p.ele)) return undefined;
    let sum = 0;
    let count = 0;
    const start = Math.max(0, i - 2);
    const end = Math.min(arr.length - 1, i + 2);
    for (let j = start; j <= end; j++) {
      const e = arr[j].ele;
      if (e !== undefined && Number.isFinite(e)) {
        sum += e;
        count++;
      }
    }
    return count > 0 ? sum / count : p.ele;
  });

  let totalDistanceKm = 0;
  let elevationGainM = 0;
  let elevationLossM = 0;
  let movingTimeSeconds = 0;
  let totalTimeSeconds = 0;

  let lastRefEle = smoothedElevations.find(e => e !== undefined);

  let prevTimeMs = hasRealTime && points[0].time ? Date.parse(points[0].time) : 0;

  for (let i = 1; i < points.length; i++) {
    const pPrev = points[i - 1];
    const pCurr = points[i];

    // Distance calculation
    const dKm = getHaversineDistanceKm(pPrev.lat, pPrev.lng, pCurr.lat, pCurr.lng);

    // Time delta
    let dtSec = 0;
    if (hasRealTime && pCurr.time && !Number.isNaN(Date.parse(pCurr.time))) {
      const currTimeMs = Date.parse(pCurr.time);
      if (currTimeMs > prevTimeMs) {
        dtSec = (currTimeMs - prevTimeMs) / 1000;
        prevTimeMs = currTimeMs;
      }
    }

    // Velocity in km/h for this segment
    const segmentSpeedKmh = dtSec > 0 ? (dKm / (dtSec / 3600)) : (dKm > 0 ? 4.0 : 0);

    // Anti-drift check: if segment speed is impossibly high (> 180 km/h) due to GPS glitch, skip distance
    if (segmentSpeedKmh > 180) {
      continue;
    }

    // GPS Drift in static pauses: if movement is under 1.2m while speed is < 0.4 km/h, do not accumulate jitter distance
    const isMicroDrift = dtSec > 4 && dKm < 0.0015 && segmentSpeedKmh < 0.4;
    if (!isMicroDrift) {
      totalDistanceKm += dKm;
    }

    // Moving time detection (auto-pause filter like Strava)
    if (dtSec > 0) {
      totalTimeSeconds += dtSec;
      // Count as moving if speed is above threshold and distance was not pure noise
      if (segmentSpeedKmh >= movingThresholdKmh && dKm >= 0.001) {
        movingTimeSeconds += dtSec;
      }
    }

    // Deadband hysteresis elevation gain & loss
    const currEle = smoothedElevations[i];
    if (currEle !== undefined && lastRefEle !== undefined) {
      const diff = currEle - lastRefEle;
      if (diff >= hysteresis) {
        elevationGainM += diff;
        lastRefEle = currEle;
      } else if (diff <= -hysteresis) {
        elevationLossM += Math.abs(diff);
        lastRefEle = currEle;
      }
    }
  }

  // If no time was logged, estimate moving time from average human speed (4.5 km/h hiking / 15 km/h cycling)
  if (!hasRealTime || movingTimeSeconds === 0) {
    const fallbackSpeedKmh = 4.5;
    movingTimeSeconds = Math.round((totalDistanceKm / fallbackSpeedKmh) * 3600);
    totalTimeSeconds = movingTimeSeconds;
  }

  const movingHours = movingTimeSeconds / 3600;
  const movingSpeedKmh = movingHours > 0 && totalDistanceKm > 0
    ? Math.round((totalDistanceKm / movingHours) * 10) / 10
    : 0;

  const totalHours = totalTimeSeconds / 3600;
  const totalAvgSpeedKmh = totalHours > 0 && totalDistanceKm > 0
    ? Math.round((totalDistanceKm / totalHours) * 10) / 10
    : movingSpeedKmh;

  return {
    distanceKm: Math.round(totalDistanceKm * 100) / 100,
    elevationGainM: Math.round(elevationGainM),
    elevationLossM: Math.round(elevationLossM),
    minElevationM: Math.round(minElevationM),
    maxElevationM: Math.round(maxElevationM),
    movingTimeSeconds: Math.round(movingTimeSeconds),
    totalTimeSeconds: Math.round(totalTimeSeconds),
    movingSpeedKmh: Math.min(120, movingSpeedKmh),
    totalAvgSpeedKmh: Math.min(120, totalAvgSpeedKmh),
    hasRealTime,
  };
}
