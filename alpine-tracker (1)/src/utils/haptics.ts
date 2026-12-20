import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';
import L from 'leaflet';

export { ImpactStyle, NotificationType };

export type HapticImpactInput = ImpactStyle | 'light' | 'medium' | 'heavy' | 'LIGHT' | 'MEDIUM' | 'HEAVY';
export type HapticNotificationInput = NotificationType | 'success' | 'warning' | 'error' | 'SUCCESS' | 'WARNING' | 'ERROR';

// Cached enable state to avoid synchronous localStorage reads on every single tap
let cachedHapticsEnabled: boolean = (() => {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem('hapticsEnabled') !== 'false';
  } catch {
    return true;
  }
})();

// Listen to storage and custom events for instant reactive updates
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'hapticsEnabled') {
      cachedHapticsEnabled = e.newValue !== 'false';
    }
  });

  window.addEventListener('haptics_changed', ((e: CustomEvent) => {
    if (e.detail && typeof e.detail.enabled === 'boolean') {
      cachedHapticsEnabled = e.detail.enabled;
    }
  }) as EventListener);
}

export const setHapticsEnabled = (enabled: boolean): void => {
  cachedHapticsEnabled = enabled;
  try {
    localStorage.setItem('hapticsEnabled', enabled ? 'true' : 'false');
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('haptics_changed', { detail: { enabled } }));
  }
};

// Throttle mechanism: prevents overwhelming the hardware vibrator motor during rapid clicks/drags
let lastHapticTimestamp = 0;
const HAPTIC_THROTTLE_MS = 25;

const canTriggerHaptic = (force = false): boolean => {
  if (!cachedHapticsEnabled) return false;
  const now = Date.now();
  if (!force && now - lastHapticTimestamp < HAPTIC_THROTTLE_MS) {
    return false;
  }
  lastHapticTimestamp = now;
  return true;
};

const executeWebVibrate = (pattern: number | number[]) => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Silently ignore browser restrictions or permissions
    }
  }
};

/**
 * Trigger an impact haptic pulse (Light, Medium, or Heavy).
 * Tuned with realistic, crisp millisecond timings for physical mobile phone vibrators.
 */
export const triggerImpact = (style: HapticImpactInput = ImpactStyle.Light, force = false): void => {
  if (!canTriggerHaptic(force)) return;

  let impactStyle: ImpactStyle = ImpactStyle.Light;
  let webVibrateDuration = 30; // ms: crisp perceptible tap on mobile hardware

  if (typeof style === 'string') {
    const s = style.toLowerCase();
    if (s === 'heavy') {
      impactStyle = ImpactStyle.Heavy;
      webVibrateDuration = 75;
    } else if (s === 'medium') {
      impactStyle = ImpactStyle.Medium;
      webVibrateDuration = 48;
    } else {
      impactStyle = ImpactStyle.Light;
      webVibrateDuration = 30;
    }
  } else {
    impactStyle = style;
    if (style === ImpactStyle.Heavy) webVibrateDuration = 75;
    else if (style === ImpactStyle.Medium) webVibrateDuration = 48;
    else webVibrateDuration = 30;
  }

  // Execute synchronous web vibration immediately during active user gesture
  executeWebVibrate(webVibrateDuration);

  // If running in native Capacitor shell, dispatch native hardware impact concurrently
  if (Capacitor.isNativePlatform()) {
    Haptics.impact({ style: impactStyle }).catch(() => {});
  }
};

/**
 * Trigger a notification haptic pattern (Success, Warning, or Error).
 */
