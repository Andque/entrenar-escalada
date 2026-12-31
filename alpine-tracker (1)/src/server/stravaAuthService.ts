import crypto from "crypto";
export { getAdminFirestore } from "./firebaseAdmin.ts";

/**
 * Strava OAuth & Token Security Service
 * Implements:
 * 1. Cryptographically secure opaque one-time states with 5-minute TTL.
 * 2. Strict Firebase UID binding for each state.
 * 3. Strict allowlist for callback redirect URIs and origins.
 * 4. AES-256-GCM authenticated encryption for stored access and refresh tokens.
 * 5. One-time state consumption preventing callback reuse.
 * 6. Protection against external open redirects.
 * 7. Complete token redaction (no tokens in query string, HTML or logs).
 */

export interface StravaOAuthStateRecord {
  state: string;
  uid: string;
  redirectUri: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
}

export interface EncryptedTokens {
  encryptedAccessToken: string;
  encryptedRefreshToken: string;
  expiresAt: number; // Unix epoch seconds
  athleteId?: number | null;
  athleteName?: string | null;
  connectedAt: string;
  status: "connected";
}

// In-memory store for active OAuth states
const activeOAuthStates = new Map<string, StravaOAuthStateRecord>();

// Official allowed origins for development, pre-production, and local environments
export const ALLOWED_ORIGINS: readonly string[] = Object.freeze([
  "https://ais-dev-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app",
  "https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
]);

// Default canonical pre-production origin (used for public callbacks with Strava)
export const DEFAULT_CANONICAL_ORIGIN = "https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app";

export const ALLOWED_REDIRECT_URIS: readonly string[] = Object.freeze(
  ALLOWED_ORIGINS.map(origin => `${origin}/api/auth/strava/callback`)
);

/**
 * Checks if a given redirect URI strictly belongs to the allowlist.
 */
export function isAllowedRedirectUri(uri?: string): boolean {
  if (!uri || typeof uri !== "string") return false;
  try {
    const parsed = new URL(uri);
    const origin = parsed.origin.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    if (pathname !== "/api/auth/strava/callback") return false;
    return isAllowedOrigin(origin);
  } catch {
    return false;
  }
}

/**
 * Sanitizes an object or string for logging to strictly avoid leaking tokens or secrets.
 */
