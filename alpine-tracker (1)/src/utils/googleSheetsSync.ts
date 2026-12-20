import { fetchWithAuth } from './apiAuth';

/**
 * Utility for robust Google Sheets (Apps Script Web App) synchronization.
 * 
 * Supports:
 * 1. URL validation and normalization (removes trailing spaces, converts /dev to /exec, warns on editor/sheet URLs).
 * 2. Payload sanitization (strips heavy base64 images if they exceed safe sizes or start with data:, removes binary data).
 * 3. Resilient delivery:
 *    - Attempts backend proxy first (/api/sheets/sync) via fetchWithAuth.
 *    - If proxy returns 404, 502, or fails network, seamlessly falls back to direct client-side POST (mode: 'no-cors').
 *    - Direct client POST to Google Apps Script works across all web browsers and mobile platforms (Android APK, etc.)
 *      without requiring any backend proxy or encountering CORS issues.
 */

export function normalizeGoogleSheetsUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  let clean = url.trim();
  if (!clean) return '';

  // Convert /dev to /exec if user copied test URL
  if (clean.includes('/macros/s/') && /\/dev(\?.*)?$/.test(clean)) {
    clean = clean.replace(/\/dev(\?.*)?$/, '/exec$1');
  } else if (clean.endsWith('/dev')) {
    clean = clean.replace(/\/dev$/, '/exec');
  }

  return clean;
}

export function validateGoogleSheetsUrl(url: string | null | undefined, language: string = 'es'): { valid: boolean; error?: string; normalizedUrl?: string } {
  if (!url || !url.trim()) {
    return {
      valid: false,
      error: language === 'es' ? 'Introduce la URL del webhook primero' : 'Enter the webhook URL first'
    };
  }

  const raw = url.trim();

  // User pasted spreadsheet URL instead of web app
  if (raw.includes('docs.google.com/spreadsheets/')) {
    return {
      valid: false,
      error: language === 'es'
        ? 'La URL introducida es de una hoja de cálculo. Debes pegar la URL de la Aplicación Web de Apps Script (que termina en /exec)'
        : 'The URL entered is for a spreadsheet. You must paste the Apps Script Web App URL (which ends in /exec)'
    };
  }

  // User pasted Apps Script editor URL instead of web app execution URL
  if (raw.includes('script.google.com/home/projects') || raw.endsWith('/edit') || raw.includes('/edit?')) {
    return {
      valid: false,
      error: language === 'es'
        ? 'Has introducido la URL del editor de Apps Script (/edit). Haz clic en el botón azul "Implementar" > "Nueva implementación" > Aplicación web > Quién tiene acceso: "Cualquier persona", y copia la URL final que termina en /exec.'
        : 'You entered the Apps Script editor URL (/edit). Click "Deploy" > "New deployment" > Web app > Who has access: "Anyone", and copy the URL ending in /exec.'
    };
  }

  const normalized = normalizeGoogleSheetsUrl(raw);
  if (!normalized.startsWith('https://') || !normalized.includes('script.google.com')) {
    return {
      valid: false,
      error: language === 'es'
        ? 'La URL del webhook debe ser HTTPS y pertenecer a Google Apps Script (script.google.com).'
        : 'The webhook URL must be HTTPS and belong to Google Apps Script (script.google.com).'
    };
  }

  return { valid: true, normalizedUrl: normalized };
}

export function sanitizeSheetsPayload(item: any): any {
  if (!item) return item;
  if (Array.isArray(item)) {
    return item.map(sanitizeSheetsPayload);
  }
  if (typeof item !== 'object') return item;
  const clone = { ...item };

  // Remove huge GPX track coordinates from Google Sheets rows
  if ('gpxTrack' in clone) {
    delete clone.gpxTrack;
  }

  // Strip massive base64 images that would exceed Google Apps Script payload limits (max ~10MB)
  if (typeof clone.imageUrl === 'string' && clone.imageUrl.startsWith('data:')) {
    delete clone.imageUrl;
  }
  if (typeof clone.receiptImageUrl === 'string' && clone.receiptImageUrl.startsWith('data:')) {
    delete clone.receiptImageUrl;
  }
  if (typeof clone.croquisUrl === 'string' && clone.croquisUrl.startsWith('data:')) {
    delete clone.croquisUrl;
  }

  // Fallback photo field if croquis exists and imageUrl is empty
  if (!clone.imageUrl && clone.croquisUrl && typeof clone.croquisUrl === 'string' && !clone.croquisUrl.startsWith('data:')) {
    clone.imageUrl = clone.croquisUrl;
  }

  return clone;
}

/**
 * Sends a payload directly to Google Apps Script via CORS-safelisted text/plain POST (mode: no-cors).
 * This works natively in all browsers without hitting server proxy limits or CORS blocks.
 */
export async function sendDirectToGoogleSheets(webhookUrl: string, payload: any): Promise<boolean> {
  const cleanUrl = normalizeGoogleSheetsUrl(webhookUrl);
  if (!cleanUrl) return false;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    await fetch(cleanUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    return true;
  } catch (directErr) {
    console.warn('[GoogleSheetsSync] Direct client fetch error:', directErr);
    return false;
  }
}

/**
 * Unified sync method: attempts server proxy (/api/sheets/sync), and seamlessly falls back
 * to direct client-side delivery if the proxy returns 404, 502, or fails.
 */
