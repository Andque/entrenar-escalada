import { useState, useEffect, useCallback, useRef, type SyntheticEvent } from 'react';
import { getOptimizedCloudinaryUrl } from '../utils/cloudinary';
import {
  isOfflinePendingUrl,
  getOfflineImageSync,
  getOfflineImage,
  findCachedImage,
  cacheRemoteImageLocally,
} from '../utils/offlineImageStore';

export interface UseOfflineImageOptions {
  /** Cloudinary image transformations string, e.g. 'w_1200,q_auto:good,f_auto' */
  transformations?: string;
  /** Disable automatic Cloudinary transformation formatting */
  disableOptimization?: boolean;
  /** Optional document ID (activity/gear) to cross-reference offline keys */
  docId?: string;
  /** Fallback placeholder image URL if all attempts fail */
  fallbackSrc?: string;
  /** Automatically cache remote image in IndexedDB in the background when loaded */
  autoCacheRemote?: boolean;
}

export interface UseOfflineImageResult {
  /** The final displayable image URL (optimized remote URL, cached base64, or fallback) */
  src: string | null;
  /** Whether the image source resolution or initial lookup is in progress */
  isLoading: boolean;
  /** Whether browser/device is currently offline */
  isOffline: boolean;
  /** True if network failed and the image is being served transparently from IndexedDB */
  isOfflineFallback: boolean;
  /** True if the image is pending initial sync to cloud (created while offline) */
  isPendingOffline: boolean;
  /** True if both remote loading and IndexedDB fallback failed or no image exists */
  hasError: boolean;
  /** Callback to attach to <img onError={handleError} /> */
  handleError: () => void;
  /** Callback to attach to <img onLoad={handleLoad} /> for optional auto-caching */
  handleLoad: (e?: SyntheticEvent<HTMLImageElement, Event>) => void;
  /** Re-evaluates image source and retries */
  reload: () => void;
}

/**
 * Transparent hook that resolves image sources and falls back to IndexedDB
 * if the network request for a remote image fails or when the device is offline.
 */
