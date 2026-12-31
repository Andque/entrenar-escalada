import crypto from 'node:crypto';
import os from 'node:os';
import type { NextFunction, Request, Response } from 'express';

const DEFAULT_PRIVATE_ORIGIN_PATTERNS: RegExp[] = [
  /^https?:\/\/localhost(?::\d+)?$/i,
  /^https?:\/\/127\.0\.0\.1(?::\d+)?$/i,
  /^https?:\/\/\[::1\](?::\d+)?$/i,
  /^https?:\/\/192\.168\.\d{1,3}\.\d{1,3}(?::\d+)?$/i,
  /^https?:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(?::\d+)?$/i,
  /^https?:\/\/172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}(?::\d+)?$/i,
  // Tailscale CGNAT 100.64.0.0/10 (100.64.x.x - 100.127.x.x) and MagicDNS *.ts.net
  /^https?:\/\/100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}(?::\d+)?$/i,
  /^https?:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net(?::\d+)?$/i,
  // Capacitor mobile WebView origins
  /^capacitor:\/\/localhost$/i,
  /^ionic:\/\/localhost$/i,
];

export function parseConfiguredCorsOrigins(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Evaluates whether an Origin header is permitted for Dashboard API requests.
 * - If DASHBOARD_CORS_ORIGINS is explicitly configured, enforces exact allowlist matching.
 * - Otherwise permits only loopback, private LAN (RFC1918), Tailscale (100.64/10 & *.ts.net),
 *   and Capacitor mobile origins instead of wildcard `*`.
 */
export function isOriginAllowed(
  origin: string | undefined,
  configuredOriginsRaw: string | undefined = process.env.DASHBOARD_CORS_ORIGINS
): boolean {
  // Non-browser / same-origin / curl / native requests have no Origin header
  if (!origin) return true;
  const configured = parseConfiguredCorsOrigins(configuredOriginsRaw);
  if (configured.length > 0) {
    if (configured.includes('*')) return true;
    return configured.includes(origin);
  }
  return DEFAULT_PRIVATE_ORIGIN_PATTERNS.some((re) => re.test(origin));
}

export function extractSyncTokenFromRequest(req: Request): string {
  const headerToken = req.header('x-coach-token');
  if (typeof headerToken === 'string' && headerToken.trim().length > 0) {
    return headerToken.trim();
  }
  const authHeader = req.header('authorization');
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

export function timingSafeTokenEqual(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Express middleware enforcing X-Coach-Token / Bearer token whenever COACH_SYNC_TOKEN
 * is configured in environment variables (strongly recommended for Tailscale/remote sync).
 */
export function createCoachSyncAuthMiddleware(
  getExpectedToken: () => string = () => (process.env.COACH_SYNC_TOKEN ?? '').trim()
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method === 'OPTIONS') {
      next();
      return;
    }
    if (req.path === '/api/health') {
      next();
      return;
    }
    const expected = getExpectedToken();
    if (!expected) {
      next();
      return;
    }
    const provided = extractSyncTokenFromRequest(req);
    if (!timingSafeTokenEqual(provided, expected)) {
      res.status(401).json({
        error:
          'Autorización requerida: configura el token X-Coach-Token (COACH_SYNC_TOKEN) en tu app móvil o cliente.',
        code: 'COACH_SYNC_UNAUTHORIZED',
      });
      return;
    }
    next();
  };
}

export interface DetectedSyncEndpoint {
  interfaceName: string;
  address: string;
  kind: 'tailscale' | 'lan' | 'loopback';
  url: string;
}

function isTailscaleIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

export function detectRemoteSyncEndpoints(port: number = Number(process.env.PORT ?? 3001)): {
  authTokenEnabled: boolean;
  corsMode: 'explicit_allowlist' | 'private_lan_and_tailscale';
  endpoints: DetectedSyncEndpoint[];
  tailscaleDetected: boolean;
} {
  const ifaces = os.networkInterfaces();
  const endpoints: DetectedSyncEndpoint[] = [];

  for (const [name, entries] of Object.entries(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family !== 'IPv4') continue;
      const addr = info.address;
      if (info.internal || addr.startsWith('127.')) {
        endpoints.push({
          interfaceName: name,
          address: addr,
          kind: 'loopback',
          url: `http://${addr}:${port}`,
        });
      } else if (isTailscaleIpv4(addr)) {
        endpoints.push({
          interfaceName: name,
          address: addr,
          kind: 'tailscale',
          url: `http://${addr}:${port}`,
        });
      } else {
        endpoints.push({
          interfaceName: name,
          address: addr,
          kind: 'lan',
          url: `http://${addr}:${port}`,
        });
      }
    }
  }

  const configuredCors = parseConfiguredCorsOrigins(process.env.DASHBOARD_CORS_ORIGINS);
  return {
    authTokenEnabled: Boolean((process.env.COACH_SYNC_TOKEN ?? '').trim()),
    corsMode: configuredCors.length > 0 ? 'explicit_allowlist' : 'private_lan_and_tailscale',
    endpoints,
    tailscaleDetected: endpoints.some((e) => e.kind === 'tailscale'),
  };
}