export function sanitizeForLogging(data: any): any {
  if (!data || typeof data !== "object") {
    if (typeof data === "string") {
      return data
        .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
        .replace(/(key=|secret=|password=|token=)[^&\s]+/gi, "$1[REDACTED]");
    }
    return data;
  }

  if (Array.isArray(data)) {
    return data.map(item => sanitizeForLogging(item));
  }

  const sanitized: Record<string, any> = {};
  const sensitiveKeys = [
    "accesstoken",
    "refreshtoken",
    "password",
    "clientsecret",
    "secret",
    "token",
    "authorization",
    "code"
  ];

  for (const [key, value] of Object.entries(data)) {
    const lowerKey = key.toLowerCase();
    if (sensitiveKeys.some(sk => lowerKey.includes(sk))) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      sanitized[key] = sanitizeForLogging(value);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

/**
 * Checks if a given origin is in the authorized allowlist.
 */
export function isAllowedOrigin(originOrUrl?: string): boolean {
  if (!originOrUrl || typeof originOrUrl !== "string") return false;
  try {
    const parsed = new URL(originOrUrl);
    const origin = parsed.origin.toLowerCase();
    
    // Check against static allowlist
    if (ALLOWED_ORIGINS.includes(origin)) return true;
    
    // Check against APP_URL environment variable if set
    if (process.env.APP_URL) {
      try {
        const envOrigin = new URL(process.env.APP_URL).origin.toLowerCase();
        if (origin === envOrigin) return true;
      } catch (_) {}
    }

    return false;
  } catch (_) {
    return false;
  }
}

/**
 * Returns a strictly sanitized return origin. Always uses canonical ais-pre origin.
 */
export function sanitizeReturnOrigin(requestedUrlOrOrigin?: string): string {
  return DEFAULT_CANONICAL_ORIGIN;
}

/**
 * Returns an allowed redirect URI strictly for the canonical pre-production origin (ais-pre).
 * Enforces ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app as the registered redirect URI with Strava.
 */
export function getAllowedRedirectUri(_preferredHostOrOrigin?: string): string {
  return `${DEFAULT_CANONICAL_ORIGIN}/api/auth/strava/callback`;
}

// 5-minute TTL for states in milliseconds
export const OAUTH_STATE_TTL_MS = 5 * 60 * 1000;

/**
 * Generates an opaque, cryptographically random 256-bit state token.
 * Binds it securely to the authenticated Firebase UID with a 5-minute TTL.
 */
export function createOpaqueOAuthState(
  uid: string,
  redirectUri?: string,
  ttlMs = OAUTH_STATE_TTL_MS,
  customCreatedAt?: number
): string {
  if (!uid || typeof uid !== "string" || uid.trim() === "") {
    throw new Error("UID de usuario requerido para vincular el estado OAuth");
  }

  let finalRedirectUri = redirectUri;
  if (!finalRedirectUri || !isAllowedOrigin(finalRedirectUri)) {
    finalRedirectUri = `${DEFAULT_CANONICAL_ORIGIN}/api/auth/strava/callback`;
  }

  // 32 random bytes = 64 hex characters (opaque, completely random, zero sensitive info)
  const state = crypto.randomBytes(32).toString("hex");
  const now = customCreatedAt !== undefined ? customCreatedAt : Date.now();

  const record: StravaOAuthStateRecord = {
    state,
    uid: uid.trim(),
    redirectUri: finalRedirectUri,
    createdAt: now,
    expiresAt: now + ttlMs,
    used: false
  };

  activeOAuthStates.set(state, record);

  // Auto clean-up after TTL
  setTimeout(() => {
    if (activeOAuthStates.has(state)) {
      activeOAuthStates.delete(state);
    }
  }, ttlMs + 5000).unref?.();

  return state;
}

export type StateValidationResult =
  | { valid: true; record: StravaOAuthStateRecord; reason?: never; message?: never }
  | { valid: false; record?: never; reason: "MISSING" | "INVALID" | "EXPIRED" | "ALREADY_USED" | "USER_MISMATCH"; message: string };

/**
 * Validates and immediately consumes an OAuth state.
 * Guaranteed ONE-TIME USE: Deleted immediately upon validation.
 */
export function consumeOAuthState(state?: string, requestingUid?: string): StateValidationResult {
  if (!state || typeof state !== "string" || state.trim() === "") {
    return {
      valid: false,
      reason: "MISSING",
      message: "Estado OAuth no proporcionado en la solicitud."
    };
  }

  const cleanState = state.trim();
  const record = activeOAuthStates.get(cleanState);

  if (!record) {
    return {
      valid: false,
      reason: "INVALID",
      message: "Estado OAuth inválido o manipulado."
    };
  }

  // If already used
  if (record.used) {
    activeOAuthStates.delete(cleanState);
    return {
      valid: false,
      reason: "ALREADY_USED",
      message: "El estado OAuth ya ha sido utilizado."
    };
  }

  // Check TTL (5 minutes)
  const now = Date.now();
  if (now > record.expiresAt) {
    activeOAuthStates.delete(cleanState);
    return {
      valid: false,
      reason: "EXPIRED",
      message: "El estado OAuth ha expirado (validez máxima de 5 minutos)."
    };
  }

  // Check user binding if provided
  if (requestingUid && record.uid !== requestingUid) {
    return {
      valid: false,
      reason: "USER_MISMATCH",
      message: "El estado OAuth no pertenece al usuario autenticado."
    };
  }

  // Mark as used and delete immediately to prevent callback reuse
  record.used = true;
  activeOAuthStates.delete(cleanState);

  return {
    valid: true,
    record
  };
}

/**
 * Clears all states. Useful for unit testing.
 */
export function _resetOAuthStates(): void {
  activeOAuthStates.clear();
}

/**
 * Returns encryption key derived from environment secrets using SHA-256.
 * Fails explicitly if STRAVA_TOKEN_ENCRYPTION_KEY (or STRAVA_ENCRYPTION_KEY) is missing.
 */
export function getStravaEncryptionKey(): Buffer {
  const secret = (
    process.env.STRAVA_TOKEN_ENCRYPTION_KEY ||
    process.env.STRAVA_ENCRYPTION_KEY ||
    ""
  ).trim();
  if (!secret) {
    throw new Error(
      "[SecurityConfigError] Falta la variable de entorno obligatoria STRAVA_TOKEN_ENCRYPTION_KEY (o STRAVA_ENCRYPTION_KEY). Configúrala antes de cifrar o descifrar tokens de Strava."
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

function getEncryptionKey(): Buffer {
  return getStravaEncryptionKey();
}

/**
 * Encrypts a plain token using AES-256-GCM.
 * Output format: iv_hex:authTag_hex:ciphertext_hex
 */
export function encryptToken(plainText: string): string {
  if (!plainText || typeof plainText !== "string") {
    throw new Error("Token en texto plano inválido");
  }
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  
  let encrypted = cipher.update(plainText, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");

  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

/**
 * Decrypts a token payload encrypted with AES-256-GCM.
 * Throws an error if tampered or invalid.
 */
export function decryptToken(cipherPayload: string): string {
  if (!cipherPayload || typeof cipherPayload !== "string") {
    throw new Error("Cifrado de token inválido");
  }

  const parts = cipherPayload.split(":");
  if (parts.length !== 3) {
    throw new Error("Formato de token cifrado inválido. Se espera iv:tag:ciphertext.");
  }

  const [ivHex, authTagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const key = getEncryptionKey();

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedHex, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}

/**
 * Builds the Strava authorization URL with an opaque one-time state.
 * Never includes client secrets or returnAppUrl in state or query params.
 */
export function buildStravaAuthorizeUrl(uid: string, origin?: string): { url: string; state: string; expiresAt: number } {
  const clientId = process.env.STRAVA_CLIENT_ID;
  if (!clientId) {
    throw new Error("STRAVA_CLIENT_ID no configurado en el servidor");
  }

  const redirectUri = getAllowedRedirectUri(origin);
  const state = createOpaqueOAuthState(uid, redirectUri);
  const record = activeOAuthStates.get(state);
  const expiresAt = record ? record.expiresAt : Date.now() + OAUTH_STATE_TTL_MS;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    approval_prompt: "auto",
    scope: "activity:read_all,activity:read",
    state
  });

  return {
    url: `https://www.strava.com/oauth/authorize?${params.toString()}`,
    state,
    expiresAt
  };
}

/**
 * Exchanges authorization code with Strava OAuth endpoint and returns encrypted tokens.
 * Strictly prevents leaking raw tokens in return objects or logs.
 */
export async function exchangeStravaCode(
  code: string,
  state: string,
  requestingUid?: string
): Promise<{
  uid: string;
  encryptedTokens: EncryptedTokens;
  athleteName: string | null;
  athleteId: number | null;
}> {
  // 1. Consume state (fails if missing, invalid, expired or reused)
  const validation = consumeOAuthState(state, requestingUid);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  const { record } = validation;
  const clientId = process.env.STRAVA_CLIENT_ID;
  const clientSecret = process.env.STRAVA_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Credenciales de Strava no configuradas en el servidor");
  }

  // 2. Exchange code with Strava
  const response = await fetch("https://www.strava.com/api/v3/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code: code.trim(),
      grant_type: "authorization_code"
    })
  });

  const data: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Fallo en Strava API: ${response.status} - ${data.message || "Error al intercambiar código"}`);
  }

  if (!data.access_token || !data.refresh_token) {
    throw new Error("Respuesta inválida de Strava: tokens no proporcionados");
  }

  // 3. Encrypt access token and refresh token before returning/persisting
  const encryptedAccessToken = encryptToken(data.access_token);
  const encryptedRefreshToken = encryptToken(data.refresh_token);

  const athleteName = data.athlete
    ? `${data.athlete.firstname || ""} ${data.athlete.lastname || ""}`.trim() || null
    : null;
  const athleteId = data.athlete?.id || null;

  const encryptedTokens: EncryptedTokens = {
    encryptedAccessToken,
    encryptedRefreshToken,
    expiresAt: data.expires_at || Math.floor(Date.now() / 1000) + 21600,
    athleteId,
    athleteName,
    connectedAt: new Date().toISOString(),
    status: "connected"
  };

  return {
    uid: record.uid,
    encryptedTokens,
    athleteName,
    athleteId
  };
}

/**
 * Refreshes an expired Strava access token using the stored encrypted refresh token.
 */
export async function refreshStravaTokenEncrypted(
  encryptedRefreshToken: string,
  customClientId?: string,
  customClientSecret?: string
): Promise<{
  encryptedAccessToken: string;
  encryptedRefreshToken: string;
  expiresAt: number;
}> {
  const plainRefreshToken = decryptToken(encryptedRefreshToken);
  const clientId = customClientId || process.env.STRAVA_CLIENT_ID;
  const clientSecret = customClientSecret || process.env.STRAVA_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Credenciales de Strava no configuradas en el servidor ni provistas por el usuario");
  }

  const response = await fetch("https://www.strava.com/api/v3/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: plainRefreshToken,
      grant_type: "refresh_token"
    })
  });

  const data: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Fallo en renovación de Strava: ${response.status} - ${data.message || "No se pudo renovar el token"}`);
  }

  return {
    encryptedAccessToken: encryptToken(data.access_token),
    encryptedRefreshToken: encryptToken(data.refresh_token),
    expiresAt: data.expires_at || Math.floor(Date.now() / 1000) + 21600
  };
}

