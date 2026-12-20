import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildStravaAuthorizeUrl,
  createOpaqueOAuthState,
  sanitizeForLogging,
  DEFAULT_CANONICAL_ORIGIN
} from '../src/server/stravaAuthService';

describe('Isolated Debug System Unit & Security Test Suite', () => {
  beforeEach(() => {
    process.env.STRAVA_CLIENT_ID = 'test_strava_client_id_123';
    process.env.STRAVA_CLIENT_SECRET = 'test_strava_client_secret_xyz';
  });

  describe('1. Easter Egg Tap Trigger Logic', () => {
    it('activates only when 10 consecutive taps are reached before timeout', () => {
      let tapCount = 0;
      let debugEnabled = false;

      const registerTap = () => {
        tapCount += 1;
        if (tapCount >= 10) {
          tapCount = 0;
          debugEnabled = true;
          return true;
        }
        return false;
      };

      // 9 taps: should not trigger
      for (let i = 0; i < 9; i++) {
        expect(registerTap()).toBe(false);
        expect(debugEnabled).toBe(false);
      }

      // 10th tap: must trigger
      expect(registerTap()).toBe(true);
      expect(debugEnabled).toBe(true);
    });

    it('resets tap count if timeout expires', () => {
      let tapCount = 0;
      let debugEnabled = false;

      const registerTap = () => {
        tapCount += 1;
        if (tapCount >= 10) {
          tapCount = 0;
          debugEnabled = true;
          return true;
        }
        return false;
      };

      // 5 taps
      for (let i = 0; i < 5; i++) {
        registerTap();
      }
      expect(tapCount).toBe(5);

      // Timeout fires -> reset
      tapCount = 0;

      // 5 more taps -> still not 10
      for (let i = 0; i < 5; i++) {
        registerTap();
      }
      expect(tapCount).toBe(5);
      expect(debugEnabled).toBe(false);
    });
  });

  describe('2. Strava Debug Flow Diagnostics', () => {
    it('constructs valid Strava authorize URL for canonical origin', () => {
      const auth = buildStravaAuthorizeUrl('debug_user_123', DEFAULT_CANONICAL_ORIGIN);

      expect(auth.url).toContain('https://www.strava.com/oauth/authorize');
      expect(auth.url).toContain('client_id=test_strava_client_id_123');
      expect(auth.url).toContain('response_type=code');
      expect(auth.url).toContain('scope=activity%3Aread_all%2Cactivity%3Aread');
      expect(auth.url).toContain(`state=${auth.state}`);
      expect(auth.url).toContain(encodeURIComponent(`${DEFAULT_CANONICAL_ORIGIN}/api/auth/strava/callback`));
    });

    it('sanitizes Strava tokens and secrets in debug logs', () => {
      const sensitivePayload = {
        access_token: '1234567890abcdef1234567890abcdef',
        refresh_token: 'fedcba0987654321fedcba0987654321',
        client_secret: 'super_secret_strava_key',
        code: 'oauth_code_xyz123',
        athlete: { id: 98765, username: 'trailrunner' }
      };

      const sanitized = sanitizeForLogging(sensitivePayload);
      expect(sanitized.access_token).toBe('[REDACTED]');
      expect(sanitized.refresh_token).toBe('[REDACTED]');
      expect(sanitized.client_secret).toBe('[REDACTED]');
      expect(sanitized.code).toBe('[REDACTED]');
      expect(sanitized.athlete).toEqual({ id: 98765, username: 'trailrunner' });
    });
  });

  describe('3. Garmin Microservice Debug Server Modes', () => {
    it('correctly maps target backend URL depending on server mode', () => {
      const getGarminUrl = (serverMode: 'render' | 'local', path: string) => {
        const base = serverMode === 'local' 
          ? 'http://localhost:5001' 
          : 'https://alpine-tracker-garmin-api.onrender.com';
        return `${base}${path}`;
      };

      expect(getGarminUrl('render', '/health')).toBe('https://alpine-tracker-garmin-api.onrender.com/health');
      expect(getGarminUrl('local', '/health')).toBe('http://localhost:5001/health');
      expect(getGarminUrl('render', '/auth/login')).toBe('https://alpine-tracker-garmin-api.onrender.com/auth/login');
      expect(getGarminUrl('local', '/auth/login')).toBe('http://localhost:5001/auth/login');
    });
  });
});
