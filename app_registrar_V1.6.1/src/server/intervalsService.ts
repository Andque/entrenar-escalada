import axios from "axios";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { logSecureError } from "./authMiddleware.ts";
import { getAdminFirestore } from "./firebaseAdmin.ts";

export const INTERVALS_API_BASE = "https://intervals.icu/api/v1";

function getBasicAuthHeader(apiKey: string): string {
  const trimmed = (apiKey || "").trim();
  const token = Buffer.from(`API_KEY:${trimmed}`).toString("base64");
  return `Basic ${token}`;
}

export interface IntervalsActivityRecord {
  id: string | number;
  name?: string;
  type?: string;
  start_date_local?: string;
  start_date?: string;
  distance?: number; // meters
  moving_time?: number; // seconds
  elapsed_time?: number; // seconds
  total_elevation_gain?: number; // meters
  average_speed?: number; // m/s
  max_speed?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  icu_training_load?: number;
  icu_weight?: number;
  icu_average_watts?: number;
  has_map?: boolean;
  source?: string;
  device_name?: string;
  [key: string]: any;
}

/**
 * Verifies athlete credentials against Intervals.icu
 */
export async function testIntervalsCredentials(apiKey: string, athleteId: string = "0"): Promise<{
  success: boolean;
  athlete?: {
    id: string;
    name?: string;
    email?: string;
    profile?: string;
  };
  error?: string;
}> {
  if (!apiKey || !apiKey.trim()) {
    return { success: false, error: "La API Key de Intervals.icu no puede estar vacía." };
  }

  const effectiveAthleteId = (athleteId || "0").trim() || "0";

  try {
    const res = await axios.get(`${INTERVALS_API_BASE}/athlete/${effectiveAthleteId}`, {
      headers: {
        Authorization: getBasicAuthHeader(apiKey),
        Accept: "application/json",
        "User-Agent": "AlpineTracker/1.0"
      },
      timeout: 10000
    });

    return {
      success: true,
      athlete: {
        id: String(res.data?.id || effectiveAthleteId),
        name: res.data?.name || res.data?.firstname || "Atleta Intervals.icu",
        email: res.data?.email || undefined,
        profile: res.data?.profile || undefined
      }
    };
  } catch (err: any) {
    const status = err.response?.status;
    if (status === 401 || status === 403) {
      return {
        success: false,
        error: "API Key de Intervals.icu no válida o sin permisos. Revisa la clave en Settings > API access."
      };
    }
    if (status === 404) {
      return {
        success: false,
        error: `Atleta ${effectiveAthleteId} no encontrado. Usa '0' para tu propio perfil.`
      };
    }
    logSecureError("IntervalsTestCredentials", err);
    return {
      success: false,
      error: err.response?.data?.message || err.message || "Error al conectar con Intervals.icu."
    };
  }
}

/**
 * Fetch activities for athlete
 */
export async function fetchIntervalsActivities(
  apiKey: string,
  athleteId: string = "0",
  options?: { oldest?: string; newest?: string; limit?: number }
): Promise<IntervalsActivityRecord[]> {
  const effectiveAthleteId = (athleteId || "0").trim() || "0";

  // Calculate default oldest (90 days ago) if not provided
  let oldestDate = options?.oldest;
  if (!oldestDate) {
    const d = new Date();
    d.setDate(d.getDate() - 90);
    oldestDate = d.toISOString().split("T")[0];
  }

  const params: Record<string, string> = {
    oldest: oldestDate
  };
  if (options?.newest) {
    params.newest = options.newest;
  }

  const res = await axios.get<IntervalsActivityRecord[]>(
    `${INTERVALS_API_BASE}/athlete/${effectiveAthleteId}/activities`,
    {
      headers: {
        Authorization: getBasicAuthHeader(apiKey),
        Accept: "application/json",
        "User-Agent": "AlpineTracker/1.0"
      },
      params,
      timeout: 20000
    }
  );

  if (!Array.isArray(res.data)) {
    return [];
  }

  // Filter or limit
  let list = res.data;
  if (options?.limit && options.limit > 0) {
    list = list.slice(0, options.limit);
  }

  return list;
}

/**
 * Fetch raw streams (lat, lon, altitude, time, heartrate, watts, etc.)
 */
export async function fetchIntervalsActivityStreams(
  apiKey: string,
  activityId: string | number
): Promise<any> {
  const res = await axios.get(
    `${INTERVALS_API_BASE}/activity/${activityId}/streams`,
    {
      headers: {
        Authorization: getBasicAuthHeader(apiKey),
        Accept: "application/json",
        "User-Agent": "AlpineTracker/1.0"
      },
      params: {
        types: "latlng,altitude,time,heartrate,watts,cadence,velocity_smooth"
      },
      timeout: 20000
    }
  );

  return res.data;
}

