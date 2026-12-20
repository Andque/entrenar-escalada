import { GpxPoint } from '../schemas/activitySchema';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * Maps Intervals.icu activity types to Alpine Tracker application types.
 */
export function mapIntervalsToAppType(intervalsType: string = ''): string {
  const raw = String(intervalsType || '').toLowerCase().trim();

  if (raw.includes('trail') || raw.includes('trailrun')) return 'Andar';
  if (raw.includes('run') || raw.includes('carrera') || raw.includes('jog')) return 'Andar';
  if (raw.includes('hike') || raw.includes('walk') || raw.includes('senderismo') || raw.includes('caminata')) return 'Andar';
  if (raw.includes('bike') || raw.includes('ride') || raw.includes('cycl') || raw.includes('gravel') || raw.includes('mountainbike') || raw.includes('mtb')) return 'Bicicleta';
  if (raw.includes('ski') || raw.includes('backcountry') || raw.includes('snowboard') || raw.includes('snow') || raw.includes('esqui')) return 'Esquí de travesía';
  if (raw.includes('boulder') || raw.includes('bloque')) return 'Bloque';
  if (raw.includes('rockclimb') || raw.includes('climb') || raw.includes('escalad')) return 'Deportiva';
  if (raw.includes('ferrata') || raw.includes('via ferrata')) return 'Vía ferrata';
  if (raw.includes('alpin') || raw.includes('mountaineer')) return 'Alpinismo';

  return 'Other';
}

/**
 * Converts Intervals.icu streams format (lat, lon, altitude, time, heartrate)
 * into a standard Alpine Tracker GpxPoint array: { lat, lng, ele?, time?, hr? }
 */
export function convertIntervalsStreamsToGpxPoints(
  streamsData: any,
  startDateStr?: string
): GpxPoint[] {
  if (!streamsData) return [];

  let latArr: number[] = [];
  let lonArr: number[] = [];
  let altArr: number[] = [];
  let timeArr: number[] = [];
  let hrArr: number[] = [];

  // Format 1: Array of stream objects, e.g. [{ type: 'latlng', data: [[lat, lon], ...] }, { type: 'altitude', data: [...] }]
  if (Array.isArray(streamsData)) {
    for (const item of streamsData) {
      if (!item || !item.type) continue;
      const type = String(item.type).toLowerCase();
      const data = item.data || item.values || [];

      if (type === 'latlng') {
        if (Array.isArray(item.data2) && Array.isArray(data)) {
          // Standard Intervals.icu API format: data is latitudes, data2 is longitudes
          latArr = data.map(Number);
          lonArr = item.data2.map(Number);
        } else if (Array.isArray(data) && data.length > 0) {
          if (Array.isArray(data[0])) {
            latArr = data.map((pt: any) => Number(pt[0]));
            lonArr = data.map((pt: any) => Number(pt[1]));
          } else if (typeof data[0] === 'object' && data[0] !== null) {
            latArr = data.map((pt: any) => Number(pt.lat || 0));
            lonArr = data.map((pt: any) => Number(pt.lon || pt.lng || 0));
          } else if (Array.isArray(item.lon) || Array.isArray(item.lng)) {
            latArr = data.map(Number);
            lonArr = (item.lon || item.lng).map(Number);
          }
        }
      } else if (type === 'lat' && Array.isArray(data)) {
        latArr = data.map(Number);
      } else if ((type === 'lon' || type === 'lng') && Array.isArray(data)) {
        lonArr = data.map(Number);
      } else if ((type === 'altitude' || type === 'ele') && Array.isArray(data)) {
        altArr = data.map(Number);
      } else if (type === 'time' && Array.isArray(data)) {
        timeArr = data.map(Number);
      } else if ((type === 'heartrate' || type === 'hr') && Array.isArray(data)) {
        hrArr = data.map(Number);
      }
    }
  } else if (typeof streamsData === 'object') {
    // Format 2: Object dictionary with keys: { latlng: { data: [...], data2: [...] }, lat: [...], lon: [...] }
    const extractArray = (key: string): any[] => {
      const val = streamsData[key];
      if (Array.isArray(val)) return val;
      if (val && Array.isArray(val.data)) return val.data;
      if (val && Array.isArray(val.values)) return val.values;
      return [];
    };

    if (streamsData.latlng) {
      const ll = streamsData.latlng;
      if (Array.isArray(ll.data) && Array.isArray(ll.data2)) {
        latArr = ll.data.map(Number);
        lonArr = ll.data2.map(Number);
      } else if (Array.isArray(ll)) {
        if (Array.isArray(ll[0])) {
          latArr = ll.map((pt: any) => Number(pt[0]));
          lonArr = ll.map((pt: any) => Number(pt[1]));
        }
      }
    }

    if (latArr.length === 0) {
      latArr = extractArray('lat').map(Number);
      lonArr = (extractArray('lon').length > 0 ? extractArray('lon') : extractArray('lng')).map(Number);
    }
    altArr = (extractArray('altitude').length > 0 ? extractArray('altitude') : extractArray('ele')).map(Number);
    timeArr = extractArray('time').map(Number);
    hrArr = (extractArray('heartrate').length > 0 ? extractArray('heartrate') : extractArray('hr')).map(Number);
  }

  const pointCount = Math.min(latArr.length, lonArr.length);
  if (pointCount === 0) return [];

  const baseStartTimeMs = startDateStr ? Date.parse(startDateStr) : Date.now();
  const validBaseTime = !isNaN(baseStartTimeMs);

  const points: GpxPoint[] = [];

  for (let i = 0; i < pointCount; i++) {
    const lat = latArr[i];
    const lng = lonArr[i];

    // Filter out invalid 0,0 or NaN coordinates
    if (typeof lat !== 'number' || typeof lng !== 'number' || isNaN(lat) || isNaN(lng)) continue;
    if (lat === 0 && lng === 0) continue;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;

    const pt: GpxPoint = {
      lat: Math.round(lat * 1000000) / 1000000,
      lng: Math.round(lng * 1000000) / 1000000
    };

    if (altArr[i] !== undefined && !isNaN(altArr[i])) {
      pt.ele = Math.round(altArr[i] * 10) / 10;
    }

    if (timeArr[i] !== undefined && validBaseTime) {
      const ptTime = new Date(baseStartTimeMs + timeArr[i] * 1000).toISOString();
      pt.time = ptTime;
    }

    if (hrArr[i] !== undefined && !isNaN(hrArr[i]) && hrArr[i] > 0) {
      pt.hr = Math.round(hrArr[i]);
    }

    points.push(pt);
  }

  return points;
}

