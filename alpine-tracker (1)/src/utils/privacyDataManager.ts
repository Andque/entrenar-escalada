import { db, auth } from '../firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  deleteDoc,
  updateDoc,
  setDoc,
  deleteField,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { fetchWithAuth } from './apiAuth';
import { deleteFromCloudinary } from './cloudinary';
import { clearOfflineQueue, removeActivityFromQueue } from './offlineQueue';
import { clearAllOfflineImages } from './offlineImageStore';
import { applyRoutePrivacyMask, RoutePrivacyConfig } from './privacyZoneUtils';
import { GpxPoint } from '../schemas/activitySchema';

export interface PrivacyConsents {
  gpsLocation: boolean;
  healthMetrics: boolean;
  photos: boolean;
  thirdPartySync: boolean;
  socialSharing: boolean;
  updatedAt: string;
}

export interface StoredDataSummary {
  activitiesCount: number;
  loggedCount: number;
  plannedCount: number;
  tracksCount: number;
  photosCount: number;
  gearCount: number;
  packsCount: number;
  guidesCount: number;
  hasStravaConnected: boolean;
  hasGarminConnected: boolean;
  hasHealthConnectEnabled: boolean;
  hasSheetsConfigured: boolean;
  estimatedStorageKb: number;
  oldestDate?: string;
  newestDate?: string;
}

export const DEFAULT_PRIVACY_CONSENTS: PrivacyConsents = {
  gpsLocation: true,
  healthMetrics: true,
  photos: true,
  thirdPartySync: true,
  socialSharing: false,
  updatedAt: new Date().toISOString(),
};

/**
 * Calculates a summary inventory of all data stored for the authenticated user
 */
export async function getStoredDataSummary(userId: string): Promise<StoredDataSummary> {
  if (!userId) {
    throw new Error('User ID is required to calculate stored data summary.');
  }

  let activitiesCount = 0;
  let loggedCount = 0;
  let plannedCount = 0;
  let tracksCount = 0;
  let photosCount = 0;
  let gearCount = 0;
  let packsCount = 0;
  let guidesCount = 0;
  let hasStravaConnected = false;
  let hasGarminConnected = false;
  let hasHealthConnectEnabled = false;
  let hasSheetsConfigured = false;
  let totalChars = 0;
  let oldestDate: string | undefined;
  let newestDate: string | undefined;

  try {
    // 1. Activities
    const actSnap = await getDocs(query(collection(db, 'activities'), where('userId', '==', userId)));
    activitiesCount = actSnap.size;

    actSnap.forEach((d) => {
      const data = d.data();
      totalChars += JSON.stringify(data).length;

      if (data.status === 'Planned') plannedCount++;
      else loggedCount++;

      if (data.gpxTrack || data.hasGpx) tracksCount++;
      if (data.imageUrl || data.croquisUrl || (Array.isArray(data.photos) && data.photos.length > 0)) {
        photosCount += 1 + (Array.isArray(data.photos) ? data.photos.length : 0);
      }

      const itemDate = data.date || data.createdAt;
      if (itemDate) {
        if (!oldestDate || itemDate < oldestDate) oldestDate = itemDate;
        if (!newestDate || itemDate > newestDate) newestDate = itemDate;
      }
    });

    // 2. Gear
    try {
      const gearSnap = await getDocs(query(collection(db, 'gear'), where('userId', '==', userId)));
      gearCount = gearSnap.size;
      gearSnap.forEach((g) => { totalChars += JSON.stringify(g.data()).length; });
    } catch (_) {}

    // 3. Packs
    try {
      const packsSnap = await getDocs(query(collection(db, 'packs'), where('userId', '==', userId)));
      packsCount = packsSnap.size;
      packsSnap.forEach((p) => { totalChars += JSON.stringify(p.data()).length; });
    } catch (_) {}

    // 4. Guides
    try {
      const guidesSnap = await getDocs(query(collection(db, 'guides'), where('userId', '==', userId)));
      guidesCount = guidesSnap.size;
      guidesSnap.forEach((g) => { totalChars += JSON.stringify(g.data()).length; });
    } catch (_) {}

    // 5. Settings document
    try {
      const directSettingsSnap = await getDoc(doc(db, 'settings', userId));
      const settingsDoc = directSettingsSnap.exists() ? null : await getDocs(query(collection(db, 'settings'), where('userId', '==', userId)));
      const sData = directSettingsSnap.exists() ? directSettingsSnap.data() : (!settingsDoc?.empty ? settingsDoc?.docs[0]?.data() : null);
      if (sData) {
        // sData resolved above (direct settings/{userId} doc with legacy fallback)
        totalChars += JSON.stringify(sData).length;
        hasStravaConnected = !!(sData.stravaConfig?.accessToken || sData.stravaConfig?.encryptedAccessToken || sData.stravaConfig?.status === 'connected' || sData.stravaConfig?.connected === true || sData.stravaConfig?.athleteId || sData.stravaConfig?.athleteName);
        hasGarminConnected = !!(sData.garminConfig?.connected || sData.garminConfig?.displayName);
        hasHealthConnectEnabled = !!sData.healthConnectSync;
        hasSheetsConfigured = !!sData.sheetsConfig?.webhookUrl;
      }
    } catch (_) {}
  } catch (err) {
    console.warn('[PrivacyManager] Error fetching data inventory:', err);
  }

  return {
    activitiesCount,
    loggedCount,
    plannedCount,
    tracksCount,
    photosCount,
    gearCount,
    packsCount,
    guidesCount,
    hasStravaConnected,
    hasGarminConnected,
    hasHealthConnectEnabled,
    hasSheetsConfigured,
    estimatedStorageKb: Math.max(1, Math.round(totalChars / 1024)),
    oldestDate,
    newestDate,
  };
}

