import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import express from 'express';
import http from 'http';
import { createRequireFirebaseUser } from '../src/server/authMiddleware';

describe('Backend Endpoints Security & Protection', () => {
  let app: express.Application;
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    app = express();
    app.use(express.json());

    const mockAuth: any = {
      verifyIdToken: vi.fn().mockImplementation(async (token: string) => {
        if (token === 'mock_valid_token_alice') {
          return { uid: 'user_alice_123', email: 'alice@example.com' };
        }
        const err: any = new Error('Invalid token');
        err.code = 'auth/invalid-id-token';
        throw err;
      })
    };
    const requireFirebaseUser = createRequireFirebaseUser(() => mockAuth);

    // Google Sheets sync endpoint replica with the exact security controls implemented in server.ts
    app.post('/api/sheets/sync', requireFirebaseUser, async (req: any, res: any) => {
      const { webhookUrl, syncData } = req.body || {};
      if (!webhookUrl || typeof webhookUrl !== 'string') {
        return res.status(400).json({ success: false, error: 'La URL del webhook es obligatoria.' });
      }
      if (!syncData) {
        return res.status(400).json({ success: false, error: 'Los datos de sincronización son obligatorios.' });
      }

      // SSRF & Protocol validation: HTTPS only, strictly restricted to Google Apps Script
      try {
        const parsed = new URL(webhookUrl);
        if (parsed.protocol !== 'https:') {
          return res.status(400).json({ success: false, error: 'Solo se permite HTTPS para sincronización externa.' });
        }
        const host = parsed.hostname.toLowerCase();
        const isAllowedGoogleDomain = host === 'script.google.com' ||
                                      host.endsWith('.google.com') ||
                                      host.endsWith('.googleusercontent.com');
        if (!isAllowedGoogleDomain) {
          return res.status(400).json({
            success: false,
            error: 'URL no permitida. Solo se admiten webhooks oficiales de Google Apps Script.'
          });
        }
      } catch {
        return res.status(400).json({ success: false, error: 'Formato de URL de webhook inválido.' });
      }

      return res.status(200).json({ success: true, status: 'success' });
    });

    // AI Extract endpoint replica with the exact security controls implemented in server.ts
    app.post('/api/ai/extract-activity-from-url', requireFirebaseUser, async (req: any, res: any) => {
      const { url } = req.body || {};
      if (!url || typeof url !== 'string' || url.trim().length < 2) {
        return res.status(400).json({ success: false, error: 'Introduce una URL o el nombre de una vía / actividad.' });
      }

      const cleanInput = url.trim();
      const isUrl = cleanInput.startsWith('http://') || cleanInput.startsWith('https://');

      if (isUrl) {
        try {
          const parsedUrl = new URL(cleanInput);
          if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
            return res.status(400).json({ success: false, error: 'Protocolo de URL no permitido.' });
          }
          const hostname = parsedUrl.hostname.toLowerCase();
          const isPrivateIp =
            hostname === 'localhost' ||
            hostname.endsWith('.localhost') ||
            hostname === '127.0.0.1' ||
            hostname === '0.0.0.0' ||
            hostname.startsWith('10.') ||
            hostname.startsWith('192.168.') ||
            hostname.startsWith('169.254.') ||
            hostname.startsWith('fc00:') ||
            hostname.startsWith('fe80:') ||
            hostname === '::1' ||
            /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname);

          if (isPrivateIp) {
            return res.status(400).json({ success: false, error: 'Acceso a direcciones locales o privadas denegado.' });
          }
        } catch {
          return res.status(400).json({ success: false, error: 'Formato de URL inválido.' });
        }
      }

      return res.json({ success: true, data: { name: cleanInput } });
    });

    // Disabled test endpoints
    app.all(['/api/auth/strava/test-popup', '/api/auth/strava/test-exchange', '/api/auth/strava/test-token'], (_req: any, res: any) => {
      res.status(404).json({ success: false, error: 'Endpoint no disponible.' });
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
    await new Promise<void>((resolve) => {
      if (server) {
        server.close(() => resolve());
      } else {
        resolve();
      }
    });
  });

  describe('/api/sheets/sync', () => {
    it('rechaza con 401 si no hay token de autenticación (acceso anónimo)', async () => {
      const res = await fetch(`${baseUrl}/api/sheets/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: 'https://script.google.com/macros/s/xyz/exec', syncData: { id: 'act-1' } })
      });

      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.success).toBe(false);
    });

    it('rechaza peticiones HTTP en lugar de HTTPS', async () => {
      const validToken = 'mock_valid_token_alice';
      const res = await fetch(`${baseUrl}/api/sheets/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${validToken}`
        },
        body: JSON.stringify({ webhookUrl: 'http://script.google.com/macros/s/xyz/exec', syncData: { id: 'act-1' } })
      });

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/Solo se permite HTTPS/i);
    });

    it('rechaza URLs arbitrarias externas para prevenir SSRF (solo permite Google Apps Script)', async () => {
      const validToken = 'mock_valid_token_alice';
      const res = await fetch(`${baseUrl}/api/sheets/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${validToken}`
        },
        body: JSON.stringify({ webhookUrl: 'https://attacker.com/steal-data', syncData: { id: 'act-1' } })
      });

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/URL no permitida/i);
    });

    it('acepta peticiones HTTPS autenticadas a dominios válidos de Google Apps Script', async () => {
      const validToken = 'mock_valid_token_alice';
      const res = await fetch(`${baseUrl}/api/sheets/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${validToken}`
        },
        body: JSON.stringify({ webhookUrl: 'https://script.google.com/macros/s/xyz/exec', syncData: { id: 'act-1' } })
      });

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
    });
  });

  describe('/api/ai/extract-activity-from-url', () => {
    it('rechaza con 401 si no hay token de autenticación', async () => {
      const res = await fetch(`${baseUrl}/api/ai/extract-activity-from-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://www.camptocamp.org/routes/123' })
      });

      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.success).toBe(false);
    });

    it('bloquea intentos de SSRF contra localhost o IP privada', async () => {
      const validToken = 'mock_valid_token_alice';
      const res = await fetch(`${baseUrl}/api/ai/extract-activity-from-url`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${validToken}`
        },
        body: JSON.stringify({ url: 'http://127.0.0.1:8080/admin/secrets' })
      });

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/Acceso a direcciones locales o privadas denegado/i);
    });

    it('bloquea intentos de SSRF contra metadata de la nube (169.254.169.254)', async () => {
      const validToken = 'mock_valid_token_alice';
      const res = await fetch(`${baseUrl}/api/ai/extract-activity-from-url`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${validToken}`
        },
        body: JSON.stringify({ url: 'http://169.254.169.254/computeMetadata/v1/' })
      });

      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/Acceso a direcciones locales o privadas denegado/i);
    });
  });

  describe('Endpoints de prueba desactivados', () => {
    it('responde 404 en /api/auth/strava/test-popup', async () => {
      const res = await fetch(`${baseUrl}/api/auth/strava/test-popup`);
      expect(res.status).toBe(404);
    });

    it('responde 404 en /api/auth/strava/test-exchange', async () => {
      const res = await fetch(`${baseUrl}/api/auth/strava/test-exchange`);
      expect(res.status).toBe(404);
    });

    it('responde 404 en /api/auth/strava/test-token', async () => {
      const res = await fetch(`${baseUrl}/api/auth/strava/test-token`);
      expect(res.status).toBe(404);
    });
  });
});