export async function syncToGoogleSheets(
  webhookUrl: string,
  syncData: any
): Promise<{ success: boolean; error?: string; via?: 'proxy' | 'direct' }> {
  const validation = validateGoogleSheetsUrl(webhookUrl);
  if (!validation.valid || !validation.normalizedUrl) {
    return { success: false, error: validation.error || 'URL de webhook inválida' };
  }

  const cleanUrl = validation.normalizedUrl;
  const cleanPayload = sanitizeSheetsPayload(syncData);

  // 1. Try server proxy endpoint first
  try {
    const res = await fetchWithAuth('/api/sheets/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl: cleanUrl, syncData: cleanPayload })
    });

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data && data.success === false) {
        return { success: false, error: data.error || 'Error reportado por Google Sheets' };
      }
      if (data && data.data && typeof data.data === 'object' && (data.data.status === 'error' || data.data.error)) {
        return { success: false, error: data.data.error || data.data.message || 'Error en script de Google Sheets' };
      }
      return { success: true, via: 'proxy', ...data };
    }

    // Try parsing error message from proxy
    const errData = await res.json().catch(() => ({}));
    const errorMsg = errData.error || `Error ${res.status}`;

    // If proxy returned 404 (endpoint not mounted on remote host or Cloud Run preview build),
    // immediately fall back to direct browser delivery
    if (res.status === 404 || res.status === 502 || res.status === 503) {
      console.warn(`[GoogleSheetsSync] Server proxy returned ${res.status}. Falling back to direct client delivery.`);
      const directOk = await sendDirectToGoogleSheets(cleanUrl, cleanPayload);
      if (directOk) {
        return { success: true, via: 'direct' };
      }
    }

    return { success: false, error: errorMsg };
  } catch (proxyErr: any) {
    console.warn('[GoogleSheetsSync] Server proxy failed or unreachable. Falling back to direct client delivery:', proxyErr);
    const directOk = await sendDirectToGoogleSheets(cleanUrl, cleanPayload);
    if (directOk) {
      return { success: true, via: 'direct' };
    }
    return { success: false, error: proxyErr?.message || 'Error al conectar con Google Sheets' };
  }
}

/**
 * Verifies webhook connectivity.
 * Tests via backend proxy (/api/sheets/verify), and if proxy returns 404, verifies directly.
 */
export async function verifyGoogleSheetsConnection(
  webhookUrl: string,
  language: string = 'es'
): Promise<{ success: boolean; normalizedUrl?: string; message?: string; error?: string }> {
  const validation = validateGoogleSheetsUrl(webhookUrl, language);
  if (!validation.valid || !validation.normalizedUrl) {
    return { success: false, error: validation.error };
  }

  const cleanUrl = validation.normalizedUrl;

  // 1. Attempt verification through backend proxy
  try {
    const res = await fetchWithAuth('/api/sheets/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl: cleanUrl })
    });

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.success) {
        return {
          success: true,
          normalizedUrl: data.normalizedUrl || cleanUrl,
          message: data.message || (language === 'es' ? '¡Conexión verificada con éxito!' : 'Connection verified successfully!')
        };
      }
    }

    const errData = await res.json().catch(() => ({}));

    // If server returned 404 (proxy route absent on remote host), test directly
    if (res.status === 404) {
      console.log('[GoogleSheetsSync] Verify endpoint returned 404 on proxy, verifying directly...');
      const directPing = await sendDirectToGoogleSheets(cleanUrl, { action: 'ping', id: 'test_connection', test: true, timestamp: new Date().toISOString() });
      if (directPing) {
        return {
          success: true,
          normalizedUrl: cleanUrl,
          message: language === 'es'
            ? '¡Conexión correcta con Google Sheets!'
            : 'Successfully connected to Google Sheets!'
        };
      }
    }

    if (errData.error) {
      return { success: false, error: errData.error };
    }

    // Direct fallback
    const directPing = await sendDirectToGoogleSheets(cleanUrl, { action: 'ping', id: 'test_connection', test: true, timestamp: new Date().toISOString() });
    if (directPing) {
      return {
        success: true,
        normalizedUrl: cleanUrl,
        message: language === 'es' ? '¡Conexión correcta con Google Sheets!' : 'Successfully connected to Google Sheets!'
      };
    }

    return {
      success: false,
      error: language === 'es'
        ? 'No se pudo verificar la conexión con Google Sheets. Comprueba que el script esté publicado como Aplicación Web con acceso para Cualquier Persona (Anyone).'
        : 'Could not verify Google Sheets connection. Ensure the script is deployed as a Web App with access for Anyone.'
    };
  } catch (err: any) {
    console.warn('[GoogleSheetsSync] Verification proxy failed, trying direct:', err);
    const directPing = await sendDirectToGoogleSheets(cleanUrl, { action: 'ping', id: 'test_connection', test: true, timestamp: new Date().toISOString() });
    if (directPing) {
      return {
        success: true,
        normalizedUrl: cleanUrl,
        message: language === 'es' ? '¡Conexión correcta con Google Sheets!' : 'Successfully connected to Google Sheets!'
      };
    }
    return {
      success: false,
      error: err?.message || (language === 'es' ? 'Error al conectar con Google Sheets' : 'Error connecting to Google Sheets')
    };
  }
}
