import { doc, getDoc, getDocFromCache, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { checkFirestoreQuotaError } from '../utils/firestoreError';
import { parseActivityDateString, isClimbingOrVerticalType } from '../utils/activityUtils';

export interface CalculatedStats {
  totalDistance: number;    // in kilometers
  totalElevation: number;   // in meters
  totalActivities: number;
  totalDays: number;
  distribution: Record<string, number>;
  lastUpdated?: string;
}

/**
 * Extracts distance in kilometers from an activity object safely,
 * supporting legacy, flat, and nested schema properties.
 * Vertical/climbing activities (like ice, climbing) are excluded from distance metrics.
 */
export function getActivityDistance(activity: any): number {
  if (!activity) return 0;
  if (isClimbingOrVerticalType(activity.type)) return 0;
  if (typeof activity.performance?.distanceKm === 'number') return activity.performance.distanceKm;
  if (typeof activity.distanceKm === 'number') return activity.distanceKm;
  if (typeof activity.distance === 'number') return activity.distance;
  if (typeof activity.distanceKm === 'string') return parseFloat(activity.distanceKm) || 0;
  return 0;
}

/**
 * Extracts elevation gain in meters from an activity object safely,
 * supporting legacy, flat, and nested schema properties.
 */
export function getActivityElevation(activity: any): number {
  if (!activity) return 0;
  if (typeof activity.performance?.elevationGainM === 'number') return activity.performance.elevationGainM;
  if (typeof activity.elevationGainMeters === 'number') return activity.elevationGainMeters;
  if (typeof activity.elevationGainM === 'number') return activity.elevationGainM;
  if (typeof activity.elevationGain === 'number') return activity.elevationGain;
  if (typeof activity.desnivel === 'number') return activity.desnivel;
  if (typeof activity.elevationGainMeters === 'string') return parseFloat(activity.elevationGainMeters) || 0;
  return 0;
}

/**
 * Calculates total altitude, total distance, unique days, and activity count
 * from an array of activity records.
 */
export function calculateTotalStats(activitiesList: any[], yearFilter: string | number = 'all'): CalculatedStats {
  let totalDistance = 0;
  let totalElevation = 0;
  const distribution: Record<string, number> = {};
  const uniqueDays = new Set<string>();

  const filtered = activitiesList.filter(a => {
    if (!a || a.status !== 'Logged') return false;
    if (yearFilter === 'all') return true;
    if (!a.date) return false;
    try {
      const yr = new Date(a.date).getFullYear().toString();
      return yr === yearFilter.toString();
    } catch {
      return false;
    }
  });

  filtered.forEach(activity => {
    const dist = getActivityDistance(activity);
    const elev = getActivityElevation(activity);

    totalDistance += dist;
    totalElevation += elev;

    if (activity.type) {
      const typeKey = String(activity.type).trim();
      distribution[typeKey] = (distribution[typeKey] || 0) + 1;
    }

    const dateStr = parseActivityDateString(activity.date);
    if (dateStr) {
      uniqueDays.add(dateStr);
    }
  });

  return {
    totalDistance: Math.round(totalDistance * 10) / 10,
    totalElevation: Math.round(totalElevation),
    totalActivities: filtered.length,
    totalDays: uniqueDays.size,
    distribution,
    lastUpdated: new Date().toISOString()
  };
}

/**
 * Retrieves instant cached statistics from localStorage to optimize UI response on stats page mount.
 */
export function getStatsFromLocalCache(userId: string, year: string | number): CalculatedStats | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(`stats_cache_${userId}_${year}`);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn("[StatsService] Error reading local stats cache:", e);
  }
  return null;
}

/**
 * Persists calculated statistics into localStorage.
 */
export function saveStatsToLocalCache(userId: string, year: string | number, stats: CalculatedStats): void {
  if (!userId) return;
  try {
    localStorage.setItem(`stats_cache_${userId}_${year}`, JSON.stringify(stats));
  } catch (e) {
    console.warn("[StatsService] Error saving local stats cache:", e);
  }
}

/**
 * Reads aggregated user statistics from Firestore cache/server, or syncs live calculated stats to Firestore
 * to optimize future reads across sessions and devices.
 */
export async function fetchOrSyncUserStats(
  userId: string, 
  year: string | number, 
  activitiesList: any[]
): Promise<CalculatedStats> {
  // 1. Calculate live statistics from memory activities list
  const liveStats = calculateTotalStats(activitiesList, year);

  // Update local cache immediately
  saveStatsToLocalCache(userId, year, liveStats);

  // 2. Asynchronously update Firestore user_stats aggregated document for high efficiency
  if (userId) {
    const docId = `${userId}_${year}`;
    const statsDocRef = doc(db, 'user_stats', docId);

    // Merge write to Firestore
    setDoc(statsDocRef, {
      userId,
      year: year.toString(),
      totalDistance: liveStats.totalDistance,
      totalElevation: liveStats.totalElevation,
      totalActivities: liveStats.totalActivities,
      totalDays: liveStats.totalDays,
      distribution: liveStats.distribution,
      lastCalculatedAt: new Date().toISOString()
    }, { merge: true }).catch(err => {
      console.warn(`[StatsService] Could not persist user_stats doc to Firestore (${docId}):`, err);
      checkFirestoreQuotaError(err);
    });
  }

  return liveStats;
}

/**
 * Attempts to load aggregated user stats from Firestore doc directly if activities list is not yet loaded,
 * providing maximum read performance optimization.
 */
export async function loadAggregatedStatsFromFirestore(userId: string, year: string | number): Promise<CalculatedStats | null> {
  if (!userId) return null;
  const docId = `${userId}_${year}`;
  const statsDocRef = doc(db, 'user_stats', docId);

  try {
    // Attempt cache read first
    const cachedSnap = await getDocFromCache(statsDocRef);
    if (cachedSnap.exists()) {
      const data = cachedSnap.data();
      return {
        totalDistance: data.totalDistance || 0,
        totalElevation: data.totalElevation || 0,
        totalActivities: data.totalActivities || 0,
        totalDays: data.totalDays || 0,
        distribution: data.distribution || {},
        lastUpdated: data.lastCalculatedAt || new Date().toISOString()
      };
    }
  } catch {
    // Fallback to server read if cache miss
    try {
      const snap = await getDoc(statsDocRef);
      if (snap.exists()) {
        const data = snap.data();
        return {
          totalDistance: data.totalDistance || 0,
          totalElevation: data.totalElevation || 0,
          totalActivities: data.totalActivities || 0,
          totalDays: data.totalDays || 0,
          distribution: data.distribution || {},
          lastUpdated: data.lastCalculatedAt || new Date().toISOString()
        };
      }
    } catch (err) {
      console.warn("[StatsService] Error loading aggregated stats from Firestore server:", err);
      checkFirestoreQuotaError(err);
    }
  }

  return null;
}
