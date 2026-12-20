// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

// Mock Firestore and Network
const { mockBatchCommit, mockBatchSet, mockUpdateDoc, mockDoc, mockWriteBatch } = vi.hoisted(() => {
  const mockBatchCommit = vi.fn().mockResolvedValue(undefined);
  const mockBatchSet = vi.fn();
  const mockUpdateDoc = vi.fn().mockResolvedValue(undefined);
  const mockDoc = vi.fn((_db, coll, id) => ({ path: `${coll}/${id}`, id }));
  const mockWriteBatch = vi.fn(() => ({
    set: mockBatchSet,
    commit: mockBatchCommit,
    delete: vi.fn(),
    update: vi.fn()
  }));

  return { mockBatchCommit, mockBatchSet, mockUpdateDoc, mockDoc, mockWriteBatch };
});

vi.mock('../src/firebase', () => ({
  db: { type: 'mock-firestore' },
  auth: {
    currentUser: {
      uid: 'climber_offline_photo_user',
      getIdToken: vi.fn().mockResolvedValue('valid_firebase_token')
    }
  }
}));

vi.mock('firebase/firestore', () => ({
  doc: mockDoc,
  writeBatch: mockWriteBatch,
  getDoc: vi.fn().mockResolvedValue({ exists: () => true, data: () => ({ id: 'mock' }) }),
  updateDoc: mockUpdateDoc,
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
    addListener: vi.fn().mockImplementation((_event, _cb) => {
      return Promise.resolve({ remove: vi.fn() });
    })
  }
}));

let mockUploadShouldFail = false;
let mockCloudinaryCallCount = 0;
vi.mock('../src/utils/cloudinary', () => ({
  uploadToCloudinary: vi.fn().mockImplementation(async (base64: string) => {
    mockCloudinaryCallCount++;
    if (mockUploadShouldFail) {
      throw new Error('Cloudinary server unavailable / 503 error');
    }
    return `https://res.cloudinary.com/alpine/image/upload/v1700000000/photo_${Date.now()}.jpg`;
  })
}));

vi.mock('../src/utils/userStats', () => ({
  updateUserStats: vi.fn().mockResolvedValue(undefined)
}));

import {
  saveOfflineImage,
  getOfflineImage,
  deleteOfflineImage,
  clearAllOfflineImages,
  initOfflineImageStore,
  isOfflinePendingUrl
} from '../src/utils/offlineImageStore';
import {
  enqueueActivity,
  getOfflineQueue,
  syncOfflineQueue,
  clearOfflineQueue,
  isOnline
} from '../src/utils/offlineQueue';
import { assertNoBase64InDocument } from '../src/utils/fileValidation';
import { SafeImage } from '../src/components/SafeImage';

