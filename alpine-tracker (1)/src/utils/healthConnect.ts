import { Capacitor } from '@capacitor/core';
import { HealthConnect, HealthConnectWritePayload } from './healthConnectPlugin';

export interface HealthConnectStatus {
  isAndroid: boolean;
  isNativeAPK: boolean;
  isHealthConnectAvailable: boolean;
  statusMessage: string;
}

export interface AlpineHealthConnectActivity {
  id: string;
  name: string;
  type: string;
  date: string;
  distanceKm: number;
  elevationGainMeters: number;
  durationMinutes: number;
  avgHeartRate: number;
  steps: number;
  hasRoute: boolean;
  routeConsentRequired?: boolean;
  lat?: number;
  lng?: number;
  gpxTrack?: string;
  source: 'health_connect';
}

/**
 * Checks Health Connect availability on current platform
 */
export async function checkHealthConnectStatus(): Promise<HealthConnectStatus> {
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = Capacitor.getPlatform();
  const isAndroid = /android/i.test(userAgent) || platform === 'android';
  const isNativeAPK = Capacitor.isNativePlatform();
  
  if (isNativeAPK && isAndroid) {
    try {
      const avail = await HealthConnect.checkAvailability();
      return {
        isAndroid: true,
        isNativeAPK: true,
        isHealthConnectAvailable: avail.available,
        statusMessage: avail.available
          ? 'Health Connect está instalado y disponible.'
          : 'Health Connect no está totalmente disponible.'
      };
    } catch (e: any) {
      return {
        isAndroid: true,
        isNativeAPK: true,
        isHealthConnectAvailable: false,
        statusMessage: `Error al comprobar Health Connect nativo: ${e?.message || e}`
      };
    }
  }

  // Web fallback
  return {
    isAndroid,
    isNativeAPK,
    isHealthConnectAvailable: false,
    statusMessage: isAndroid
      ? 'Ejecutando en navegador web. Para sincronización real con Health Connect, instala y abre el APK en Android.'
      : 'Health Connect es exclusivo de Android.'
  };
}

/**
 * Opens Google Health Connect App or Settings
 */
function emitHealthConnectNotice(message: string, type: 'info' | 'warning' | 'error' = 'info') {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('alpine-app-notice', { detail: { message, type } }));
  }
}

export async function openHealthConnectApp(language: string = 'es'): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      await HealthConnect.openHealthConnectSettings();
      return;
    } catch (e) {
      console.error('Failed to open Health Connect settings via plugin:', e);
    }
  }

  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isAndroid = /android/i.test(userAgent) || Capacitor.getPlatform() === 'android';
  
  if (!isAndroid) {
    emitHealthConnectNotice(
      language === 'es'
        ? 'Google Health Connect solo está disponible en dispositivos Android (Android 9+).'
        : 'Google Health Connect is only available on Android devices (Android 9+).',
      'info'
    );
    return;
  }

  // Parse Android version
  const match = userAgent.match(/Android\s+([0-9]+)/i);
  const androidVersion = match ? parseInt(match[1], 10) : null;

  // Modern action for Android 14+ / system-integrated settings
  const modernIntentUrl = 'intent:#Intent;action=android.health.connect.action.HEALTH_CONNECT_SETTINGS;end';
  
  // Jetpack action for backward compatibility
  const jetpackIntentUrl = 'intent:#Intent;action=androidx.health.ACTION_SHOW_HEALTH_CONNECT_SETTINGS;end';
  
  // Legacy action for standalone app on Android 13-
  const legacyIntentUrl = 'intent:#Intent;package=com.google.android.apps.healthdata;action=android.intent.action.MAIN;end';
  
  const playStoreUrl = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';

  // Choose primary intent based on Android version
  let primaryIntent = modernIntentUrl;
  if (androidVersion && androidVersion < 14) {
    primaryIntent = legacyIntentUrl;
  }

  console.log('Attempting to open Health Connect via intent:', primaryIntent);

  let hasResponded = false;
  const onBlur = () => {
    hasResponded = true;
    window.removeEventListener('blur', onBlur);
  };
  window.addEventListener('blur', onBlur);

  // Try the primary intent
  try {
    window.location.href = primaryIntent;
  } catch (err) {
    console.error('Failed to open primary intent:', err);
  }

  // Fallback chain
  setTimeout(() => {
    window.removeEventListener('blur', onBlur);
    if (!hasResponded) {
      console.log('Primary intent did not redirect. Trying alternative intent...');
      
      const secondaryIntent = primaryIntent === modernIntentUrl ? jetpackIntentUrl : modernIntentUrl;
      
      let secondaryBlur = false;
      const onSecondaryBlur = () => {
        secondaryBlur = true;
        window.removeEventListener('blur', onSecondaryBlur);
      };
      window.addEventListener('blur', onSecondaryBlur);

      try {
        window.location.href = secondaryIntent;
      } catch (e) {
        console.error('Failed to open secondary intent:', e);
      }

      setTimeout(() => {
        window.removeEventListener('blur', onSecondaryBlur);
        if (!secondaryBlur) {
          console.log('Secondary intent did not redirect. Redirecting to Play Store or system info...');
          if (androidVersion && androidVersion >= 14) {
            emitHealthConnectNotice(
              language === 'es'
                ? 'En Android 14+, abre Health Connect en Ajustes > Seguridad y privacidad > Privacidad > Health Connect.'
                : 'On Android 14+, open Health Connect in Settings > Security & Privacy > Privacy > Health Connect.',
              'info'
            );
          } else {
            // For older Android, go to Play Store
            window.open(playStoreUrl, '_blank', 'noopener,noreferrer');
          }
        }
      }, 1200);
    }
  }, 1200);
}

