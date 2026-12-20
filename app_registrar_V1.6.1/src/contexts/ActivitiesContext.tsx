import { createContext, useContext, useEffect, useState, ReactNode, useMemo, useRef, useCallback } from 'react';
import { collection, query, where, onSnapshot, doc, getDocsFromCache, getDocFromCache } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthContext';
import { normalizeActivityType } from '../utils/activityUtils';
import { getOfflineQueue } from '../utils/offlineQueue';
import { checkFirestoreQuotaError } from '../utils/firestoreError';
import { pruneActivityCache } from '../utils/cacheManager';
import { initBackgroundSync, cleanupBackgroundSync, subscribeBackgroundSync } from '../services/backgroundSyncService';

interface ActivitiesContextType {
  activities: any[];
  settings: any | null;
  loading: boolean;
  hasPendingWrites: boolean;
  queueCount: number;
  refreshQueueCount: () => Promise<number>;
  pendingWritesDetails: {
    settings: boolean;
    activities: boolean;
    gear: boolean;
    packs: boolean;
    guides: boolean;
  };
}

const ActivitiesContext = createContext<ActivitiesContextType | undefined>(undefined);

export function mergeActivitiesWithQueue(baseActivities: any[], queueItems: any[]): any[] {
  if (!queueItems || queueItems.length === 0) return baseActivities;
  const activityQueue = queueItems.filter(q => !q.dataType || q.dataType === 'activity');
  if (activityQueue.length === 0) return baseActivities;

  const result = [...baseActivities];
  for (const item of activityQueue) {
    const actId = item.activityId;
    if (item.action === 'delete') {
      const idx = result.findIndex(a => a.id === actId);
      if (idx !== -1) result.splice(idx, 1);
    } else if (item.action === 'create') {
      const idx = result.findIndex(a => a.id === actId);
      const enriched = {
        id: actId,
        ...item.data,
        type: normalizeActivityType(item.data?.type),
        isPendingOffline: true,
      };
      if (idx !== -1) {
        result[idx] = { ...result[idx], ...enriched };
      } else {
        result.unshift(enriched);
      }
    } else if (item.action === 'update') {
      const idx = result.findIndex(a => a.id === actId);
      if (idx !== -1) {
        result[idx] = {
          ...result[idx],
          ...item.data,
          type: normalizeActivityType(item.data?.type || result[idx].type),
          isPendingOffline: true,
        };
      } else if (item.data) {
        result.unshift({
          id: actId,
          ...item.data,
          type: normalizeActivityType(item.data?.type),
          isPendingOffline: true,
        });
      }
    }
  }
  return result;
}