export const triggerNotification = (type: HapticNotificationInput = NotificationType.Success, force = false): void => {
  if (!canTriggerHaptic(force)) return;

  let notifType: NotificationType = NotificationType.Success;
  let webPattern: number[] = [30, 45, 35]; // Clean distinct double tap

  if (typeof type === 'string') {
    const t = type.toLowerCase();
    if (t === 'error') {
      notifType = NotificationType.Error;
      webPattern = [50, 50, 50, 50, 70]; // Urgent pulses
    } else if (t === 'warning') {
      notifType = NotificationType.Warning;
      webPattern = [40, 50, 40]; // Double alert pulse
    } else {
      notifType = NotificationType.Success;
      webPattern = [30, 45, 35];
    }
  } else {
    notifType = type;
    if (type === NotificationType.Error) webPattern = [50, 50, 50, 50, 70];
    else if (type === NotificationType.Warning) webPattern = [40, 50, 40];
    else webPattern = [30, 45, 35];
  }

  executeWebVibrate(webPattern);

  if (Capacitor.isNativePlatform()) {
    Haptics.notification({ type: notifType }).catch(() => {});
  }
};

/**
 * Trigger a short crisp tick (selection changed / segment switch / toggle / pin tap).
 */
export const triggerSelection = (force = false): void => {
  if (!canTriggerHaptic(force)) return;

  executeWebVibrate(22); // Crisp 22ms tick

  if (Capacitor.isNativePlatform()) {
    Haptics.selectionStart()
      .then(() => Haptics.selectionChanged())
      .catch(() => {});
  }
};

/**
 * Trigger haptic feedback for when a popup / modal / bottom sheet opens.
 */
export const triggerPopupOpen = (): void => {
  triggerImpact('medium', true);
};

/**
 * Trigger haptic feedback for when a popup / modal / bottom sheet closes.
 */
export const triggerPopupClose = (): void => {
  triggerSelection(true);
};

/**
 * Global Leaflet Map Haptics Initializer.
 * Hooks into Leaflet's Map and Marker prototypes once so ANY map across the app
 * (MapPage, LogActivity, ActivityDetail, Library, Stats, Planned) automatically vibrates on:
 * - Map canvas taps
 * - Marker taps & drag
 * - Popups opening / closing
 * - Changing tile layers
 * - Zooming in / out
 */
let leafletHapticsInitialized = false;

export const initLeafletHaptics = (): void => {
  if (leafletHapticsInitialized || typeof window === 'undefined') return;
  leafletHapticsInitialized = true;

  try {
    // 1. Hook into L.Map instances
    if (L && L.Map && typeof (L.Map as any).addInitHook === 'function') {
      (L.Map as any).addInitHook(function (this: any) {
        let previousZoom: number | null = null;

        // Map canvas click (e.g. tapping anywhere on the map)
        this.on('click', (e: any) => {
          // If clicked on an interactive control or popup inside the map, let specific handlers take precedence
          if (e.originalEvent && (e.originalEvent.target as HTMLElement)?.closest('.leaflet-control, .leaflet-popup, .leaflet-marker-icon, .marker-cluster')) {
            return;
          }
          triggerImpact('light');
        });

        // Popup open on map
        this.on('popupopen', () => {
          triggerPopupOpen();
        });

        // Popup close on map
        this.on('popupclose', () => {
          triggerPopupClose();
        });

        // Switching layer (Satellite, Topo, OSM, Google)
        this.on('baselayerchange', () => {
          triggerSelection();
        });

        // Zoom in / zoom out
        this.on('zoomend', () => {
          const currentZoom = typeof this.getZoom === 'function' ? this.getZoom() : null;
          if (previousZoom !== null && currentZoom !== null && currentZoom !== previousZoom) {
            triggerSelection();
          }
          previousZoom = currentZoom;
        });

        // Geolocation found / error on map
        this.on('locationfound', () => {
          triggerNotification('success');
        });
        this.on('locationerror', () => {
          triggerNotification('warning');
        });
      });
    }

    // 2. Hook into L.Marker instances
    if (L && L.Marker && typeof (L.Marker as any).addInitHook === 'function') {
      (L.Marker as any).addInitHook(function (this: any) {
        this.on('click', () => {
          triggerSelection();
        });
        this.on('dragstart', () => {
          triggerImpact('light');
        });
        this.on('dragend', () => {
          triggerImpact('medium');
        });
      });
    }
  } catch (err) {
    console.warn('[LeafletHaptics] Error initializing Leaflet haptic hooks:', err);
  }
};

