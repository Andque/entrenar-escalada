// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';

// Mocks for Firebase, Network, and OfflineQueue using vi.hoisted
const { mockAuth, mockGetOfflineQueue, mockSyncOfflineQueue, mockIsOnline } = vi.hoisted(() => {
  return {
    mockAuth: {
      currentUser: {
        uid: 'user_climber_123',
        getIdToken: vi.fn().mockResolvedValue('valid_firebase_id_token'),
      } as any,
    },
    mockGetOfflineQueue: vi.fn(),
    mockSyncOfflineQueue: vi.fn(),
    mockIsOnline: vi.fn(),
  };
});

vi.mock('../src/firebase', () => ({
  auth: mockAuth,
  db: {},
}));

vi.mock('../src/utils/offlineQueue', () => ({
  getOfflineQueue: (...args: any[]) => mockGetOfflineQueue(...args),
  syncOfflineQueue: (...args: any[]) => mockSyncOfflineQueue(...args),
  isOnline: (...args: any[]) => mockIsOnline(...args),
}));

vi.mock('@capacitor/network', () => ({
  Network: {
    getStatus: vi.fn().mockResolvedValue({ connected: true }),
    addListener: vi.fn().mockImplementation((event: string, callback: Function) => {
      return Promise.resolve({
        remove: vi.fn(),
      });
    }),
  },
}));

vi.mock('../src/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuth.currentUser,
  }),
}));

vi.mock('../src/contexts/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'es',
    t: (key: string, def?: string) => def || key,
  }),
}));

import {
  initBackgroundSync,
  cleanupBackgroundSync,
  executeBackgroundSync,
  revalidateSession,
  refreshPendingUploadsCount,
  getBackgroundSyncState,
  subscribeBackgroundSync,
  postMessageToSW,
  registerBackgroundSync,
  triggerManualSync,
} from '../src/services/backgroundSyncService';
import PendingUploadsIndicator from '../src/components/PendingUploadsIndicator';

const waitForCondition = async (fn: () => boolean | void, timeoutMs = 1500) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = fn();
      if (res !== false) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 25));
  }
  fn();
};

