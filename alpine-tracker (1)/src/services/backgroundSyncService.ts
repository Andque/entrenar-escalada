/**
 * Alpine Tracker - Background Sync Service
 * 
 * Orchestrates background synchronization using Service Worker messaging,
 * Background Sync API, session revalidation (Rule 11), and IndexedDB-to-Firestore syncing.
 * 
 * Strict Security Rules Enforced:
 * - Rule 1: No trust in unauthenticated client data for authorization.
 * - Rule 4: Verify resource ownership before syncing.
 * - Rule 11: Revalidate Firebase Auth session before executing sync.
 */

import { auth } from '../firebase';
import { Network } from '@capacitor/network';
import {
  getOfflineQueue,
  syncOfflineQueue,
  isOnline as checkNetworkOnline,
  OfflineQueueItem
} from '../utils/offlineQueue';

export interface BackgroundSyncState {
  isSyncing: boolean;
  isOnline: boolean;
  pendingCount: number;
  lastSyncTimestamp: number | null;
  lastError: string | null;
  syncSuccess: boolean;
}

export type BackgroundSyncSubscriber = (state: BackgroundSyncState) => void;

const SW_SYNC_TAG = 'alpine-sync-queue';

let currentUserId: string | null = null;
let isSyncing = false;
let networkListenerHandle: any = null;
let subscribers: Set<BackgroundSyncSubscriber> = new Set();
let initialized = false;

let currentState: BackgroundSyncState = {
  isSyncing: false,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  pendingCount: 0,
  lastSyncTimestamp: null,
  lastError: null,
  syncSuccess: false,
};

function updateState(partial: Partial<BackgroundSyncState>) {
  currentState = { ...currentState, ...partial };
  subscribers.forEach((subscriber) => {
    try {
      subscriber(currentState);
    } catch (e) {
      console.warn('[BackgroundSync] Error in subscriber callback:', e);
    }
  });
}

/**
 * Get current sync state snapshot
 */
export function getBackgroundSyncState(): BackgroundSyncState {
  return currentState;
}

/**
 * Subscribe to sync state updates
 */
export function subscribeBackgroundSync(subscriber: BackgroundSyncSubscriber): () => void {
  subscribers.add(subscriber);
  subscriber(currentState);
  return () => {
    subscribers.delete(subscriber);
  };
}

/**
 * Send message to active Service Worker controller
 */
export function postMessageToSW(type: string, payload?: any): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  const controller = navigator.serviceWorker.controller;
  if (controller) {
    try {
      controller.postMessage({ type, payload });
    } catch (e) {
      console.warn('[BackgroundSync] Error posting message to Service Worker:', e);
    }
  }
}

/**
 * Register background sync tag with the Service Worker registration
 */
export async function registerBackgroundSync(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false;

  try {
    const registration = await navigator.serviceWorker.ready;
    if ('sync' in registration) {
      await (registration as any).sync.register(SW_SYNC_TAG);
      console.log('[BackgroundSync] Registered background sync tag:', SW_SYNC_TAG);
      return true;
    }
  } catch (err) {
    console.warn('[BackgroundSync] Background Sync API registration failed (falling back to online listeners):', err);
  }
  return false;
}

/**
 * Rule 11 Enforcement: Revalidate Firebase Auth session before processing any sync.
 * Re-validates the ID token to ensure the session is active and not revoked.
 */
export async function revalidateSession(userId: string): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    console.warn('[BackgroundSync] Session revalidation failed: No authenticated user present.');
    return false;
  }

  if (currentUser.uid !== userId) {
    console.error('[BackgroundSync] Session revalidation failed: User ID mismatch (cross-user check).');
    return false;
  }

  try {
    // Force-refresh the ID token to verify with Firebase servers
    await currentUser.getIdToken(true);
    return true;
  } catch (err: any) {
    console.error('[BackgroundSync] Session revalidation failed: Token refresh error:', err?.message || err);
    return false;
  }
}

/**
 * Refresh and verify pending upload items count in IndexedDB
 */