/**
 * Download original FIT / GPX file from Intervals.icu
 */
export async function fetchIntervalsActivityFile(
  apiKey: string,
  activityId: string | number
): Promise<{ data: Buffer; contentType: string; contentDisposition: string }> {
  const res = await axios.get(
    `${INTERVALS_API_BASE}/activity/${activityId}/file`,
    {
      headers: {
        Authorization: getBasicAuthHeader(apiKey),
        "User-Agent": "AlpineTracker/1.0"
      },
      responseType: "arraybuffer",
      timeout: 30000
    }
  );

  return {
    data: Buffer.from(res.data),
    contentType: String(res.headers["content-type"] || "application/octet-stream"),
    contentDisposition: String(res.headers["content-disposition"] || `attachment; filename="activity-${activityId}.fit"`)
  };
}

// ============================================================================
// Encrypted Server & Firestore Vault for Intervals.icu Credentials
// ============================================================================

export interface IntervalsVaultEntry {
  encryptedApiKey: string;
  encryptedAthleteId?: string | null;
  athleteId?: string | null;
  athleteName?: string | null;
  status: "connected" | "disconnected";
  enabled?: boolean;
  hasApiKey?: boolean;
  updatedAt: string;
}

const INTERVALS_VAULT_FILE = path.join(process.cwd(), "data", ".intervals_vault.json");
const tempIntervalsVault = new Map<string, IntervalsVaultEntry>();