/**
 * Triggers a browser file download with appropriate MIME type
 */
function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports all user data into a clean, complete, structured JSON file.
 * Security: Filters out sensitive credentials, client secrets, and server-side encryption tokens.
 */
export async function exportAllUserDataAsJson(userId: string): Promise<void> {
  if (!userId) throw new Error('User ID is required for export.');

  const [activitiesSnap, gearSnap, packsSnap, guidesSnap, settingsSnap, statsSnap] = await Promise.all([
    getDocs(query(collection(db, 'activities'), where('userId', '==', userId))),
    getDocs(query(collection(db, 'gear'), where('userId', '==', userId))).catch(() => null),
    getDocs(query(collection(db, 'packs'), where('userId', '==', userId))).catch(() => null),
    getDocs(query(collection(db, 'guides'), where('userId', '==', userId))).catch(() => null),
    getDocs(query(collection(db, 'settings'), where('userId', '==', userId))).catch(() => null),
    getDocs(query(collection(db, 'user_stats'), where('userId', '==', userId))).catch(() => null),
  ]);

  const activities = activitiesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const gear = gearSnap ? gearSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  const packs = packsSnap ? packsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  const guides = guidesSnap ? guidesSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  
  let settings: any = null;
  if (settingsSnap && !settingsSnap.empty) {
    settings = { ...settingsSnap.docs[0].data() };
    // Strip private credentials and secrets from exported data
    if (settings.stravaConfig) {
      delete settings.stravaConfig.encryptedAccessToken;
      delete settings.stravaConfig.encryptedRefreshToken;
      delete settings.stravaConfig.customClientSecret;
    }
    if (settings.garminConfig) {
      delete settings.garminConfig.password;
      delete settings.garminConfig.sessionToken;
    }
  }

  const userStats = statsSnap ? statsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];

  const exportPayload = {
    exportDate: new Date().toISOString(),
    application: 'Alpine Tracker - Sports Logbook',
    version: '1.6.6',
    exportFormatVersion: 2,
    userId,
    disclaimer: 'Alpine Tracker es un logbook deportivo personal. Los datos exportados son propiedad exclusiva del usuario.',
    data: {
      activities,
      gear,
      packs,
      guides,
      settings,
      userStats,
    },
    counts: {
      activities: activities.length,
      gear: gear.length,
      packs: packs.length,
      guides: guides.length,
    },
  };

  const jsonStr = JSON.stringify(exportPayload, null, 2);
  const dateStr = new Date().toISOString().split('T')[0];
  downloadBlob(jsonStr, `alpine_tracker_backup_${dateStr}.json`, 'application/json');
}

