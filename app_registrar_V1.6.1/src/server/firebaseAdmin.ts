import { initializeApp, getApps, cert } from "firebase-admin/app";
import type { App } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import type { Firestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import type { Auth } from "firebase-admin/auth";
import fs from "fs";
import path from "path";

let firebaseConfig: any = null;
try {
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  if (fs.existsSync(configPath)) {
    firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  }
} catch (err) {
  console.warn("[FirebaseAdmin] Warning: failed to load firebase-applet-config.json:", err);
}

let adminApp: App | null = null;
let adminAuth: Auth | null = null;
let adminFirestore: Firestore | null = null;

function getServiceAccount(): any | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT;
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (err) {
      console.warn("[FirebaseAdmin] Invalid FIREBASE_SERVICE_ACCOUNT_JSON; continuing with application credentials.");
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (clientEmail && privateKey) {
    return { clientEmail, privateKey, projectId: firebaseConfig?.projectId || process.env.FIREBASE_PROJECT_ID };
  }
  return null;
}

export function getAdminApp(): App | null {
  if (adminApp) return adminApp;
  if (getApps().length > 0) {
    adminApp = getApps()[0];
    return adminApp;
  }

  const projectId = firebaseConfig?.projectId || process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
  if (projectId) {
    try {
      const serviceAccount = getServiceAccount();
      adminApp = serviceAccount
        ? initializeApp({ credential: cert(serviceAccount), projectId })
        : initializeApp({ projectId });
      return adminApp;
    } catch (err) {
      console.warn("[FirebaseAdmin] Failed to initialize Firebase Admin app:", err);
    }
  }
  return null;
}

export function getAdminAuth(): Auth | null {
  if (adminAuth) return adminAuth;
  const app = getAdminApp();
  if (app) {
    try {
      adminAuth = getAuth(app);
      return adminAuth;
    } catch (err) {
      console.warn("[FirebaseAdmin] Failed to get Firebase Admin Auth:", err);
    }
  }
  return null;
}

export function getAdminFirestore(): Firestore {
  if (adminFirestore) return adminFirestore;
  const app = getAdminApp();
  const dbId = firebaseConfig?.firestoreDatabaseId;
  if (app) {
    try {
      adminFirestore = dbId ? getFirestore(app, dbId) : getFirestore(app);
      return adminFirestore;
    } catch (err) {
      console.warn("[FirebaseAdmin] Failed to get Firestore with specific DB ID, falling back:", err);
      adminFirestore = getFirestore(app);
      return adminFirestore;
    }
  }
  return getFirestore();
}
