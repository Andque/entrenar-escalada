import { Capacitor } from '@capacitor/core';

export const RENDER_BACKEND_URL = 'https://alpine-tracker-backend.onrender.com';
export const OFFICIAL_WEB_URL = 'https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app';

/**
 * Gets the active Garmin remote backend URL (custom or Render default).
 */
export function getActiveGarminRemoteUrl(): string {
  if (typeof window !== 'undefined') {
    const custom = localStorage.getItem('custom_garmin_backend_url');
    if (custom && custom.startsWith('http')) {
      return custom.endsWith('/') ? custom.slice(0, -1) : custom;
    }
  }
  return RENDER_BACKEND_URL;
}

/**
 * Sets a custom remote backend URL for Garmin microservice.
 */
export function setCustomGarminRemoteUrl(url: string | null): void {
  if (typeof window !== 'undefined') {
    if (url && url.trim().startsWith('http')) {
      const clean = url.trim().endsWith('/') ? url.trim().slice(0, -1) : url.trim();
      localStorage.setItem('custom_garmin_backend_url', clean);
    } else {
      localStorage.removeItem('custom_garmin_backend_url');
    }
    window.dispatchEvent(new Event('garmin_backend_url_changed'));
  }
}

/**
 * Checks if a path, query, or context is related to Garmin.
 */
export function isGarminRelated(pathOrContext?: string): boolean {
  if (!pathOrContext) return false;
  const normalized = pathOrContext.toLowerCase();
  // Note: /api/garmin/disconnect is handled by Node.js server.ts, not Render
  return normalized.includes('garmin') && !normalized.includes('disconnect');
}

/**
 * Gets the current server mode ('local' or 'render').
 * Defaults to 'render' so Garmin Connect uses the dedicated Render Python service by default.
 */
export function getServerMode(): 'local' | 'render' {
  if (typeof window === 'undefined') return 'render';
  if (Capacitor.isNativePlatform()) return 'render';
  const saved = localStorage.getItem('server_mode');
  if (saved === 'local' || saved === 'render') return saved;
  return 'render';
}

/**
 * Sets the server mode ('local' or 'render').
 */
export function setServerMode(mode: 'local' | 'render'): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('server_mode', mode);
    if (mode === 'render') {
      localStorage.setItem('strava_backend_url', OFFICIAL_WEB_URL);
    } else {
      localStorage.setItem('strava_backend_url', window.location.origin);
    }
    window.dispatchEvent(new Event('server_mode_changed'));
  }
}

/**
 * Resolves the backend URL of the application, taking into account the environment
 * (Web vs. Native Capacitor APK) and user preference (Local vs Render on PC).
 * 
 * @param settings Optional settings object from Firestore to check lastDetectedBackendUrl
 * @param contextPath Optional endpoint path/context to determine specific service routing (Garmin vs Strava)
 * @returns The resolved backend URL (without trailing slash)
 */
export function getBackendUrl(settings?: { lastDetectedBackendUrl?: string } | null, contextPath: string = ''): string {
  const isNative = typeof window !== 'undefined' && Capacitor.isNativePlatform();

  // On native platforms (APKs), route Garmin to dedicated Render backend and other traffic to Cloud Run
  if (isNative) {
    if (isGarminRelated(contextPath)) {
      return getActiveGarminRemoteUrl();
    }
    return OFFICIAL_WEB_URL;
  }

  // On standard Web browser: always default to the current page origin,
  // unless user explicitly selected Render mode for Garmin
  if (typeof window !== 'undefined') {
    if (isGarminRelated(contextPath) && getServerMode() === 'render') {
      return getActiveGarminRemoteUrl();
    }
    return window.location.origin;
  }

  return 'http://localhost:3000';
}

/**
 * Resolves the absolute backend origin URL (e.g. for cross-origin fetches).
 */
export function getBackendOrigin(settings?: { lastDetectedBackendUrl?: string } | null, contextPath: string = ''): string {
  const backendUrl = getBackendUrl(settings, contextPath);
  try {
    return new URL(backendUrl).origin;
  } catch (e) {
    return backendUrl || (isGarminRelated(contextPath) ? RENDER_BACKEND_URL : OFFICIAL_WEB_URL);
  }
}

/**
 * Resolves the API URL for a given path.
 */
export function getApiUrl(apiPath: string, settings?: { lastDetectedBackendUrl?: string } | null): string {
  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const isNative = typeof window !== 'undefined' && Capacitor.isNativePlatform();
  
  if (isNative) {
    if (isGarminRelated(cleanPath)) {
      return `${getActiveGarminRemoteUrl()}${cleanPath}`;
    }
    const customUrl = settings?.lastDetectedBackendUrl || (typeof window !== 'undefined' ? localStorage.getItem('strava_backend_url') : null);
    if (customUrl && customUrl.startsWith('http')) {
      const cleanBase = customUrl.endsWith('/') ? customUrl.slice(0, -1) : customUrl;
      return `${cleanBase}${cleanPath}`;
    }
    return `${OFFICIAL_WEB_URL}${cleanPath}`;
  }

  if (typeof window !== 'undefined' && isGarminRelated(cleanPath) && getServerMode() === 'render') {
    return `${getActiveGarminRemoteUrl()}${cleanPath}`;
  }

  return cleanPath;
}

/**
 * Resolves the request headers needed for Garmin proxying (local vs render).
 */
export function getGarminRequestHeaders(mode?: 'local' | 'render'): Record<string, string> {
  const activeMode = mode || getServerMode();
  return {
    'x-garmin-server-mode': activeMode,
    'x-garmin-remote-url': getActiveGarminRemoteUrl()
  };
}

/**
 * Resolves an absolute API URL for any path.
 */
export function getAbsoluteApiUrl(apiPath: string, settings?: { lastDetectedBackendUrl?: string } | null): string {
  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  if (cleanPath.startsWith('http')) return cleanPath;

  const isNative = typeof window !== 'undefined' && Capacitor.isNativePlatform();
  
  // On native platform (APK):
  if (isNative) {
    if (isGarminRelated(cleanPath)) {
      return `${getActiveGarminRemoteUrl()}${cleanPath}`;
    }
    const customUrl = settings?.lastDetectedBackendUrl || (typeof window !== 'undefined' ? localStorage.getItem('strava_backend_url') : null);
    if (customUrl && customUrl.startsWith('http')) {
      const cleanBase = customUrl.endsWith('/') ? customUrl.slice(0, -1) : customUrl;
      return `${cleanBase}${cleanPath}`;
    }
    return `${OFFICIAL_WEB_URL}${cleanPath}`;
  }

  // On standard Web browser: always use the current page origin to prevent CORS/Failed to fetch errors,
  // letting the Node.js server.ts handle the upstream proxy to either local or Render backend.
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${cleanPath}`;
  }

  return cleanPath;
}

const SAFE_AUTH_ORIGINS = [
  'https://ais-dev-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app',
  'https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

/**
 * Resolves a strict targetOrigin for window.opener.postMessage instead of wildcard '*'.
 */
export function getSafePostMessageOrigin(): string {
  if (typeof window === 'undefined') return OFFICIAL_WEB_URL;
  const origin = window.location.origin.toLowerCase();
  if (SAFE_AUTH_ORIGINS.includes(origin) || origin.endsWith('.run.app')) {
    return window.location.origin;
  }
  return OFFICIAL_WEB_URL;
}




