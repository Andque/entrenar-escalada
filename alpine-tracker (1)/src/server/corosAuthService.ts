import crypto from "crypto";
import axios from "axios";
import { logSecureError } from "./authMiddleware.ts";
import { isAllowedOrigin, DEFAULT_CANONICAL_ORIGIN } from "./stravaAuthService.ts";

/**
 * COROS Auth & Activity Sync Service
 * 
 * Implements:
 * 1. OIDC / OAuth2 & MCP Integration with COROS official endpoints.
 * 2. PKCE + state binding for web / mobile login.
 * 3. Dynamic Client Registration and multi-region gateway routing.
 * 4. AES-256-GCM authenticated token encryption for access/refresh tokens.
 * 5. Official Model Context Protocol (MCP) streamable HTTP protocol implementation (2024-11-05).
 * 6. Coros sport records querying (querySportRecords), parameter formatting (yyyyMMdd),
 *    and comprehensive normalization of athletic data.
 */

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

export interface CorosOAuthStateRecord {
  state: string;
  uid: string;
  verifier: string;
  clientId: string;
  issuer: string;
  redirectUri: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
}

export interface EncryptedCorosTokens {
  encryptedAccessToken: string;
  encryptedRefreshToken: string;
  expiresAt: number; // Unix epoch seconds
  clientId?: string;
  issuer?: string;
  athleteId?: string | number | null;
  athleteName?: string | null;
  connectedAt: string;
  status: "connected";
}

export interface NormalizedCorosActivity {
  sportDataId: string;
  labelId: string;
  activityId: string;
  id: string;
  sportName: string;
  name: string;
  sportType: string | number;
  type: string;
  startTime: number | string;
  start_time?: number | string;
  date?: string;
  distance: number; // in meters
  distanceKm?: number;
  duration: number; // in seconds
  totalTime?: number;
  elevationGain: number; // in meters
  totalElevationGain?: number;
  avgHeartRate?: number | null;
  maxHeartRate?: number | null;
  calories?: number | null;
  shareUrl?: string | null;
  hasGpx?: boolean;
  gpxTrack?: any[] | null;
  raw?: any;
}

// In-memory store for active COROS OAuth states and cached dynamic clients
const activeCorosStates = new Map<string, CorosOAuthStateRecord>();
const registeredCorosClients = new Map<string, string>();

// Official COROS endpoints & strict allowlist
export const DEFAULT_COROS_ISSUER = "https://mcpeu.coros.com";
export const ALLOWED_COROS_ISSUERS: readonly string[] = Object.freeze([
  "https://mcpeu.coros.com",
  "https://mcp.coros.com",
  "https://mcpus.coros.com",
  "https://mcpcn.coros.com"
]);
export const DEFAULT_COROS_SCOPES = "openid mcp.tools offline_access";

export function sanitizeCorosIssuer(rawIssuer?: string): string {
  if (!rawIssuer || typeof rawIssuer !== "string" || !rawIssuer.trim()) {
    return DEFAULT_COROS_ISSUER;
  }
  try {
    const parsed = new URL(rawIssuer.trim());
    const origin = parsed.origin.toLowerCase();
    const matched = ALLOWED_COROS_ISSUERS.find(allowed => allowed === origin);
    if (matched) return matched;
  } catch (_) {}
  throw new Error("Servidor COROS no permitido o no reconocido.");
}

export function sanitizeCorosOrigin(requestedUrlOrOrigin?: string): string {
  if (requestedUrlOrOrigin && isAllowedOrigin(requestedUrlOrOrigin)) {
    try {
      return new URL(requestedUrlOrOrigin).origin;
    } catch (_) {}
  }
  if (process.env.APP_URL && isAllowedOrigin(process.env.APP_URL)) {
    try {
      return new URL(process.env.APP_URL).origin;
    } catch (_) {}
  }
  return DEFAULT_CANONICAL_ORIGIN;
}

function purgeExpiredCorosStates() {
  const now = Date.now();
  for (const [key, rec] of activeCorosStates.entries()) {
    if (rec.used || now > rec.expiresAt) {
      activeCorosStates.delete(key);
    }
  }
}