/**
 * Requests permissions for Health Connect
 */
export async function checkHealthConnectPermissions(): Promise<{ granted: boolean; permissions: string[] }> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const res = await HealthConnect.checkPermissions();
      return res;
    } catch (e: any) {
      console.error('Error in checkHealthConnectPermissions:', e);
      return { granted: false, permissions: [] };
    }
  }
  return { granted: false, permissions: [] };
}

export async function requestHealthConnectPermissions(): Promise<{ granted: boolean; permissions: string[] }> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const res = await HealthConnect.requestPermissions();
      return res;
    } catch (e: any) {
      console.error('Error in requestHealthConnectPermissions:', e);
      throw new Error(e?.message || 'Error al solicitar permisos de Health Connect');
    }
  } else {
    throw new Error('La solicitud de permisos de Health Connect solo es compatible en el APK nativo de Android.');
  }
}

/**
 * Syncs exercise sessions from Health Connect
 */
export async function syncFromHealthConnect(limit: number = 20): Promise<AlpineHealthConnectActivity[]> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const res = await HealthConnect.readActivities({ limit });
      return res.activities.map((act) => {
        const dateStr = act.startTime ? act.startTime.split('T')[0] : new Date().toISOString().split('T')[0];
        
        return {
          id: act.id,
          name: act.title || `Actividad Health Connect ${dateStr}`,
          type: mapHealthConnectToAlpineTrackerType(act.exerciseType),
          date: dateStr,
          distanceKm: parseFloat(act.distanceKm.toFixed(2)),
          elevationGainMeters: Math.round(act.elevationGainedM),
          durationMinutes: Math.round(act.durationMinutes),
          avgHeartRate: act.avgHeartRate || 0,
          steps: act.steps || 0,
          hasRoute: act.hasRoute || false,
          routeConsentRequired: act.routeConsentRequired || false,
          lat: act.lat,
          lng: act.lng,
          gpxTrack: act.gpxTrack,
          source: 'health_connect' as const
        };
      });
    } catch (e: any) {
      console.error('Error in syncFromHealthConnect:', e);
      throw new Error(e?.message || 'Error al sincronizar con Health Connect');
    }
  } else {
    throw new Error('La sincronización de Health Connect solo está disponible en la APK nativa de Android.');
  }
}

/**
 * Exports a completed Alpine Tracker activity to Health Connect
 */
export async function exportActivityToHealthConnect(activity: any): Promise<{ id: string }> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      const startTimeISO = activity.date 
        ? new Date(activity.date).toISOString() 
        : new Date().toISOString();
      const durationMin = activity.durationMinutes || 60;
      const endTimeISO = new Date(new Date(startTimeISO).getTime() + durationMin * 60 * 1000).toISOString();

      const payload: HealthConnectWritePayload = {
        title: activity.name || "Actividad de Alpine Tracker",
        exerciseType: activity.type || "Other",
        startTimeISO,
        endTimeISO,
        distanceKm: activity.performance?.distanceKm || activity.distanceKm || 0.0,
        elevationGainedM: activity.performance?.elevationGainM || activity.elevationGainMeters || 0.0,
        notes: activity.comment || activity.comments || ""
      };

      const res = await HealthConnect.writeActivity(payload);
      return res;
    } catch (e: any) {
      console.error('Error in exportActivityToHealthConnect:', e);
      throw new Error(e?.message || 'Error al exportar actividad a Health Connect');
    }
  } else {
    throw new Error('La exportación directa a Health Connect solo es compatible en el APK nativo de Android.');
  }
}