export function ActivitiesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [activities, setActivities] = useState<any[]>([]);
  const [settings, setSettings] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  const [queueCount, setQueueCount] = useState<number>(0);
  const [pendingWritesDetails, setPendingWritesDetails] = useState({
    settings: false,
    activities: false,
    gear: false,
    packs: false,
    guides: false
  });

  const rawActivitiesRef = useRef<any[]>([]);
  const currentQueueRef = useRef<any[]>([]);

  const refreshQueueCount = useCallback(async () => {
    if (!user) {
      setQueueCount(0);
      return 0;
    }
    try {
      const q = await getOfflineQueue(user.uid);
      setQueueCount(q.length);
      return q.length;
    } catch (e) {
      console.error("Failed to read offline queue count:", e);
      return 0;
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setActivities([]);
      setSettings(null);
      setLoading(false);
      setHasPendingWrites(false);
      setPendingWritesDetails({
        settings: false,
        activities: false,
        gear: false,
        packs: false,
        guides: false
      });
      return;
    }

    setLoading(true);
    let settingsPending = false;
    let activitiesPending = false;

    const updatePendingState = () => {
      setHasPendingWrites(settingsPending || activitiesPending);
      setPendingWritesDetails({
        settings: settingsPending,
        activities: activitiesPending,
        gear: false,
        packs: false,
        guides: false
      });
    };

    // Listen to settings (single doc, very cheap)
    const settingsUnsubscribe = onSnapshot(doc(db, 'settings', user.uid), { includeMetadataChanges: true }, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setSettings(data);
        
        // Synchronize Cloudinary settings to localStorage to guarantee updates persist
        if (data.cloudinaryCloudName) {
          localStorage.setItem('cloudinaryCloudName', data.cloudinaryCloudName);
        }
        if (data.cloudinaryUploadPreset) {
          localStorage.setItem('cloudinaryUploadPreset', data.cloudinaryUploadPreset);
        }
        if (data.cloudinaryApiKey) {
          localStorage.setItem('cloudinaryApiKey', data.cloudinaryApiKey);
        }
        if (data.cloudinaryApiSecret) {
          localStorage.setItem('cloudinaryApiSecret', data.cloudinaryApiSecret);
        }
        if (data.cloudinarySaveLoggedTopos !== undefined) {
          localStorage.setItem('cloudinarySaveLoggedTopos', String(data.cloudinarySaveLoggedTopos));
        }
      } else {
        setSettings(null);
      }
      settingsPending = snapshot.metadata.hasPendingWrites;
      updatePendingState();
    }, async (error) => {
      console.error("Error fetching settings, falling back to cache:", error);
      checkFirestoreQuotaError(error);
      try {
        const cachedSnap = await getDocFromCache(doc(db, 'settings', user.uid));
        if (cachedSnap.exists()) {
          setSettings(cachedSnap.data());
        } else {
          setSettings(null);
        }
      } catch (cacheError) {
        console.error("Cache fallback failed for settings:", cacheError);
      }
    });

    // Listen to ALL activities for this user once
    // This reduces reads significantly by avoiding multiple listeners on the same collection
    const activitiesQuery = query(
      collection(db, 'activities'),
      where('userId', '==', user.uid)
    );

    const applyMergedActivities = (base: any[]) => {
      rawActivitiesRef.current = base;
      const merged = mergeActivitiesWithQueue(base, currentQueueRef.current);
      setActivities(merged);
    };

    // Instant cache hydration for immediate offline rendering on slow networks
    const hydrateFromCache = async () => {
      try {
        const qItems = await getOfflineQueue(user.uid);
        currentQueueRef.current = qItems;
        setQueueCount(qItems.length);
        applyMergedActivities(rawActivitiesRef.current);
        if (qItems.length > 0) {
          setLoading(false);
        }
      } catch (e) {}

      try {
        const cachedSnap = await getDocsFromCache(activitiesQuery);
        if (!cachedSnap.empty) {
          const data = cachedSnap.docs.map(doc => {
            const docData = doc.data();
            return { 
              id: doc.id, 
              ...docData,
              type: normalizeActivityType(docData.type)
            };
          });
          applyMergedActivities(data);
          setLoading(false);
        } else if (currentQueueRef.current.length > 0) {
          applyMergedActivities(rawActivitiesRef.current);
          setLoading(false);
        }
      } catch (e) {
        if (currentQueueRef.current.length > 0) {
          applyMergedActivities(rawActivitiesRef.current);
          setLoading(false);
        }
      }

      try {
        const cachedSettings = await getDocFromCache(doc(db, 'settings', user.uid));
        if (cachedSettings.exists()) {
          setSettings(prev => prev || cachedSettings.data());
        }
      } catch (e) {}
    };
    hydrateFromCache();

    const activitiesUnsubscribe = onSnapshot(activitiesQuery, { includeMetadataChanges: true }, (snapshot) => {
      const data = snapshot.docs.map(doc => {
        const docData = doc.data();
        return { 
          id: doc.id, 
          ...docData,
          type: normalizeActivityType(docData.type)
        };
      });
      applyMergedActivities(data);
      setLoading(false);
      activitiesPending = snapshot.metadata.hasPendingWrites;
      updatePendingState();
      // Auto-prune stale cache (top 20 logged + top 20 planned + 30-day access exception)
      pruneActivityCache(data).catch(() => {});
    }, async (error) => {
      console.error("Error fetching activities, falling back to cache:", error);
      checkFirestoreQuotaError(error);
      try {
        const cachedSnap = await getDocsFromCache(activitiesQuery);
        const data = cachedSnap.docs.map(doc => {
          const docData = doc.data();
          return { 
            id: doc.id, 
            ...docData,
            type: normalizeActivityType(docData.type)
          };
        });
        applyMergedActivities(data);
      } catch (cacheError) {
        console.error("Cache fallback failed for activities:", cacheError);
        applyMergedActivities(rawActivitiesRef.current);
      } finally {
        setLoading(false);
      }
    });

    const handleQueueUpdated = async () => {
      try {
        const q = await getOfflineQueue(user.uid);
        currentQueueRef.current = q;
        setQueueCount(q.length);
        applyMergedActivities(rawActivitiesRef.current);
      } catch {}
    };

    window.addEventListener('offline-queue-updated', handleQueueUpdated);

    return () => {
      window.removeEventListener('offline-queue-updated', handleQueueUpdated);
      settingsUnsubscribe();
      activitiesUnsubscribe();
    };
  }, [user]);

  // Handle auto-sync of offline queue via Background Sync Service & Service Worker messaging
  useEffect(() => {
    if (!user) {
      cleanupBackgroundSync();
      return;
    }

    // Initial check of queue count
    refreshQueueCount();

    // Initialize Service Worker background sync service
    initBackgroundSync(user.uid);

    // Subscribe to background sync updates
    const unsubscribeSync = subscribeBackgroundSync((state) => {
      setQueueCount(state.pendingCount);
      if (state.syncSuccess) {
        refreshQueueCount();
      }
    });

    return () => {
      unsubscribeSync();
      cleanupBackgroundSync();
    };
  }, [user]);


  // Note: Background Strava auto-sync on app load/mount is disabled.
  // The user must import activities manually from the Settings page.


  const value = useMemo(() => ({
    activities,
    settings,
    loading,
    hasPendingWrites,
    queueCount,
    refreshQueueCount,
    pendingWritesDetails
  }), [activities, settings, loading, hasPendingWrites, queueCount, refreshQueueCount, pendingWritesDetails]);

  return (
    <ActivitiesContext.Provider value={value}>
      {children}
    </ActivitiesContext.Provider>
  );
}

export function useActivities() {
  const context = useContext(ActivitiesContext);
  if (context === undefined) {
    throw new Error('useActivities must be used within an ActivitiesProvider');
  }
  return context;
}