export function useOfflineImage(
  inputSrc?: string | null,
  options: UseOfflineImageOptions = {}
): UseOfflineImageResult {
  const {
    transformations = 'w_1200,q_auto:good,f_auto',
    disableOptimization = false,
    docId,
    fallbackSrc,
    autoCacheRemote = false,
  } = options;

  const [isDeviceOffline, setIsDeviceOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  const [isPendingOffline, setIsPendingOffline] = useState<boolean>(() => {
    if (!inputSrc) return false;
    if (isOfflinePendingUrl(inputSrc) || inputSrc.startsWith('data:')) return true;
    return false;
  });
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (!inputSrc) return null;
    if (inputSrc.startsWith('data:')) {
      return inputSrc;
    }
    if (isOfflinePendingUrl(inputSrc)) {
      return getOfflineImageSync(inputSrc);
    }
    return disableOptimization ? inputSrc : getOptimizedCloudinaryUrl(inputSrc, transformations);
  });

  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!inputSrc) return false;
    if (isOfflinePendingUrl(inputSrc) && !getOfflineImageSync(inputSrc)) return true;
    return false;
  });

  const [isOfflineFallback, setIsOfflineFallback] = useState<boolean>(false);
  const [hasError, setHasError] = useState<boolean>(false);
  const attemptedFallbacksRef = useRef<Set<string>>(new Set());

  // Listen to browser network changes
  useEffect(() => {
    const handleOnline = () => setIsDeviceOffline(false);
    const handleOffline = () => setIsDeviceOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Main resolution effect on inputSrc or docId changes
  useEffect(() => {
    setHasError(false);
    setIsOfflineFallback(false);
    attemptedFallbacksRef.current.clear();

    if (!inputSrc) {
      setResolvedSrc(null);
      setIsLoading(false);
      setIsPendingOffline(false);
      return;
    }

    // 0. Base64 data URL: display directly and mark as pending upload
    if (inputSrc.startsWith('data:')) {
      setResolvedSrc(inputSrc);
      setIsPendingOffline(true);
      setIsLoading(false);
      return;
    }

    // 1. Pending Offline Image ('offline-pending:...')
    if (isOfflinePendingUrl(inputSrc)) {
      const syncVal = getOfflineImageSync(inputSrc);
      if (syncVal) {
        setResolvedSrc(syncVal);
        setIsPendingOffline(true);
        setIsLoading(false);
      } else {
        setIsLoading(true);
        getOfflineImage(inputSrc).then((base64) => {
          if (base64) {
            setResolvedSrc(base64);
            setIsPendingOffline(true);
            setHasError(false);
          } else {
            // Foreign offline pending key or missing on this device
            setResolvedSrc(fallbackSrc || null);
            setIsPendingOffline(false);
            setHasError(!fallbackSrc);
          }
          setIsLoading(false);
        });
      }

      const handleUpdate = (e: any) => {
        if (!e.detail?.key || e.detail.key === inputSrc) {
          const updated = getOfflineImageSync(inputSrc);
          if (updated) {
            setResolvedSrc(updated);
            setIsPendingOffline(true);
            setHasError(false);
          }
        }
      };

      window.addEventListener('offline-images-updated', handleUpdate);
      return () => window.removeEventListener('offline-images-updated', handleUpdate);
    }

    setIsPendingOffline(false);

    // 2. Device is offline and standard URL provided: Check IndexedDB immediately
    if (isDeviceOffline) {
      setIsLoading(true);
      (async () => {
        // Try exact / normalized URL in IndexedDB
        let cached = await findCachedImage(inputSrc);
        
        // Try docId fallback if provided (e.g. offline-pending:docId)
        if (!cached && docId) {
          cached = await findCachedImage(`offline-pending:${docId}`);
          if (!cached) {
            cached = await findCachedImage(`offline-pending-croquis:${docId}`);
          }
        }

        if (cached) {
          setResolvedSrc(cached);
          setIsOfflineFallback(true);
          setHasError(false);
        } else {
          // If not found in offline store, keep the URL in case browser disk cache has it
          const remoteUrl = disableOptimization
            ? inputSrc
            : getOptimizedCloudinaryUrl(inputSrc, transformations);
          setResolvedSrc(remoteUrl);
        }
        setIsLoading(false);
      })();
      return;
    }

    // 3. Online mode: Resolve to remote optimized URL
    const remoteUrl = disableOptimization
      ? inputSrc
      : getOptimizedCloudinaryUrl(inputSrc, transformations);
    setResolvedSrc(remoteUrl);
    setIsLoading(false);
  }, [inputSrc, docId, disableOptimization, transformations, fallbackSrc, isDeviceOffline]);

  // Error handler: Transparently query IndexedDB when remote network request fails
  const handleError = useCallback(async () => {
    if (!inputSrc) {
      setHasError(true);
      return;
    }

    const currentTarget = resolvedSrc || inputSrc;
    if (attemptedFallbacksRef.current.has(currentTarget)) {
      setHasError(true);
      return;
    }
    attemptedFallbacksRef.current.add(currentTarget);

    try {
      // 1. Try finding cached image in IndexedDB by remote URL or normalized URL
      let cached = await findCachedImage(inputSrc);

      // 2. Try by resolved URL (if different from inputSrc)
      if (!cached && resolvedSrc && resolvedSrc !== inputSrc) {
        cached = await findCachedImage(resolvedSrc);
      }

      // 3. Try docId offline pending keys
      if (!cached && docId) {
        cached = await findCachedImage(`offline-pending:${docId}`);
        if (!cached) {
          cached = await findCachedImage(`offline-pending-croquis:${docId}`);
        }
      }

      if (cached && cached !== resolvedSrc) {
        setResolvedSrc(cached);
        setIsOfflineFallback(true);
        setHasError(false);
        return;
      }
    } catch (err) {
      console.warn('[useOfflineImage] Error during transparent IndexedDB fallback:', err);
    }

    // If fallbackSrc exists, try it before giving up
    if (fallbackSrc && resolvedSrc !== fallbackSrc) {
      setResolvedSrc(fallbackSrc);
      setHasError(false);
      return;
    }

    setHasError(true);
  }, [inputSrc, resolvedSrc, docId, fallbackSrc]);

  // Load handler: optionally cache remote image to IndexedDB in background
  const handleLoad = useCallback(
    (e?: SyntheticEvent<HTMLImageElement, Event>) => {
      setHasError(false);
      if (!autoCacheRemote || !inputSrc || isPendingOffline || isOfflineFallback || isDeviceOffline) {
        return;
      }

      // If image loaded from remote, optionally cache to IndexedDB via canvas in idle time
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        (window as any).requestIdleCallback(async () => {
          try {
            const imgElement = e?.currentTarget as HTMLImageElement | undefined;
            if (imgElement && imgElement.naturalWidth > 0 && imgElement.crossOrigin) {
              const canvas = document.createElement('canvas');
              canvas.width = imgElement.naturalWidth;
              canvas.height = imgElement.naturalHeight;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(imgElement, 0, 0);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                await cacheRemoteImageLocally(inputSrc, dataUrl);
              }
            }
          } catch {
            // Ignore CORS canvas errors quietly
          }
        });
      }
    },
    [autoCacheRemote, inputSrc, isPendingOffline, isOfflineFallback, isDeviceOffline]
  );

  const reload = useCallback(() => {
    attemptedFallbacksRef.current.clear();
    setHasError(false);
    if (inputSrc) {
      setResolvedSrc(
        disableOptimization ? inputSrc : getOptimizedCloudinaryUrl(inputSrc, transformations)
      );
    }
  }, [inputSrc, disableOptimization, transformations]);

  return {
    src: resolvedSrc,
    isLoading,
    isOffline: isDeviceOffline,
    isOfflineFallback,
    isPendingOffline,
    hasError,
    handleError,
    handleLoad,
    reload,
  };
}