function mapHealthConnectToAlpineTrackerType(exerciseType: string): string {
  const norm = (exerciseType || '').toLowerCase().trim();

  if (
    norm.includes('mountaineer') || 
    norm.includes('alpinis') || 
    norm.includes('alpine') || 
    norm.includes('montaña')
  ) {
    return 'Alpinismo';
  }

  if (
    norm.includes('climb') || 
    norm.includes('escalada') || 
    norm.includes('rock')
  ) {
    return 'Deportiva';
  }

  if (
    norm.includes('hike') || 
    norm.includes('hiking') || 
    norm.includes('senderis') || 
    norm.includes('walk') || 
    norm.includes('walking') || 
    norm.includes('andar') || 
    norm.includes('run') || 
    norm.includes('running') || 
    norm.includes('carrera') || 
    norm.includes('trail') ||
    norm.includes('snowshoe')
  ) {
    return 'Andar';
  }

  if (
    norm.includes('bike') || 
    norm.includes('biking') || 
    norm.includes('cycle') || 
    norm.includes('cycling') || 
    norm.includes('bici') || 
    norm.includes('ciclism')
  ) {
    return 'Bicicleta';
  }

  if (norm.includes('alpineski') || norm.includes('alpino')) {
    return 'Esquí alpino';
  }

  if (
    norm.includes('ski') || 
    norm.includes('esquí') || 
    norm.includes('esqui') || 
    norm.includes('snowboard')
  ) {
    return 'Esquí de travesía';
  }

  if (norm.includes('hielo') || norm.includes('ice')) {
    return 'Hielo';
  }

  return 'Other';
}

/**
 * Converts an Alpine Tracker activity into a Health Connect compliant JSON record payload
 * matching standard Android Health Connect ExerciseSessionRecord structure
 */
export function exportToHealthConnectJSON(activity: any): string {
  const startTime = activity.date ? new Date(activity.date).toISOString() : new Date().toISOString();
  const durationMin = activity.durationMinutes || 60;
  const endTime = new Date(new Date(startTime).getTime() + durationMin * 60 * 1000).toISOString();

  const healthConnectRecord = {
    metadata: {
      id: activity.id,
      dataOrigin: "com.alpinetracker.app",
      lastModifiedTime: new Date().toISOString(),
      clientRecordId: `alpine_${activity.id}`
    },
    recordType: "ExerciseSessionRecord",
    title: activity.name || "Actividad Alpine Tracker",
    notes: activity.comments || "",
    exerciseType: mapActivityTypeToHealthConnect(activity.type),
    startTime: startTime,
    endTime: endTime,
    startZoneOffset: "+00:00",
    endZoneOffset: "+00:00",
    exerciseRouteResult: activity.gpxTrack ? {
      type: "ExerciseRoute",
      hasRoute: true,
      gpxTrack: activity.gpxTrack
    } : null,
    distance: activity.distanceKm ? {
      inMeters: Math.round(activity.distanceKm * 1000)
    } : null,
    elevationGained: activity.elevationGainMeters ? {
      inMeters: activity.elevationGainMeters
    } : null,
  };

  return JSON.stringify(healthConnectRecord, null, 2);
}

function mapActivityTypeToHealthConnect(type: string): string {
  const norm = (type || '').toLowerCase();
  if (norm.includes('escalada') || norm.includes('climb')) return 'ROCK_CLIMBING';
  if (norm.includes('senderis') || norm.includes('hiking') || norm.includes('trek')) return 'HIKING';
  if (norm.includes('montaña') || norm.includes('mountaineer') || norm.includes('alpinis')) return 'MOUNTAINEERING';
  if (norm.includes('esquí') || norm.includes('ski')) return 'SKIING';
  if (norm.includes('bici') || norm.includes('cicl') || norm.includes('bike')) return 'CYCLING';
  if (norm.includes('carrera') || norm.includes('run') || norm.includes('trail')) return 'RUNNING';
  if (norm.includes('vía ferrata') || norm.includes('ferrata')) return 'OUTDOOR_EXERCISE';
  return 'OTHER_WORKOUT';
}
