import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import {
  applyRoutePrivacyMask,
  buildPrivacyGpxXml,
  RoutePrivacyConfig,
  getDistanceMeters,
  isPointInPrivacyZone,
} from '../src/utils/privacyZoneUtils';
import { GpxPoint } from '../src/schemas/activitySchema';

describe('Privacy Center & Route Privacy Zone Security', () => {
  describe('Haversine distance calculation and custom zone check', () => {
    it('calculates accurate distance between two coordinates in meters', () => {
      // Madrid Puerta del Sol (40.4168, -3.7038) to Plaza Mayor (40.4154, -3.7074) ~ 340m
      const dist = getDistanceMeters(40.4168, -3.7038, 40.4154, -3.7074);
      expect(dist).toBeGreaterThan(250);
      expect(dist).toBeLessThan(450);
    });

    it('identifies if a point falls inside a custom privacy zone', () => {
      const homeZone = {
        id: 'zone-home',
        name: 'Home Zone',
        lat: 42.5000,
        lng: 1.5000,
        radiusMeters: 500,
      };

      // Point exactly at zone center
      expect(isPointInPrivacyZone({ lat: 42.5000, lng: 1.5000 }, [homeZone])).toBe(true);

      // Point ~100m away (lat delta ~0.0009)
      expect(isPointInPrivacyZone({ lat: 42.5009, lng: 1.5000 }, [homeZone])).toBe(true);

      // Point ~2km away (lat delta ~0.02)
      expect(isPointInPrivacyZone({ lat: 42.5200, lng: 1.5000 }, [homeZone])).toBe(false);
    });
  });

  describe('Route Privacy Masking (Start/End Trimming)', () => {
    // Generate a linear route of 20 points spaced ~100m apart
    const sampleRoute: GpxPoint[] = [];
    const baseLat = 42.0000;
    const baseLng = 1.0000;
    for (let i = 0; i < 20; i++) {
      sampleRoute.push({
        lat: baseLat + i * 0.001, // ~111m per step
        lng: baseLng,
        ele: 1000 + i * 10,
        time: new Date(Date.now() + i * 60000).toISOString(),
      });
    }

    it('preserves full route if hideStartEnd is false', () => {
      const config: RoutePrivacyConfig = {
        hideStartEnd: false,
        privacyRadiusMeters: 500,
      };
      const result = applyRoutePrivacyMask(sampleRoute, config);
      expect(result.isMasked).toBe(false);
      expect(result.maskedPoints.length).toBe(20);
      expect(result.pointsRemoved).toBe(0);
    });

    it('masks the first and last ~500m of the track when hideStartEnd is true', () => {
      const config: RoutePrivacyConfig = {
        hideStartEnd: true,
        privacyRadiusMeters: 500,
      };
      const result = applyRoutePrivacyMask(sampleRoute, config);

      expect(result.isMasked).toBe(true);
      expect(result.maskedPoints.length).toBeLessThan(20);
      expect(result.pointsRemoved).toBeGreaterThan(0);

      // The original start point (lat 42.000) must NOT be in the masked points
      expect(result.maskedPoints[0].lat).toBeGreaterThan(42.004);

      // The original end point (lat 42.019) must NOT be in the masked points
      expect(result.maskedPoints[result.maskedPoints.length - 1].lat).toBeLessThan(42.016);
    });

    it('filters out custom privacy zones located along the route', () => {
      const midPoint = sampleRoute[10]; // mid-route
      const config: RoutePrivacyConfig = {
        hideStartEnd: false,
        privacyRadiusMeters: 0,
        customZones: [
          {
            id: 'secret-crag',
            name: 'Sensitive Area',
            lat: midPoint.lat,
            lng: midPoint.lng,
            radiusMeters: 150,
          },
        ],
      };

      const result = applyRoutePrivacyMask(sampleRoute, config);
      expect(result.isMasked).toBe(true);
      // The mid point must have been removed
      const foundMid = result.maskedPoints.some((p) => p.lat === midPoint.lat);
      expect(foundMid).toBe(false);
    });

    it('handles short or degenerate tracks gracefully without crashing or returning empty arrays', () => {
      const emptyResult = applyRoutePrivacyMask([], { hideStartEnd: true, privacyRadiusMeters: 500 });
      expect(emptyResult.maskedPoints).toEqual([]);
      expect(emptyResult.isMasked).toBe(false);

      const singlePoint = [{ lat: 42.0, lng: 1.0, ele: 500 }];
      const singleResult = applyRoutePrivacyMask(singlePoint, { hideStartEnd: true, privacyRadiusMeters: 500 });
      expect(singleResult.maskedPoints.length).toBe(1);
    });

    it('generates valid GPX XML with creator set to sports logbook and masked coordinates', () => {
      const config: RoutePrivacyConfig = {
        hideStartEnd: true,
        privacyRadiusMeters: 500,
      };
      const xml = buildPrivacyGpxXml('Pica d\'Estats & Escalada <test>', sampleRoute, config);

      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(xml).toContain('creator="Alpine Tracker - Sports Logbook"');
      // Must escape XML entities safely
      expect(xml).toContain('&apos;Estats &amp; Escalada &lt;test&gt;');
      expect(xml).toContain('<trkseg>');
      expect(xml).toContain('</trk>');

      // Must not contain the sensitive original start coordinate
      expect(xml).not.toContain('lat="42.000000"');
    });
  });

  describe('Backend Privacy Endpoints Security & Authorization', () => {
    let app: any;
    let server: any;
    let baseUrl: string;

    const mockAdminAuth: any = {
      verifyIdToken: vi.fn().mockImplementation(async (token: string) => {
        if (token === 'valid_user_alice_token') {
          return { uid: 'user_alice_123', email: 'alice@example.com' };
        }
        const err: any = new Error('Invalid token');
        err.code = 'auth/invalid-id-token';
        throw err;
      }),
      revokeRefreshTokens: vi.fn().mockResolvedValue(undefined),
      deleteUser: vi.fn().mockResolvedValue(undefined),
    };

    beforeAll(async () => {
      const expressModule = await import('express');
      const express = expressModule.default;
      const httpModule = await import('http');
      const { createRequireFirebaseUser } = await import('../src/server/authMiddleware');

      app = express();
      app.use(express.json());

      const requireFirebaseUser = createRequireFirebaseUser(() => mockAdminAuth);

      // 1. Revoke sessions
      app.post('/api/privacy/revoke-sessions', requireFirebaseUser, async (req: any, res: any) => {
        const uid = req.user.uid;
        await mockAdminAuth.revokeRefreshTokens(uid);
        return res.json({ success: true, message: 'Todas las sesiones activas han sido revocadas.' });
      });

      // 2. Bulk visibility
      app.post('/api/privacy/bulk-visibility', requireFirebaseUser, async (req: any, res: any) => {
        const { visibility } = req.body || {};
        if (!visibility || !['private', 'shared', 'public'].includes(visibility)) {
          return res.status(400).json({ success: false, error: 'Visibilidad inválida.' });
        }
        return res.json({ success: true, count: 5, message: `Visibilidad actualizada a '${visibility}'.` });
      });

      // 3. Delete all photos
      app.post('/api/privacy/delete-all-photos', requireFirebaseUser, async (req: any, res: any) => {
        return res.json({ success: true, count: 3, message: 'Fotos eliminadas.' });
      });

      // 4. Delete account
      app.post('/api/privacy/delete-account', requireFirebaseUser, async (req: any, res: any) => {
        const { confirmText } = req.body || {};
        if (confirmText !== 'BORRAR' && confirmText !== 'DELETE') {
          return res.status(400).json({ success: false, error: "Debes escribir 'BORRAR' o 'DELETE'." });
        }
        await mockAdminAuth.deleteUser(req.user.uid);
        return res.json({ success: true, message: 'Cuenta eliminada.' });
      });

      server = httpModule.createServer(app);
      await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', () => {
          const addr: any = server.address();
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

    it('rejects anonymous access to /api/privacy/revoke-sessions with 401', async () => {
      const res = await fetch(`${baseUrl}/api/privacy/revoke-sessions`, { method: 'POST' });
      expect(res.status).toBe(401);
    });

    it('allows authenticated user to revoke active sessions and triggers revokeRefreshTokens', async () => {
      const res = await fetch(`${baseUrl}/api/privacy/revoke-sessions`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid_user_alice_token',
        },
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(mockAdminAuth.revokeRefreshTokens).toHaveBeenCalledWith('user_alice_123');
    });

    it('rejects bulk visibility update with invalid visibility values', async () => {
      const res = await fetch(`${baseUrl}/api/privacy/bulk-visibility`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid_user_alice_token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ visibility: 'invalid_level' }),
      });
      expect(res.status).toBe(400);
    });

    it('accepts valid bulk visibility update for authenticated user', async () => {
      const res = await fetch(`${baseUrl}/api/privacy/bulk-visibility`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid_user_alice_token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ visibility: 'private' }),
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
    });

    it('rejects account deletion without exact BORRAR or DELETE confirmation', async () => {
      const res = await fetch(`${baseUrl}/api/privacy/delete-account`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid_user_alice_token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ confirmText: 'please_delete' }),
      });
      expect(res.status).toBe(400);
    });

    it('executes account deletion when confirmation text BORRAR is provided', async () => {
      const res = await fetch(`${baseUrl}/api/privacy/delete-account`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid_user_alice_token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ confirmText: 'BORRAR' }),
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(mockAdminAuth.deleteUser).toHaveBeenCalledWith('user_alice_123');
    });
  });
});
