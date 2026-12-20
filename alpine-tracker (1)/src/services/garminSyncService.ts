import { fetchWithAuth, getAuthHeader } from '../utils/apiAuth';
import { getActiveGarminRemoteUrl, getGarminRequestHeaders, getServerMode } from '../utils/networkUtils';

export class GarminSyncService {
  private static async getHeaders(): Promise<Record<string, string>> {
    const authHeaders = await getAuthHeader();
    const garminHeaders = getGarminRequestHeaders();
    return {
      'Content-Type': 'application/json',
      ...garminHeaders,
      ...authHeaders
    };
  }

  private static async safeJsonFetch(path: string, options: RequestInit) {
    try {
      const response = await fetchWithAuth(path, options);
      const status = response.status;
      const text = await response.text();
      let data: any = null;

      try {
        data = text && text.trim() ? JSON.parse(text) : {};
      } catch (parseErr) {
        data = { success: false, error: response.statusText || 'Error de formato en respuesta del servidor' };
      }

      const isHibernating = status === 503 || text.includes('hibernat') || text.includes('Render');
      if (isHibernating && !data.error) {
        data.error = 'El servidor de Garmin Connect en Render está hibernando (Cold-Start). Espera 30-60 segundos e inténtalo de nuevo.';
      }

      return {
        ok: response.ok && Boolean(data?.success !== false),
        status,
        data,
        isHibernating,
        mfaRequired: Boolean(data?.mfaRequired || data?.mfa_code_required || data?.mfa),
        error: data?.error || data?.detail || (!response.ok ? `Error ${status} en comunicación con Garmin` : null)
      };
    } catch (err: any) {
      return {
        ok: false,
        status: 0,
        data: null,
        isHibernating: false,
        mfaRequired: false,
        error: err.message || 'Error de red al conectar con el microservicio de Garmin.'
      };
    }
  }

  /**
   * 1. Obtener estado de conexión con Garmin Connect
   */
  static async getStatus() {
    const headers = await this.getHeaders();
    return this.safeJsonFetch('/api/garmin/status', {
      method: 'GET',
      headers
    });
  }

  /**
   * 2. Conectar cuenta de Garmin Connect (Autenticación)
   */
  static async login(email: string, password?: string) {
    const headers = await this.getHeaders();
    const mode = getServerMode();
    const remoteUrl = getActiveGarminRemoteUrl();

    return this.safeJsonFetch('/api/garmin/login', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email,
        password,
        garminSessionConsent: true,
        serverMode: mode,
        remoteUrl
      })
    });
  }

  /**
   * 3. Enviar código de verificación en dos pasos (MFA / 2FA)
   */
  static async submitMfa(email: string, mfaCode: string) {
    const headers = await this.getHeaders();
    const mode = getServerMode();
    const remoteUrl = getActiveGarminRemoteUrl();

    return this.safeJsonFetch('/api/garmin/mfa', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email,
        mfa_code: mfaCode,
        garminSessionConsent: true,
        serverMode: mode,
        remoteUrl
      })
    });
  }

  /**
   * 4. Obtener actividades registradas en Garmin Connect
   */
  static async fetchActivities(email: string, password?: string, limit: number = 20) {
    const headers = await this.getHeaders();
    const mode = getServerMode();
    const remoteUrl = getActiveGarminRemoteUrl();

    return this.safeJsonFetch('/api/garmin/activities', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email,
        password: password || undefined,
        limit,
        garminSessionConsent: true,
        serverMode: mode,
        remoteUrl
      })
    });
  }

  /**
   * 5. Obtener estadísticas diarias / métricas biométricas
   */
  static async fetchStats(email: string) {
    const headers = await this.getHeaders();
    const mode = getServerMode();
    const remoteUrl = getActiveGarminRemoteUrl();

    return this.safeJsonFetch('/api/garmin/stats', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email,
        garminSessionConsent: true,
        serverMode: mode,
        remoteUrl
      })
    });
  }

  /**
   * 6. Importar tokens de sesión OAuth1 / OAuth2 (Bypass de bloqueo Cloud WAF 403)
   */
  static async importTokens(email: string, tokens: any) {
    const headers = await this.getHeaders();
    const mode = getServerMode();
    const remoteUrl = getActiveGarminRemoteUrl();

    return this.safeJsonFetch('/api/garmin/import-tokens', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email,
        tokens,
        garminSessionConsent: true,
        serverMode: mode,
        remoteUrl
      })
    });
  }

  /**
   * 7. Descargar archivo GPX de una actividad
   */
  static async downloadActivityGpx(activityId: string): Promise<string | null> {
    try {
      const headers = await this.getHeaders();
      const response = await fetchWithAuth(`/api/garmin/activities/${activityId}/gpx`, {
        method: 'GET',
        headers
      });

      if (!response.ok) {
        console.warn(`Error ${response.status} al descargar GPX de la actividad ${activityId}`);
        return null;
      }

      return await response.text();
    } catch (err) {
      console.error('Error descargando GPX de Garmin:', err);
      return null;
    }
  }

  /**
   * 8. Desconectar la cuenta y revocar sesión
   */
  static async disconnect() {
    const headers = await this.getHeaders();
    return this.safeJsonFetch('/api/garmin/disconnect', {
      method: 'POST',
      headers,
      body: JSON.stringify({})
    });
  }
}
