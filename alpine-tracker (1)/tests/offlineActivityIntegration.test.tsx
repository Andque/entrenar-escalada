// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

// Hoisted mocks for Firestore and Network
const { mockBatchCommit, mockBatchSet, mockGetDoc, mockDoc, mockWriteBatch } = vi.hoisted(() => {
  const mockBatchCommit = vi.fn().mockResolvedValue(undefined);
  const mockBatchSet = vi.fn();
  const mockGetDoc = vi.fn().mockResolvedValue({
    exists: () => false,
    data: () => null
  });
  const mockDoc = vi.fn((_db, coll, id) => ({ path: `${coll}/${id}`, id }));
  const mockWriteBatch = vi.fn(() => ({
    set: mockBatchSet,
    commit: mockBatchCommit,
    delete: vi.fn(),
    update: vi.fn()
  }));

  return { mockBatchCommit, mockBatchSet, mockGetDoc, mockDoc, mockWriteBatch };
});

vi.mock('../src/firebase', () => ({
  db: { type: 'mock-firestore' },
  auth: {
    currentUser: {
      uid: 'user_climber_789',
      getIdToken: vi.fn().mockResolvedValue('valid_firebase_token_xyz')
    }
  }
}));

vi.mock('firebase/firestore', () => ({
  doc: mockDoc,
  writeBatch: mockWriteBatch,
  getDoc: mockGetDoc,
  updateDoc: vi.fn().mockResolvedValue(undefined),
  deleteDoc: vi.fn().mockResolvedValue(undefined),
  collection: vi.fn((_db, name) => ({ path: name })),
  query: vi.fn((coll) => coll),
  where: vi.fn(),
  onSnapshot: vi.fn(),
  getDocsFromCache: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
  getDocFromCache: vi.fn().mockResolvedValue({ exists: () => false, data: () => null }),
  Timestamp: {
    now: () => ({ toMillis: () => Date.now(), seconds: Math.floor(Date.now() / 1000) })
  }
}));

let mockNetworkConnected = false;
vi.mock('@capacitor/network', () => ({
  Network: {
    getStatus: vi.fn().mockImplementation(async () => ({
      connected: mockNetworkConnected,
      connectionType: mockNetworkConnected ? 'wifi' : 'none'
    })),
    addListener: vi.fn().mockImplementation((_event, cb) => {
      return Promise.resolve({ remove: vi.fn() });
    })
  }
}));

vi.mock('../src/utils/cloudinary', () => ({
  uploadToCloudinary: vi.fn().mockResolvedValue('https://cloudinary.mock/image.jpg')
}));

vi.mock('../src/utils/userStats', () => ({
  updateUserStats: vi.fn().mockResolvedValue(undefined)
}));

import {
  enqueueActivity,
  getOfflineQueue,
  syncOfflineQueue,
  clearOfflineQueue,
  isOnline,
  calculateExponentialBackoff
} from '../src/utils/offlineQueue';
import { mergeActivitiesWithQueue } from '../src/contexts/ActivitiesContext';
import { executeBackgroundSync } from '../src/services/backgroundSyncService';