/**
 * Exports all user GPS routes as a bundled GPX file, with optional Route Privacy Masking
 */
export async function exportAllTracksAsGpx(
  userId: string,
  privacyConfig?: RoutePrivacyConfig
): Promise<number> {
  if (!userId) throw new Error('User ID is required for GPX export.');

  const actSnap = await getDocs(query(collection(db, 'activities'), where('userId', '==', userId)));
  const tracksWithGpx: Array<{ name: string; date: string; points: GpxPoint[] }> = [];

  for (const docSnap of actSnap.docs) {
    const act = docSnap.data();
    let points: GpxPoint[] = [];

    if (Array.isArray(act.gpxTrack) && act.gpxTrack.length > 0) {
      points = act.gpxTrack;
    } else if (typeof act.gpxTrack === 'string') {
      try {
        const parsed = JSON.parse(act.gpxTrack);
        if (Array.isArray(parsed)) points = parsed;
      } catch (_) {}
    }

    // Check subcollection tracks if not in main doc
    if (points.length === 0 && act.hasGpx) {
      try {
        const subTracks = await getDocs(collection(db, 'activities', docSnap.id, 'tracks'));
        if (!subTracks.empty) {
          const tData = subTracks.docs[0].data();
          if (Array.isArray(tData.points)) points = tData.points;
        }
      } catch (_) {}
    }

    if (points.length > 0) {
      const finalPoints = privacyConfig
        ? applyRoutePrivacyMask(points, privacyConfig).maskedPoints
        : points;

      if (finalPoints.length > 0) {
        tracksWithGpx.push({
          name: act.name || 'Actividad',
          date: act.date || new Date().toISOString(),
          points: finalPoints,
        });
      }
    }
  }

  if (tracksWithGpx.length === 0) {
    return 0;
  }

  // Build combined GPX with multiple tracks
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

  const trkBlocks = tracksWithGpx
    .map((item) => {
      const safeName = escapeXml(item.name);
      const trkpts = item.points
        .map((p) => {
          const ele = typeof p.ele === 'number' && !isNaN(p.ele) ? `\n        <ele>${p.ele.toFixed(1)}</ele>` : '';
          const time = p.time ? `\n        <time>${p.time}</time>` : '';
          return `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}">${ele}${time}\n      </trkpt>`;
        })
        .join('\n');

      return `  <trk>
    <name>${safeName}</name>
    <time>${item.date}</time>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>`;
    })
    .join('\n\n');

  const gpxContent = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Alpine Tracker - Sports Logbook" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>Alpine Tracker Export</name>
    <desc>Complete GPS Routes Export (Logbook Deportivo)</desc>
    <time>${new Date().toISOString()}</time>
  </metadata>
${trkBlocks}
</gpx>`;

  const dateStr = new Date().toISOString().split('T')[0];
  downloadBlob(gpxContent, `alpine_tracker_routes_${dateStr}.gpx`, 'application/gpx+xml');
  return tracksWithGpx.length;
}

/**
 * Permanently deletes a single activity, its track subcollection, and local queue/cache
 */
export async function deleteSingleActivityPermanently(activityId: string, userId: string): Promise<void> {
  if (!activityId || !userId) throw new Error('Missing activityId or userId');

  // 1. Remove from local offline queue
  await removeActivityFromQueue(activityId).catch(() => {});

  // 2. Delete Cloudinary images and tracks if present
  try {
    const actSnap = await getDoc(doc(db, 'activities', activityId));
    if (actSnap.exists()) {
      const data = actSnap.data();
      const urls = [
        data.imageUrl,
        data.croquisUrl,
        data.receiptImageUrl,
        data.gpxUrl,
        ...(Array.isArray(data.photos) ? data.photos : [])
      ].filter(Boolean);

      for (const u of urls) {
        if (typeof u === 'string' && u.includes('cloudinary.com')) {
          deleteFromCloudinary(u, activityId).catch(() => {});
        }
      }
    }
  } catch (_) {}

  // 3. Delete subcollection tracks
  try {
    const subTracks = await getDocs(collection(db, 'activities', activityId, 'tracks'));
    const batch = writeBatch(db);
    subTracks.forEach((t) => batch.delete(t.ref));
    await batch.commit();
  } catch (_) {}

  // 4. Delete activity document
  await deleteDoc(doc(db, 'activities', activityId));
}

/**
 * Deletes all activity photos and images stored for the user
 */
export async function deleteAllUserPhotos(userId: string): Promise<number> {
  if (!userId) throw new Error('User ID is required');

  // 1. Purge local offline image store
  await clearAllOfflineImages().catch(() => {});

  // 2. Update Firestore activities to nullify image URLs
  const actSnap = await getDocs(query(collection(db, 'activities'), where('userId', '==', userId)));
  let modifiedCount = 0;

  const batch = writeBatch(db);
  actSnap.forEach((d) => {
    const data = d.data();
    if (data.imageUrl || data.croquisUrl || data.receiptImageUrl || (Array.isArray(data.photos) && data.photos.length > 0)) {
      batch.update(d.ref, {
        imageUrl: null,
        croquisUrl: null,
        receiptImageUrl: null,
        photos: [],
        serverUpdatedAt: serverTimestamp(),
      });
      modifiedCount++;
    }
  });

  if (modifiedCount > 0) {
    await batch.commit();
  }

  // 3. Call backend endpoint to clean server-side Cloudinary associations if any
  try {
    await fetchWithAuth('/api/privacy/delete-all-photos', { method: 'POST' });
  } catch (_) {}

  return modifiedCount;
}

/**
 * Revokes Strava connection: invalidates token, deletes configuration
 */
export async function revokeStravaConnection(): Promise<boolean> {
  try {
    // 1. Attempt backend revocation (invalidates remote token on Strava servers)
    try {
      await fetchWithAuth('/api/auth/strava/disconnect', { method: 'POST' });
    } catch (backendErr) {
      console.warn('[PrivacyManager] Strava backend revocation endpoint error, proceeding with local & Firestore cleanup:', backendErr);
    }

    // 2. Guaranteed Firestore & local state cleanup
    if (auth.currentUser?.uid) {
      await updateDoc(doc(db, 'settings', auth.currentUser.uid), {
        stravaConfig: deleteField(),
      }).catch(async () => {
        // Fallback: set stravaConfig to null if deleteField fails
        await setDoc(doc(db, 'settings', auth.currentUser!.uid), {
          stravaConfig: null
        }, { merge: true }).catch(() => {});
      });
    }
    Object.keys(localStorage).filter((key) => /strava/i.test(key)).forEach((key) => localStorage.removeItem(key));
    return true;
  } catch (err) {
    console.error('[PrivacyManager] Error revoking Strava:', err);
    // Even on caught error, ensure local storage is wiped
    Object.keys(localStorage).filter((key) => /strava/i.test(key)).forEach((key) => localStorage.removeItem(key));
    return true;
  }
}

/**
 * Revokes Garmin connection: invalidates session, deletes credentials
 */
export async function revokeGarminConnection(): Promise<boolean> {
  try {
    // 1. Attempt backend revocation
    try {
      await fetchWithAuth('/api/garmin/disconnect', { method: 'POST' });
    } catch (backendErr) {
      console.warn('[PrivacyManager] Garmin backend revocation endpoint error, proceeding with local & Firestore cleanup:', backendErr);
    }

    // 2. Guaranteed Firestore & local state cleanup
    if (auth.currentUser?.uid) {
      await updateDoc(doc(db, 'settings', auth.currentUser.uid), {
        garminConfig: deleteField(),
      }).catch(async () => {
        await setDoc(doc(db, 'settings', auth.currentUser!.uid), {
          garminConfig: null
        }, { merge: true }).catch(() => {});
      });
    }
    ['garmin_email', 'garmin_password', 'garmin_session_files', 'garmin_cached_activities'].forEach((key) => localStorage.removeItem(key));
    return true;
  } catch (err) {
    console.error('[PrivacyManager] Error revoking Garmin:', err);
    ['garmin_email', 'garmin_password', 'garmin_session_files', 'garmin_cached_activities'].forEach((key) => localStorage.removeItem(key));
    return true;
  }
}

/**
 * Revokes Health Connect connection
 */
export async function revokeHealthConnectConnection(userId: string): Promise<boolean> {
  try {
    const settingsRef = doc(db, 'settings', userId);
    await updateDoc(settingsRef, {
      healthConnectSync: false,
      serverUpdatedAt: serverTimestamp(),
    });
    localStorage.removeItem('health_connect_permitted');
    return true;
  } catch (err) {
    console.error('[PrivacyManager] Error revoking Health Connect:', err);
    return false;
  }
}

/**
 * Revokes all active sessions across all devices for the user
 */
export async function revokeAllSessions(): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetchWithAuth('/api/privacy/revoke-sessions', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      return { success: true, message: data.message || 'Sesiones revocadas exitosamente.' };
    }
    return { success: false, message: data.error || 'Error al revocar sesiones.' };
  } catch (err: any) {
    return { success: false, message: err.message || 'Error de conexión al revocar sesiones.' };
  }
}

/**
 * Clears all offline caches, IndexedDB stores, and local storage caches
 */
export async function clearAllOfflineCachesAndQueues(userId?: string): Promise<void> {
  // 1. Clear IndexedDB offline queue
  await clearOfflineQueue(userId).catch(() => {});

  // 2. Clear IndexedDB image store
  await clearAllOfflineImages().catch(() => {});

  // 3. Clear Service Worker & CacheStorage caches
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      for (const k of keys) {
        await window.caches.delete(k);
      }
    } catch (_) {}
  }

  // 3b. Update / reload Service Worker registrations
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
        await registration.update();
      }
    } catch (_) {}
  }

  // 4. Clear activity access timestamps & cache prefixes in localStorage
  if (typeof window !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('cache_access_') || k.startsWith('offline_') || k.startsWith('alpine_cache_'))) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch (_) {}
  }
}

/**
 * Bulk updates the visibility of all existing user activities
 */
export async function bulkUpdateActivitiesVisibility(
  userId: string,
  visibility: 'private' | 'shared' | 'public'
): Promise<number> {
  if (!userId) throw new Error('User ID is required');

  const actSnap = await getDocs(query(collection(db, 'activities'), where('userId', '==', userId)));
  const docs = actSnap.docs;
  if (docs.length === 0) return 0;

  const nowIso = new Date().toISOString();
  const BATCH_SIZE = 400;
  let updatedCount = 0;

  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const chunk = docs.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);

    for (const d of chunk) {
      const data = d.data();
      const payload: Record<string, any> = {
        userId,
        visibility,
        isPublic: visibility === 'public',
        updatedAt: nowIso,
        serverUpdatedAt: serverTimestamp(),
      };
      if (typeof data.imageUrl === 'string' && data.imageUrl.startsWith('data:')) {
        payload.imageUrl = 'offline-pending:' + d.id;
      }
      if (typeof data.croquisUrl === 'string' && data.croquisUrl.startsWith('data:')) {
        payload.croquisUrl = 'offline-pending:' + d.id;
      }
      if (typeof data.receiptImageUrl === 'string' && data.receiptImageUrl.startsWith('data:')) {
        payload.receiptImageUrl = 'offline-pending:' + d.id;
      }
      batch.update(d.ref, payload);
    }

    try {
      await batch.commit();
      updatedCount += chunk.length;
    } catch (batchErr) {
      console.warn('Batch commit failed, attempting resilient single updates:', batchErr);
      for (const d of chunk) {
        try {
          const data = d.data();
          const payload: Record<string, any> = {
            userId,
            visibility,
            isPublic: visibility === 'public',
            updatedAt: nowIso,
            serverUpdatedAt: serverTimestamp(),
          };
          if (typeof data.imageUrl === 'string' && data.imageUrl.startsWith('data:')) {
            payload.imageUrl = 'offline-pending:' + d.id;
          }
          if (typeof data.croquisUrl === 'string' && data.croquisUrl.startsWith('data:')) {
            payload.croquisUrl = 'offline-pending:' + d.id;
          }
          if (typeof data.receiptImageUrl === 'string' && data.receiptImageUrl.startsWith('data:')) {
            payload.receiptImageUrl = 'offline-pending:' + d.id;
          }
          await updateDoc(d.ref, payload);
          updatedCount++;
        } catch (singleErr) {
          console.error(`Failed to update activity ${d.id}:`, singleErr);
        }
      }
    }
  }

  return updatedCount;
}

/**
 * Updates default visibility for newly created activities in user settings
 */
export async function updateDefaultVisibility(
  userId: string,
  visibility: 'private' | 'shared' | 'public'
): Promise<void> {
  const settingsRef = doc(db, 'settings', userId);
  await setDoc(settingsRef, {
    userId,
    defaultVisibility: visibility,
    updatedAt: new Date().toISOString(),
    serverUpdatedAt: serverTimestamp(),
  }, { merge: true });
}

/**
 * Updates privacy consents in Firestore settings
 */
export async function savePrivacyConsents(
  userId: string,
  consents: PrivacyConsents
): Promise<void> {
  const settingsRef = doc(db, 'settings', userId);
  await updateDoc(settingsRef, {
    privacyConsents: {
      ...consents,
      updatedAt: new Date().toISOString(),
    },
    serverUpdatedAt: serverTimestamp(),
  });
}

/**
 * Withdraws all consents: revokes third parties, resets permissions, sets private visibility
 */
export async function withdrawAllConsents(userId: string): Promise<void> {
  const withdrawn: PrivacyConsents = {
    gpsLocation: false,
    healthMetrics: false,
    photos: false,
    thirdPartySync: false,
    socialSharing: false,
    updatedAt: new Date().toISOString(),
  };

  await savePrivacyConsents(userId, withdrawn);
  await updateDefaultVisibility(userId, 'private');
  await revokeStravaConnection().catch(() => {});
  await revokeGarminConnection().catch(() => {});
  await revokeHealthConnectConnection(userId).catch(() => {});
}

/**
 * Completely purges user account and all associated data ("Right to be forgotten" / GDPR Art. 17).
 * Calls backend /api/privacy/delete-account, purges all local storage and IndexedDB, then signs out.
 */
export async function deleteCompleteAccountPermanently(userId: string): Promise<{ success: boolean; message: string }> {
  if (!userId) throw new Error('User ID is required');

  try {
    const res = await fetchWithAuth('/api/privacy/delete-account', {
      method: 'POST',
      body: JSON.stringify({ confirmText: 'BORRAR' }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.success) {
      return {
        success: false,
        message: data.error || 'No se pudo eliminar la cuenta en el servidor.',
      };
    }

    // Clear all client-side data
    await clearAllOfflineCachesAndQueues(userId);
    localStorage.clear();
    sessionStorage.clear();

    // Sign out client auth
    try {
      await auth.signOut();
    } catch (_) {}

    return {
      success: true,
      message: 'Tu cuenta y todos tus datos han sido eliminados de forma definitiva.',
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Error de red al procesar la solicitud de eliminación.',
    };
  }
}