describe('Pruebas de Integración: Subida de fotos completamente offline', () => {
  const testUserId = 'climber_offline_photo_user';
  const sampleBase64 = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockNetworkConnected = false;
    mockUploadShouldFail = false;
    mockCloudinaryCallCount = 0;
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true, writable: true });
    await clearOfflineQueue();
    await clearAllOfflineImages();
    localStorage.clear();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    container = null;
    root = null;
    await clearOfflineQueue();
    await clearAllOfflineImages();
  });

  it('Requisito 1 & 3: Permite recortar/seleccionar una foto offline y la guarda en IndexedDB inmediatamente', async () => {
    const activityId = 'act-photo-001';
    const storageKey = 'offline-pending:' + activityId;

    // 1. Guardar la imagen en IndexedDB inmediatamente tras recortar/seleccionar
    await saveOfflineImage(storageKey, sampleBase64);

    // 2. Verificar que se encuentra persistida en IndexedDB
    const retrieved = await getOfflineImage(storageKey);
    expect(retrieved).toBe(sampleBase64);
    expect(isOfflinePendingUrl(storageKey)).toBe(true);
  });

  it('Requisito 4 & 10: Guarda la actividad con referencia "offline-pending" y NUNCA guarda base64 en Firestore', async () => {
    const activityId = 'act-photo-002';
    const localRef = 'offline-pending:' + activityId;

    // Guardar imagen en IndexedDB
    await saveOfflineImage(localRef, sampleBase64);

    const activityData = {
      id: activityId,
      userId: testUserId,
      name: 'Escalada en Peña Santa',
      type: 'Clásica',
      status: 'Logged',
      date: '2025-08-20',
      imageUrl: localRef, // Referencia local, no base64
      croquisUrl: '',
      performance: { distanceKm: 6.2, elevationGainM: 920 }
    };

    // Requisito 10: Nunca guardes base64 dentro de Firestore
    expect(() => assertNoBase64InDocument(activityData)).not.toThrow();

    // Requisito 4: Encola la actividad con la referencia offline-pending
    const queueId = await enqueueActivity(
      testUserId,
      'create',
      activityId,
      activityData,
      null,
      false,
      false,
      sampleBase64 // Se mantiene en el registro local de la cola para sincronización
    );

    expect(queueId).toBeDefined();

    const queue = await getOfflineQueue(testUserId);
    expect(queue.length).toBe(1);
    expect(queue[0].data.imageUrl).toBe(localRef);
    expect(queue[0].data.imageUrl.startsWith('data:')).toBe(false);
  });

  it('Requisito 5 & 6: Muestra la foto localmente tras guardar y muestra el indicador "Pendiente de subir"', async () => {
    const activityId = 'act-photo-003';
    const localRef = 'offline-pending:' + activityId;

    await saveOfflineImage(localRef, sampleBase64);

    await act(async () => {
      root?.render(
        <SafeImage
          src={localRef}
          alt="Foto de actividad offline"
          showOfflineBadge={true}
        />
      );
    });

    // Esperar resolución de hook
    await act(async () => {
      await new Promise(r => setTimeout(r, 60));
    });

    // Requisito 5: La foto local se renderiza
    const imgEl = container?.querySelector('img');
    expect(imgEl).not.toBeNull();
    expect(imgEl?.getAttribute('src')).toBe(sampleBase64);

    // Requisito 6: Indicador discreto "Pendiente de subir"
    const badge = container?.querySelector('[data-testid="offline-image-badge"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain('Pendiente de subir');
  });

  it('Requisito 7, 11: Persistencia tras recargar la aplicación (recarga)', async () => {
    const activityId = 'act-photo-004';
    const localRef = 'offline-pending:' + activityId;

    await saveOfflineImage(localRef, sampleBase64);

    // Simular recarga de página: re-inicializar el almacenamiento desde IndexedDB
    await initOfflineImageStore();

    const retrievedAfterReload = await getOfflineImage(localRef);
    expect(retrievedAfterReload).toBe(sampleBase64);

    // Renderizar tras recarga
    await act(async () => {
      root?.render(
        <SafeImage
          src={localRef}
          alt="Foto tras recarga"
          showOfflineBadge={true}
        />
      );
    });

    await act(async () => {
      await new Promise(r => setTimeout(r, 60));
    });

    const badge = container?.querySelector('[data-testid="offline-image-badge"]');
    expect(badge?.textContent).toContain('Pendiente de subir');
    const imgEl = container?.querySelector('img');
    expect(imgEl?.getAttribute('src')).toBe(sampleBase64);
  });

  it('Requisito 9 & 11: Manejo de reintento: Si la subida falla, mantiene la copia local y el estado de reintento', async () => {
    const activityId = 'act-photo-005';
    const localRef = 'offline-pending:' + activityId;

    await saveOfflineImage(localRef, sampleBase64);

    const activityData = {
      id: activityId,
      userId: testUserId,
      name: 'Actividad con fallo temporal de Cloudinary',
      imageUrl: localRef
    };

    await enqueueActivity(
      testUserId,
      'create',
      activityId,
      activityData,
      null,
      false,
      false,
      sampleBase64
    );

    // Conexión recuperada, pero el servidor de Cloudinary responde con error
    mockNetworkConnected = true;
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true, writable: true });
    mockUploadShouldFail = true;

    const syncSuccess = await syncOfflineQueue(testUserId);
    expect(syncSuccess).toBe(false);

    // Requisito 9: No se borra la copia local hasta que la subida sea confirmada
    const localCopy = await getOfflineImage(localRef);
    expect(localCopy).toBe(sampleBase64);

    // Estado en cola actualizado a failed con reintento programado
    const queue = await getOfflineQueue(testUserId);
    expect(queue.length).toBe(1);
    expect(queue[0].status).toBe('failed');
    expect(queue[0].retryCount).toBe(1);
    expect(queue[0].nextRetryAt).toBeGreaterThan(Date.now());
  });

  it('Requisito 7, 8 & 9: Al recuperar conexión, sube a Cloudinary, actualiza la actividad con la URL final y elimina la copia local', async () => {
    const activityId = 'act-photo-006';
    const localRef = 'offline-pending:' + activityId;

    await saveOfflineImage(localRef, sampleBase64);

    const activityData = {
      id: activityId,
      userId: testUserId,
      name: 'Subida exitosa de foto',
      imageUrl: localRef,
      status: 'Logged'
    };

    await enqueueActivity(
      testUserId,
      'create',
      activityId,
      activityData,
      null,
      false,
      false,
      sampleBase64
    );

    // Recuperar conexión y configurar Cloudinary funcionando
    mockNetworkConnected = true;
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true, writable: true });
    mockUploadShouldFail = false;

    // Sincronizar cola forzando reintento
    const syncSuccess = await syncOfflineQueue(testUserId, true);
    expect(syncSuccess).toBe(true);

    // Requisito 7: Subió a Cloudinary
    expect(mockCloudinaryCallCount).toBe(1);

    // Requisito 8: Actualizó con la URL definitiva (batch o updateDoc llamado)
    expect(mockBatchSet).toHaveBeenCalled();
    const batchSetCall = mockBatchSet.mock.calls.find(call => call[1]?.imageUrl?.includes('res.cloudinary.com'));
    expect(batchSetCall).toBeDefined();
    const finalUrl = batchSetCall[1].imageUrl;
    expect(finalUrl).toMatch(/^https:\/\/res\.cloudinary\.com\//);

    // Requisito 9: Elimina la copia local SOLO después de confirmar la subida
    const localCopyAfterUpload = await getOfflineImage(localRef);
    expect(localCopyAfterUpload).toBeNull();

    // Cola vacía
    const queue = await getOfflineQueue(testUserId);
    expect(queue.length).toBe(0);
  });
});