describe('Background Sync Service & Service Worker Messaging Suite', () => {
  const originalServiceWorker = navigator.serviceWorker;
  const originalOnLine = navigator.onLine;

  let mockController: { postMessage: ReturnType<typeof vi.fn> };
  let swMessageListeners: Function[] = [];

  beforeEach(() => {
    vi.clearAllMocks();

    mockController = {
      postMessage: vi.fn(),
    };

    swMessageListeners = [];

    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        controller: mockController,
        ready: Promise.resolve({
          sync: {
            register: vi.fn().mockResolvedValue(undefined),
          },
        }),
        addEventListener: vi.fn((event: string, listener: Function) => {
          if (event === 'message') swMessageListeners.push(listener);
        }),
        removeEventListener: vi.fn((event: string, listener: Function) => {
          swMessageListeners = swMessageListeners.filter((l) => l !== listener);
        }),
      },
      configurable: true,
      writable: true,
    });

    cleanupBackgroundSync();

    Object.defineProperty(navigator, 'onLine', {
      value: true,
      configurable: true,
      writable: true,
    });

    mockAuth.currentUser = {
      uid: 'user_climber_123',
      getIdToken: vi.fn().mockResolvedValue('valid_firebase_id_token'),
    };

    mockIsOnline.mockResolvedValue(true);
    mockGetOfflineQueue.mockResolvedValue([]);
    mockSyncOfflineQueue.mockResolvedValue(true);
  });

  afterEach(() => {
    cleanupBackgroundSync();
    Object.defineProperty(navigator, 'serviceWorker', {
      value: originalServiceWorker,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(navigator, 'onLine', {
      value: originalOnLine,
      configurable: true,
      writable: true,
    });
  });

  describe('Service Worker Messaging Protocol', () => {
    it('sends messages to the active Service Worker controller', () => {
      postMessageToSW('QUEUE_COUNT_UPDATE', { count: 3 });
      expect(mockController.postMessage).toHaveBeenCalledWith({
        type: 'QUEUE_COUNT_UPDATE',
        payload: { count: 3 },
      });
    });

    it('handles PENDING_UPLOADS_UPDATED message from Service Worker', () => {
      initBackgroundSync('user_climber_123');

      // Dispatch message from SW
      const messageEvent = new MessageEvent('message', {
        data: { type: 'PENDING_UPLOADS_UPDATED', count: 5 },
      });

      swMessageListeners.forEach((listener) => listener(messageEvent));

      const state = getBackgroundSyncState();
      expect(state.pendingCount).toBe(5);
    });

    it('triggers sync when receiving SW_ONLINE_SYNC_TRIGGER or SW_BACKGROUND_SYNC_TRIGGER', async () => {
      mockGetOfflineQueue.mockResolvedValue([
        { queueId: 1, userId: 'user_climber_123', status: 'pending', activityId: 'act_1' },
      ]);
      mockSyncOfflineQueue.mockResolvedValue(true);

      initBackgroundSync('user_climber_123');

      const messageEvent = new MessageEvent('message', {
        data: { type: 'SW_ONLINE_SYNC_TRIGGER' },
      });

      swMessageListeners.forEach((listener) => listener(messageEvent));

      await waitForCondition(() => {
        expect(mockSyncOfflineQueue).toHaveBeenCalledWith('user_climber_123');
      });
    });

    it('registers background sync tag with the Service Worker registration', async () => {
      const registered = await registerBackgroundSync();
      expect(registered).toBe(true);
    });
  });

  describe('Mandatory Rule 11: Session Revalidation', () => {
    it('successfully revalidates active session with Firebase Auth force-refresh', async () => {
      const valid = await revalidateSession('user_climber_123');
      expect(valid).toBe(true);
      expect(mockAuth.currentUser.getIdToken).toHaveBeenCalledWith(true);
    });

    it('fails session revalidation when user is not authenticated', async () => {
      mockAuth.currentUser = null;
      const valid = await revalidateSession('user_climber_123');
      expect(valid).toBe(false);
    });

    it('fails session revalidation on cross-user ID mismatch (Rule 4 check)', async () => {
      mockAuth.currentUser = {
        uid: 'attacker_user_456',
        getIdToken: vi.fn().mockResolvedValue('attacker_token'),
      };
      const valid = await revalidateSession('user_climber_123');
      expect(valid).toBe(false);
    });

    it('aborts background sync if token force-refresh rejects (expired or revoked session)', async () => {
      mockAuth.currentUser.getIdToken.mockRejectedValue(new Error('Firebase ID token revoked'));

      mockGetOfflineQueue.mockResolvedValue([
        { queueId: 1, userId: 'user_climber_123', status: 'pending', activityId: 'act_1' },
      ]);

      const result = await executeBackgroundSync('user_climber_123', 'test');
      expect(result).toBe(false);
      expect(mockSyncOfflineQueue).not.toHaveBeenCalled();

      const state = getBackgroundSyncState();
      expect(state.lastError).toContain('Sesión no válida o expirada');
    });
  });

  describe('Pushing Queued Activity Logs from IndexedDB to Firestore', () => {
    it('retrieves queued items, validates ownership, and flushes to Firestore', async () => {
      mockGetOfflineQueue
        .mockResolvedValueOnce([
          { queueId: 1, userId: 'user_climber_123', status: 'pending', activityId: 'act_1' },
          { queueId: 2, userId: 'user_climber_123', status: 'pending', activityId: 'act_2' },
        ])
        .mockResolvedValueOnce([]); // After sync, empty

      const result = await executeBackgroundSync('user_climber_123', 'online_restore');
      expect(result).toBe(true);
      expect(mockSyncOfflineQueue).toHaveBeenCalledWith('user_climber_123');

      const state = getBackgroundSyncState();
      expect(state.syncSuccess).toBe(true);
      expect(state.pendingCount).toBe(0);
      expect(mockController.postMessage).toHaveBeenCalledWith({
        type: 'SYNC_COMPLETED',
        payload: { remainingCount: 0 },
      });
    });

    it('pauses sync when device is offline and does not call Firestore', async () => {
      mockIsOnline.mockResolvedValue(false);

      const result = await executeBackgroundSync('user_climber_123', 'offline_check');
      expect(result).toBe(false);
      expect(mockSyncOfflineQueue).not.toHaveBeenCalled();

      const state = getBackgroundSyncState();
      expect(state.isOnline).toBe(false);
    });

    it('notifies Service Worker when window returns online and triggers sync', async () => {
      initBackgroundSync('user_climber_123');

      mockGetOfflineQueue.mockResolvedValue([
        { queueId: 1, userId: 'user_climber_123', status: 'pending', activityId: 'act_1' },
      ]);

      window.dispatchEvent(new Event('online'));

      expect(mockController.postMessage).toHaveBeenCalledWith({
        type: 'CLIENT_ONLINE_DETECTED',
        payload: undefined,
      });

      await waitForCondition(() => {
        expect(mockSyncOfflineQueue).toHaveBeenCalledWith('user_climber_123');
      });
    });
  });

  describe('UI Indicator: PendingUploadsIndicator Component', () => {
    it('renders nothing when pending count is 0 and not syncing', () => {
      const html = renderToString(React.createElement(PendingUploadsIndicator, { variant: 'banner' }));
      expect(html).toBe('');
    });

    it('displays pending uploads banner when items are queued in IndexedDB without spinning sync icon', async () => {
      mockGetOfflineQueue.mockResolvedValue([
        { queueId: 1, userId: 'user_climber_123', status: 'pending', activityId: 'act_1' },
        { queueId: 2, userId: 'user_climber_123', status: 'pending', activityId: 'act_2' },
      ]);

      await refreshPendingUploadsCount('user_climber_123');

      const html = renderToString(React.createElement(PendingUploadsIndicator, { variant: 'banner' }));

      expect(html).toContain('2 cambios pendientes de sincronizar');
      expect(html).not.toContain('animate-spin');
      expect(html).not.toContain('Sincronizando...');
    });

    it('displays compact badge with pending count in header', async () => {
      mockGetOfflineQueue.mockResolvedValue([
        { queueId: 1, userId: 'user_climber_123', status: 'pending', activityId: 'act_1' },
        { queueId: 2, userId: 'user_climber_123', status: 'pending', activityId: 'act_2' },
        { queueId: 3, userId: 'user_climber_123', status: 'pending', activityId: 'act_3' },
      ]);

      await refreshPendingUploadsCount('user_climber_123');

      const html = renderToString(React.createElement(PendingUploadsIndicator, { variant: 'compact' }));

      expect(html).toContain('3');
      expect(html).toContain('cloud_upload');
    });

    it('supports triggering manual sync from triggerManualSync', async () => {
      mockGetOfflineQueue.mockResolvedValue([
        { queueId: 1, userId: 'user_climber_123', status: 'pending', activityId: 'act_1' },
      ]);

      await refreshPendingUploadsCount('user_climber_123');

      const res = await triggerManualSync('user_climber_123');
      expect(res).toBe(true);
      expect(mockSyncOfflineQueue).toHaveBeenCalledWith('user_climber_123');
    });
  });
});