export function getCorosEncryptionKey(): Buffer {
  const secret = (process.env.COROS_TOKEN_ENCRYPTION_KEY || "").trim();
  if (!secret) {
    throw new Error(
      "[SecurityConfigError] Falta la variable de entorno obligatoria COROS_TOKEN_ENCRYPTION_KEY. Configúrala antes de cifrar o descifrar tokens de COROS."
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptCorosToken(plainText: string): string {
  if (!plainText) return "";
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getCorosEncryptionKey(), iv);
  let encrypted = cipher.update(plainText, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

export function decryptCorosToken(cipherPayload: string): string {
  if (!cipherPayload) return "";
  const parts = cipherPayload.split(":");
  if (parts.length !== 3) return "";
  const key = getCorosEncryptionKey();
  const [ivHex, authTagHex, encryptedHex] = parts;
  try {
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
    let decrypted = decipher.update(encryptedHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch (err) {
    logSecureError("CorosTokenDecryption", err);
    return "";
  }
}

export function generatePkceVerifier(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function buildPkceChallenge(verifier: string): string {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

/**
 * Registers a dynamic OAuth2 client with COROS MCP server if needed
 */
export async function registerCorosClient(rawIssuer = DEFAULT_COROS_ISSUER, redirectUri: string): Promise<string> {
  if (process.env.COROS_CLIENT_ID) {
    return process.env.COROS_CLIENT_ID;
  }

  const issuer = sanitizeCorosIssuer(rawIssuer);
  const cacheKey = `${issuer}|${redirectUri}`;
  const cachedClientId = registeredCorosClients.get(cacheKey);
  if (cachedClientId) {
    return cachedClientId;
  }

  try {
    const res = await axios.post(`${issuer}/connect/register`, {
      client_name: "Alpine Tracker",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: DEFAULT_COROS_SCOPES,
      token_endpoint_auth_method: "none"
    }, {
      headers: { "Content-Type": "application/json" },
      timeout: 10000
    });
    if (res.data?.client_id) {
      registeredCorosClients.set(cacheKey, res.data.client_id);
    }
    return res.data.client_id;
  } catch (err: any) {
    logSecureError("CorosClientRegistration", err);
    // If registration fails, fallback to known default client or error
    if (err.response?.data?.client_id) {
      registeredCorosClients.set(cacheKey, err.response.data.client_id);
      return err.response.data.client_id;
    }
    throw new Error(err.response?.data?.error_description || "Error al registrar cliente COROS en el servidor emisor seleccionado.");
  }
}

/**
 * Builds the COROS OAuth authorization URL
 */
export async function buildCorosAuthorizeUrl(
  uid: string,
  origin: string,
  rawIssuer = DEFAULT_COROS_ISSUER
): Promise<{ url: string; state: string; expiresAt: number; sessionId?: string; loginUrl?: string }> {
  purgeExpiredCorosStates();
  const issuer = sanitizeCorosIssuer(rawIssuer);
  const safeOrigin = sanitizeCorosOrigin(origin);
  const redirectUri = `${safeOrigin}/api/auth/coros/callback`;
  const clientId = await registerCorosClient(issuer, redirectUri);
  const verifier = generatePkceVerifier();
  const challenge = buildPkceChallenge(verifier);
  const state = crypto.randomBytes(24).toString("base64url");
  const now = Date.now();
  const expiresAt = now + 10 * 60 * 1000;

  activeCorosStates.set(state, {
    state,
    uid,
    verifier,
    clientId,
    issuer,
    redirectUri,
    createdAt: now,
    expiresAt,
    used: false
  });

  // Try creating a CLI login session as well for seamless instant QR/login if supported
  let sessionId: string | undefined;
  let loginUrl: string | undefined;
  try {
    const sessionRes = await axios.post(`${issuer}/api/v1/cli/login-sessions`, {
      clientId
    }, { timeout: 5000 });
    sessionId = sessionRes.data?.sessionId;
    loginUrl = sessionRes.data?.loginUrl;
  } catch (_) {
    // Standard OAuth fallback
  }

  const queryParams = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: DEFAULT_COROS_SCOPES,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: `${issuer}/mcp`,
    state
  });

  const url = `${issuer}/oauth2/authorize?${queryParams.toString()}`;

  return { url, state, expiresAt, sessionId, loginUrl };
}

/**
 * Exchanges authorization code for tokens
 */
export async function exchangeCorosCode(code: string, state: string): Promise<{
  uid: string;
  tokens: EncryptedCorosTokens;
}> {
  const record = activeCorosStates.get(state);
  if (!record) {
    throw new Error("Estado OAuth de COROS inválido o expirado");
  }
  if (Date.now() > record.expiresAt) {
    activeCorosStates.delete(state);
    throw new Error("El estado OAuth de COROS ha expirado. Inténtalo de nuevo.");
  }
  if (record.used) {
    activeCorosStates.delete(state);
    throw new Error("El estado OAuth ya ha sido utilizado");
  }
  record.used = true;
  activeCorosStates.delete(state);

  const res = await axios.post(`${record.issuer}/oauth2/token`, new URLSearchParams({
    grant_type: "authorization_code",
    client_id: record.clientId,
    code,
    redirect_uri: record.redirectUri,
    code_verifier: record.verifier
  }).toString(), {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 15000
  });

  const data = res.data;
  const accessToken = data.access_token;
  const refreshToken = data.refresh_token || "";
  const expiresIn = Number(data.expires_in) || 3600;

  const tokens: EncryptedCorosTokens = {
    encryptedAccessToken: encryptCorosToken(accessToken),
    encryptedRefreshToken: encryptCorosToken(refreshToken),
    expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
    clientId: record.clientId,
    issuer: record.issuer,
    athleteId: data.sub || data.user_id || "CorosUser",
    athleteName: data.name || data.nickname || "Atleta COROS",
    connectedAt: new Date().toISOString(),
    status: "connected"
  };

  return { uid: record.uid, tokens };
}

/**
 * Refreshes an expired COROS token
 */
export async function refreshCorosToken(
  refreshTokenEncrypted: string,
  clientId?: string,
  rawIssuer = DEFAULT_COROS_ISSUER
): Promise<EncryptedCorosTokens> {
  const issuer = sanitizeCorosIssuer(rawIssuer);
  const refreshToken = decryptCorosToken(refreshTokenEncrypted);
  if (!refreshToken) {
    throw new Error("Token de refresco de COROS no válido");
  }

  const fallbackOrigin = sanitizeCorosOrigin(process.env.APP_URL);
  const activeClientId = clientId || process.env.COROS_CLIENT_ID || await registerCorosClient(issuer, `${fallbackOrigin}/api/auth/coros/callback`);

  const res = await axios.post(`${issuer}/oauth2/token`, new URLSearchParams({
    grant_type: "refresh_token",
    client_id: activeClientId,
    refresh_token: refreshToken
  }).toString(), {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 15000
  });

  const data = res.data;
  return {
    encryptedAccessToken: encryptCorosToken(data.access_token),
    encryptedRefreshToken: encryptCorosToken(data.refresh_token || refreshToken),
    expiresAt: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
    clientId: activeClientId,
    issuer,
    connectedAt: new Date().toISOString(),
    status: "connected"
  };
}

/**
 * Formats a date into COROS MCP required format: YYYYMMDD (e.g. 20261105)
 */
export function toCorosYyyyMmDd(val: any, fallbackDate: Date): string {
  if (!val) {
    const y = fallbackDate.getFullYear();
    const m = String(fallbackDate.getMonth() + 1).padStart(2, "0");
    const d = String(fallbackDate.getDate()).padStart(2, "0");
    return `${y}${m}${d}`;
  }
  if (typeof val === "number") {
    const dt = new Date(val < 10000000000 ? val * 1000 : val);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, "0");
    const d = String(dt.getDate()).padStart(2, "0");
    return `${y}${m}${d}`;
  }
  if (typeof val === "string") {
    const cleaned = val.replace(/[-/.\s]/g, "").trim();
    if (/^\d{8}$/.test(cleaned)) return cleaned;
    const dt = new Date(val);
    if (!isNaN(dt.getTime())) {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const d = String(dt.getDate()).padStart(2, "0");
      return `${y}${m}${d}`;
    }
  }
  const y = fallbackDate.getFullYear();
  const m = String(fallbackDate.getMonth() + 1).padStart(2, "0");
  const d = String(fallbackDate.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export function getCorosSportName(code: string | number): string {
  const c = Number(code);
  switch (c) {
    case 100: return "Carrera";
    case 101: return "Cinta de correr";
    case 102: return "Trail Running";
    case 103: return "Pista de atletismo";
    case 200: return "Ciclismo";
    case 201: return "Rodillo / Ciclismo Indoor";
    case 202: return "Bicicleta de Montaña (BTT)";
    case 300: return "Natación en piscina";
    case 301: return "Aguas abiertas";
    case 400: return "Alpinismo";
    case 401: return "Escalada deportiva";
    case 402: return "Escalada varias tiradas";
    case 403: return "Escalada en bloque";
    case 500: return "Esquí";
    case 501: return "Snowboard";
    case 502: return "Esquí de fondo";
    case 503: return "Esquí de travesía";
    case 600: return "Senderismo";
    case 601: return "Caminata";
    case 700: return "Entrenamiento de fuerza";
    case 701: return "Cardio";
    case 800: return "Remo";
    case 900: return "Aguas bravas";
    default:
      if (typeof code === "string" && code.length > 0 && isNaN(Number(code))) return code;
      return "Actividad COROS";
  }
}

/**
 * Normalizes an activity object from COROS MCP into a standard format
 */
export function normalizeCorosRecord(record: any, index = 0): NormalizedCorosActivity {
  const id = String(record.labelId || record.sportDataId || record.activityId || record.id || record.workoutId || `coros_${Date.now()}_${index}`);
  const sType = record.sportType !== undefined ? record.sportType : (record.type || record.sportTypeCode || 100);
  const name = record.sportName || record.activityName || record.name || getCorosSportName(sType);

  let rawTime = record.startTime || record.start_time || record.beginTime || record.date || record.timestamp;
  let dateFormatted = "";
  if (rawTime) {
    const d = new Date(typeof rawTime === "number" && rawTime < 10000000000 ? rawTime * 1000 : rawTime);
    if (!isNaN(d.getTime())) {
      dateFormatted = d.toISOString().split("T")[0];
    }
  }

  // Handle distance: COROS records typically use meters
  let distMeters = 0;
  if (record.distance !== undefined) {
    distMeters = Number(record.distance) || 0;
  } else if (record.distanceMeters !== undefined) {
    distMeters = Number(record.distanceMeters) || 0;
  } else if (record.distanceKm !== undefined) {
    distMeters = Math.round(Number(record.distanceKm) * 1000);
  }

  const durationSec = Number(record.duration || record.totalTime || record.elapsedTime || record.activeTime || 0);
  const elevationM = Number(record.elevationGain || record.totalElevationGain || record.climb || record.elevation_gain || 0);
  const distKm = distMeters > 0 ? parseFloat((distMeters / 1000).toFixed(2)) : 0;

  return {
    sportDataId: id,
    labelId: id,
    activityId: id,
    id,
    sportName: name,
    name,
    sportType: sType,
    type: String(sType),
    startTime: rawTime || Date.now(),
    start_time: rawTime,
    date: dateFormatted,
    distance: distMeters,
    distanceKm: distKm,
    duration: durationSec,
    totalTime: durationSec,
    elevationGain: elevationM,
    totalElevationGain: elevationM,
    avgHeartRate: record.avgHeartRate || record.averageHeartRate || record.avgHr || null,
    maxHeartRate: record.maxHeartRate || record.maxHr || null,
    calories: record.calorie || record.calories || null,
    shareUrl: record.shareUrl || (record.labelId ? `https://training.coros.com/activity/${record.labelId}` : null),
    hasGpx: Boolean(record.hasGpx || (record.gpxTrack && record.gpxTrack.length > 0) || (record.points && record.points.length > 0)),
    gpxTrack: record.gpxTrack || record.points || null,
    raw: record
  };
}

/**
 * Returns mock/simulated mountain activities for testing without a live watch connection
 */
export function getSimulatedCorosActivities(): NormalizedCorosActivity[] {
  const now = Date.now();
  const day = 86400000;
  const mockRaw = [
    {
      labelId: "coros_sim_4001",
      sportType: 102,
      sportName: "Trail Running Peñalara Express",
      startTime: Math.floor((now - 1 * day) / 1000),
      distance: 14250,
      duration: 5340,
      elevationGain: 890,
      avgHeartRate: 154,
      maxHeartRate: 178,
      calories: 920,
      shareUrl: "https://training.coros.com/activity/coros_sim_4001"
    },
    {
      labelId: "coros_sim_4002",
      sportType: 401,
      sportName: "Escalada Deportiva La Pedriza (El Yelmo)",
      startTime: Math.floor((now - 3 * day) / 1000),
      distance: 3800,
      duration: 9800,
      elevationGain: 420,
      avgHeartRate: 122,
      maxHeartRate: 165,
      calories: 610,
      shareUrl: "https://training.coros.com/activity/coros_sim_4002"
    },
    {
      labelId: "coros_sim_4003",
      sportType: 202,
      sportName: "BTT Sierra de Guadarrama - La Fuenfría",
      startTime: Math.floor((now - 6 * day) / 1000),
      distance: 32600,
      duration: 7560,
      elevationGain: 1120,
      avgHeartRate: 148,
      maxHeartRate: 172,
      calories: 1350,
      shareUrl: "https://training.coros.com/activity/coros_sim_4003"
    },
    {
      labelId: "coros_sim_4004",
      sportType: 503,
      sportName: "Esquí de Travesía Macizo de Aneto",
      startTime: Math.floor((now - 10 * day) / 1000),
      distance: 18400,
      duration: 16200,
      elevationGain: 1480,
      avgHeartRate: 138,
      maxHeartRate: 169,
      calories: 1840,
      shareUrl: "https://training.coros.com/activity/coros_sim_4004"
    }
  ];

  return mockRaw.map((rec, i) => normalizeCorosRecord(rec, i));
}

/**
 * Parses either a standard JSON-RPC response object OR a Streamable HTTP SSE (`text/event-stream`) payload.
 */
export function parseMcpJsonRpcPayload(rawData: any): any {
  if (!rawData) return null;
  if (typeof rawData === "object") return rawData;
  if (typeof rawData !== "string") return null;

  const trimmed = rawData.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch (_) {
    // Parse SSE lines (e.g. `event: message\ndata: {"jsonrpc":"2.0",...}`)
    const dataPayloads: any[] = [];
    let currentDataLines: string[] = [];

    for (const line of trimmed.split(/\r?\n/)) {
      if (line.startsWith("data:")) {
        currentDataLines.push(line.slice(5).trimStart());
      } else if (line.trim() === "" && currentDataLines.length > 0) {
        const joined = currentDataLines.join("\n").trim();
        currentDataLines = [];
        if (joined && joined !== "[DONE]") {
          try {
            dataPayloads.push(JSON.parse(joined));
          } catch (_) {}
        }
      }
    }
    if (currentDataLines.length > 0) {
      const joined = currentDataLines.join("\n").trim();
      if (joined && joined !== "[DONE]") {
        try {
          dataPayloads.push(JSON.parse(joined));
        } catch (_) {}
      }
    }

    if (dataPayloads.length > 0) {
      return dataPayloads.find(p => p?.result !== undefined || p?.error !== undefined) || dataPayloads[dataPayloads.length - 1];
    }
  }
  return null;
}

/**
 * Calls COROS MCP tool querySportRecords or direct API to fetch activities
 */
export async function fetchCorosActivities(accessToken: string, rawIssuer = DEFAULT_COROS_ISSUER, params: any = {}): Promise<NormalizedCorosActivity[]> {
  // Check if simulation requested
  if (params.simulate === true || params.simulate === "true" || accessToken === "SIMULATED_TEST_TOKEN") {
    return getSimulatedCorosActivities();
  }

  const issuer = sanitizeCorosIssuer(rawIssuer);
  const mcpUrl = `${issuer}/mcp`;
  const mcpHeaders: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream"
  };

  // 1. Initialize MCP session according to Model Context Protocol (protocolVersion: 2024-11-05)
  try {
    const initRes = await axios.post(mcpUrl, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "Alpine Tracker", version: "1.0.0" }
      }
    }, {
      headers: mcpHeaders,
      timeout: 10000
    });

    const sessionId = initRes.headers?.["mcp-session-id"] || initRes.headers?.["x-session-id"];
    if (sessionId) {
      mcpHeaders["mcp-session-id"] = String(sessionId);
    }
  } catch (err: any) {
    // Propagate 401/403 immediately so caller can perform OAuth token refresh
    if (err?.response?.status === 401 || err?.response?.status === 403) {
      throw err;
    }
    logSecureError("CorosMCPInitialize", err);
    // Continue even if initialize fails on stateless gateways
  }

  // 2. Send initialized notification (MCP lifecycle requirement)
  try {
    await axios.post(mcpUrl, {
      jsonrpc: "2.0",
      method: "notifications/initialized"
    }, {
      headers: mcpHeaders,
      timeout: 5000
    });
  } catch (_) {
    // Ignore notification failures on stateless gateways
  }

  // 3. Format date parameters strictly to YYYYMMDD
  const ninetyDaysAgo = new Date(Date.now() - 90 * 86400000);
  const now = new Date();
  const startDateStr = toCorosYyyyMmDd(params.startDate, ninetyDaysAgo);
  const endDateStr = toCorosYyyyMmDd(params.endDate, now);
  const limitVal = Math.min(Math.max(Number(params.limit || params.size || 50), 1), 100);

  // 4. Query sport records via official MCP tool
  try {
    const res = await axios.post(mcpUrl, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "querySportRecords",
        arguments: {
          startDate: startDateStr,
          endDate: endDateStr,
          limit: limitVal,
          size: limitVal
        }
      }
    }, {
      headers: mcpHeaders,
      timeout: 15000
    });

    const rpcPayload = parseMcpJsonRpcPayload(res.data) || res.data;

    // Check JSON-RPC top-level error
    if (rpcPayload?.error) {
      const errMsg = rpcPayload.error.message || JSON.stringify(rpcPayload.error);
      logSecureError("CorosMCPJsonRpcError", new Error(errMsg));
      throw new Error(`Error COROS MCP: ${errMsg}`);
    }

    const result = rpcPayload?.result;
    if (result?.isError) {
      const errDetail = Array.isArray(result.content)
        ? result.content.map((c: any) => c.text || JSON.stringify(c)).join("\n")
        : "Error devuelto por la herramienta de consulta deportiva de COROS.";
      throw new Error(errDetail);
    }

    let rawList: any[] = [];
    const sc = result?.structuredContent;

    if (Array.isArray(result?.records)) {
      rawList = result.records;
    } else if (Array.isArray(result?.dataList)) {
      rawList = result.dataList;
    } else if (Array.isArray(result?.data)) {
      rawList = result.data;
    } else if (Array.isArray(result?.list)) {
      rawList = result.list;
    } else if (Array.isArray(result?.sportRecords)) {
      rawList = result.sportRecords;
    } else if (Array.isArray(sc?.records)) {
      rawList = sc.records;
    } else if (Array.isArray(sc?.dataList)) {
      rawList = sc.dataList;
    } else if (Array.isArray(sc?.data)) {
      rawList = sc.data;
    } else if (Array.isArray(sc?.list)) {
      rawList = sc.list;
    } else if (Array.isArray(result)) {
      rawList = result;
    } else if (Array.isArray(result?.content)) {
      for (const item of result.content) {
        if (item.type === "text" && item.text) {
          try {
            const parsed = JSON.parse(item.text);
            if (Array.isArray(parsed)) {
              rawList = parsed;
              break;
            }
            if (Array.isArray(parsed.records)) {
              rawList = parsed.records;
              break;
            }
            if (Array.isArray(parsed.dataList)) {
              rawList = parsed.dataList;
              break;
            }
            if (Array.isArray(parsed.data)) {
              rawList = parsed.data;
              break;
            }
            if (Array.isArray(parsed.list)) {
              rawList = parsed.list;
              break;
            }
            if (Array.isArray(parsed.sportRecords)) {
              rawList = parsed.sportRecords;
              break;
            }
            if (parsed && typeof parsed === "object" && (parsed.labelId || parsed.sportDataId || parsed.activityId)) {
              rawList = [parsed];
              break;
            }
          } catch (_) {
            // Text is not JSON
          }
        }
      }
    }

    return rawList.map((rec, i) => normalizeCorosRecord(rec, i));
  } catch (err: any) {
    logSecureError("CorosMCPQueryRecords", err);
    if (err?.response?.status === 401 || err?.response?.status === 403) {
      throw err;
    }
    const detailMsg = err.response?.data?.message || err.response?.data?.error || err.message || "Error al consultar actividades de COROS.";
    throw new Error(detailMsg);
  }
}
