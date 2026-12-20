import fs from "fs";
import path from "path";
import { logSecureError } from "./authMiddleware.ts";

export interface StravaVaultRecord {
  encryptedAccessToken: string;
  encryptedRefreshToken?: string;
  expiresAt?: number;
  athleteId?: number | null;
  athleteName?: string | null;
  connectedAt?: string;
  updatedAt?: string;
  customClientId?: string | null;
  customClientSecret?: string | null;
}

const VAULT_DIR = path.join(process.cwd(), "data");
const VAULT_FILE = path.join(VAULT_DIR, ".strava_vault.json");

function ensureVaultDir(): void {
  try {
    if (!fs.existsSync(VAULT_DIR)) {
      fs.mkdirSync(VAULT_DIR, { recursive: true });
    }
  } catch (err) {
    logSecureError("StravaVaultEnsureDir", err);
  }
}

function readAllVaultRecords(): Record<string, StravaVaultRecord> {
  ensureVaultDir();
  try {
    if (fs.existsSync(VAULT_FILE)) {
      const raw = fs.readFileSync(VAULT_FILE, "utf8");
      if (raw.trim()) {
        return JSON.parse(raw);
      }
    }
  } catch (err) {
    logSecureError("StravaVaultRead", err);
  }
  return {};
}

function writeAllVaultRecords(records: Record<string, StravaVaultRecord>): void {
  ensureVaultDir();
  try {
    const tmpFile = `${VAULT_FILE}.tmp.${Date.now()}`;
    fs.writeFileSync(tmpFile, JSON.stringify(records, null, 2), "utf8");
    fs.renameSync(tmpFile, VAULT_FILE);
  } catch (err) {
    logSecureError("StravaVaultWrite", err);
  }
}

/**
 * Retrieves stored encrypted tokens for a specific user.
 */
export function getStravaVaultTokens(uid: string): StravaVaultRecord | null {
  if (!uid || typeof uid !== "string") return null;
  const records = readAllVaultRecords();
  return records[uid] || null;
}

/**
 * Saves or updates encrypted tokens for a user in the server vault.
 */
export function saveStravaVaultTokens(uid: string, tokens: StravaVaultRecord): void {
  if (!uid || typeof uid !== "string" || !tokens) return;
  const records = readAllVaultRecords();
  records[uid] = {
    ...records[uid],
    ...tokens,
    updatedAt: new Date().toISOString()
  };
  writeAllVaultRecords(records);
}

/**
 * Removes user tokens from the vault (e.g. on deauthorization).
 */
export function deleteStravaVaultTokens(uid: string): void {
  if (!uid || typeof uid !== "string") return;
  const records = readAllVaultRecords();
  if (records[uid]) {
    delete records[uid];
    writeAllVaultRecords(records);
  }
}