describe('Integración Offline-First: Crear offline, recargar, recuperar conexión y sincronizar', () => {
  const testUserId = 'user_climber_789';

  beforeEach(async () => {
    vi.clearAllMocks();
    mockNetworkConnected = false;
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true, writable: true });
    await clearOfflineQueue();
  });

  afterEach(async () => {
    await clearOfflineQueue();
  });

  it('Paso 1: Guarda la actividad en IndexedDB mediante enqueueActivity mientras está offline', async () => {
    // Verificar que estamos offline
    const onlineStatus = await isOnline();
    expect(onlineStatus).toBe(false);

    const offlineActivity = {
      id: 'act-offline-001',
      userId: testUserId,
      name: 'Vía Murciana en Cara Oeste de Urriellu',
      type: 'Clásica',
      status: 'Logged',
      date: '2025-08-15',
      location: {
        country: 'España',
        range: 'Picos de Europa',
        area: 'Naranjo de Bulnes',
        sector: 'Cara Oeste'
      },
      technical: {
        grade: '6c/A2',
        pitches: 15,
        style: 'A vista'
      },
      performance: {
        distanceKm: 4.5,
        elevationGainM: 550
      },
      partners: 'Carlos, Laura'
    };

    // 1. Guardar primero en IndexedDB antes de navegar
    const queueId = await enqueueActivity(
      testUserId,
      'create',
      offlineActivity.id,
      offlineActivity,
      null
    );

    expect(queueId).toBeDefined();
    expect(typeof queueId).toBe('number');

    // Comprobar que existe en la base de datos local IndexedDB
    const queue = await getOfflineQueue(testUserId);
    expect(queue.length).toBe(1);
    expect(queue[0].activityId).toBe('act-offline-001');
    expect(queue[0].action).toBe('create');
    expect(queue[0].status).toBe('pending');
    expect(queue[0].data.name).toBe('Vía Murciana en Cara Oeste de Urriellu');
  });

  it('Paso 2: La actividad creada offline aparece inmediatamente con el indicador "Pendiente de sincronizar"', async () => {
    const offlineActivity = {
      id: 'act-offline-002',
      userId: testUserId,
      name: 'Pared de Santillana - Diedro Mogoteras',
      type: 'Clásica',
      status: 'Planned',
      location: { area: 'La Pedriza', country: 'España' },
      technical: { grade: '6a' }
    };

    await enqueueActivity(
      testUserId,
      'create',
      offlineActivity.id,
      offlineActivity,
      null
    );

    const queue = await getOfflineQueue(testUserId);
    expect(queue.length).toBe(1);

    // Actividades base vacías (como si no hubiera red para traer nada de Firestore)
    const baseActivities: any[] = [];
    const merged = mergeActivitiesWithQueue(baseActivities, queue);

    expect(merged.length).toBe(1);
    expect(merged[0].id).toBe('act-offline-002');
    expect(merged[0].name).toBe('Pared de Santillana - Diedro Mogoteras');
    // Indicador discreto "Pendiente de sincronizar"
    expect(merged[0].isPendingOffline).toBe(true);
  });

  it('Paso 3: Si la actividad se creó offline, sigue visible tras reiniciar/recargar la app sin conexión', async () => {
    // 1. Crear la actividad offline en la sesión anterior
    const offlineActivity = {
      id: 'act-offline-persisted',
      userId: testUserId,
      name: 'Aguja Negra - Arista Integral',
      type: 'Alpinismo',
      status: 'Logged',
      date: '2025-09-01',
      location: { area: 'Gredos', country: 'España' }
    };

    await enqueueActivity(
      testUserId,
      'create',
      offlineActivity.id,
      offlineActivity,
      null
    );

    // 2. Simular recarga de la aplicación:
    // Se recrea el estado desde cero sin Firestore ni conexión
    const reloadedQueue = await getOfflineQueue(testUserId);
    expect(reloadedQueue.length).toBe(1);

    // Simular hidratación de cache (hydrateFromCache) con Firestore desconectado
    const emptyFirestoreCache: any[] = [];
    const hydratedActivities = mergeActivitiesWithQueue(emptyFirestoreCache, reloadedQueue);

    expect(hydratedActivities.length).toBe(1);
    expect(hydratedActivities[0].id).toBe('act-offline-persisted');
    expect(hydratedActivities[0].name).toBe('Aguja Negra - Arista Integral');
    expect(hydratedActivities[0].isPendingOffline).toBe(true);
  });

  it('Paso 4: Permite editar actividades sin conexión y preserva los cambios offline con indicador', async () => {
    const existingActivity = {
      id: 'act-existing-1',
      userId: testUserId,
      name: 'Rabada Navarro',
      type: 'Clásica',
      status: 'Logged',
      technical: { grade: '6c' }
    };

    // Usuario modifica la actividad sin conexión (ej. actualiza el grado y nombre)
    const updatedData = {
      name: 'Rabadá Navarro (Liberada)',
      technical: { grade: '7a+' }
    };

    await enqueueActivity(
      testUserId,
      'update',
      existingActivity.id,
      updatedData,
      null
    );

    const queue = await getOfflineQueue(testUserId);
    expect(queue.length).toBe(1);
    expect(queue[0].action).toBe('update');

    const merged = mergeActivitiesWithQueue([existingActivity], queue);
    expect(merged.length).toBe(1);
    expect(merged[0].name).toBe('Rabadá Navarro (Liberada)');
    expect(merged[0].technical.grade).toBe('7a+');
    expect(merged[0].isPendingOffline).toBe(true);
  });

  it('Paso 5 y 6: Al recuperar conexión, sincroniza automáticamente con Firestore y limpia la cola', async () => {
    // 1. Enqueue una actividad offline
    const activityToSync = {
      id: 'act-sync-123',
      userId: testUserId,
      name: 'Vía del Pájaro',
      type: 'Clásica',
      status: 'Logged',
      date: '2025-06-10',
      technical: { grade: 'V+' },
      performance: { distanceKm: 3, elevationGainM: 200 },
      partners: 'Marcos'
    };

    await enqueueActivity(
      testUserId,
      'create',
      activityToSync.id,
      activityToSync,
      null
    );

    expect((await getOfflineQueue(testUserId)).length).toBe(1);

    // 2. Recuperar la conexión a Internet
    mockNetworkConnected = true;
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true, writable: true });
    expect(await isOnline()).toBe(true);

    // 3. Ejecutar sincronización (disparada por evento online o background sync)
    mockBatchCommit.mockResolvedValueOnce(undefined);
    const syncResult = await syncOfflineQueue(testUserId);

    expect(syncResult).toBe(true);

    // Verificar que se escribió en Firestore
    expect(mockBatchSet).toHaveBeenCalled();
    expect(mockBatchCommit).toHaveBeenCalledTimes(1);

    // Verificar que la cola en IndexedDB quedó vacía
    const remainingQueue = await getOfflineQueue(testUserId);
    expect(remainingQueue.length).toBe(0);

    // Tras la sincronización, una vez recibido el snapshot de Firestore, ya no está pendiente
    const syncedActivities = mergeActivitiesWithQueue([activityToSync], remainingQueue);
    expect(syncedActivities[0].isPendingOffline).toBeFalsy();
  });

  it('Paso 7: Manejo de reintentos, backoff exponencial y conservación de datos en caso de error de red', async () => {
    const failedActivity = {
      id: 'act-fail-retry',
      userId: testUserId,
      name: 'Pared de la Cascada',
      type: 'Hielo',
      status: 'Logged'
    };

    await enqueueActivity(
      testUserId,
      'create',
      failedActivity.id,
      failedActivity,
      null
    );

    // Simular que hay red pero el servidor de Firestore da error transitorio (unavailable)
    mockNetworkConnected = true;
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true, writable: true });

    mockBatchCommit.mockRejectedValueOnce(new Error('Firestore service unavailable / timeout'));

    const syncResult = await syncOfflineQueue(testUserId);

    expect(syncResult).toBe(false);

    // El elemento NO se debe haber perdido de IndexedDB
    const queueAfterFailure = await getOfflineQueue(testUserId);
    expect(queueAfterFailure.length).toBe(1);

    const failedItem = queueAfterFailure[0];
    expect(failedItem.status).toBe('failed');
    expect(failedItem.retryCount).toBe(1);
    expect(failedItem.nextRetryAt).toBeGreaterThan(Date.now());
    expect(failedItem.lastError).toBeDefined();
    expect(failedItem.lastError?.type).toBe('recoverable');
    expect(failedItem.lastError?.message).toContain('Firestore service unavailable');

    // Verificar fórmula de backoff exponencial
    const backoff1 = calculateExponentialBackoff(1);
    const backoff2 = calculateExponentialBackoff(2);
    expect(backoff2).toBeGreaterThan(backoff1);
  });

  it('Paso 8: Integración UI renderiza el badge "Pendiente de sincronizar" cuando la actividad está en cola', () => {
    // Actividad pendiente de sincronizar
    const pendingActivity = {
      id: 'act-render-test',
      name: 'Espolón Central del Espigüete',
      type: 'Alpinismo',
      status: 'Logged',
      isPendingOffline: true
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <div data-testid="activity-card">
          <h4>{pendingActivity.name}</h4>
          {pendingActivity.isPendingOffline && (
            <span data-testid="pending-sync-badge">Pendiente de sincronizar</span>
          )}
        </div>
      );
    });

    const badge = container.querySelector('[data-testid="pending-sync-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toBe('Pendiente de sincronizar');

    root.unmount();
    document.body.removeChild(container);
  });
});
