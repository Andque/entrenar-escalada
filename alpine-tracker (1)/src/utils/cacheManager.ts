/**
 * Cache Manager Utility
 * Manages automatic expiration and pruning of images and GPX files in browser caches.
 * 
 * Rules:
 * - Keeps assets for the top 20 most recent logged activities.
 * - Keeps assets for the top 20 most recent planned activities.
 * - Exception: Preserves any asset accessed within the last 30 days.
 * - Purges assets that are older than 30 days AND not in the top 20 logged/planned list.
 */

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const ACCESS_PREFIX = 'cache_access_';

/**
 * Marks an asset URL as accessed at the current timestamp.
 */
export function registerCacheAccess(url: string) {
  if (!url || typeof window === 'undefined') return;
  try {
    const key = ACCESS_PREFIX + encodeURIComponent(url);
    localStorage.setItem(key, String(Date.now()));
  } catch (e) {
    // Storage quota or error ignored
  }
}

/**
 * Gets the last accessed timestamp for a URL.
 */
function getLastAccessTimestamp(url: string): number {
  if (!url || typeof window === 'undefined') return 0;
  try {
    const key = ACCESS_PREFIX + encodeURIComponent(url);
    const val = localStorage.getItem(key);
    return val ? parseInt(val, 10) : 0;
  } catch (e) {
    return 0;
  }
}

/**
 * Collects image & GPX URLs from an activity object.
 */
export function extractActivityAssetUrls(activity: any): string[] {
  const urls: string[] = [];
  if (!activity) return urls;

  if (activity.imageUrl) urls.push(activity.imageUrl);
  if (activity.croquisUrl) urls.push(activity.croquisUrl);
  if (activity.receiptImageUrl) urls.push(activity.receiptImageUrl);
  if (activity.gpxUrl) urls.push(activity.gpxUrl);
  if (activity.fileUrl) urls.push(activity.fileUrl);

  if (Array.isArray(activity.photos)) {
    activity.photos.forEach((p: any) => {
      if (typeof p === 'string') urls.push(p);
      else if (p && p.url) urls.push(p.url);
    });
  }

  if (Array.isArray(activity.files)) {
    activity.files.forEach((f: any) => {
      if (typeof f === 'string') urls.push(f);
      else if (f && f.url) urls.push(f.url);
    });
  }

  return urls.filter(u => typeof u === 'string' && u.startsWith('http'));
}

/**
 * Marks all asset URLs of an activity (photos, croquis, GPX, files) as accessed at the current timestamp,
 * preserving the entire activity in cache for the 30-day exception window.
 */
export function touchActivityAccess(activity: any) {
  if (!activity) return;
  const urls = extractActivityAssetUrls(activity);
  urls.forEach(url => registerCacheAccess(url));
}

/**
 * Main pruning logic for activity images and GPX files.
 */
export async function pruneActivityCache(activities: any[]): Promise<{ prunedCount: number; keptCount: number }> {
  if (typeof window === 'undefined' || !('caches' in window) || !Array.isArray(activities)) {
    return { prunedCount: 0, keptCount: 0 };
  }

  try {
    // 1. Separate activities into logged vs planned
    const loggedActivities = activities
      .filter(a => a.status !== 'Planned')
      .sort((a, b) => {
        const timeA = new Date(a.date || a.createdAt || 0).getTime();
        const timeB = new Date(b.date || b.createdAt || 0).getTime();
        return timeB - timeA;
      });

    const plannedActivities = activities
      .filter(a => a.status === 'Planned')
      .sort((a, b) => {
        const timeA = new Date(a.date || a.createdAt || 0).getTime();
        const timeB = new Date(b.date || b.createdAt || 0).getTime();
        return timeB - timeA;
      });

    // 2. Select top 20 most recent logged + top 20 most recent planned
    const top20Logged = loggedActivities.slice(0, 20);
    const top20Planned = plannedActivities.slice(0, 20);

    // 3. Build priority URL set
    const priorityUrls = new Set<string>();

    top20Logged.forEach(act => {
      extractActivityAssetUrls(act).forEach(url => priorityUrls.add(url));
    });

    top20Planned.forEach(act => {
      extractActivityAssetUrls(act).forEach(url => priorityUrls.add(url));
    });

    const now = Date.now();
    let prunedCount = 0;
    let keptCount = 0;

    // 4. Inspect browser cache stores
    const cacheKeys = await caches.keys();
    for (const cacheName of cacheKeys) {
      // Process activity image / gpx / runtime caches
      if (
        cacheName.includes('activity-images') ||
        cacheName.includes('activity-gpx') ||
        cacheName.includes('workbox-runtime')
      ) {
        const cache = await caches.open(cacheName);
        const requests = await cache.keys();

        for (const req of requests) {
          const url = req.url;

          // Check if this URL is an image or GPX file
          const isTargetAsset =
            /\.(png|jpg|jpeg|svg|webp|gif|gpx)($|\?)/i.test(url) ||
            url.includes('cloudinary.com') ||
            url.includes('firebasestorage.googleapis.com');

          if (!isTargetAsset) continue;

          // Check priority (top 20 logged or top 20 planned)
          if (priorityUrls.has(url)) {
            // Keep in cache and refresh access timestamp
            registerCacheAccess(url);
            keptCount++;
            continue;
          }

          // Check last access timestamp
          const lastAccess = getLastAccessTimestamp(url);
          const isRecentlyAccessed = lastAccess > 0 && (now - lastAccess) < THIRTY_DAYS_MS;

          if (isRecentlyAccessed) {
            // Retain because it was accessed within the last 30 days
            keptCount++;
          } else {
            // Expire and purge from cache
            await cache.delete(req);
            prunedCount++;
          }
        }
      }
    }

    // Clean up stale localStorage access keys older than 30 days
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith(ACCESS_PREFIX)) {
          const ts = parseInt(localStorage.getItem(key) || '0', 10);
          if (ts > 0 && (now - ts) > THIRTY_DAYS_MS) {
            localStorage.removeItem(key);
          }
        }
      }
    } catch (e) {
      // Ignore localStorage clean errors
    }

    return { prunedCount, keptCount };
  } catch (error) {
    console.warn("Cache pruning encountered an issue:", error);
    return { prunedCount: 0, keptCount: 0 };
  }
}
