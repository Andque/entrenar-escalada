/**
 * Offline Image Store
 * Stores raw base64 photos/croquis in IndexedDB while offline,
 * maintaining an in-memory cache so images render instantaneously
 * across the app without broken image tags or delays.
 */

const DB_NAME = 'AlpineOfflineImagesDB';
const STORE_NAME = 'offlineImages';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;
const memoryCache = new Map<string, string>();
let isInitialized = false;

function getStoreDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available in this environment'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const dbInstance = request.result;
      if (!dbInstance.objectStoreNames.contains(STORE_NAME)) {
        dbInstance.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });

  return dbPromise;
}

/**
 * Initialize and preload all offline images into memoryCache
 */
export async function initOfflineImageStore(): Promise<void> {
  if (isInitialized) return;
  try {
    const db = await getStoreDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const items = req.result || [];
        for (const item of items) {
          if (item.key && item.base64) {
            memoryCache.set(item.key, item.base64);
          }
        }
        isInitialized = true;
        resolve();
      };

      req.onerror = () => {
        reject(req.error);
      };
    });
  } catch (err) {
    console.warn('[OfflineImageStore] Failed to initialize preloaded cache:', err);
  }
}

// Auto-initialize on import
initOfflineImageStore().catch(() => {});

/**
 * Save an offline image base64 with a key (e.g. 'offline-pending:docId')
 */
export async function saveOfflineImage(key: string, base64: string): Promise<void> {
  if (!key || !base64) return;
  
  memoryCache.set(key, base64);
  window.dispatchEvent(new CustomEvent('offline-images-updated', { detail: { key } }));

  try {
    const db = await getStoreDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.put({ key, base64, updatedAt: Date.now() });

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error(`[OfflineImageStore] Error saving offline image for key ${key}:`, err);
  }
}

/**
 * Retrieve offline image synchronously from memory cache
 */
export function getOfflineImageSync(key?: string | null): string | null {
  if (!key) return null;
  return memoryCache.get(key) || null;
}

/**
 * Retrieve offline image from store
 */
export async function getOfflineImage(key: string): Promise<string | null> {
  if (!key) return null;
  if (memoryCache.has(key)) {
    return memoryCache.get(key) || null;
  }

  try {
    const db = await getStoreDB();
    return new Promise<string | null>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.get(key);

      req.onsuccess = () => {
        const result = req.result;
        if (result && result.base64) {
          memoryCache.set(key, result.base64);
          resolve(result.base64);
        } else {
          resolve(null);
        }
      };

      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn(`[OfflineImageStore] Failed to read key ${key}:`, err);
    return null;
  }
}

/**
 * Remove an offline image once successfully uploaded to Cloudinary
 */
export async function deleteOfflineImage(key: string): Promise<void> {
  if (!key) return;
  memoryCache.delete(key);
  window.dispatchEvent(new CustomEvent('offline-images-updated', { detail: { key } }));

  try {
    const db = await getStoreDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.delete(key);

      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error(`[OfflineImageStore] Error deleting offline image for key ${key}:`, err);
  }
}

/**
 * Check if a URL string is an offline pending placeholder
 */
export function isOfflinePendingUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.startsWith('offline-pending');
}

/**
 * Normalizes a URL for cache key lookup (strips dynamic query params or transforms)
 */
export function normalizeUrlForCache(url?: string | null): string | null {
  if (!url) return null;
  try {
    const cleanUrl = url.split('?')[0].split('#')[0];
    return cleanUrl;
  } catch {
    return url;
  }
}

/**
 * Transparently finds a cached image from memory or IndexedDB.
 * Checks:
 * 1. Exact key / URL
 * 2. Normalized URL without query params
 * 3. Offline pending keys (e.g. offline-pending:docId, offline-pending-croquis:docId)
 */
export async function findCachedImage(urlOrKey?: string | null): Promise<string | null> {
  if (!urlOrKey) return null;

  // 1. Direct memory cache check
  if (memoryCache.has(urlOrKey)) {
    return memoryCache.get(urlOrKey) || null;
  }

  // 2. Check normalized URL in memory
  const normalized = normalizeUrlForCache(urlOrKey);
  if (normalized && memoryCache.has(normalized)) {
    return memoryCache.get(normalized) || null;
  }

  // 3. If it is an offline-pending string, query store directly
  if (isOfflinePendingUrl(urlOrKey)) {
    return await getOfflineImage(urlOrKey);
  }

  // 4. Query IndexedDB store for exact or normalized URL
  try {
    const db = await getStoreDB();
    const result = await new Promise<string | null>((resolve) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);

      const req = store.get(urlOrKey);
      req.onsuccess = () => {
        if (req.result && req.result.base64) {
          memoryCache.set(urlOrKey, req.result.base64);
          resolve(req.result.base64);
          return;
        }

        // Try normalized key
        if (normalized && normalized !== urlOrKey) {
          const reqNorm = store.get(normalized);
          reqNorm.onsuccess = () => {
            if (reqNorm.result && reqNorm.result.base64) {
              memoryCache.set(normalized, reqNorm.result.base64);
              memoryCache.set(urlOrKey, reqNorm.result.base64);
              resolve(reqNorm.result.base64);
            } else {
              resolve(null);
            }
          };
          reqNorm.onerror = () => resolve(null);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });

    if (result) return result;
  } catch (err) {
    console.warn('[OfflineImageStore] Error in findCachedImage:', err);
  }

  return null;
}

/**
 * Cache a remote image locally into IndexedDB when fetched successfully
 */
export async function cacheRemoteImageLocally(url: string, base64OrBlobUrl: string): Promise<void> {
  if (!url || !base64OrBlobUrl) return;
  const normalized = normalizeUrlForCache(url) || url;
  
  await saveOfflineImage(normalized, base64OrBlobUrl);
  if (url !== normalized) {
    memoryCache.set(url, base64OrBlobUrl);
  }
}

/**
 * Resolves a URL to a real displayable URL.
 * If url is 'offline-pending:...', it returns the local base64 if cached, or null.
 */
export function resolveDisplayUrl(url?: string | null): { 
  displayUrl: string | null; 
  isOfflinePending: boolean; 
  hasOfflineData: boolean;
} {
  if (!url) {
    return { displayUrl: null, isOfflinePending: false, hasOfflineData: false };
  }

  if (isOfflinePendingUrl(url)) {
    const cachedBase64 = memoryCache.get(url);
    if (cachedBase64) {
      return { displayUrl: cachedBase64, isOfflinePending: true, hasOfflineData: true };
    }
    return { displayUrl: null, isOfflinePending: true, hasOfflineData: false };
  }

  return { displayUrl: url, isOfflinePending: false, hasOfflineData: false };
}

/**
 * Completely purges all stored offline images from IndexedDB and memory
 */
export async function clearAllOfflineImages(): Promise<void> {
  memoryCache.clear();
  try {
    const db = await getStoreDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('[OfflineImageStore] Error clearing all offline images:', err);
  }
}
