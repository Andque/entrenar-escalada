import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createOpaqueOAuthState,
  consumeOAuthState,
  encryptToken,
  decryptToken,
  buildStravaAuthorizeUrl,
  renderSecureCallbackHtml,
  sanitizeForLogging,
  isAllowedRedirectUri,
  isAllowedOrigin,
  ALLOWED_REDIRECT_URIS,
  refreshStravaTokenEncrypted,
  _resetOAuthStates
} from '../src/server/stravaAuthService';

describe('Strava OAuth Security & Protection Suite', () => {
  beforeEach(() => {
    _resetOAuthStates();
    process.env.STRAVA_CLIENT_ID = 'test_strava_client_id_123';
    process.env.STRAVA_CLIENT_SECRET = 'test_strava_client_secret_xyz';
    process.env.STRAVA_TOKEN_ENCRYPTION_KEY = 'test-strava-encryption-key-unit-suite';
  });

  describe('1. State Criptográficamente Aleatorio y Único', () => {
    it('genera states de longitud suficiente y únicos en cada llamada', () => {
      const state1 = createOpaqueOAuthState('user_123');
      const state2 = createOpaqueOAuthState('user_123');

      expect(state1).not.toBe(state2);
      expect(state1.length).toBeGreaterThanOrEqual(48);
      expect(state2.length).toBeGreaterThanOrEqual(48);
    });

    it('vincula el state al Firebase UID autenticado de forma opaca sin revelar el UID', () => {
      const uid = 'sensitive_firebase_uid_987654';
      const state = createOpaqueOAuthState(uid);

      // El state es opaco y no debe contener el UID en texto claro
      expect(state).not.toContain(uid);
      expect(state).not.toContain('sensitive');
    });
  });

  describe('2. State Ausente (Missing State)', () => {
    it('falla cuando el state es null, undefined o cadena vacía', () => {
      const resNull = consumeOAuthState(null as any);
      expect(resNull.valid).toBe(false);
      expect(resNull.reason).toBe('MISSING');

      const resUndef = consumeOAuthState(undefined as any);
      expect(resUndef.valid).toBe(false);
      expect(resUndef.reason).toBe('MISSING');

      const resEmpty = consumeOAuthState('');
      expect(resEmpty.valid).toBe(false);
      expect(resEmpty.reason).toBe('MISSING');
    });
  });

  describe('3. State Manipulado (Manipulated State)', () => {
    it('falla cuando el state es alterado o manipulado', () => {
      const legitimateState = createOpaqueOAuthState('user_alice');
      
      // Alterar el state
      const tamperedState = legitimateState.slice(0, -2) + (legitimateState.endsWith('a') ? 'b' : 'a');
      
      const res = consumeOAuthState(tamperedState);
      expect(res.valid).toBe(false);
      expect(res.reason).toBe('INVALID');
    });

    it('falla cuando se pasa un state arbitrario no generado por el servidor', () => {
      const forgedState = 'a'.repeat(64);
      const res = consumeOAuthState(forgedState);
      expect(res.valid).toBe(false);
      expect(res.reason).toBe('INVALID');
    });
  });

  describe('4. State Expirado (Expired State con TTL de 5 minutos)', () => {
    it('rechaza un state cuya antigüedad supera el TTL de 5 minutos', () => {
      // Creamos un state con timestamp de hace 6 minutos
      const oldTimestamp = Date.now() - (6 * 60 * 1000);
      const expiredState = createOpaqueOAuthState('user_alice', undefined, undefined, oldTimestamp);

      const res = consumeOAuthState(expiredState);
      expect(res.valid).toBe(false);
      expect(res.reason).toBe('EXPIRED');
    });

    it('acepta un state dentro del límite de 5 minutos', () => {
      // Creamos un state con timestamp de hace 2 minutos
      const recentTimestamp = Date.now() - (2 * 60 * 1000);
      const validState = createOpaqueOAuthState('user_alice', undefined, undefined, recentTimestamp);

      const res = consumeOAuthState(validState);
      expect(res.valid).toBe(true);
      if (res.valid) {
        expect(res.record.uid).toBe('user_alice');
      }
    });
  });

  describe('5. Callback Repetido (Replay Attack Prevention / Single Use)', () => {
    it('el state solo puede ser consumido UNA vez y se borra inmediatamente tras el primer uso', () => {
      const state = createOpaqueOAuthState('user_bob');

      // Primer consumo: éxito
      const firstConsumption = consumeOAuthState(state);
      expect(firstConsumption.valid).toBe(true);
      if (firstConsumption.valid) {
        expect(firstConsumption.record.uid).toBe('user_bob');
      }

      // Segundo consumo idéntico: debe fallar (ataque de replay)
      const secondConsumption = consumeOAuthState(state);
      expect(secondConsumption.valid).toBe(false);
      expect(secondConsumption.reason).toBe('INVALID'); // Ya fue eliminado del Map
    });
  });

  describe('6. Usuario Diferente (User Mismatch Prevention)', () => {
    it('rechaza el consumo si el usuario autenticado que completa el flujo difiere del que inició', () => {
      const stateForAlice = createOpaqueOAuthState('user_alice');

      // Bob intenta consumir o validar el state de Alice
      const consumptionByBob = consumeOAuthState(stateForAlice, 'user_bob');
      expect(consumptionByBob.valid).toBe(false);
      expect(consumptionByBob.reason).toBe('USER_MISMATCH');

      // Alice sí puede consumirlo
      const consumptionByAlice = consumeOAuthState(stateForAlice, 'user_alice');
      expect(consumptionByAlice.valid).toBe(true);
      if (consumptionByAlice.valid) {
        expect(consumptionByAlice.record.uid).toBe('user_alice');
      }
    });
  });

  describe('7. Redirect Externo no Autorizado (Open Redirect Protection)', () => {
    it('rechaza redirect URIs arbitrarias o externas no incluidas en la allowlist', () => {
      const maliciousRedirects = [
        'https://evil-attacker.com/api/auth/strava/callback',
        'http://phishing-site.org/callback',
        'https://subdomain.google.com.attacker.com/callback',
        'javascript:alert(1)',
        'data:text/html,<html></html>'
      ];

      for (const uri of maliciousRedirects) {
        expect(isAllowedRedirectUri(uri)).toBe(false);
      }
    });

    it('acepta únicamente redirect URIs válidas de la allowlist', () => {
      for (const uri of ALLOWED_REDIRECT_URIS) {
        expect(isAllowedRedirectUri(uri)).toBe(true);
      }
    });

    it('buildStravaAuthorizeUrl rechaza redirect URIs fuera de la allowlist y usa la URI permitida por defecto', () => {
      const authResult = buildStravaAuthorizeUrl(
        'user_charlie',
        'https://hacker.com/steal-code' // Origen malicioso
      );

      expect(authResult.url).not.toContain('hacker.com');
      // Debe contener la redirect_uri de la allowlist
      expect(authResult.url).toContain('redirect_uri=https%3A%2F%2Fais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app%2Fapi%2Fauth%2Fstrava%2Fcallback');
      expect(authResult.state).toBeDefined();
    });
  });

  describe('8. Filtración de Tokens en URL, Logs, HTML y Respuestas', () => {
    it('renderSecureCallbackHtml nunca renderiza access tokens ni refresh tokens en el HTML', () => {
      const sensitiveAccessToken = 'strava_access_token_super_secret_xyz123';
      const sensitiveRefreshToken = 'strava_refresh_token_very_confidential_abc789';

      const html = renderSecureCallbackHtml({
        success: true,
        athleteName: 'Juan Carlos',
        targetOrigin: 'https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app'
      });

      expect(html).not.toContain(sensitiveAccessToken);
      expect(html).not.toContain(sensitiveRefreshToken);
      expect(html).not.toContain('secret');
      expect(html).toContain('Juan Carlos');
      // Debe indicar que las credenciales fueron almacenadas en el servidor de forma segura
      expect(html).toContain('credenciales han sido cifradas y almacenadas de forma segura');
    });

    it('renderSecureCallbackHtml restringe el postMessage al targetOrigin verificado y no usa "*"', () => {
      const html = renderSecureCallbackHtml({
        success: true,
        targetOrigin: 'https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app'
      });

      expect(html).toContain('postMessage');
      expect(html).not.toContain("postMessage(message, '*')");
      expect(html).not.toContain('postMessage(message, "*")');
      expect(html).toContain('https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app');
    });

    it('sanitizeForLogging elimina tokens, contraseñas, secretos y encabezados Authorization', () => {
      const sensitiveData = {
        accessToken: 'strava_token_1234567890',
        refreshToken: 'refresh_secret_abcdefghij',
        password: 'UserSecretPassword!',
        clientSecret: 'strava_app_client_secret_999',
        headers: {
          authorization: 'Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.sensitive_payload'
        },
        regularField: 'safe public data'
      };

      const sanitized = sanitizeForLogging(sensitiveData);

      expect(sanitized.accessToken).toBe('[REDACTED]');
      expect(sanitized.refreshToken).toBe('[REDACTED]');
      expect(sanitized.password).toBe('[REDACTED]');
      expect(sanitized.clientSecret).toBe('[REDACTED]');
      expect(sanitized.headers.authorization).toBe('[REDACTED]');
      expect(sanitized.regularField).toBe('safe public data');
    });

    it('cifrado AES-256-GCM protege los tokens en reposo y detecta manipulaciones', () => {
      const originalToken = 'strava_secret_token_to_encrypt_789456';
      const encrypted = encryptToken(originalToken);

      // El token cifrado no debe exponer el texto plano
      expect(encrypted).not.toContain(originalToken);
      expect(encrypted).toContain(':'); // IV : AuthTag : Ciphertext

      // Descifrado recupera el token original
      const decrypted = decryptToken(encrypted);
      expect(decrypted).toBe(originalToken);

      // Texto alterado/manipulado debe fallar al descifrar (integridad GCM)
      const parts = encrypted.split(':');
      const tamperedCiphertext = parts[0] + ':' + parts[1] + ':' + 'badciphertext';
      expect(() => decryptToken(tamperedCiphertext)).toThrow();
    });

    it('falla con error claro si faltan STRAVA_TOKEN_ENCRYPTION_KEY y STRAVA_ENCRYPTION_KEY', () => {
      const prevToken = process.env.STRAVA_TOKEN_ENCRYPTION_KEY;
      const prevLegacy = process.env.STRAVA_ENCRYPTION_KEY;
      delete process.env.STRAVA_TOKEN_ENCRYPTION_KEY;
      delete process.env.STRAVA_ENCRYPTION_KEY;
      try {
        expect(() => encryptToken('strava_secret')).toThrow(/STRAVA_TOKEN_ENCRYPTION_KEY/);
      } finally {
        if (prevToken !== undefined) process.env.STRAVA_TOKEN_ENCRYPTION_KEY = prevToken;
        if (prevLegacy !== undefined) process.env.STRAVA_ENCRYPTION_KEY = prevLegacy;
      }
    });
  });

  describe('9. Renovación Continua de Tokens (Duración > 6 horas con Refresh Token)', () => {
    it('renueva el access_token usando refresh_token y soporta customClientId/Secret', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          access_token: 'new_fresh_strava_access_token_999',
          refresh_token: 'new_fresh_strava_refresh_token_888',
          expires_at: Math.floor(Date.now() / 1000) + 21600
        })
      });
      const originalFetch = globalThis.fetch;
      globalThis.fetch = mockFetch;

      try {
        const encryptedRefresh = encryptToken('old_refresh_token_123');
        const customId = 'custom_client_456';
        const customSecret = 'custom_secret_789';

        const result = await refreshStravaTokenEncrypted(encryptedRefresh, customId, customSecret);

        expect(mockFetch).toHaveBeenCalledTimes(1);
        const [url, options] = mockFetch.mock.calls[0];
        expect(url).toBe('https://www.strava.com/api/v3/oauth/token');
        const parsedBody = JSON.parse(options.body);
        expect(parsedBody.client_id).toBe(customId);
        expect(parsedBody.client_secret).toBe(customSecret);
        expect(parsedBody.refresh_token).toBe('old_refresh_token_123');
        expect(parsedBody.grant_type).toBe('refresh_token');

        expect(decryptToken(result.encryptedAccessToken)).toBe('new_fresh_strava_access_token_999');
        expect(decryptToken(result.encryptedRefreshToken)).toBe('new_fresh_strava_refresh_token_888');
        expect(result.expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000));
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('falla de forma segura si no existen credenciales de Strava ni en env ni custom', async () => {
      delete process.env.STRAVA_CLIENT_ID;
      delete process.env.STRAVA_CLIENT_SECRET;

      const encryptedRefresh = encryptToken('some_refresh_token');
      await expect(refreshStravaTokenEncrypted(encryptedRefresh)).rejects.toThrow(
        /Credenciales de Strava no configuradas/i
      );
    });
  });

  describe('10. Bóveda Persistente de Servidor (Strava Vault Persistence)', () => {
    it('almacena, recupera y aísla credenciales encriptadas de Strava por UID', async () => {
      const { saveStravaVaultTokens, getStravaVaultTokens, deleteStravaVaultTokens } = await import('../src/server/stravaVault');
      const testUid = 'user_vault_test_123';
      const otherUid = 'user_vault_test_456';

      const tokens = {
        encryptedAccessToken: encryptToken('strava_access_token_abc'),
        encryptedRefreshToken: encryptToken('strava_refresh_token_def'),
        expiresAt: 1893456000,
        athleteId: 123456,
        athleteName: 'Andres Test'
      };

      // Guardar en la bóveda
      saveStravaVaultTokens(testUid, tokens);

      // Recuperar para el UID autenticado
      const retrieved = getStravaVaultTokens(testUid);
      expect(retrieved).not.toBeNull();
      expect(retrieved?.encryptedAccessToken).toBe(tokens.encryptedAccessToken);
      expect(retrieved?.encryptedRefreshToken).toBe(tokens.encryptedRefreshToken);
      expect(retrieved?.athleteName).toBe('Andres Test');

      // Aislamiento: otro UID no debe tener acceso a estas credenciales
      const otherRetrieved = getStravaVaultTokens(otherUid);
      expect(otherRetrieved).toBeNull();

      // Borrar de la bóveda (desconexión)
      deleteStravaVaultTokens(testUid);
      const afterDelete = getStravaVaultTokens(testUid);
      expect(afterDelete).toBeNull();
    });
  });
});
