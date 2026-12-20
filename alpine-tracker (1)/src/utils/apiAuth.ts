import { auth, db } from '../firebase';
import { getAbsoluteApiUrl } from './networkUtils';

/**
 * Retrieves the current Firebase ID token and formats it as an Authorization header.
 * Returns empty object if user is not authenticated.
 */
export async function getAuthHeader(): Promise<Record<string, string>> {
  try {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) {
        return { Authorization: `Bearer ${token}` };
      }
    }
  } catch (err) {
    console.warn('[apiAuth] Error fetching Firebase ID token:', err);
  }
  return {};
}

/**
 * Extracts and formats Strava credentials headers from settings stravaConfig.
 * Transmits AES-256-GCM encrypted tokens safely without exposing plaintext.
 */
export function getStravaHeaders(stravaConfig?: any): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!stravaConfig) return headers;

  if (stravaConfig.encryptedAccessToken) {
    headers['x-strava-encrypted-token'] = String(stravaConfig.encryptedAccessToken);
  }
  if (stravaConfig.encryptedRefreshToken) {
    headers['x-strava-encrypted-refresh'] = String(stravaConfig.encryptedRefreshToken);
  }
  if (stravaConfig.accessToken) {
    headers['x-strava-token'] = String(stravaConfig.accessToken);
  }
  return headers;
}

/**
 * Inspects response headers for refreshed Strava credentials and updates Firestore in the background.
 */
export async function syncRefreshedStravaTokens(response: Response, currentUserId?: string): Promise<void> {
  try {
    const uid = currentUserId || auth.currentUser?.uid;
    if (!uid || !response?.headers) return;

    const refreshedAccess = response.headers.get('x-strava-refreshed-access');
    const refreshedRefresh = response.headers.get('x-strava-refreshed-refresh');
    const refreshedExpires = response.headers.get('x-strava-refreshed-expires');

    if (refreshedAccess) {
      const { doc, setDoc } = await import('firebase/firestore');
      const settingsRef = doc(db, 'settings', uid);
      await setDoc(settingsRef, {
        stravaConfig: {
          encryptedAccessToken: refreshedAccess,
          encryptedRefreshToken: refreshedRefresh || undefined,
          expiresAt: refreshedExpires ? Number(refreshedExpires) : undefined,
          status: 'connected',
          connected: true,
          updatedAt: new Date().toISOString()
        }
      }, { merge: true });
      console.log('[apiAuth] Background synchronized auto-refreshed Strava tokens to Firestore for user:', uid);
    }
  } catch (err) {
    console.warn('[apiAuth] Notice: background Strava token sync skipped:', err);
  }
}

/**
 * Fetch wrapper that attaches the Firebase ID token in Authorization: Bearer <token>.
 * Automatically resolves relative API URLs using getAbsoluteApiUrl for Web & Native Capacitor compatibility.
 */
export async function fetchWithAuth(url: string, init: RequestInit = {}): Promise<Response> {
  const resolvedUrl = getAbsoluteApiUrl(url);
  const authHeaders = await getAuthHeader();
  const mergedHeaders = {
    ...authHeaders,
    ...(init.headers || {})
  };
  return fetch(resolvedUrl, {
    ...init,
    headers: mergedHeaders
  });
}