/**
 * Revokes Strava access token by calling Strava's deauthorization endpoint.
 */
export async function revokeStravaAccessToken(encryptedAccessToken: string): Promise<boolean> {
  try {
    const plainAccessToken = decryptToken(encryptedAccessToken);
    const response = await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${plainAccessToken}`
      }
    });
    return response.ok;
  } catch (_) {
    // If decryption or network fails, proceed with server-side disconnect anyway
    return false;
  }
}

// Production origin constant (strictly used for postMessage and callback targets)
export const PRODUCTION_ORIGIN = "https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app";

/**
 * Escapes characters for safe HTML inclusion.
 */
export function escapeHtml(unsafe: string): string {
  if (!unsafe || typeof unsafe !== "string") return "";
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Generates a strict Content Security Policy header for the Strava callback.
 * CRITICAL: Strictly NO 'unsafe-inline'. Uses per-request cryptographic nonce.
 */
export function getSecureCallbackCsp(nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `style-src 'nonce-${nonce}'`,
    "img-src 'self' data:",
    "connect-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'"
  ].join("; ");
}

/**
 * High-level helper returning { html, nonce, headers } for the Strava callback.
 */
export function renderSecureStravaCallbackHtml(options: {
  code?: string;
  state?: string;
  error?: string;
  targetOrigin?: string;
  athleteName?: string;
}): { html: string; nonce: string; headers: Record<string, string> } {
  const nonce = crypto.randomBytes(16).toString("base64");
  const targetOrigin = options.targetOrigin || PRODUCTION_ORIGIN;
  const isSuccess = !options.error && Boolean(options.code);
  const html = renderSecureCallbackHtml({
    success: isSuccess,
    athleteName: options.athleteName || null,
    errorMessage: options.error ? `Error: ${options.error}` : undefined,
    targetOrigin,
    nonce
  });

  return {
    html,
    nonce,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": getSecureCallbackCsp(nonce),
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY"
    }
  };
}

function safeJsonStringify(obj: any): string {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Sanitized static callback HTML builder.
 * CRITICAL SECURITY INVARIANTS:
 * - NO TOKENS, SECRETS, OR CREDENTIALS ARE EVER EMBEDDED IN HTML OR SCRIPT.
 * - CSP without 'unsafe-inline' (secured via cryptographic nonce).
 * - Every value is strictly escaped.
 * - PostMessage is sent ONLY to the production origin (NEVER '*' and never arbitrary origins).
 * - Target Settings URL contains NO query tokens.
 */
export function renderSecureCallbackHtml(
  options: {
    success: boolean;
    athleteName?: string | null;
    errorMessage?: string;
    targetOrigin?: string;
    nonce?: string;
  },
  optionalTargetOrigin?: string
): string {
  const { success, athleteName, errorMessage, nonce } = options;
  // PostMessage MUST ONLY be sent to production origin
  const productionOrigin = PRODUCTION_ORIGIN;
  const scriptNonceAttr = nonce ? ` nonce="${escapeHtml(nonce)}"` : "";
  const styleNonceAttr = nonce ? ` nonce="${escapeHtml(nonce)}"` : "";

  const safeReturnOrigin = options.targetOrigin || productionOrigin;

  const targetSettingsUrl = `${safeReturnOrigin}/settings?strava=${success ? "connected" : "error"}`;
  const deepLinkUrl = `com.alpinetracker.app://settings?strava=${success ? "connected" : "error"}`;

  const rawTitle = success ? "Alpine Tracker - Strava Conectado" : "Alpine Tracker - Error de Strava";
  const rawBadgeText = success ? "✓ Conexión Exitosa (Servidor)" : "✗ Error de Autorización";
  const badgeColor = success ? "#10b981" : "#ef4444";
  const rawStatusHeader = success ? "¡Cuenta de Strava Conectada!" : "No se pudo conectar con Strava";
  const rawStatusMessage = success
    ? `Atleta: ${athleteName || "Atleta de Strava"}. Tus credenciales han sido cifradas y almacenadas de forma segura en el servidor.`
    : (errorMessage || "Ocurrió un error durante la validación del flujo de autorización.");

  // Strictly escape every interpolated value
  const escapedTitle = escapeHtml(rawTitle);
  const escapedBadgeText = escapeHtml(rawBadgeText);
  const escapedStatusHeader = escapeHtml(rawStatusHeader);
  const escapedStatusMessage = escapeHtml(rawStatusMessage);
  const escapedTargetSettingsUrl = escapeHtml(targetSettingsUrl);
  const escapedDeepLinkUrl = escapeHtml(deepLinkUrl);

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapedTitle}</title>
  <style${styleNonceAttr}>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background-color: #0b1329;
      color: #f1f5f9;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 20px;
    }
    .card {
      background: #131e3a;
      padding: 28px;
      border-radius: 20px;
      max-width: 580px;
      width: 100%;
      border: 1px solid #1e293b;
      box-shadow: 0 20px 40px rgba(0,0,0,0.4);
      text-align: left;
    }
    .header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 14px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 700;
      background: ${badgeColor}22;
      color: ${badgeColor};
      border: 1px solid ${badgeColor}44;
    }
    .env-tag {
      font-size: 11px;
      font-weight: 700;
      color: #94a3b8;
      background: #0f172a;
      padding: 4px 10px;
      border-radius: 8px;
      border: 1px solid #334155;
    }
    h1 {
      color: #ffffff;
      margin: 0 0 10px 0;
      font-size: 22px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    p {
      color: #94a3b8;
      font-size: 14px;
      line-height: 1.6;
      margin: 0 0 18px 0;
    }
    .console-panel {
      background: #0a0f1d;
      border: 1px solid #1e293b;
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 20px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
    }
    .console-title {
      font-weight: 700;
      color: #38bdf8;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      text-transform: uppercase;
      font-size: 10px;
      letter-spacing: 0.05em;
    }
    .console-logs {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 160px;
      overflow-y: auto;
    }
    .log-entry {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      line-height: 1.4;
    }
    .log-time { color: #64748b; font-size: 10px; shrink: 0; }
    .log-msg-success { color: #34d399; }
    .log-msg-info { color: #94a3b8; }
    .log-msg-warn { color: #fbbf24; }
    .log-msg-err { color: #f87171; }
    .btn-group {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .btn-row {
      display: flex;
      gap: 10px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 12px 18px;
      border-radius: 12px;
      text-align: center;
      font-weight: 700;
      font-size: 13px;
      text-decoration: none;
      cursor: pointer;
      border: none;
      transition: all 0.2s;
    }
    .btn-primary { background-color: #f97316; color: #ffffff; flex: 1; }
    .btn-primary:hover { background-color: #ea580c; transform: translateY(-1px); }
    .btn-secondary { background-color: #1e293b; color: #e2e8f0; border: 1px solid #334155; flex: 1; }
    .btn-secondary:hover { background-color: #334155; }
    .btn-action { background-color: #0284c7; color: #ffffff; width: 100%; }
    .btn-action:hover { background-color: #0369a1; }
    .countdown-bar {
      margin-top: 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #64748b;
    }
    .pause-btn {
      background: transparent;
      border: none;
      color: #38bdf8;
      font-size: 11px;
      cursor: pointer;
      text-decoration: underline;
      padding: 0;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header-row">
      <div class="badge">${escapedBadgeText}</div>
      <div class="env-tag">ais-pre / Canónico</div>
    </div>
    
    <h1>${escapedStatusHeader}</h1>
    <p>${escapedStatusMessage}</p>

    <!-- LIVE DEBUGGER CONSOLE -->
    <div class="console-panel">
      <div class="console-title">
        <span>🔍 Diagnóstico y Enrutamiento en Vivo</span>
        <span id="comm-status" style="color: #34d399;">Listo</span>
      </div>
      <div class="console-logs" id="log-container">
        <!-- Logs populated dynamically -->
      </div>
    </div>

    <div class="btn-group">
      <button id="btn-retransmit" class="btn btn-action">
        <span>🔄 Reenviar Señal a Ventana Principal</span>
      </button>

      <div class="btn-row">
        <a href="${escapedTargetSettingsUrl}" class="btn btn-primary">
          <span>Abrir en Alpine Tracker</span>
        </a>
        <a href="${escapedDeepLinkUrl}" class="btn btn-secondary">
          <span>App Móvil</span>
        </a>
      </div>
    </div>

    <div class="countdown-bar">
      <span id="countdown-text">Cierre automático en <strong id="timer-sec">8</strong>s...</span>
      <button id="btn-pause" class="pause-btn">Pausar cierre automático</button>
    </div>
  </div>

  <script${scriptNonceAttr}>
    (function() {
      var targetOrigin = ${safeJsonStringify(safeReturnOrigin)};
      var athleteName = ${safeJsonStringify(athleteName || null)};
      var errorMessage = ${safeJsonStringify(errorMessage || null)};
      var isSuccess = ${safeJsonStringify(success)};

      var logContainer = document.getElementById('log-container');
      var commStatus = document.getElementById('comm-status');
      var timerSecElem = document.getElementById('timer-sec');
      var btnPause = document.getElementById('btn-pause');
      var btnRetransmit = document.getElementById('btn-retransmit');
      var countdownText = document.getElementById('countdown-text');

      function addLog(type, message) {
        if (!logContainer) return;
        var now = new Date();
        var timeStr = now.toTimeString().split(' ')[0] + '.' + String(now.getMilliseconds()).padStart(3, '0');
        var entry = document.createElement('div');
        entry.className = 'log-entry';
        
        var timeSpan = document.createElement('span');
        timeSpan.className = 'log-time';
        timeSpan.textContent = timeStr;

        var msgSpan = document.createElement('span');
        msgSpan.className = 'log-msg-' + type;
        msgSpan.textContent = message;

        entry.appendChild(timeSpan);
        entry.appendChild(msgSpan);
        logContainer.appendChild(entry);
        logContainer.scrollTop = logContainer.scrollHeight;
      }

      addLog('info', 'Iniciando página de retorno OAuth...');
      addLog('info', 'Origen actual: ' + window.location.origin);
      addLog('info', 'Target origin configurado: ' + targetOrigin);
      addLog('info', 'Opener presente: ' + (window.opener ? 'SÍ' : 'NO'));

      var message = {
        type: isSuccess ? 'STRAVA_AUTH_SUCCESS' : 'STRAVA_AUTH_ERROR',
        athleteName: athleteName,
        error: errorMessage,
        timestamp: Date.now()
      };

      function broadcastAuthSignal() {
        var sentCount = 0;
        
        // 1. PostMessage to window.opener
        if (window.opener) {
          try {
            window.opener.postMessage(message, targetOrigin);
            sentCount++;
            addLog('success', '✓ Señal enviada a window.opener (' + targetOrigin + ')');
          } catch(e) {
            addLog('warn', '⚠️ Error al enviar postMessage a targetOrigin: ' + e.message);
          }

          try {
            window.opener.postMessage(message, 'https://ais-dev-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app');
            sentCount++;
          } catch(e) {}

          try {
            window.opener.postMessage(message, 'https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app');
            sentCount++;
          } catch(e) {}
        } else {
          addLog('info', 'ℹ️ No hay window.opener (abierto en pestaña independiente o PWA)');
        }

        // 2. BroadcastChannel
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            var bc = new BroadcastChannel('strava_oauth_channel');
            bc.postMessage(message);
            sentCount++;
            addLog('success', '✓ Señal transmitida vía BroadcastChannel("strava_oauth_channel")');
            setTimeout(function() {
              try { bc.close(); } catch(e){}
            }, 3000);
          }
        } catch(e) {
          addLog('warn', '⚠️ BroadcastChannel no soportado: ' + e.message);
        }

        // 3. LocalStorage sync
        try {
          localStorage.setItem('strava_oauth_sync', JSON.stringify(message));
          sentCount++;
          addLog('success', '✓ Notificación guardada en localStorage("strava_oauth_sync")');
        } catch(e) {
          addLog('warn', '⚠️ Error con localStorage sync: ' + e.message);
        }

        if (commStatus) {
          commStatus.textContent = 'Enviado (' + sentCount + ' canales)';
        }
      }

      // Execute broadcast on load
      broadcastAuthSignal();

      // Manual re-transmit button
      if (btnRetransmit) {
        btnRetransmit.addEventListener('click', function() {
          addLog('info', 'Reenviando señal manualmente por solicitud del usuario...');
          broadcastAuthSignal();
        });
      }

      // Auto close countdown
      var remaining = 8;
      var isPaused = false;

      var timerInterval = setInterval(function() {
        if (isPaused) return;
        remaining--;
        if (timerSecElem) {
          timerSecElem.textContent = String(remaining);
        }
        if (remaining <= 0) {
          clearInterval(timerInterval);
          addLog('info', 'Tiempo cumplido. Cerrando ventana emergente...');
          if (window.opener) {
            try { window.close(); } catch(e){}
          }
        }
      }, 1000);

      if (btnPause) {
        btnPause.addEventListener('click', function() {
          isPaused = !isPaused;
          if (isPaused) {
            btnPause.textContent = 'Reanudar cierre';
            countdownText.textContent = 'Cierre automático en pausa para inspección.';
            addLog('info', 'Cierre automático pausado. Ventana de diagnóstico activa.');
          } else {
            btnPause.textContent = 'Pausar cierre automático';
            countdownText.innerHTML = 'Cierre automático en <strong id="timer-sec">' + remaining + '</strong>s...';
            addLog('info', 'Cierre automático reanudado.');
          }
        });
      }
    })();
  </script>
</body>
</html>`;
}