export async function refreshPendingUploadsCount(userId: string): Promise<number> {
  try {
    const items = await getOfflineQueue(userId);
    // Count pending, syncing or failed items
    const count = items.filter(
      (item) => item.status === 'pending' || item.status === 'syncing' || item.status === 'failed'
    ).length;

    updateState({ pendingCount: count });
    postMessageToSW('QUEUE_COUNT_UPDATE', { count });
    return count;
  } catch (err) {
    console.warn('[BackgroundSync] Error refreshing pending queue count:', err);
    return currentState.pendingCount;
  }
}

/**
 * Executes background sync:
 * 1. Checks online connectivity
 * 2. Revalidates Firebase session (Rule 11)
 * 3. Verifies queued items ownership (Rule 4)
 * 4. Pushes queued activities from IndexedDB to Firestore
 * 5. Notifies Service Worker and UI subscribers
 */
export async function executeBackgroundSync(userId: string, triggerReason = 'auto'): Promise<boolean> {
  if (isSyncing) {
    console.log('[BackgroundSync] Sync already in progress, skipping duplicate invocation.');
    return false;
  }

  const online = await checkNetworkOnline();
  updateState({ isOnline: online });

  if (!online) {
    console.log('[BackgroundSync] Device is offline. Sync scheduled for when connection returns.');
    return false;
  }

  isSyncing = true;
  updateState({ isSyncing: true, lastError: null });

  try {
    // 1. Session Revalidation (Mandatory Rule 11)
    const sessionValid = await revalidateSession(userId);
    if (!sessionValid) {
      console.warn('[BackgroundSync] Sync aborted: Active session could not be revalidated.');
      updateState({
        isSyncing: false,
        lastError: 'Sesión no válida o expirada. Por favor vuelve a iniciar sesión para sincronizar.',
      });
      isSyncing = false;
      return false;
    }

    // 2. Fetch and check items in IndexedDB
    const queue = await getOfflineQueue(userId);
    if (queue.length === 0) {
      updateState({
        isSyncing: false,
        pendingCount: 0,
        syncSuccess: false,
      });
      postMessageToSW('SYNC_COMPLETED', { remainingCount: 0 });
      isSyncing = false;
      return true;
    }

    // 3. Verify resource ownership for all queued items (Rule 4)
    const validItems = queue.filter((item: OfflineQueueItem) => item.userId === userId);
    if (validItems.length !== queue.length) {
      console.warn('[BackgroundSync] Mismatched user items filtered out from sync.');
    }

    console.log(`[BackgroundSync] Pushing ${validItems.length} queued items to Firestore (reason: ${triggerReason})...`);

    // 4. Push queued activities to Firestore
    const syncResult = await syncOfflineQueue(userId);

    // 5. Query remaining count after sync
    const remainingCount = await refreshPendingUploadsCount(userId);

    updateState({
      isSyncing: false,
      pendingCount: remainingCount,
      lastSyncTimestamp: Date.now(),
      syncSuccess: syncResult && remainingCount === 0 && validItems.length > 0,
      lastError: remainingCount > 0 ? 'Algunos elementos no pudieron sincronizarse' : null,
    });

    postMessageToSW('SYNC_COMPLETED', { remainingCount });

    try {
      window.dispatchEvent(
        new CustomEvent('background-sync-completed', {
          detail: { userId, remainingCount, success: syncResult },
        })
      );
    } catch {}

    isSyncing = false;
    return syncResult;
  } catch (err: any) {
    console.error('[BackgroundSync] Unexpected error during background sync:', err);
    updateState({
      isSyncing: false,
      lastError: err?.message || 'Error durante la sincronización en segundo plano',
      syncSuccess: false,
    });
    isSyncing = false;
    return false;
  }
}

/**
 * Handle incoming messages from the Service Worker
 */
