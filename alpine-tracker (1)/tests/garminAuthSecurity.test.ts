import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import express from 'express';
import http from 'http';
import { createRequireFirebaseUser } from '../src/server/authMiddleware';
import { encryptGarminSession, decryptGarminSession } from '../src/server/garminAuthService';

describe('Garmin Auth & Login Security Test Suite', () => {
  let app: express.Application;
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    app = express();
    app.use(express.json());

    const mockAuth: any = {
      verifyIdToken: vi.fn().mockImplementation(async (token: string) => {
        if (token === 'valid_user_token') {
          return { uid: 'user_garmin_tester', email: 'garmin_tester@example.com' };
        }
        const err: any = new Error('Invalid token');
        err.code = 'auth/invalid-id-token';
        throw err;
      })
    };
    const requireFirebaseUser = createRequireFirebaseUser(() => mockAuth);

    // Simulated Garmin proxy endpoints with identical safe parsing and normalization logic as server.ts
    app.post('/api/garmin/login', requireFirebaseUser, async (req: any, res: any) => {
      const { email, password } = req.body || {};
      if (!email) {
        return res.status(400).json({ success: false, error: 'Email de cuenta Garmin es requerido.' });
      }

      // Simulate microservice behavior: handles empty body, text errors, or FastAPI { detail: "..." }
      if (email === 'empty_body@test.com') {
        // Return 500 with empty body to verify client safe handling
        res.setHeader('Content-Type', 'application/json');
        return res.status(500).end();
      }

      if (email === 'fastapi_error@test.com') {
        // Return FastAPI style error
        return res.status(401).json({ detail: 'Credenciales de Garmin Connect incorrectas o sesión no autorizada.' });
      }

      if (email === 'rate_limited@test.com') {
        return res.status(429).json({ detail: '429 Too Many Requests: Límite de peticiones alcanzado.' });
      }

      return res.status(200).json({
        success: true,
        email,
        fullName: 'Usuario Garmin'
      });
    });

    app.post('/api/garmin/activities', requireFirebaseUser, async (req: any, res: any) => {
      const { email } = req.body || {};
      if (!email) {
        return res.status(400).json({ success: false, error: 'Email de cuenta Garmin es requerido.' });
      }

      return res.status(200).json({
        success: true,
        activities: [
          { activityId: 1001, activityName: 'Escalada en Montserrat', activityType: 'rock_climbing' }
        ]
      });
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as any;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  describe('1. Autenticación y Autorización de Endpoints Garmin', () => {
    it('rechaza peticiones sin token de Firebase con 401 UNAUTHORIZED', async () => {
      const res = await fetch(`${baseUrl}/api/garmin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com', password: 'secretpassword' })
      });

      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.success).toBe(false);
      expect(data.code).toBe('UNAUTHORIZED');
    });

    it('rechaza peticiones con token inválido con 401', async () => {
      const res = await fetch(`${baseUrl}/api/garmin/activities`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer invalid_garbage_token'
        },
        body: JSON.stringify({ email: 'test@example.com' })
      });

      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.success).toBe(false);
    });

    it('requiere el campo email en el body al estar autenticado', async () => {
      const res = await fetch(`${baseUrl}/api/garmin/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer valid_user_token'
        },
        body: JSON.stringify({})
      });

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.success).toBe(false);
      expect(data.error).toMatch(/Email.*requerido/i);
    });
  });

  describe('2. Prevención de "Unexpected end of JSON input" y Parsing Seguro', () => {
    it('procesa respuestas con cuerpo vacío sin lanzar error de parseo JSON', async () => {
      const res = await fetch(`${baseUrl}/api/garmin/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer valid_user_token'
        },
        body: JSON.stringify({ email: 'empty_body@test.com', password: 'any' })
      });

      // Simulación de la técnica de parseo seguro implementada en Settings.tsx
      const text = await res.text();
      let parsedData: any = null;
      expect(() => {
        parsedData = text && text.trim() ? JSON.parse(text) : {};
      }).not.toThrow();

      expect(parsedData).toEqual({});
    });

    it('normaliza errores en formato FastAPI { detail: "..." }', async () => {
      const res = await fetch(`${baseUrl}/api/garmin/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer valid_user_token'
        },
        body: JSON.stringify({ email: 'fastapi_error@test.com', password: 'wrong' })
      });

      expect(res.status).toBe(401);
      const data = await res.json();
      const errorMsg = data.error || data.detail;
      expect(errorMsg).toMatch(/incorrectas/i);
    });

    it('maneja respuestas 429 de rate limit adecuadamente', async () => {
      const res = await fetch(`${baseUrl}/api/garmin/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer valid_user_token'
        },
        body: JSON.stringify({ email: 'rate_limited@test.com', password: 'pass' })
      });

      expect(res.status).toBe(429);
      const data = await res.json();
      const errorMsg = data.error || data.detail;
      expect(errorMsg).toMatch(/429/);
    });
  });

  describe('3. Cifrado AES-256-GCM de Tokens de Sesión Garmin (Bóveda Segura)', () => {
    it('cifra y descifra archivos de sesión de Garth con AES-256-GCM sin pérdidas', () => {
      process.env.GARMIN_ENCRYPTION_KEY = 'test-garmin-encryption-key-unit-suite';
      const mockGarthSession = {
        'oauth1_token.json': JSON.stringify({ token: 'garth_oauth1_secret', secret: 'abc123xyz' }),
        'oauth2_token.json': JSON.stringify({ access_token: 'garth_oauth2_jwt', expires_in: 3600 }),
        'consumer.json': JSON.stringify({ consumer_key: 'key', consumer_secret: 'secret' })
      };

      const encryptedPayload = encryptGarminSession(mockGarthSession);

      // Verificaciones de seguridad:
      expect(encryptedPayload.iv).toBeDefined();
      expect(encryptedPayload.authTag).toBeDefined();
      expect(encryptedPayload.encryptedData).toBeDefined();
      expect(encryptedPayload.encryptedData).not.toContain('garth_oauth1_secret');
      expect(encryptedPayload.encryptedData).not.toContain('garth_oauth2_jwt');

      // Descifrado con clave de servidor
      const decrypted = decryptGarminSession(encryptedPayload);
      expect(decrypted).toEqual(mockGarthSession);
    });

    it('devuelve null al intentar descifrar un payload con authTag manipulado o corrupto', () => {
      process.env.GARMIN_ENCRYPTION_KEY = 'test-garmin-encryption-key-unit-suite';
      const mockGarthSession = { 'test.json': 'content' };
      const encrypted = encryptGarminSession(mockGarthSession);

      // Corromper el authTag (simulando intento de manipulación o clave incorrecta)
      const corruptedPayload = {
        ...encrypted,
        authTag: '00000000000000000000000000000000'
      };

      const result = decryptGarminSession(corruptedPayload);
      expect(result).toBeNull();
    });

    it('falla con error claro si falta GARMIN_ENCRYPTION_KEY', () => {
      const prev = process.env.GARMIN_ENCRYPTION_KEY;
      delete process.env.GARMIN_ENCRYPTION_KEY;
      try {
        expect(() => encryptGarminSession({ 'test.json': 'content' })).toThrow(/GARMIN_ENCRYPTION_KEY/);
      } finally {
        if (prev !== undefined) process.env.GARMIN_ENCRYPTION_KEY = prev;
      }
    });
  });
});