export function getIntervalsEncryptionKey(): Buffer {
  const secret = (process.env.INTERVALS_ENCRYPTION_KEY || "").trim();
  if (!secret) {
    throw new Error(
      "[SecurityConfigError] Falta la variable de entorno obligatoria INTERVALS_ENCRYPTION_KEY. Configúrala antes de cifrar o descifrar credenciales de Intervals.icu."
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptIntervalsSecret(plainText: string): string {
  const trimmed = (plainText || "").trim();
  if (!trimmed) return "";
  const iv = crypto.randomBytes(12);
  const key = getIntervalsEncryptionKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  let encrypted = cipher.update(trimmed, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}

export function decryptIntervalsSecret(cipherPayload?: string | null): string {
  if (!cipherPayload || typeof cipherPayload !== "string") return "";
  const parts = cipherPayload.split(":");
  if (parts.length !== 3) return "";
  const key = getIntervalsEncryptionKey();
  try {
    const [ivHex, authTagHex, encryptedHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(encryptedHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch {
    return "";
  }
}

function readIntervalsFileVault(): Record<string, IntervalsVaultEntry> {
  try {
    if (!fs.existsSync(INTERVALS_VAULT_FILE)) return {};
    const raw = fs.readFileSync(INTERVALS_VAULT_FILE, "utf8");
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

function writeIntervalsFileVault(data: Record<string, IntervalsVaultEntry>): void {
  try {
    const dir = path.dirname(INTERVALS_VAULT_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(INTERVALS_VAULT_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
  } catch (err) {
    logSecureError("IntervalsFileVaultWrite", err);
  }
}

export async function saveIntervalsVaultCredentials(
  uid: string,
  apiKey: string,
  athleteId?: string | null,
  athleteName?: string | null
): Promise<{ athleteId: string; athleteName: string | null; persistedToFirestore: boolean }> {
  const cleanKey = (apiKey || "").trim();
  const rawAthlete = (athleteId || "").trim();
  const cleanAthleteId = rawAthlete && rawAthlete !== "0" ? rawAthlete : "";
  const encryptedApiKey = encryptIntervalsSecret(cleanKey);
  const encryptedAthleteId = cleanAthleteId ? encryptIntervalsSecret(cleanAthleteId) : null;
  const updatedAt = new Date().toISOString();

  const entry: IntervalsVaultEntry = {
    encryptedApiKey,
    encryptedAthleteId,
    athleteId: cleanAthleteId || null,
    athleteName: athleteName || null,
    status: "connected",
    enabled: true,
    hasApiKey: true,
    updatedAt,
  };

  tempIntervalsVault.set(uid, entry);
  const fileVault = readIntervalsFileVault();
  fileVault[uid] = entry;
  writeIntervalsFileVault(fileVault);

  let persistedToFirestore = false;
  const dbAdmin = getAdminFirestore();
  if (dbAdmin) {
    try {
      await dbAdmin.collection("settings").doc(uid).set(
        {
          intervalsConfig: {
            encryptedApiKey,
            encryptedAthleteId,
            athleteId: cleanAthleteId || null,
            athleteName: athleteName || null,
            status: "connected",
            enabled: true,
            hasApiKey: true,
            updatedAt,
            apiKey: FieldValue.delete(),
          },
        },
        { merge: true }
      );
      persistedToFirestore = true;
    } catch (err) {
      logSecureError("IntervalsVaultFirestoreSave", err);
    }
  }

  return {
    athleteId: cleanAthleteId || "0",
    athleteName: athleteName || null,
    persistedToFirestore,
  };
}

export async function resolveIntervalsCredentials(
  uid: string,
  headerApiKey?: string,
  headerAthleteId?: string
): Promise<{
  apiKey: string;
  athleteId: string;
  athleteName: string | null;
  connected: boolean;
  source: string;
}> {
  let apiKey = "";
  let athleteId = "";
  let athleteName: string | null = null;
  let source = "none";

  const cleanHeaderKey = (headerApiKey || "").trim();
  const cleanHeaderAthlete = (headerAthleteId || "").trim();

  // 1. In-memory encrypted cache
  const mem = tempIntervalsVault.get(uid);
  if (mem && mem.status !== "disconnected" && mem.enabled !== false) {
    const decKey = decryptIntervalsSecret(mem.encryptedApiKey);
    if (decKey) {
      apiKey = decKey;
      const decAth = decryptIntervalsSecret(mem.encryptedAthleteId) || (mem.athleteId || "").trim();
      if (decAth && decAth !== "0") athleteId = decAth;
      athleteName = mem.athleteName || null;
      source = "memory_vault";
    }
  }

  // 2. Firestore settings/{uid}.intervalsConfig (encrypted vault + legacy plaintext fallback)
  if (!apiKey) {
    const dbAdmin = getAdminFirestore();
    if (dbAdmin) {
      try {
        const snap = await dbAdmin.collection("settings").doc(uid).get();
        const conf = snap.data()?.intervalsConfig;
        if (conf && conf.status !== "disconnected" && conf.enabled !== false) {
          const decKey = conf.encryptedApiKey ? decryptIntervalsSecret(conf.encryptedApiKey) : "";
          const legacyKey = typeof conf.apiKey === "string" ? conf.apiKey.trim() : "";
          if (decKey) {
            apiKey = decKey;
            source = "firestore_vault";
          } else if (legacyKey) {
            apiKey = legacyKey;
            source = "firestore_legacy";
          }
          const decAth = conf.encryptedAthleteId ? decryptIntervalsSecret(conf.encryptedAthleteId) : "";
          const plainAth = typeof conf.athleteId === "string" ? conf.athleteId.trim() : "";
          const candidateAth = decAth || plainAth;
          if (candidateAth && candidateAth !== "0") athleteId = candidateAth;
          athleteName = conf.athleteName || null;
        }
      } catch (err) {
        logSecureError("IntervalsResolveFirestore", err);
      }
    }
  }

  // 3. Local file vault fallback (e.g., dev environments without Firestore Admin ADC)
  if (!apiKey) {
    const fileVault = readIntervalsFileVault();
    const fv = fileVault[uid];
    if (fv && fv.status !== "disconnected" && fv.enabled !== false) {
      const decKey = decryptIntervalsSecret(fv.encryptedApiKey);
      if (decKey) {
        apiKey = decKey;
        const decAth = decryptIntervalsSecret(fv.encryptedAthleteId) || (fv.athleteId || "").trim();
        if (decAth && decAth !== "0") athleteId = decAth;
        athleteName = fv.athleteName || null;
        source = "file_vault";
      }
    }
  }

  // 4. Request header fallback (never override a valid vaulted athleteId with "0")
  if (!apiKey && cleanHeaderKey) {
    apiKey = cleanHeaderKey;
    source = "request_header";
  }
  if (!athleteId && cleanHeaderAthlete && cleanHeaderAthlete !== "0") {
    athleteId = cleanHeaderAthlete;
  }

  return {
    apiKey,
    athleteId: athleteId || "0",
    athleteName,
    connected: Boolean(apiKey),
    source,
  };
}

export async function deleteIntervalsVaultCredentials(uid: string): Promise<void> {
  tempIntervalsVault.delete(uid);
  const fileVault = readIntervalsFileVault();
  if (fileVault[uid]) {
    delete fileVault[uid];
    writeIntervalsFileVault(fileVault);
  }

  const dbAdmin = getAdminFirestore();
  if (dbAdmin) {
    try {
      await dbAdmin.collection("settings").doc(uid).set(
        {
          intervalsConfig: {
            status: "disconnected",
            enabled: false,
            hasApiKey: false,
            encryptedApiKey: null,
            encryptedAthleteId: null,
            apiKey: null,
            athleteId: null,
            athleteName: null,
            disconnectedAt: new Date().toISOString(),
          },
        },
        { merge: true }
      );
    } catch (err) {
      logSecureError("IntervalsVaultFirestoreDelete", err);
    }
  }
}
