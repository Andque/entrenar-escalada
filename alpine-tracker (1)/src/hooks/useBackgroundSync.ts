import { useState, useEffect, useCallback } from 'react';
import {
  subscribeBackgroundSync,
  getBackgroundSyncState,
  triggerManualSync,
  refreshPendingUploadsCount,
  BackgroundSyncState
} from '../services/backgroundSyncService';
import { useAuth } from '../contexts/AuthContext';

export function useBackgroundSync() {
  const { user } = useAuth();
  const [syncState, setSyncState] = useState<BackgroundSyncState>(getBackgroundSyncState);

  useEffect(() => {
    const unsubscribe = subscribeBackgroundSync((state) => {
      setSyncState({ ...state });
    });
    return unsubscribe;
  }, []);

  const syncNow = useCallback(async () => {
    if (!user) return false;
    return triggerManualSync(user.uid);
  }, [user]);

  const refresh = useCallback(async () => {
    if (!user) return 0;
    return refreshPendingUploadsCount(user.uid);
  }, [user]);

  return {
    ...syncState,
    syncNow,
    refresh,
  };
}
