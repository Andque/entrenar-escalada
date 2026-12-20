import { GpxPoint } from '../schemas/activitySchema';
import { getHaversineDistanceKm } from './gpxUtils';

export interface PrivacyZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

export interface RoutePrivacyConfig {
  hideStartEnd: boolean;
  privacyRadiusMeters: number; // e.g. 200, 500, 1000, 1500, 2000
  customZones?: PrivacyZone[];
}

export interface MaskedRouteResult {
  maskedPoints: GpxPoint[];
  originalCount: number;
  maskedCount: number;
  pointsRemoved: number;
  isMasked: boolean;
  maskedStartMeters?: number;
  maskedEndMeters?: number;
}

/**
 * Calculates distance in meters between two coordinates using Haversine formula
 */
export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  return getHaversineDistanceKm(lat1, lon1, lat2, lon2) * 1000;
}

/**
 * Checks if a coordinate point falls inside any custom privacy zone
 */
export function isPointInPrivacyZone(point: { lat: number; lng: number }, zones: PrivacyZone[] = []): boolean {
  if (!zones || zones.length === 0) return false;
  for (const zone of zones) {
    if (typeof zone.lat === 'number' && typeof zone.lng === 'number' && zone.radiusMeters > 0) {
      const dist = getDistanceMeters(point.lat, point.lng, zone.lat, zone.lng);
      if (dist <= zone.radiusMeters) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Trims or masks the start and end of a GPS route, plus any custom privacy zones.
 * Ensures the user's home, workplace, or private origin/destination is not revealed.
 */
export function applyRoutePrivacyMask(
  points: GpxPoint[] | null | undefined,
  config: RoutePrivacyConfig
): MaskedRouteResult {
  if (!points || !Array.isArray(points) || points.length === 0) {
    return {
      maskedPoints: [],
      originalCount: 0,
      maskedCount: 0,
      pointsRemoved: 0,
      isMasked: false,
    };
  }

  const originalCount = points.length;

  // If track is very small (1 or 2 points), we cannot mask sensibly without erasing everything
  if (originalCount <= 2) {
    return {
      maskedPoints: [...points],
      originalCount,
      maskedCount: originalCount,
      pointsRemoved: 0,
      isMasked: false,
    };
  }

  const { hideStartEnd, privacyRadiusMeters, customZones = [] } = config;
  const radius = Math.max(0, privacyRadiusMeters || 0);

  // If no privacy masking requested, return original
  if (!hideStartEnd && radius === 0 && customZones.length === 0) {
    return {
      maskedPoints: [...points],
      originalCount,
      maskedCount: originalCount,
      pointsRemoved: 0,
      isMasked: false,
    };
  }

  let startIndex = 0;
  let endIndex = points.length - 1;

  // 1. Mask start if requested
  if (hideStartEnd && radius > 0) {
    const startPoint = points[0];
    while (startIndex < endIndex) {
      const currentPoint = points[startIndex];
      const distFromStart = getDistanceMeters(startPoint.lat, startPoint.lng, currentPoint.lat, currentPoint.lng);
      if (distFromStart > radius) {
        break;
      }
      startIndex++;
    }
  }

  // 2. Mask end if requested
  if (hideStartEnd && radius > 0) {
    const endPoint = points[points.length - 1];
    while (endIndex > startIndex) {
      const currentPoint = points[endIndex];
      const distFromEnd = getDistanceMeters(endPoint.lat, endPoint.lng, currentPoint.lat, currentPoint.lng);
      if (distFromEnd > radius) {
        break;
      }
      endIndex--;
    }
  }

  // Slice trimmed portion
  let candidatePoints = points.slice(startIndex, endIndex + 1);

  // 3. Filter any points falling inside custom privacy zones
  if (customZones.length > 0) {
    candidatePoints = candidatePoints.filter(p => !isPointInPrivacyZone(p, customZones));
  }

  // If masking removed all points, preserve at least 2 central points so the track doesn't crash UI
  if (candidatePoints.length === 0 && points.length > 0) {
    const mid = Math.floor(points.length / 2);
    candidatePoints = [points[mid]];
  }

  const maskedCount = candidatePoints.length;
  const pointsRemoved = originalCount - maskedCount;

  return {
    maskedPoints: candidatePoints,
    originalCount,
    maskedCount,
    pointsRemoved,
    isMasked: pointsRemoved > 0,
    maskedStartMeters: hideStartEnd ? radius : 0,
    maskedEndMeters: hideStartEnd ? radius : 0,
  };
}

/**
 * Builds a GPX XML string from a list of GpxPoints with privacy masking applied
 */
export function buildPrivacyGpxXml(
  activityName: string,
  points: GpxPoint[],
  privacyConfig?: RoutePrivacyConfig
): string {
  const finalPoints = privacyConfig
    ? applyRoutePrivacyMask(points, privacyConfig).maskedPoints
    : points;

  const escapeXml = (str: string) =>
    str.replace(/[<>&'"]/g, (c) => {
      switch (c) {
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '&': return '&amp;';
        case '\'': return '&apos;';
        case '"': return '&quot;';
        default: return c;
      }
    });

  const safeName = escapeXml(activityName || 'Track');

  const trkpts = finalPoints
    .map((p) => {
      const ele = typeof p.ele === 'number' && !isNaN(p.ele) ? `\n        <ele>${p.ele.toFixed(1)}</ele>` : '';
      const time = p.time ? `\n        <time>${p.time}</time>` : '';
      return `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}">${ele}${time}\n      </trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Alpine Tracker - Sports Logbook" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${safeName}</name>
    <desc>Alpine Tracker Sports Logbook Activity Route (Privacy Protected)</desc>
    <time>${new Date().toISOString()}</time>
  </metadata>
  <trk>
    <name>${safeName}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
}