function handleServiceWorkerMessage(event: MessageEvent) {
  if (!event.data || !event.data.type) return;

  const { type, count, remainingCount } = event.data;

  switch (type) {
    case 'SW_BACKGROUND_SYNC_TRIGGER':
    case 'SW_ONLINE_SYNC_TRIGGER':
      console.log('[BackgroundSync] Received sync trigger from Service Worker:', type);
      if (currentUserId) {
        executeBackgroundSync(currentUserId, `sw_${type}`);
      }
      break;

    case 'PENDING_UPLOADS_UPDATED':
      if (typeof count === 'number') {
        updateState({ pendingCount: count });
      }
      break;

    case 'SYNC_COMPLETED':
      if (typeof remainingCount === 'number') {
        updateState({ pendingCount: remainingCount });
      }
      break;

    default:
      break;
  }
}

/**
 * Initialize background sync service for the current authenticated user
 */
export function initBackgroundSync(userId: string): void {
  if (currentUserId === userId && initialized) {
    return;
  }

  currentUserId = userId;
  initialized = true;

  // Refresh initial pending count from IndexedDB
  refreshPendingUploadsCount(userId);

  // Register Service Worker background sync tag
  registerBackgroundSync();

  // Listen for Service Worker messages
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
    navigator.serviceWorker.removeEventListener?.('message', handleServiceWorkerMessage);
    navigator.serviceWorker.addEventListener?.('message', handleServiceWorkerMessage);
  }

  // Window online/offline event listeners
  const handleWindowOnline = () => {
    console.log('[BackgroundSync] Window online event detected.');
    updateState({ isOnline: true });
    postMessageToSW('CLIENT_ONLINE_DETECTED');
    if (currentUserId) {
      executeBackgroundSync(currentUserId, 'window_online');
    }
  };

  const handleWindowOffline = () => {
    console.log('[BackgroundSync] Window offline event detected.');
    updateState({ isOnline: false });
  };

  window.removeEventListener('online', handleWindowOnline);
  window.removeEventListener('offline', handleWindowOffline);
  window.addEventListener('online', handleWindowOnline);
  window.addEventListener('offline', handleWindowOffline);

  // Capacitor Network change listener
  if (networkListenerHandle) {
    try {
      networkListenerHandle.then((h: any) => h.remove());
    } catch {}
  }

  networkListenerHandle = Network.addListener('networkStatusChange', (status) => {
    updateState({ isOnline: status.connected });
    if (status.connected) {
      console.log('[BackgroundSync] Network connected (Capacitor). Triggering sync...');
      postMessageToSW('CLIENT_ONLINE_DETECTED');
      if (currentUserId) {
        executeBackgroundSync(currentUserId, 'capacitor_network_connected');
      }
    }
  });

  // Listen for local offline queue modifications
  const handleQueueUpdated = () => {
    if (currentUserId) {
      refreshPendingUploadsCount(currentUserId);
      registerBackgroundSync();
      // Start syncing immediately after an online write adds a queue item.
      void checkNetworkOnline().then((online) => {
        if (online && currentUserId) {
          executeBackgroundSync(currentUserId, 'queue_updated');
        }
      });
    }
  };
  window.addEventListener('offline-queue-updated', handleQueueUpdated);

  // Attempt initial sync if online
  checkNetworkOnline().then((online) => {
    updateState({ isOnline: online });
    if (online && currentUserId) {
      executeBackgroundSync(currentUserId, 'initial_startup');
    }
  });
}

/**
 * Manually trigger a background sync for the user
 */
export async function triggerManualSync(userId?: string): Promise<boolean> {
  const targetId = userId || currentUserId;
  if (!targetId) {
    console.warn('[BackgroundSync] Cannot trigger manual sync: No user ID provided.');
    return false;
  }
  postMessageToSW('REQUEST_SYNC_NOW');
  return executeBackgroundSync(targetId, 'manual_trigger');
}

/**
 * Cleanup background sync listeners on user logout or unmount
 */
export function cleanupBackgroundSync(): void {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
    navigator.serviceWorker.removeEventListener?.('message', handleServiceWorkerMessage);
  }

  if (networkListenerHandle) {
    try {
      networkListenerHandle.then((h: any) => h.remove());
    } catch {}
    networkListenerHandle = null;
  }

  currentUserId = null;
  initialized = false;
  isSyncing = false;
  updateState({
    isSyncing: false,
    pendingCount: 0,
    lastError: null,
  });
}
