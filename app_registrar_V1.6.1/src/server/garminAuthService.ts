/**
 * Garmin Auth & Session Security Service
 * 
 * Strict Security Rules:
 * 1. Passwords are NEVER persisted to Firestore, localStorage, disk, or logs.
 * 2. Session tokens are NEVER stored in plaintext.
 * 3. Sessions are ONLY persisted if the user grants explicit consent (garminSessionConsent: true).
 * 4. Persisted sessions are encrypted with AES-256-GCM using server-side keys.
 * 5. If consent is NOT granted, sessions live ONLY in ephemeral server memory (TTL 15 min).
 * 6. Session files are NEVER returned in client JSON responses or stored in localStorage.
 */

import crypto from "crypto";
import { getAdminFirestore } from "./firebaseAdmin.ts";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

// In-memory ephemeral session cache: userId -> { sessionFiles, expiresAt }
const ephemeralGarminSessions = new Map<string, { sessionFiles: Record<string, string>; expiresAt: number }>();
const EPHEMERAL_TTL_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Derives a 32-byte key for AES-256-GCM.
 * Fails explicitly if GARMIN_ENCRYPTION_KEY is missing.
 */
export function getGarminEncryptionKey(): Buffer {
  const secret = (process.env.GARMIN_ENCRYPTION_KEY || "").trim();
  if (!secret) {
    throw new Error(
      "[SecurityConfigError] Falta la variable de entorno obligatoria GARMIN_ENCRYPTION_KEY. Configúrala antes de cifrar o descifrar sesiones de Garmin."
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export interface EncryptedGarminSession {
  iv: string;
  authTag: string;
  encryptedData: string;
  consentGrantedAt: string;
}

/**
 * Encrypts Garmin session files with AES-256-GCM
 */
export function encryptGarminSession(sessionFiles: Record<string, string>): EncryptedGarminSession {
  const key = getGarminEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const plainText = JSON.stringify(sessionFiles);
  let encrypted = cipher.update(plainText, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");

  return {
    iv: iv.toString("hex"),
    authTag,
    encryptedData: encrypted,
    consentGrantedAt: new Date().toISOString(),
  };
}

/**
 * Decrypts Garmin session files using AES-256-GCM
 */
export function decryptGarminSession(payload: EncryptedGarminSession): Record<string, string> | null {
  if (!payload.iv || !payload.authTag || !payload.encryptedData) return null;
  const key = getGarminEncryptionKey();
  try {
    const iv = Buffer.from(payload.iv, "hex");
    const authTag = Buffer.from(payload.authTag, "hex");

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(payload.encryptedData, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return JSON.parse(decrypted);
  } catch (err) {
    console.error("[GarminDecrypt] Failed to decrypt session payload:", err);
    return null;
  }
}

/**
 * Stores session:
 * - If explicit consent given -> Encrypted AES-256-GCM in Firestore settings
 * - If NO consent -> In-memory ephemeral map only
 */
export async function storeGarminSession(
  userId: string,
  email: string,
  sessionFiles: Record<string, string>,
  explicitConsent: boolean
): Promise<void> {
  // Always update ephemeral in-memory cache for current active session
  ephemeralGarminSessions.set(userId, {
    sessionFiles,
    expiresAt: Date.now() + EPHEMERAL_TTL_MS,
  });

  try {
    const db = getAdminFirestore();
    const settingsRef = db.collection("settings").doc(userId);

    if (explicitConsent) {
      const encrypted = encryptGarminSession(sessionFiles);
      await settingsRef.set(
        {
          userId,
          garminConfig: {
            email,
            consentGranted: true,
            encryptedSession: encrypted,
            updatedAt: new Date().toISOString(),
          },
        },
        { merge: true }
      );
    } else {
      // Explicit consent revoked or not granted: remove any persisted encrypted session
      await settingsRef.set(
        {
          garminConfig: {
            email,
            consentGranted: false,
            encryptedSession: null,
            updatedAt: new Date().toISOString(),
          },
        },
        { merge: true }
      );
    }
  } catch (err: any) {
    console.warn("[GarminSession] Could not store persisted session in Firestore admin vault (using ephemeral memory):", err?.message || err);
  }
}

/**
 * Retrieves valid session files for a user:
 * 1. Checks ephemeral in-memory cache
 * 2. Checks encrypted Firestore vault if explicit consent exists
 */
export async function getGarminSessionForUser(userId: string): Promise<Record<string, string> | null> {
  // 1. Ephemeral memory check
  const memoryEntry = ephemeralGarminSessions.get(userId);
  if (memoryEntry && memoryEntry.expiresAt > Date.now()) {
    return memoryEntry.sessionFiles;
  }

  // 2. Encrypted Firestore check
  try {
    const db = getAdminFirestore();
    const doc = await db.collection("settings").doc(userId).get();
    if (doc.exists) {
      const data = doc.data();
      const garminConfig = data?.garminConfig;
      if (garminConfig?.consentGranted && garminConfig?.encryptedSession) {
        const decrypted = decryptGarminSession(garminConfig.encryptedSession);
        if (decrypted) {
          // Re-populate ephemeral memory cache
          ephemeralGarminSessions.set(userId, {
            sessionFiles: decrypted,
            expiresAt: Date.now() + EPHEMERAL_TTL_MS,
          });
          return decrypted;
        }
      }
    }
  } catch (err: any) {
    console.warn("[GarminSession] Could not fetch persisted session from Firestore admin vault:", err?.message || err);
  }

  return null;
}

/**
 * Revokes and deletes Garmin session permanently
 */
export async function revokeGarminSession(userId: string): Promise<void> {
  ephemeralGarminSessions.delete(userId);
  try {
    const db = getAdminFirestore();
    await db.collection("settings").doc(userId).set(
      {
        garminConfig: {
          consentGranted: false,
          encryptedSession: null,
          email: null,
          updatedAt: new Date().toISOString(),
        },
      },
      { merge: true }
    );
  } catch (err: any) {
    console.warn("[GarminRevoke] Could not revoke persisted session in Firestore admin vault:", err?.message || err);
  }
}
