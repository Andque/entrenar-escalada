import { describe, it, expect, afterEach } from 'vitest';
import { encryptToken, decryptToken, getStravaEncryptionKey } from '../src/server/stravaAuthService.ts';
import { encryptGarminSession, decryptGarminSession, getGarminEncryptionKey } from '../src/server/garminAuthService.ts';
import { encryptCorosToken, decryptCorosToken, getCorosEncryptionKey } from '../src/server/corosAuthService.ts';
import { encryptIntervalsSecret, decryptIntervalsSecret, getIntervalsEncryptionKey } from '../src/server/intervalsService.ts';

describe('Encryption Key Fail-Fast Security (Strava, Garmin, COROS, Intervals)', () => {
  const savedEnv = {
    STRAVA_TOKEN_ENCRYPTION_KEY: process.env.STRAVA_TOKEN_ENCRYPTION_KEY,
    STRAVA_ENCRYPTION_KEY: process.env.STRAVA_ENCRYPTION_KEY,
    GARMIN_ENCRYPTION_KEY: process.env.GARMIN_ENCRYPTION_KEY,
    COROS_TOKEN_ENCRYPTION_KEY: process.env.COROS_TOKEN_ENCRYPTION_KEY,
    INTERVALS_ENCRYPTION_KEY: process.env.INTERVALS_ENCRYPTION_KEY,
  };

  afterEach(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it('Strava throws clear error when STRAVA_TOKEN_ENCRYPTION_KEY and STRAVA_ENCRYPTION_KEY are missing', () => {
    delete process.env.STRAVA_TOKEN_ENCRYPTION_KEY;
    delete process.env.STRAVA_ENCRYPTION_KEY;
    expect(() => getStravaEncryptionKey()).toThrow(/STRAVA_TOKEN_ENCRYPTION_KEY/);
    expect(() => encryptToken('secret')).toThrow(/STRAVA_TOKEN_ENCRYPTION_KEY/);

    process.env.STRAVA_TOKEN_ENCRYPTION_KEY = 'explicit-strava-secret-32-bytes!';
    const enc = encryptToken('strava_access_token_ok');
    expect(decryptToken(enc)).toBe('strava_access_token_ok');

    delete process.env.STRAVA_TOKEN_ENCRYPTION_KEY;
    expect(() => decryptToken(enc)).toThrow(/STRAVA_TOKEN_ENCRYPTION_KEY/);
  });

  it('Garmin throws clear error when GARMIN_ENCRYPTION_KEY is missing (even if Strava key is set)', () => {
    process.env.STRAVA_TOKEN_ENCRYPTION_KEY = 'other-key';
    delete process.env.GARMIN_ENCRYPTION_KEY;
    expect(() => getGarminEncryptionKey()).toThrow(/GARMIN_ENCRYPTION_KEY/);
    expect(() => encryptGarminSession({ a: '1' })).toThrow(/GARMIN_ENCRYPTION_KEY/);

    process.env.GARMIN_ENCRYPTION_KEY = 'explicit-garmin-secret-32-bytes!';
    const enc = encryptGarminSession({ a: '1' });
    expect(decryptGarminSession(enc)).toEqual({ a: '1' });

    delete process.env.GARMIN_ENCRYPTION_KEY;
    expect(() => decryptGarminSession(enc)).toThrow(/GARMIN_ENCRYPTION_KEY/);
  });

  it('COROS throws clear error when COROS_TOKEN_ENCRYPTION_KEY is missing and rejects plaintext payloads', () => {
    process.env.STRAVA_TOKEN_ENCRYPTION_KEY = 'other-key';
    delete process.env.COROS_TOKEN_ENCRYPTION_KEY;
    expect(() => getCorosEncryptionKey()).toThrow(/COROS_TOKEN_ENCRYPTION_KEY/);
    expect(() => encryptCorosToken('coros_tok')).toThrow(/COROS_TOKEN_ENCRYPTION_KEY/);

    process.env.COROS_TOKEN_ENCRYPTION_KEY = 'explicit-coros-secret-32-bytes!';
    const enc = encryptCorosToken('coros_tok_ok');
    expect(decryptCorosToken(enc)).toBe('coros_tok_ok');
    expect(decryptCorosToken('unencrypted_plain_token')).toBe('');

    delete process.env.COROS_TOKEN_ENCRYPTION_KEY;
    expect(() => decryptCorosToken(enc)).toThrow(/COROS_TOKEN_ENCRYPTION_KEY/);
  });

  it('Intervals throws clear error when INTERVALS_ENCRYPTION_KEY is missing', () => {
    process.env.STRAVA_TOKEN_ENCRYPTION_KEY = 'other-key';
    delete process.env.INTERVALS_ENCRYPTION_KEY;
    expect(() => getIntervalsEncryptionKey()).toThrow(/INTERVALS_ENCRYPTION_KEY/);
    expect(() => encryptIntervalsSecret('intervals_key')).toThrow(/INTERVALS_ENCRYPTION_KEY/);

    process.env.INTERVALS_ENCRYPTION_KEY = 'explicit-intervals-secret-32b!';
    const enc = encryptIntervalsSecret('intervals_api_key');
    expect(decryptIntervalsSecret(enc)).toBe('intervals_api_key');

    delete process.env.INTERVALS_ENCRYPTION_KEY;
    expect(() => decryptIntervalsSecret(enc)).toThrow(/INTERVALS_ENCRYPTION_KEY/);
  });
});
