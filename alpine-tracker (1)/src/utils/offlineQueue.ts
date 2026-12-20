import { db, auth } from '../firebase';
import { doc, writeBatch, updateDoc, getDoc } from 'firebase/firestore';
import { uploadToCloudinary } from './cloudinary';
import { checkFirestoreQuotaError } from './firestoreError';
import { syncToGoogleSheets } from './googleSheetsSync';
import { Network } from '@capacitor/network';
import { saveOfflineImage, deleteOfflineImage, getOfflineImage } from './offlineImageStore';
import { assertNoBase64InDocument } from './fileValidation';
import { updateUserStats } from './userStats';
import { sanitizeForFirestore } from './activityUtils';
import { parseGpxStringToPoints } from './gpxUtils';

export function removeUndefinedDeep(value: any): any {
  if (Array.isArray(value)) {
    return value.map(removeUndefinedDeep);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .map(([key, v]) => [key, removeUndefinedDeep(v)])
    );
  }

  return value;
}

export type OfflineErrorType = 'recoverable' | 'permission_denied' | 'invalid_data' | 'quota_exceeded' | 'conflict';

export interface OfflineQueueError {
  message: string;
  code?: string;
  type: OfflineErrorType;
  timestamp: number;
}

export interface OfflineQueueItem {
  queueId?: number; // Auto-incremented in IndexedDB
  operationId: string; // Unique idempotency ID (UUID)
  userId: string;
  action: 'create' | 'update' | 'delete';
  activityId: string;
  data: any;
  gpxTrack: any[] | null;
  timestamp: number;
  retryCount: number;
  nextRetryAt: number;
  status: 'pending' | 'syncing' | 'failed' | 'conflict';
  lastError?: OfflineQueueError;
  baseRevision?: number;
  remoteConflictData?: any;
  firestoreSynced?: boolean;
  sheetsSynced?: boolean;
  offlineImageBase64?: string;
  offlineReceiptImageBase64?: string;
  offlineCroquisImageBase64?: string;
  dataType?: 'activity' | 'gear' | 'guide' | 'pack';
}

const DB_NAME = 'AlpineOfflineQueueDB';
const STORE_NAME = 'activityQueue';
const DB_VERSION = 2; // Incremented for new indexes & attributes

let dbPromise: Promise<IDBDatabase> | null = null;

export async function isOnline(): Promise<boolean> {
  try {
    const status = await Network.getStatus();
    return status.connected;
  } catch (e) {
    return navigator.onLine;
  }
}

/**
 * Generates a unique UUID v4 string for operation idempotency
 */
export function generateOperationId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'op_' + Date.now() + '_' + Math.random().toString(36).substring(2, 11);
}

/**
 * Calculates exponential backoff with random jitter
 */
export function calculateExponentialBackoff(retryCount: number, baseMs = 1000, maxMs = 60000, jitter = 0.3): number {
  const exponential = Math.min(maxMs, baseMs * Math.pow(2, Math.min(retryCount, 6)));
  const jitterRange = exponential * jitter;
  const randomizedJitter = (Math.random() * 2 - 1) * jitterRange;
  return Math.max(baseMs, Math.round(exponential + randomizedJitter));
}

