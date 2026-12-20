// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';

const mockBackgroundSync = {
  isSyncing: false,
  isOnline: true,
  pendingCount: 0,
  syncSuccess: false,
  syncNow: vi.fn(),
  refresh: vi.fn(),
};

vi.mock('../src/hooks/useBackgroundSync', () => ({
  useBackgroundSync: () => mockBackgroundSync,
}));

vi.mock('../src/contexts/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'es',
    t: (key: string, def?: string) => def || key,
  }),
}));

vi.mock('../src/utils/haptics', () => ({
  triggerImpact: vi.fn(),
}));

import SyncStatusBar from '../src/components/SyncStatusBar';

describe('Global Sync Banners Verification (Two-Banner System)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBackgroundSync.isSyncing = false;
    mockBackgroundSync.isOnline = true;
    mockBackgroundSync.pendingCount = 0;
    mockBackgroundSync.syncSuccess = false;
  });

  it('Requirement 1: Pending banner appears after 500ms when online and pendingCount > 0', async () => {
    vi.useFakeTimers();
    const { createRoot } = await import('react-dom/client');
    const { act } = await import('react');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    mockBackgroundSync.pendingCount = 3;
    mockBackgroundSync.isOnline = true;

    await act(async () => {
      root.render(React.createElement(SyncStatusBar, { queueCount: 3, onOpenSyncModal: vi.fn() }));
    });

    // Before 500ms: not yet visible
    expect(container.innerHTML).not.toContain('3 cambios pendientes de sincronizar');

    // Advance 500ms
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    expect(container.innerHTML).toContain('3 cambios pendientes de sincronizar');
    expect(container.innerHTML).toContain('id="sync-status-pending-banner"');
    expect(container.innerHTML).toContain('cloud_upload');

    root.unmount();
    container.remove();
    vi.useRealTimers();
  });

  it('Requirement 1: Pending banner has static icon and strictly NO spinning sync icon or "Sincronizando..." after 500ms', async () => {
    vi.useFakeTimers();
    const { createRoot } = await import('react-dom/client');
    const { act } = await import('react');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    mockBackgroundSync.pendingCount = 2;
    mockBackgroundSync.isSyncing = true;
    mockBackgroundSync.isOnline = true;

    await act(async () => {
      root.render(React.createElement(SyncStatusBar, { queueCount: 2, onOpenSyncModal: vi.fn() }));
    });

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    expect(container.innerHTML).toContain('2 cambios pendientes de sincronizar');
    expect(container.innerHTML).not.toContain('animate-spin');
    expect(container.innerHTML).not.toContain('Sincronizando');
    expect(container.innerHTML).not.toContain('Guardando cambios');
    expect(container.innerHTML).toContain('cloud_upload');

    root.unmount();
    container.remove();
    vi.useRealTimers();
  });

  it('Requirement 1: Shows saved locally when offline', () => {
    mockBackgroundSync.pendingCount = 1;
    mockBackgroundSync.isOnline = false;
    const html = renderToString(React.createElement(SyncStatusBar, { queueCount: 1, onOpenSyncModal: vi.fn() }));

    expect(html).toContain('guardado localmente');
    expect(html).toContain('cloud_off');
    expect(html).not.toContain('animate-spin');
  });

  it('Requirement 1 & 2: Disappears when queue is empty on normal state (no banner on load)', () => {
    mockBackgroundSync.pendingCount = 0;
    mockBackgroundSync.syncSuccess = false;
    const html = renderToString(React.createElement(SyncStatusBar, { queueCount: 0, onOpenSyncModal: vi.fn() }));

    expect(html).not.toContain('sync-status-pending-banner');
    expect(html).not.toContain('sync-status-success-banner');
  });

  it('Requirement 2: Success banner appears after being offline for at least 3 seconds and sync completes, and auto-hides after 2s', async () => {
    vi.useFakeTimers();

    const { createRoot } = await import('react-dom/client');
    const { act } = await import('react');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // 1. Initially offline
    mockBackgroundSync.isOnline = false;
    mockBackgroundSync.pendingCount = 1;
    mockBackgroundSync.syncSuccess = false;

    await act(async () => {
      root.render(React.createElement(SyncStatusBar, { queueCount: 1, onOpenSyncModal: vi.fn() }));
    });

    // Advance time by 3.5 seconds while offline
    await act(async () => {
      vi.advanceTimersByTime(3500);
    });

    // 2. Reconnect and sync succeeds
    mockBackgroundSync.isOnline = true;
    mockBackgroundSync.pendingCount = 0;
    mockBackgroundSync.syncSuccess = true;

    await act(async () => {
      root.render(React.createElement(SyncStatusBar, { queueCount: 0, onOpenSyncModal: vi.fn() }));
    });

    expect(container.innerHTML).toContain('sync-status-success-banner');
    expect(container.innerHTML).toContain('Todo sincronizado');
    expect(container.innerHTML).toContain('check_circle');

    // Advance 2100ms
    await act(async () => {
      vi.advanceTimersByTime(2100);
    });

    expect(container.innerHTML).not.toContain('sync-status-success-banner');

    root.unmount();
    container.remove();
    vi.useRealTimers();
  });
});