/**
 * Builds standard GPX 1.1 XML string from points
 */
export function buildGpxXmlString(
  activityName: string,
  points: GpxPoint[],
  creator = 'Alpine Tracker via Intervals.icu Bridge'
): string {
  const safeName = (activityName || 'activity').replace(/[/\\?%*:|"<>]/g, '_');
  const trkpts = points
    .filter(p => p && typeof p.lat === 'number' && typeof p.lng === 'number')
    .map(p => {
      const ele = typeof p.ele === 'number' ? `\n        <ele>${p.ele.toFixed(1)}</ele>` : '';
      const time = p.time ? `\n        <time>${p.time}</time>` : '';
      const hr = typeof p.hr === 'number'
        ? `\n        <extensions><gpxtpx:TrackPointExtension xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><gpxtpx:hr>${p.hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>`
        : '';
      return `      <trkpt lat="${p.lat}" lon="${p.lng}">${ele}${time}${hr}\n      </trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${creator}" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
  <metadata>
    <name>${safeName}</name>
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

/**
 * Trigger download of GPX file in browser or native platform
 */
export async function downloadGpxFile(
  activityName: string,
  points: GpxPoint[]
): Promise<boolean> {
  if (!points || points.length === 0) return false;

  const safeName = (activityName || 'activity')
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/\s+/g, '_');

  const gpxContent = buildGpxXmlString(activityName, points);

  if (Capacitor.isNativePlatform()) {
    try {
      const file = await Filesystem.writeFile({
        path: `${safeName}.gpx`,
        data: gpxContent,
        directory: Directory.Cache,
        recursive: true
      });
      await Share.share({
        title: `${safeName}.gpx`,
        url: file.uri,
        dialogTitle: `Compartir GPX: ${safeName}`
      });
      return true;
    } catch (e) {
      console.warn('Native share failed, falling back to blob:', e);
    }
  }

  // Web download
  try {
    const blob = new Blob([gpxContent], { type: 'application/gpx+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.gpx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  } catch (err) {
    console.error('Error downloading GPX:', err);
    return false;
  }
}