export function getQueueDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const dbInstance = request.result;
      if (!dbInstance.objectStoreNames.contains(STORE_NAME)) {
        const store = dbInstance.createObjectStore(STORE_NAME, { keyPath: 'queueId', autoIncrement: true });
        store.createIndex('userId', 'userId', { unique: false });
        store.createIndex('activityId', 'activityId', { unique: false });
        store.createIndex('status', 'status', { unique: false });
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
 * Enqueue a new/edited/deleted activity for robust offline synchronization
 */
export async function enqueueActivity(
  userId: string,
  action: 'create' | 'update' | 'delete',
  activityId: string,
  data: any,
  gpxTrack: any[] | null,
  firestoreSynced = false,
  sheetsSynced = false,
  offlineImageBase64?: string,
  offlineReceiptImageBase64?: string,
  offlineCroquisImageBase64?: string,
  options?: {
    baseRevision?: number;
    operationId?: string;
    dataType?: 'activity' | 'gear' | 'guide' | 'pack';
  }
): Promise<number> {
  const fileStoreDb = await getQueueDB();
  const operationId = options?.operationId || generateOperationId();

  return new Promise<number>((resolve, reject) => {
    const transaction = fileStoreDb.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    const item: OfflineQueueItem = {
      operationId,
      userId,
      action,
      activityId,
      data: data ? { ...data, operationId } : { id: activityId, operationId },
      gpxTrack,
      timestamp: Date.now(),
      retryCount: 0,
      nextRetryAt: Date.now(),
      status: 'pending',
      baseRevision: options?.baseRevision ?? (data?.revision || 1),
      firestoreSynced,
      sheetsSynced,
      offlineImageBase64,
      offlineReceiptImageBase64,
      offlineCroquisImageBase64,
      dataType: options?.dataType || (data ? (data.dataType || 'activity') : 'activity')
    };

    // Store in offline image memory and IndexedDB store immediately
    const imgKey = (item.dataType === 'gear') ? 'offline-pending-gear-img:' + activityId : 'offline-pending:' + activityId;
    if (offlineImageBase64) {
      saveOfflineImage(imgKey, offlineImageBase64).catch(e => console.warn(e));
    }
    if (offlineReceiptImageBase64) {
      saveOfflineImage('offline-pending-gear-receipt:' + activityId, offlineReceiptImageBase64).catch(e => console.warn(e));
    }
    if (offlineCroquisImageBase64) {
      saveOfflineImage('offline-pending-croquis:' + activityId, offlineCroquisImageBase64).catch(e => console.warn(e));
    }

    const req = store.add(item);
    req.onsuccess = () => {
      try {
        window.dispatchEvent(new CustomEvent('offline-queue-updated', { detail: { action, activityId } }));
      } catch {}
      resolve(req.result as number);
    };
    req.onerror = () => {
      reject(req.error);
    };
  });
}

/**
 * Retrieve all pending activities in the queue for a given user
 */
export async function getOfflineQueue(userId: string): Promise<OfflineQueueItem[]> {
  const fileStoreDb = await getQueueDB();
  return new Promise<OfflineQueueItem[]>((resolve, reject) => {
    const transaction = fileStoreDb.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const req = store.getAll();

    req.onsuccess = () => {
      const allItems: OfflineQueueItem[] = req.result || [];
      const userItems = allItems.filter(item => item.userId === userId);
      // Sort oldest first to maintain correct sequence of edits
      userItems.sort((a, b) => a.timestamp - b.timestamp);
      resolve(userItems);
    };

    req.onerror = () => {
      reject(req.error);
    };
  });
}

/**
 * Dequeue (delete) an operation from the local queue on successful save
 */
export async function dequeueActivity(queueId: number): Promise<void> {
  const fileStoreDb = await getQueueDB();
  return new Promise<void>((resolve, reject) => {
    const transaction = fileStoreDb.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const req = store.delete(queueId);

    req.onsuccess = () => {
      try {
        window.dispatchEvent(new CustomEvent('offline-queue-updated', { detail: { action: 'dequeue', queueId } }));
      } catch {}
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

/**
 * Update an offline queue item
 */
export async function updateQueueItem(item: OfflineQueueItem): Promise<void> {
  if (item.queueId === undefined) return;
  const fileStoreDb = await getQueueDB();
  return new Promise<void>((resolve, reject) => {
    const transaction = fileStoreDb.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const putReq = store.put(item);
    putReq.onsuccess = () => resolve();
    putReq.onerror = () => reject(putReq.error);
  });
}

/**
 * Remove an activity from the local queue entirely (e.g. if the user deleted it)
 */
export async function removeActivityFromQueue(activityId: string): Promise<void> {
  deleteOfflineImage('offline-pending:' + activityId).catch(() => {});
  deleteOfflineImage('offline-pending-croquis:' + activityId).catch(() => {});
  deleteOfflineImage('offline-pending-gear-img:' + activityId).catch(() => {});
  deleteOfflineImage('offline-pending-gear-receipt:' + activityId).catch(() => {});

  const fileStoreDb = await getQueueDB();
  return new Promise<void>((resolve, reject) => {
    const transaction = fileStoreDb.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const req = store.getAll();

    transaction.oncomplete = () => {
      try {
        window.dispatchEvent(new CustomEvent('offline-queue-updated', { detail: { action: 'remove', activityId } }));
      } catch {}
      resolve();
    };
    transaction.onerror = () => reject(transaction.error);

    req.onsuccess = () => {
      const allItems: OfflineQueueItem[] = req.result || [];
      const targets = allItems.filter(item => item.activityId === activityId);
      for (const item of targets) {
        if (item.queueId !== undefined) {
          store.delete(item.queueId);
        }
      }
    };

    req.onerror = () => {
      reject(req.error);
    };
  });
}

/**
 * Merges local and remote activity fields intelligently
 */
export function mergeActivityFields(local: any, remote: any, strategy: 'keep_local' | 'keep_remote' | 'smart_merge'): any {
  if (strategy === 'keep_local') {
    return {
      ...remote,
      ...local,
      revision: Math.max(local.revision || 1, remote.revision || 1) + 1,
      updatedAt: new Date().toISOString()
    };
  }

  if (strategy === 'keep_remote') {
    return { ...remote };
  }

  // smart_merge strategy
  const merged = { ...remote, ...local };

  // Combine climbing styles if both have them
  if (Array.isArray(local.climbingStyles) && Array.isArray(remote.climbingStyles)) {
    merged.climbingStyles = Array.from(new Set([...remote.climbingStyles, ...local.climbingStyles]));
  }

  // Prefer the non-empty comments or concatenate if distinct
  if (local.comment && remote.comment && local.comment !== remote.comment) {
    merged.comment = `${remote.comment}\n---\n[Edición Offline]: ${local.comment}`;
  } else {
    merged.comment = local.comment || remote.comment;
  }

  // Preserve whichever has richer GPX track
  if (remote.gpxTrack && (!local.gpxTrack || local.gpxTrack.length === 0)) {
    merged.gpxTrack = remote.gpxTrack;
  }

  merged.revision = Math.max(local.revision || 1, remote.revision || 1) + 1;
  merged.updatedAt = new Date().toISOString();

  return merged;
}

/**
 * Resolves a queue conflict using the specified strategy and updates the queue item for immediate sync
 */
export async function resolveQueueConflict(
  queueId: number,
  strategy: 'keep_local' | 'keep_remote' | 'smart_merge'
): Promise<void> {
  const fileStoreDb = await getQueueDB();
  return new Promise<void>((resolve, reject) => {
    const transaction = fileStoreDb.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const getReq = store.get(queueId);

    getReq.onsuccess = async () => {
      const item = getReq.result as OfflineQueueItem;
      if (!item) return resolve();

      if (strategy === 'keep_remote') {
        // Discard local change
        store.delete(queueId);
        resolve();
        return;
      }

      const mergedData = mergeActivityFields(item.data, item.remoteConflictData || {}, strategy);
      item.data = mergedData;
      item.status = 'pending';
      item.retryCount = 0;
      item.nextRetryAt = Date.now();
      delete item.remoteConflictData;
      delete item.lastError;

      const putReq = store.put(item);
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
    };

    getReq.onerror = () => reject(getReq.error);
  });
}

/**
 * Retries a failed or conflict item immediately
 */
export async function retryFailedQueueItem(queueId: number): Promise<void> {
  const fileStoreDb = await getQueueDB();
  return new Promise<void>((resolve, reject) => {
    const transaction = fileStoreDb.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const getReq = store.get(queueId);

    getReq.onsuccess = () => {
      const item = getReq.result as OfflineQueueItem;
      if (item) {
        item.status = 'pending';
        item.retryCount = 0;
        item.nextRetryAt = Date.now();
        delete item.lastError;
        const putReq = store.put(item);
        putReq.onsuccess = () => resolve();
        putReq.onerror = () => reject(putReq.error);
      } else {
        resolve();
      }
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

/**
 * Helper to ensure Firebase Auth session is ready and valid before sending writes to Firestore.
 */
async function ensureAuthenticatedUser(): Promise<string | null> {
  let currentUser = auth.currentUser;
  if (!currentUser && typeof (auth as any).authStateReady === 'function') {
    try {
      await Promise.race([
        (auth as any).authStateReady(),
        new Promise(res => setTimeout(res, 2000))
      ]);
      currentUser = auth.currentUser;
    } catch {}
  }
  if (currentUser) {
    try {
      await currentUser.getIdToken();
    } catch (tokenErr) {
      console.warn('[OfflineQueue] Token check notice:', tokenErr);
    }
    return currentUser.uid;
  }
  return null;
}

/**
 * Process the offline queue using Firestore batches, exponential backoff, and robust error classification.
 */
let isSyncing = false;

export async function syncOfflineQueue(userId: string, force = false): Promise<boolean> {
  if (isSyncing) return false;
  isSyncing = true;

  try {
    const queue = await getOfflineQueue(userId);
    if (queue.length === 0) {
      isSyncing = false;
      return true;
    }

    const authUid = await ensureAuthenticatedUser();
    const effectiveUserId = authUid || userId;
    if (!effectiveUserId) {
      console.warn('[OfflineQueue] No authenticated user detected. Pausing sync.');
      isSyncing = false;
      return false;
    }

    const now = Date.now();
    const webhookUrl = localStorage.getItem('googleSheetsWebhookUrl');

    for (const item of queue) {
      // If item is in conflict state, skip until resolved by user
      if (item.status === 'conflict') {
        continue;
      }

      // Check exponential backoff schedule
      if (!force && item.nextRetryAt > now && item.status === 'failed') {
        continue;
      }

      // Check network connectivity
      const online = await isOnline();
      if (!online) {
        console.warn('[OfflineQueue] Network offline. Pausing sync queue.');
        isSyncing = false;
        return false;
      }

      item.status = 'syncing';
      await updateQueueItem(item);

      const collName = item.dataType === 'gear' ? 'gear' : (item.dataType === 'guide' ? 'guides' : (item.dataType === 'pack' ? 'packs' : 'activities'));

      // Helper for uploading pending offline images
      const uploadPendingImageField = async (
        fieldName: 'imageUrl' | 'receiptImageUrl' | 'croquisUrl',
        base64Key: 'offlineImageBase64' | 'offlineReceiptImageBase64' | 'offlineCroquisImageBase64',
        storeKeyPrefix: string
      ) => {
        let base64Data = item[base64Key];
        const imgKey = (fieldName === 'imageUrl' && item.dataType === 'gear')
          ? 'offline-pending-gear-img:' + item.activityId
          : `${storeKeyPrefix}:${item.activityId}`;

        if (!base64Data) {
          base64Data = (await getOfflineImage(imgKey)) || undefined;
        }
        if (!base64Data && item.data && typeof item.data[fieldName] === 'string' && item.data[fieldName].startsWith('data:')) {
          base64Data = item.data[fieldName];
        }
        if (!base64Data) return;

        try {
          const cloudinaryUrl = await uploadToCloudinary(base64Data);
          if (cloudinaryUrl) {
            item.data[fieldName] = cloudinaryUrl;

            if (item.action !== 'create' || item.firestoreSynced) {
              try {
                const docRef = doc(db, collName, item.activityId);
                await updateDoc(docRef, { [fieldName]: cloudinaryUrl });
                console.log(`[OfflineQueue] Updated Firestore document ${item.activityId} with final Cloudinary URL for ${fieldName}.`);
              } catch (docErr) {
                console.warn(`[OfflineQueue] Could not updateDoc for ${fieldName}, will be saved in setDoc:`, docErr);
              }
            }

            // Only delete local copy AFTER confirmed upload
            await deleteOfflineImage(imgKey);
            delete item[base64Key];
          }
        } catch (err: any) {
          console.error(`[OfflineQueue] Image upload failed for ${fieldName}:`, err);
          throw err;
        }
      };

      let pendingImageUploadError: any = null;
      try {
        await Promise.all([
          uploadPendingImageField('imageUrl', 'offlineImageBase64', 'offline-pending'),
          uploadPendingImageField('receiptImageUrl', 'offlineReceiptImageBase64', 'offline-pending-gear-receipt'),
          uploadPendingImageField('croquisUrl', 'offlineCroquisImageBase64', 'offline-pending-croquis')
        ]);
      } catch (imgErr: any) {
        console.warn(`[OfflineQueue] Cloudinary upload postponed for ${item.activityId}, will still sync activity data to Firestore:`, imgErr);
        pendingImageUploadError = imgErr;
      }

      let firestoreDone = item.firestoreSynced === true;
      let sheetsDone = !webhookUrl || item.sheetsSynced === true;

      // --- 1. Firestore Synchronization ---
      if (!firestoreDone) {
        try {
          const docRef = doc(db, collName, item.activityId);

          if (item.action === 'delete') {
            const existingSnap = await getDoc(docRef);
            if (!existingSnap.exists()) {
              firestoreDone = true;
              console.log(`[OfflineQueue] Target ${collName}/${item.activityId} already absent on Firestore; marking delete complete.`);
            } else {
              const batch = writeBatch(db);
              batch.delete(docRef);
              if (collName === 'activities') {
                const trackRef = doc(db, 'activities', item.activityId, 'tracks', 'main');
                const trackSnap = await getDoc(trackRef).catch(() => null);
                if (trackSnap?.exists()) {
                  batch.delete(trackRef);
                }
              }
              await batch.commit();
              firestoreDone = true;
              console.log(`[OfflineQueue] Successfully synced DELETE for ${item.activityId} to Firestore.`);
            }
          } else {
            // For update, check for remote conflict first if revision is tracked
            if (item.action === 'update' && item.baseRevision !== undefined) {
              try {
                const serverDocSnap = await getDoc(docRef);
                if (serverDocSnap.exists()) {
                  const serverData = serverDocSnap.data();
                  const serverRevision = serverData.revision || 1;
                  // If server has advanced past our base revision and has different updatedAt
                  if (serverRevision > item.baseRevision && serverData.updatedBy !== effectiveUserId) {
                    item.status = 'conflict';
                    item.remoteConflictData = { id: serverDocSnap.id, ...serverData };
                    item.lastError = {
                      message: 'Conflicto de edición: la actividad se actualizó en el servidor mientras estabas sin conexión.',
                      type: 'conflict',
                      timestamp: Date.now()
                    };
                    await updateQueueItem(item);
                    continue; // Stop processing this item until resolved
                  }
                }
              } catch (confCheckErr) {
                // If checking conflict fails due to network, proceed
              }
            }

            const { dataType, id, ...firestorePayload } = item.data || {};

            // Ensure owner and metadata match current authenticated user
            firestorePayload.userId = effectiveUserId;
            firestorePayload.revision = (item.baseRevision || 1) + 1;
            firestorePayload.updatedBy = effectiveUserId;
            firestorePayload.updatedAt = new Date().toISOString();
            firestorePayload.operationId = item.operationId;

            // Clean array fields to ensure strict rules compliance
            if (Array.isArray(firestorePayload.gearIds)) {
              firestorePayload.gearIds = firestorePayload.gearIds.filter((g: any) => typeof g === 'string' && g.trim().length > 0);
            }
            if (Array.isArray(firestorePayload.partnerUids)) {
              firestorePayload.partnerUids = firestorePayload.partnerUids.filter((p: any) => typeof p === 'string' && p.trim().length > 0);
            }
            if (Array.isArray(firestorePayload.allowedUsers)) {
              firestorePayload.allowedUsers = firestorePayload.allowedUsers.filter((a: any) => typeof a === 'string' && a.trim().length > 0);
            }
            if (Array.isArray(firestorePayload.sharedWith)) {
              firestorePayload.sharedWith = firestorePayload.sharedWith.filter((s: any) => typeof s === 'string' && s.trim().length > 0);
            }
            if (Array.isArray(firestorePayload.climbingStyles)) {
              firestorePayload.climbingStyles = firestorePayload.climbingStyles.filter((c: any) => typeof c === 'string' && c.trim().length > 0);
            }

            // Ensure minimal required fields for each collection type
            if (collName === 'activities') {
              if (!firestorePayload.name) firestorePayload.name = item.data?.name || 'Actividad';
              if (!firestorePayload.type) firestorePayload.type = item.data?.type || 'Other';
              if (!firestorePayload.status) firestorePayload.status = item.data?.status || 'Logged';

              // Ensure location.origin and locationOrigin are strings or null, never undefined
              if (firestorePayload.locationOrigin === undefined) {
                firestorePayload.locationOrigin = null;
              } else if (typeof firestorePayload.locationOrigin === 'string' && firestorePayload.locationOrigin.length > 50) {
                firestorePayload.locationOrigin = firestorePayload.locationOrigin.substring(0, 50);
              }

              if (firestorePayload.location && typeof firestorePayload.location === 'object') {
                const loc = { ...firestorePayload.location };
                if (loc.origin === undefined) {
                  loc.origin = null;
                } else if (typeof loc.origin === 'string' && loc.origin.length > 50) {
                  loc.origin = loc.origin.substring(0, 50);
                }
                const allowedLocKeys = ['sector', 'area', 'town', 'range', 'country', 'lat', 'lng', 'altitude', 'elevation', 'origin', 'isManual'];
                for (const k of Object.keys(loc)) {
                  if (!allowedLocKeys.includes(k)) {
                    delete loc[k];
                  }
                }
                firestorePayload.location = loc;
              }

              // Strip any unexpected top-level fields that are not permitted by Firestore rules
              const allowedActivityKeys = [
                'userId', 'name', 'type', 'customType', 'status', 'date', 'endDate', 'time',
                'partners', 'ropePartners', 'partnerEmails', 'partnerEmailMap', 'partnerUids',
                'allowedUsers', 'sharedWith', 'location', 'locationOrigin', 'isManualLocation',
                'isManualGpx', 'technical', 'performance', 'referenceUrl', 'friendActivityId',
                'originalAuthorEmail', 'userEmail', 'comment', 'comments', 'climbingStyles',
                'imageUrl', 'croquisUrl', 'receiptImageUrl', 'gpxUrl', 'gearIds', 'photos', 'hasGpx',
                'gpxTrack', 'distance', 'duration', 'durationMinutes', 'elevationGain', 'calories',
                'privacyZoneMeters', 'isMatada', 'matadaName', 'stageOrder', 'matadaStageOrder',
                'isPublic', 'visibility', 'source', 'garminId', 'stravaId', 'externalId',
                'fingerprint', 'revision', 'operationId', 'updatedBy', 'createdAt', 'updatedAt',
                'serverUpdatedAt'
              ];
              for (const k of Object.keys(firestorePayload)) {
                if (!allowedActivityKeys.includes(k)) {
                  delete firestorePayload[k];
                }
              }
            } else if (collName === 'guides') {
              if (!firestorePayload.name) firestorePayload.name = item.data?.name || 'Guía';
              if (!firestorePayload.type) firestorePayload.type = item.data?.type || 'General';
              if (!firestorePayload.url) firestorePayload.url = item.data?.url || '#';
            } else if (collName === 'gear') {
              if (!firestorePayload.name) firestorePayload.name = item.data?.name || 'Material';
              if (!firestorePayload.group) firestorePayload.group = item.data?.group || 'General';
              if (!firestorePayload.category) firestorePayload.category = item.data?.category || 'Otros';
            } else if (collName === 'packs') {
              if (!firestorePayload.gearIds) firestorePayload.gearIds = [];
              if (!firestorePayload.name && !firestorePayload.activityType) firestorePayload.name = item.data?.name || 'Mochila';
            }

            // Strict security: ensure no base64 reaches Firestore
            if (typeof firestorePayload.imageUrl === 'string' && firestorePayload.imageUrl.startsWith('data:')) {
              firestorePayload.imageUrl = 'offline-pending:' + item.activityId;
            }
            if (typeof firestorePayload.receiptImageUrl === 'string' && firestorePayload.receiptImageUrl.startsWith('data:')) {
              firestorePayload.receiptImageUrl = 'offline-pending-gear-receipt:' + item.activityId;
            }
            if (typeof firestorePayload.croquisUrl === 'string' && firestorePayload.croquisUrl.startsWith('data:')) {
              firestorePayload.croquisUrl = 'offline-pending-croquis:' + item.activityId;
            }
            assertNoBase64InDocument(firestorePayload);
            const cleanPayload = removeUndefinedDeep(sanitizeForFirestore(firestorePayload));

            const batch = writeBatch(db);
            batch.set(docRef, cleanPayload, { merge: true });

            if (collName === 'activities' && item.gpxTrack) {
              let points: any[] | null = null;
              const rawTrack = item.gpxTrack as any;
              if (Array.isArray(rawTrack) && rawTrack.length > 0) {
                points = rawTrack;
              } else if (typeof rawTrack === 'string' && rawTrack.trim().length > 0) {
                points = parseGpxStringToPoints(rawTrack);
              }
              if (points && points.length > 0) {
                const trackRef = doc(db, 'activities', item.activityId, 'tracks', 'main');
                batch.set(trackRef, { 
                  points: points.slice(0, 5000), 
                  userId: effectiveUserId, 
                  activityId: item.activityId,
                  createdAt: new Date().toISOString()
                });
              }
            }

            await batch.commit();
            firestoreDone = true;
            console.log(`[OfflineQueue] Successfully synced ${item.action} for ${item.activityId} to Firestore.`);

            if (collName === 'activities' && item.data?.status === 'Logged' && item.action === 'create') {
              const year = parseInt((item.data.date || '').split('-')[0], 10);
              if (!isNaN(year)) {
                const currentAllPartners = [item.data.partners, item.data.ropePartners].filter(Boolean).join(', ');
                updateUserStats(
                  effectiveUserId,
                  year,
                  item.data.performance?.distanceKm || 0,
                  item.data.performance?.elevationGainM || 0,
                  1,
                  item.data.type,
                  currentAllPartners
                ).catch(e => console.warn('[OfflineQueue] User stats sync update failed:', e));
              }
            }
          }
        } catch (err: any) {
          console.error(`[OfflineQueue] Firestore sync error for ${item.activityId}:`, err);
          const isQuota = checkFirestoreQuotaError(err);
          let errorType: OfflineErrorType = 'recoverable';

          if (err.code === 'permission-denied' || err.message?.includes('Missing or insufficient permissions')) {
            errorType = 'permission_denied';
          } else if (err.code === 'invalid-argument' || err.message?.includes('exceeds the maximum allowed size')) {
            errorType = 'invalid_data';
          } else if (isQuota) {
            errorType = 'quota_exceeded';
          }

          item.retryCount += 1;
          item.nextRetryAt = Date.now() + calculateExponentialBackoff(item.retryCount);
          item.status = 'failed';
          item.lastError = {
            message: err.message || 'Error sincronizando con Firestore',
            code: err.code,
            type: errorType,
            timestamp: Date.now()
          };

          await updateQueueItem(item);

          if (errorType === 'quota_exceeded') {
            break;
          }
          continue;
        }
      }

      // --- 2. Google Sheets Webhook Sync ---
      if (webhookUrl && !sheetsDone) {
        try {
          let syncData: any;
          if (item.action === 'delete') {
            syncData = { id: item.activityId, action: 'delete', dataType: item.dataType || 'activity' };
          } else {
            syncData = { ...item.data, id: item.activityId, dataType: item.dataType || 'activity' };
            if (syncData.imageUrl && syncData.imageUrl.startsWith('data:')) delete syncData.imageUrl;
            if (syncData.receiptImageUrl && syncData.receiptImageUrl.startsWith('data:')) delete syncData.receiptImageUrl;
            if (syncData.croquisUrl && syncData.croquisUrl.startsWith('data:')) delete syncData.croquisUrl;
          }

          const syncRes = await syncToGoogleSheets(webhookUrl, syncData);
          if (syncRes.success) {
            sheetsDone = true;
          } else {
            console.warn('[OfflineQueue] Google Sheets sync attempt warning:', syncRes.error);
            sheetsDone = true; // Mark done so it doesn't block the offline queue indefinitely
          }
        } catch (sheetsErr) {
          console.warn('[OfflineQueue] Google Sheets proxy sync warning:', sheetsErr);
        }
      }

      // --- 3. Queue item completion ---
      if (firestoreDone && (sheetsDone || !webhookUrl) && !pendingImageUploadError) {
        if (item.queueId !== undefined) {
          await dequeueActivity(item.queueId);
        }
        try {
          window.dispatchEvent(new CustomEvent('offline-queue-updated', { detail: { action: item.action, activityId: item.activityId } }));
          window.dispatchEvent(new CustomEvent('activities-updated'));
        } catch {}
      } else {
        if (pendingImageUploadError) {
          item.status = 'failed';
          item.retryCount = (item.retryCount || 0) + 1;
          item.nextRetryAt = Date.now() + calculateExponentialBackoff(item.retryCount);
          item.lastError = {
            message: pendingImageUploadError.message || 'Image upload postponed',
            type: 'recoverable',
            timestamp: Date.now()
          };
        }
        item.firestoreSynced = firestoreDone;
        item.sheetsSynced = sheetsDone;
        await updateQueueItem(item);
      }
    }

    const remaining = await getOfflineQueue(userId);
    isSyncing = false;
    return remaining.filter(i => i.status === 'pending' || i.status === 'syncing' || i.status === 'failed').length === 0;
  } catch (error) {
    console.error('[OfflineQueue] Fatal error processing queue:', error);
    isSyncing = false;
    return false;
  }
}

/**
 * Clears offline queue items for a user (or all if not specified)
 */
export async function clearOfflineQueue(userId?: string): Promise<void> {
  try {
    const db = await getQueueDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      if (!userId) {
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      } else {
        const index = store.index('userId');
        const req = index.getAll(userId);
        req.onsuccess = () => {
          const items: OfflineQueueItem[] = req.result || [];
          for (const item of items) {
            if (item.queueId !== undefined) {
              store.delete(item.queueId);
            }
          }
          resolve();
        };
        req.onerror = () => reject(req.error);
      }
    });
  } catch (err) {
    console.error('[OfflineQueue] Error clearing offline queue:', err);
  }
}
