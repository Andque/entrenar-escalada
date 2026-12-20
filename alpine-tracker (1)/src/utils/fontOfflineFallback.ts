/**
 * fontOfflineFallback.ts
 * 
 * Manages detection of offline/online state and Material Symbols font availability.
 * When the user is offline or the network is unavailable and the font fails to load,
 * this utility:
 * 1. Tracks navigator.onLine and network connectivity.
 * 2. Probes the CSS Font Loading API (document.fonts) with graceful timeouts.
 * 3. Toggles HTML class indicators ('font-symbols-offline-fallback' and 'font-symbols-loaded').
 * 4. Ensures all .material-symbols-outlined elements have data-icon attributes to power CSS-based fallback placeholders.
 */

export interface FontOfflineStatus {
  isOnline: boolean;
  isFontLoaded: boolean;
  isFallbackActive: boolean;
}

type StatusListener = (status: FontOfflineStatus) => void;

let isOnlineState = typeof navigator !== 'undefined' ? navigator.onLine : true;
let isFontLoadedState = false;
let isFallbackActiveState = false;
let initialized = false;
let mutationObserver: MutationObserver | null = null;
const listeners = new Set<StatusListener>();

export const getFontOfflineStatus = (): FontOfflineStatus => ({
  isOnline: isOnlineState,
  isFontLoaded: isFontLoadedState,
  isFallbackActive: isFallbackActiveState
});

const notifyListeners = () => {
  const currentStatus = getFontOfflineStatus();
  listeners.forEach(listener => {
    try {
      listener(currentStatus);
    } catch (e) {
      console.warn('[FontFallback] Listener error:', e);
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('material-symbols-font-status', { detail: currentStatus }));
  }
};

/**
 * Scan DOM nodes to attach data-icon based on text content
 * This allows pure CSS attribute selectors to render fallback icon shapes
 */
export const tagMaterialSymbolElements = (root: ParentNode = document) => {
  if (typeof document === 'undefined') return;
  try {
    const elements = root.querySelectorAll('.material-symbols-outlined');
    elements.forEach(el => {
      if (!el.getAttribute('data-icon')) {
        const text = el.textContent?.trim();
        if (text && text.length > 0 && text.length < 40) {
          el.setAttribute('data-icon', text);
        }
      }
    });
  } catch (err) {
    console.warn('[FontFallback] Error tagging elements:', err);
  }
};

const updateRootClasses = () => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  
  if (isFallbackActiveState) {
    root.classList.add('font-symbols-offline-fallback');
    root.classList.remove('font-symbols-loaded');
    tagMaterialSymbolElements();
    startMutationObserver();
  } else {
    root.classList.remove('font-symbols-offline-fallback');
    if (isFontLoadedState) {
      root.classList.add('font-symbols-loaded');
    }
    stopMutationObserver();
  }
};

const startMutationObserver = () => {
  if (typeof document === 'undefined' || mutationObserver || !document.body) return;
  try {
    mutationObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach(node => {
            if (node.nodeType === Node.ELEMENT_NODE) {
              const el = node as HTMLElement;
              if (el.classList?.contains('material-symbols-outlined')) {
                const text = el.textContent?.trim();
                if (text && !el.getAttribute('data-icon')) {
                  el.setAttribute('data-icon', text);
                }
              }
              tagMaterialSymbolElements(el);
            }
          });
        }
      }
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });
  } catch (err) {
    console.warn('[FontFallback] MutationObserver init error:', err);
  }
};

const stopMutationObserver = () => {
  if (mutationObserver) {
    mutationObserver.disconnect();
    mutationObserver = null;
  }
};

/**
 * Probes document.fonts to determine if "Material Symbols Outlined" is ready
 */
export const checkFontAvailability = async (timeoutMs = 1500): Promise<boolean> => {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    // If CSS Font Loading API is not supported, assume font is available if online
    return isOnlineState;
  }

  try {
    // 1. Instant check
    if (document.fonts.check('24px "Material Symbols Outlined"')) {
      return true;
    }

    // 2. Proactive load attempt with timeout
    const timeoutPromise = new Promise<boolean>((resolve) => 
      setTimeout(() => resolve(false), timeoutMs)
    );

    const loadPromise = document.fonts.load('24px "Material Symbols Outlined"')
      .then((loaded) => loaded.length > 0)
      .catch(() => false);

    const result = await Promise.race([loadPromise, timeoutPromise]);
    return result;
  } catch {
    return false;
  }
};

/**
 * Re-evaluates font availability and online status
 */
export const evaluateFontStatus = async () => {
  isOnlineState = typeof navigator !== 'undefined' ? navigator.onLine : true;
  
  const fontReady = await checkFontAvailability(isOnlineState ? 2000 : 300);
  isFontLoadedState = fontReady;

  // Fallback is active if:
  // - We are offline and font is not loaded/cached, OR
  // - Font completely failed to load regardless of status
  isFallbackActiveState = !fontReady;

  updateRootClasses();
  notifyListeners();
  return getFontOfflineStatus();
};

/**
 * Initialize listeners for network status and font loading
 */
export const initFontOfflineFallback = () => {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const handleOnline = () => {
    isOnlineState = true;
    evaluateFontStatus();
  };

  const handleOffline = () => {
    isOnlineState = false;
    evaluateFontStatus();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  if ('fonts' in document) {
    document.fonts.ready.then(() => {
      evaluateFontStatus();
    }).catch(() => {
      evaluateFontStatus();
    });
  }

  // Initial immediate assessment
  evaluateFontStatus();

  // Periodic safety check every 10s for the first 30s to catch delayed local font cache hydration
  let checks = 0;
  const timer = setInterval(() => {
    checks++;
    if (checks > 3 || isFontLoadedState) {
      clearInterval(timer);
    } else {
      evaluateFontStatus();
    }
  }, 3000);
};