// Automatically attempt initialization upon loading
if (typeof window !== 'undefined') {
  initLeafletHaptics();
}

/**
 * Global Non-Intrusive Touch Haptics Delegator.
 * Attaches listeners that respond to:
 * - Elements with [data-haptic]
 * - Native interactive toggles (switch, checkbox, radio)
 * - Map controls (zoom buttons, layer selector, cluster icons, markers)
 * - Modal/popup close buttons and backdrop dismissals
 */
let globalHapticsActive = false;

export const initGlobalHaptics = (): (() => void) => {
  if (typeof window === 'undefined' || globalHapticsActive) {
    return () => {};
  }
  globalHapticsActive = true;

  // Initialize Leaflet map lifecycle haptics
  initLeafletHaptics();

  const handleDocumentClick = (event: MouseEvent | TouchEvent) => {
    if (!cachedHapticsEnabled) return;
    const target = event.target as HTMLElement | null;
    if (!target) return;

    // 1. Check for explicit data-haptic attribute on element or ancestor
    const hapticEl = target.closest('[data-haptic]') as HTMLElement | null;
    if (hapticEl) {
      const type = hapticEl.getAttribute('data-haptic');
      if (type === 'none') return;
      if (type === 'selection') { triggerSelection(); return; }
      if (type === 'light') { triggerImpact('light'); return; }
      if (type === 'medium') { triggerImpact('medium'); return; }
      if (type === 'heavy') { triggerImpact('heavy'); return; }
      if (type === 'success') { triggerNotification('success'); return; }
      if (type === 'warning') { triggerNotification('warning'); return; }
      if (type === 'error') { triggerNotification('error'); return; }
    }

    // 2. Map controls & interactive elements (zoom in/out, layers toggle, cluster badges, markers)
    const isMapControl = target.closest(
      '.leaflet-control-zoom-in, .leaflet-control-zoom-out, .leaflet-control-layers-toggle, .leaflet-control-layers-selector, .leaflet-control-layers label, .leaflet-popup-close-button, .marker-cluster, .leaflet-marker-icon, [data-map-control]'
    );
    if (isMapControl) {
      if (
        isMapControl.classList.contains('leaflet-popup-close-button') ||
        isMapControl.classList.contains('leaflet-control-zoom-in') ||
        isMapControl.classList.contains('leaflet-control-zoom-out') ||
        isMapControl.classList.contains('leaflet-control-layers-selector')
      ) {
        triggerSelection();
      } else {
        triggerImpact('light');
      }
      return;
    }

    // 3. Popup / Modal close buttons
    const isPopupClose = target.closest(
      'button[aria-label="Cerrar"], button[aria-label="close" i], [data-close-modal], [data-dismiss="modal"], button.close-button'
    );
    if (isPopupClose) {
      triggerPopupClose();
      return;
    }

    // 4. Modal backdrop dismissals (clicking dark overlay outside modal box)
    if (
      target.classList.contains('fixed') &&
      target.classList.contains('inset-0') &&
      (target.classList.contains('bg-black/30') ||
        target.classList.contains('bg-black/40') ||
        target.classList.contains('bg-black/50') ||
        target.classList.contains('bg-black/55') ||
        target.classList.contains('bg-black/60') ||
        target.classList.contains('bg-black/70') ||
        target.classList.contains('bg-black/80') ||
        target.classList.contains('bg-black/85') ||
        target.classList.contains('bg-black/90') ||
        target.getAttribute('role') === 'dialog')
    ) {
      triggerPopupClose();
      return;
    }

    // 5. Interactive switch toggles, checkboxes, and radios
    const isInteractiveToggle = target.matches('input[type="checkbox"], input[type="radio"], [role="switch"], [role="switch"] *');
    if (isInteractiveToggle) {
      triggerSelection();
    }
  };

  // We listen to click with capture=true for standard gesture authorized execution
  window.addEventListener('click', handleDocumentClick, { capture: true, passive: true });

  return () => {
    window.removeEventListener('click', handleDocumentClick, { capture: true });
    globalHapticsActive = false;
  };
};
