import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import axios from "axios";
import cookieParser from "cookie-parser";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import crypto from "crypto";
import rateLimit from "express-rate-limit";
import { spawn, ChildProcess, execSync } from "child_process";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth as getAdminAuth, Auth as AdminAuth } from "firebase-admin/auth";
import { createRequireFirebaseUser, logSecureError } from "./src/server/authMiddleware.ts";
import type { AuthenticatedRequest } from "./src/server/authMiddleware.ts";
import {
  buildStravaAuthorizeUrl,
  exchangeStravaCode,
  refreshStravaTokenEncrypted,
  revokeStravaAccessToken,
  renderSecureCallbackHtml,
  sanitizeReturnOrigin,
  decryptToken,
  encryptToken,
  getSecureCallbackCsp
} from "./src/server/stravaAuthService.ts";
import {
  getStravaVaultTokens,
  saveStravaVaultTokens,
  deleteStravaVaultTokens
} from "./src/server/stravaVault.ts";
import {
  resolveAndValidateHost,
  escapeHtml
} from "./src/server/webExtractionSecurity.ts";
import {
  validateUploadedFile
} from "./src/server/fileValidationService.ts";
import {
  createUploadSignature,
  deleteCloudinaryAsset,
  verifyCloudinaryConnection
} from "./src/server/cloudinaryService.ts";
import {
  storeGarminSession,
  getGarminSessionForUser,
  revokeGarminSession
} from "./src/server/garminAuthService.ts";
import {
  buildCorosAuthorizeUrl,
  exchangeCorosCode,
  refreshCorosToken,
  encryptCorosToken,
  decryptCorosToken,
  fetchCorosActivities,
  sanitizeCorosIssuer,
  sanitizeCorosOrigin,
  DEFAULT_COROS_ISSUER
} from "./src/server/corosAuthService.ts";
import {
  testIntervalsCredentials,
  fetchIntervalsActivities,
  fetchIntervalsActivityStreams,
  fetchIntervalsActivityFile,
  saveIntervalsVaultCredentials,
  resolveIntervalsCredentials,
  deleteIntervalsVaultCredentials
} from "./src/server/intervalsService.ts";
import { getAdminFirestore } from "./src/server/firebaseAdmin.ts";

process.on("unhandledRejection", (reason: any) => {
  console.warn("[Garmin Server Warning] Suppressed Unhandled Promise Rejection:", reason?.message || reason);
});
process.on("uncaughtException", (err: any) => {
  console.error("[Garmin Server Error] Suppressed Uncaught Exception:", err?.message || err);
});

let pythonProcess: ChildProcess | null = null;
let isGarminPythonAvailable: boolean | null = null;
const GARMIN_PORT = 5001;

function detectPythonCommand(): string | null {
  const commands = ["python3", "python", "py"];
  for (const cmd of commands) {
    try {
      execSync(`${cmd} --version`, { stdio: "ignore" });
      console.log(`[Garmin Server] Detected Python command: ${cmd}`);
      return cmd;
    } catch (e) {
      // Continue searching
    }
  }
  return null;
}

function startGarminPythonService() {
  if (process.env.ENABLE_LOCAL_GARMIN_PYTHON !== "true") {
    isGarminPythonAvailable = false;
    return;
  }
  try {
    if (pythonProcess) {
      try { pythonProcess.kill("SIGKILL"); } catch (_) {}
      pythonProcess = null;
    }

    try {
      execSync('pkill -9 -f "garmin_service:app"', { stdio: "ignore" });
    } catch (_) {}

    const pythonCmd = detectPythonCommand();
    if (!pythonCmd) {
      console.warn("[Garmin Server] Python command not found on system. Garmin service will not be started.");
      isGarminPythonAvailable = false;
      return;
    }
    
    // Ensure Python packages are installed (with timeout to prevent hanging)
    let packagesReady = false;
    try {
      execSync(`${pythonCmd} -c "import fastapi, uvicorn, garminconnect, garth"`, { stdio: "ignore", timeout: 4000 });
      packagesReady = true;
    } catch (e) {
      console.log("[Garmin Server] Missing Python packages. Auto-installing in background...");
      const installAttempts = [
        `${pythonCmd} -m pip install -r requirements.txt --break-system-packages`,
        `${pythonCmd} -m pip install --user -r requirements.txt`,
        `pip install -r requirements.txt`
      ];
      for (const cmd of installAttempts) {
        try {
          execSync(cmd, { stdio: "ignore", timeout: 35000 });
          packagesReady = true;
          console.log("[Garmin Server] Python packages installed successfully.");
          break;
        } catch (installErr: any) {
          // Try next install strategy
        }
      }
    }

    if (!packagesReady) {
      console.warn("[Garmin Server] Python packages (garminconnect, fastapi, uvicorn) are not available in this runtime.");
      isGarminPythonAvailable = false;
      return;
    }

    isGarminPythonAvailable = true;
    console.log(`[Garmin Server] Launching Python FastAPI Garmin service on port ${GARMIN_PORT}...`);
    
    pythonProcess = spawn(pythonCmd, [
      "-m", 
      "uvicorn", 
      "garmin_service:app", 
      "--host", "127.0.0.1", 
      "--port", String(GARMIN_PORT)
    ]);

    pythonProcess.stdout?.on("data", (data) => {
      const text = data.toString().trim();
      if (text) {
        console.log(`[Python Garmin Service] ${text}`);
      }
    });

    pythonProcess.stderr?.on("data", (data) => {
      const text = data.toString().trim();
      if (text) {
        // Distinguish between uvicorn standard operational logs and true errors
        const isFatalError = /(?:Traceback|SyntaxError|ImportError|ModuleNotFoundError|CRITICAL|ERROR:)/i.test(text);
        if (isFatalError) {
          console.error(`[Python Garmin Service Error] ${text}`);
        } else {
          console.log(`[Python Garmin Service] ${text}`);
        }
      }
    });

    pythonProcess.on("close", (code) => {
      console.log(`[Garmin Server] Python service exited with code ${code}`);
      pythonProcess = null;
    });

    pythonProcess.on("error", (err) => {
      console.error(`[Garmin Server] Failed to start Python service:`, err);
      pythonProcess = null;
    });

    // Cleanup process on termination
    const cleanup = () => {
      if (pythonProcess) {
        console.log("[Garmin Server] Terminating Python Garmin service...");
        try { pythonProcess.kill("SIGKILL"); } catch (_) {}
        pythonProcess = null;
      }
    };

    process.on("SIGINT", cleanup);
    process.on("SIGTERM", cleanup);
    process.on("exit", cleanup);

  } catch (err: any) {
    console.error(`[Garmin Server] Error starting Garmin Python service: ${err.message || err}`);
    isGarminPythonAvailable = false;
  }
}

async function ensurePythonServiceRunning() {
  if (isGarminPythonAvailable === false) {
    return false;
  }

  // 1. Quick check if already responding
  for (let i = 0; i < 3; i++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1200);
      const testRes = await fetch(`http://127.0.0.1:${GARMIN_PORT}/garmin/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (testRes.ok) {
        return true;
      }
    } catch (_) {
      if (pythonProcess && i < 2) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }

  // 2. Restart Python service
  console.log("[Garmin Server] Python service unresponsive or not running. Restarting Python service...");
  startGarminPythonService();
  if ((isGarminPythonAvailable as boolean | null) === false) {
    return false;
  }
  await new Promise((r) => setTimeout(r, 1500));

  // 3. Re-check health
  for (let i = 0; i < 3; i++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1500);
      const testRes = await fetch(`http://127.0.0.1:${GARMIN_PORT}/garmin/health`, { signal: controller.signal });
      clearTimeout(timeout);
      if (testRes.ok) {
        return true;
      }
    } catch (_) {
      await new Promise((r) => setTimeout(r, 800));
    }
  }

  return false;
}

const DEFAULT_RENDER_URL = "https://alpine-tracker-backend.onrender.com";

function getGarminTarget(req: express.Request, pyPath: string): { isRender: boolean; targetUrl: string; mode: string } {
  const reqHeaderMode = (req.headers["x-garmin-server-mode"] as string || "").toLowerCase();
  const reqBodyMode = (req.body?.serverMode as string || "").toLowerCase();
  const reqQueryMode = (req.query?.serverMode as string || "").toLowerCase();
  
  const customRemote = (req.headers["x-garmin-remote-url"] as string) || req.body?.remoteUrl || req.query?.remoteUrl;
  const baseUrl = (customRemote && typeof customRemote === "string" && customRemote.startsWith("http")) 
    ? customRemote.replace(/\/+$/, "")
    : DEFAULT_RENDER_URL;

  // Determine if Render should be targeted:
  // Default to Render unless explicitly forced to 'local'
  const isExplicitLocal = reqHeaderMode === "local" || reqBodyMode === "local" || reqQueryMode === "local";
  const isRender = !isExplicitLocal;

  if (isRender) {
    let renderPath = pyPath;
    if (renderPath.startsWith("/garmin/")) {
      renderPath = `/api${renderPath}`;
    } else if (!renderPath.startsWith("/api/garmin/") && !renderPath.startsWith("/health") && !renderPath.startsWith("/api/health")) {
      const clean = renderPath.replace(/^\/+/, "");
      renderPath = `/api/garmin/${clean}`;
    }
    return {
      isRender: true,
      targetUrl: `${baseUrl}${renderPath}`,
      mode: "render"
    };
  }

  const localPath = pyPath.startsWith("/api/garmin/") ? pyPath.replace("/api/garmin/", "/garmin/") : (pyPath.startsWith("/") ? pyPath : `/${pyPath}`);
  return {
    isRender: false,
    targetUrl: `http://127.0.0.1:${GARMIN_PORT}${localPath}`,
    mode: "local"
  };
}

async function proxyToGarminService(req: express.Request, res: express.Response, pyPath: string, method: "GET" | "POST") {
  const target = getGarminTarget(req, pyPath);

  if (!target.isRender) {
    const isRunning = await ensurePythonServiceRunning();
    if (!isRunning) {
      return res.status(503).json({
        success: false,
        error: "El microservicio local de Garmin Connect no está disponible en este servidor."
      });
    }
  }

  const maxAttempts = target.isRender ? 1 : 3;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const fetchOpts: RequestInit = {
        method,
        headers: {
          "Accept": "application/json"
        }
      };

      if (req.headers.authorization) {
        (fetchOpts.headers as any)["Authorization"] = req.headers.authorization;
      }

      if (method === "POST" && req.body) {
        (fetchOpts.headers as any)["Content-Type"] = "application/json";
        fetchOpts.body = JSON.stringify(req.body);
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), target.isRender ? 45000 : 30000);
      const pyRes = await fetch(target.targetUrl, { ...fetchOpts, signal: controller.signal });
      clearTimeout(timeout);

      const rawText = await pyRes.text();
      let pyData: any = {};

      try {
        pyData = rawText && rawText.trim() ? JSON.parse(rawText) : {};
      } catch (_) {
        const isHibernating = pyRes.status === 503 || rawText.includes("hibernat") || rawText.includes("Render");
        pyData = {
          success: false,
          isHibernating,
          status: pyRes.status,
          error: isHibernating
            ? "El servidor remoto en Render está hibernando (Cold-Start). Espera 30-60 segundos e inténtalo de nuevo."
            : (pyRes.status >= 400 ? `Error ${pyRes.status} del microservicio Garmin` : "Respuesta con formato no válido del microservicio de Garmin.")
        };
      }

      if (pyData && pyData.detail && !pyData.error) {
        pyData.error = typeof pyData.detail === "string" ? pyData.detail : JSON.stringify(pyData.detail);
      }
      if (pyRes.status >= 400) {
        pyData.success = false;
        if (!pyData.error) {
          pyData.error = `Error ${pyRes.status} del microservicio de Garmin`;
        }
      }
      return res.status(pyRes.status).json(pyData);
    } catch (err: any) {
      lastError = err;
      console.warn(`[Garmin Proxy Attempt ${attempt}/${maxAttempts}] (${target.mode}) Failed: ${err.message || err}`);
      if (attempt < maxAttempts && !target.isRender) {
        await new Promise((r) => setTimeout(r, 1000));
        if (!pythonProcess) {
          startGarminPythonService();
          await new Promise((r) => setTimeout(r, 1500));
        }
        continue;
      }
    }
  }

  return res.status(500).json({
    success: false,
    error: lastError?.message || "Error al comunicarse con el microservicio de Garmin."
  });
}

async function proxyToGarminServiceWithSession(req: express.Request, res: express.Response, pyPath: string, method: "POST", email: string) {
  const userId = (req as any).user?.uid;
  if (!userId) {
    return res.status(401).json({ success: false, error: "Usuario no autenticado para operar con Garmin." });
  }

  const reqBody: any = { ...(req.body || {}) };
  const { password, garminSessionConsent } = reqBody;

  // 1. If no password provided, retrieve encrypted session from secure server storage
  if (!password || typeof password !== "string" || !password.trim()) {
    const activeSession = await getGarminSessionForUser(userId);
    if (!activeSession) {
      return res.status(401).json({
        success: false,
        error: "Sesión de Garmin expirada o no configurada. Por favor, introduce tus credenciales para conectar."
      });
    }
    reqBody.sessionFiles = activeSession;
  }

  const target = getGarminTarget(req, pyPath);

  if (!target.isRender) {
    const isRunning = await ensurePythonServiceRunning();
    if (!isRunning) {
      return res.status(503).json({
        success: false,
        error: "El microservicio local de Garmin Connect no está disponible en este servidor."
      });
    }
  }

  const maxAttempts = target.isRender ? 1 : 3;
  let responseData: any = null;
  let responseStatus = 500;
  let lastError: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "Accept": "application/json"
      };
      if (req.headers.authorization) {
        headers["Authorization"] = req.headers.authorization;
      }

      const pyResponse = await fetch(target.targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(reqBody),
        signal: controller.signal
      });
      clearTimeout(timeout);

      responseStatus = pyResponse.status;
      const rawText = await pyResponse.text();
      try {
        responseData = rawText && rawText.trim() ? JSON.parse(rawText) : {};
      } catch (parseErr) {
        const isHibernating = responseStatus === 503 || rawText.includes("hibernat") || rawText.includes("Render");
        responseData = {
          success: false,
          isHibernating,
          status: responseStatus,
          error: isHibernating
            ? "El servidor remoto en Render está hibernando (Cold-Start). Espera 30-60 segundos e inténtalo de nuevo."
            : (responseStatus >= 400 ? `Error ${responseStatus} de Garmin Connect` : "Respuesta con formato no válido del microservicio de Garmin.")
        };
      }
      break;
    } catch (err: any) {
      lastError = err;
      console.warn(`[Garmin Proxy Session Attempt ${attempt}/${maxAttempts}] (${target.mode}) Failed: ${err.message || err}`);
      if (attempt < maxAttempts && !target.isRender) {
        await new Promise((r) => setTimeout(r, 1000));
        if (!pythonProcess) {
          startGarminPythonService();
          await new Promise((r) => setTimeout(r, 1500));
        }
        continue;
      }
    }
  }

  if (!responseData) {
    responseData = {
      success: false,
      error: lastError?.message || "Error de comunicación con el servicio Garmin."
    };
  }

  // Normalize FastAPI detail into standard error property
  if (responseData.detail && !responseData.error) {
    if (typeof responseData.detail === "string") {
      responseData.error = responseData.detail;
    } else if (Array.isArray(responseData.detail)) {
      responseData.error = responseData.detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ");
    } else {
      responseData.error = String(responseData.detail);
    }
  }

  if (responseStatus >= 400) {
    responseData.success = false;
    if (!responseData.error) {
      responseData.error = `Error ${responseStatus} devuelto por el servicio de Garmin Connect`;
    }
  }

  // 2. If login succeeded, persist session ONLY if user gave explicit consent, encrypted with AES-256-GCM
  if (responseStatus === 200 && responseData && responseData.success !== false) {
    const rawSessionFiles = responseData.sessionFiles;
    if (rawSessionFiles && typeof rawSessionFiles === "object") {
      const explicitConsent = Boolean(garminSessionConsent);
      try {
        await storeGarminSession(userId, email, rawSessionFiles, explicitConsent);
      } catch (storeErr) {
        console.warn("[Garmin Server] Error storing encrypted session:", storeErr);
      }
    }
  }

  // 3. STRICT PRIVACY RULE: NEVER return raw sessionFiles or tokens in the client JSON response!
  if (responseData) {
    delete responseData.sessionFiles;
  }

  return res.status(responseStatus).json(responseData);
}

dotenv.config();

// Asegurar que APP_URL esté configurada con la URL pública oficial de la aplicación (Web y APK)
const OFFICIAL_PUBLIC_URL = "https://ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app";
if (!process.env.APP_URL) {
  process.env.APP_URL = OFFICIAL_PUBLIC_URL;
}

// Load firebase-applet-config.json safely
let firebaseConfig: any = null;
try {
  firebaseConfig = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf8")
  );
} catch (err) {
  console.error("Warning: failed to load firebase-applet-config.json:", err);
}

// Initialize Firebase Admin App, Auth and Firestore safely
let adminAuth: AdminAuth | null = null;
let dbAdmin: any = null;
try {
  const projectId = firebaseConfig?.projectId || process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT;
  if (projectId) {
    let adminApp;
    if (getApps().length === 0) {
      adminApp = initializeApp({ projectId });
    } else {
      adminApp = getApps()[0];
    }
    adminAuth = getAdminAuth(adminApp);
    console.log("[Server] Firebase Admin Auth initialized successfully for project:", projectId);

    if (firebaseConfig?.firestoreDatabaseId) {
      try {
        dbAdmin = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
      } catch (_) {
        dbAdmin = getFirestore(adminApp);
      }
    }
  }
} catch (err: any) {
  console.warn("Warning: Firebase Admin failed to initialize:", err.message || err);
}

const requireFirebaseUser = createRequireFirebaseUser(() => adminAuth);

export function assertRequiredEncryptionKeys(env: NodeJS.ProcessEnv = process.env): void {
  const missing: string[] = [];
  if (!(env.STRAVA_TOKEN_ENCRYPTION_KEY || env.STRAVA_ENCRYPTION_KEY || "").trim()) {
    missing.push("STRAVA_TOKEN_ENCRYPTION_KEY");
  }
  if (!(env.GARMIN_ENCRYPTION_KEY || "").trim()) {
    missing.push("GARMIN_ENCRYPTION_KEY");
  }
  if (!(env.COROS_TOKEN_ENCRYPTION_KEY || "").trim()) {
    missing.push("COROS_TOKEN_ENCRYPTION_KEY");
  }
  if (missing.length > 0) {
    throw new Error(
      `[FATAL][SecurityConfigError] Faltan variables de entorno de cifrado obligatorias: ${missing.join(", ")}. Configúralas en tu entorno o .env (ver .env.example) antes de arrancar el servidor.`
    );
  }
}

async function startServer() {
  assertRequiredEncryptionKeys();

  // Start local Python Garmin Service only when explicitly enabled (Render is default)
  if (process.env.ENABLE_LOCAL_GARMIN_PYTHON === "true") {
    setImmediate(() => {
      try {
        startGarminPythonService();
      } catch (e: any) {
        console.warn("[Garmin Server] Background Python startup skipped:", e?.message || e);
      }
    });
  }

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", 1);

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(cookieParser());

  // Define API Rate Limiters
  const globalApiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 300, // Máximo 300 peticiones por ventana de 15 min por IP
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === "/api/health", // Eximir endpoint de health check
    handler: (req, res) => {
      res.status(429).json({
        error: "Demasiadas solicitudes. Ha alcanzado el límite de peticiones de la API. Por favor, inténtelo de nuevo en unos minutos.",
        retryAfterSeconds: Math.ceil(15 * 60)
      });
    }
  });

  const garminApiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minuto
    max: 20, // Máximo 20 solicitudes de Garmin por minuto por IP
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: "Demasiadas peticiones a la API de Garmin. Por favor, espera un momento antes de volver a intentar."
      });
    }
  });

  const stravaApiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minuto
    max: 60, // Máximo 60 solicitudes de Strava por minuto por IP
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.originalUrl?.includes('/api/auth/strava/poll') || req.path?.includes('/poll'),
    handler: (req, res) => {
      res.status(429).json({
        error: "Límite de solicitudes a Strava alcanzado. Espera un minuto antes de continuar."
      });
    }
  });

  const sheetsApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ error: "Límite de peticiones a Google Sheets excedido. Espera un minuto." });
    }
  });

  // Google Digital Asset Links for Android App Links verification
  app.get("/.well-known/assetlinks.json", (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.json([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.alpinetracker.app",
          sha256_cert_fingerprints: [
            process.env.ANDROID_RELEASE_SHA256 || "99:1C:2F:3E:68:55:0C:FA:B1:05:43:08:BE:2D:4E:5F:A7:12:34:56:78:90:AB:CD:EF:12:34:56:78:90:AB:CD"
          ]
        }
      }
    ]);
  });

  // Apply Rate Limiters to API routes
  app.use("/api/", globalApiLimiter);
  app.use("/api/garmin/", garminApiLimiter);
  app.use("/api/strava/", stravaApiLimiter);
  app.use("/api/auth/strava/", stravaApiLimiter);
  app.use("/api/coros/", stravaApiLimiter);
  app.use("/api/auth/coros/", stravaApiLimiter);
  app.use("/api/intervals/", stravaApiLimiter);
  app.use("/api/sheets/", sheetsApiLimiter);

  // Health check endpoint
  app.get("/api/health", (req, res) => {
    res.json({ 
      status: "ok", 
      time: new Date().toISOString(),
      platform: "alpine-tracker-backend",
      firebaseInitialized: !!dbAdmin
    });
  });

  // Strava Endpoints & In-Memory Status (Encrypted tokens in-memory cache for fast session access)
  const tempStravaStatus = new Map<string, {
    connected: boolean;
    athleteName?: string | null;
    athleteId?: number | null;
    expiresAt?: number;
    connectedAt?: string;
  }>();

  const tempStravaEncryptedTokens = new Map<string, any>();

  // Helper to retrieve decrypted Strava access token for an authenticated user with automatic token renewal and header fallback
  async function getEffectiveStravaToken(
    uid: string,
    req?: AuthenticatedRequest,
    res?: express.Response
  ): Promise<{ token: string; refreshTokenEnc?: string; docRef?: any; config?: any } | null> {
    let encryptedAccess = "";
    let encryptedRefresh = "";
    let expiresAt = 0;
    let docRef: any = null;
    let existingConfig: any = null;

    // 1. Check in-memory encrypted cache
    const memTokens = tempStravaEncryptedTokens.get(uid);
    if (memTokens) {
      encryptedAccess = memTokens.encryptedAccessToken;
      encryptedRefresh = memTokens.encryptedRefreshToken || "";
      expiresAt = memTokens.expiresAt || 0;
      existingConfig = memTokens;
    }

    // 2. Check server-side persistent vault
    if (!encryptedAccess) {
      const vaultTokens = getStravaVaultTokens(uid);
      if (vaultTokens && vaultTokens.encryptedAccessToken) {
        encryptedAccess = vaultTokens.encryptedAccessToken;
        encryptedRefresh = vaultTokens.encryptedRefreshToken || "";
        expiresAt = vaultTokens.expiresAt || 0;
        existingConfig = vaultTokens;
        tempStravaEncryptedTokens.set(uid, vaultTokens);
      }
    }

    // 3. Check incoming encrypted headers from authenticated client
    if (req) {
      const headerEncAccess = req.headers["x-strava-encrypted-token"] as string;
      const headerEncRefresh = req.headers["x-strava-encrypted-refresh"] as string;
      const headerPlainToken = req.headers["x-strava-token"] as string;

      if (headerEncAccess && headerEncAccess.trim()) {
        encryptedAccess = headerEncAccess.trim();
        encryptedRefresh = headerEncRefresh ? headerEncRefresh.trim() : encryptedRefresh;
        existingConfig = {
          ...(existingConfig || {}),
          encryptedAccessToken: encryptedAccess,
          encryptedRefreshToken: encryptedRefresh,
          expiresAt: expiresAt || Math.floor(Date.now() / 1000) + 21600
        };
        tempStravaEncryptedTokens.set(uid, existingConfig);
        saveStravaVaultTokens(uid, existingConfig);
      } else if (!encryptedAccess && headerPlainToken && headerPlainToken.trim()) {
        // Plain legacy token sent in header -> encrypt and store
        try {
          encryptedAccess = encryptToken(headerPlainToken.trim());
          existingConfig = {
            ...(existingConfig || {}),
            encryptedAccessToken: encryptedAccess,
            encryptedRefreshToken: encryptedRefresh,
            expiresAt: expiresAt || Math.floor(Date.now() / 1000) + 21600
          };
          tempStravaEncryptedTokens.set(uid, existingConfig);
          saveStravaVaultTokens(uid, existingConfig);
        } catch (_) {}
      }
    }

    // 4. Check Firestore settings document (if dbAdmin available)
    if (!encryptedAccess && dbAdmin) {
      try {
        docRef = dbAdmin.collection("settings").doc(uid);
        const doc = await docRef.get();
        if (doc.exists) {
          const stravaConfig = doc.data()?.stravaConfig;
          if (stravaConfig?.encryptedAccessToken) {
            encryptedAccess = stravaConfig.encryptedAccessToken;
            encryptedRefresh = stravaConfig.encryptedRefreshToken || encryptedRefresh;
            expiresAt = stravaConfig.expiresAt || expiresAt;
            existingConfig = stravaConfig;
            tempStravaEncryptedTokens.set(uid, stravaConfig);
            saveStravaVaultTokens(uid, stravaConfig);
          } else if (stravaConfig?.accessToken) {
            // Auto-migrate unencrypted legacy tokens to secure encrypted form
            try {
              encryptedAccess = encryptToken(stravaConfig.accessToken);
              encryptedRefresh = stravaConfig.refreshToken ? encryptToken(stravaConfig.refreshToken) : "";
              expiresAt = stravaConfig.expiresAt || expiresAt;
              existingConfig = {
                ...stravaConfig,
                encryptedAccessToken: encryptedAccess,
                encryptedRefreshToken: encryptedRefresh,
                updatedAt: new Date().toISOString()
              };
              tempStravaEncryptedTokens.set(uid, existingConfig);
              saveStravaVaultTokens(uid, existingConfig);
              docRef.set({ stravaConfig: existingConfig }, { merge: true }).catch((e: any) => {
                logSecureError("StravaAutoMigrateEncrypt", e);
              });
            } catch (migErr) {
              logSecureError("StravaEncryptMigration", migErr);
              // Return plaintext token as direct fallback
              return {
                token: stravaConfig.accessToken,
                refreshTokenEnc: "",
                docRef,
                config: stravaConfig
              };
            }
          }
        }
      } catch (err) {
        logSecureError("StravaGetTokenLookup", err);
      }
    }

    if (!encryptedAccess) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    const isExpired = expiresAt > 0 && expiresAt <= (nowSec + 300);

    // Auto-refresh token if expired (or expiring in next 5 minutes)
    if (isExpired && encryptedRefresh) {
      try {
        const refreshed = await refreshStravaTokenEncrypted(
          encryptedRefresh,
          existingConfig?.customClientId,
          existingConfig?.customClientSecret
        );
        encryptedAccess = refreshed.encryptedAccessToken;
        encryptedRefresh = refreshed.encryptedRefreshToken;
        expiresAt = refreshed.expiresAt;

        const updatedConfig = {
          ...existingConfig,
          encryptedAccessToken: refreshed.encryptedAccessToken,
          encryptedRefreshToken: refreshed.encryptedRefreshToken,
          expiresAt: refreshed.expiresAt,
          updatedAt: new Date().toISOString()
        };

        tempStravaEncryptedTokens.set(uid, updatedConfig);
        saveStravaVaultTokens(uid, updatedConfig);

        if (res && !res.headersSent) {
          res.setHeader("x-strava-refreshed-access", refreshed.encryptedAccessToken);
          res.setHeader("x-strava-refreshed-refresh", refreshed.encryptedRefreshToken);
          res.setHeader("x-strava-refreshed-expires", String(refreshed.expiresAt));
          res.setHeader("Access-Control-Expose-Headers", "x-strava-refreshed-access, x-strava-refreshed-refresh, x-strava-refreshed-expires");
        }

        if (docRef) {
          await docRef.set({ stravaConfig: updatedConfig }, { merge: true }).catch(() => {});
        }
      } catch (refErr) {
        logSecureError("StravaAutoTokenRefresh", refErr);
      }
    }

    try {
      const decrypted = decryptToken(encryptedAccess);
      return {
        token: decrypted,
        refreshTokenEnc: encryptedRefresh,
        docRef,
        config: existingConfig
      };
    } catch (decErr) {
      // If decryption fails, check if string is plain unencrypted token
      if (encryptedAccess && !encryptedAccess.includes(":")) {
        return {
          token: encryptedAccess,
          refreshTokenEnc: encryptedRefresh,
          docRef,
          config: existingConfig
        };
      }
      logSecureError("StravaTokenDecrypt", decErr);
      return null;
    }
  }

  // Endpoint to poll for Strava connection status from frontend (Protected by Firebase Auth)
  app.get(["/api/auth/strava/poll", "/api/auth/strava/poll/:userId"], requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    // User is authenticated via Firebase ID token.
    // NEVER use userId from body, query or path as authenticated identity.
    const authenticatedUid = req.user!.uid;

    // 1. Check in-memory connection status and server vault
    const memTokens = tempStravaEncryptedTokens.get(authenticatedUid);
    const vaultTokens = getStravaVaultTokens(authenticatedUid);
    const effectiveTokens = memTokens || vaultTokens;
    const memStatus = tempStravaStatus.get(authenticatedUid);

    if (effectiveTokens && (effectiveTokens.encryptedAccessToken || effectiveTokens.accessToken)) {
      return res.json({
        success: true,
        connected: true,
        athleteName: effectiveTokens.athleteName || memStatus?.athleteName || null,
        athleteId: effectiveTokens.athleteId || memStatus?.athleteId || null,
        expiresAt: effectiveTokens.expiresAt || memStatus?.expiresAt || null,
        encryptedAccessToken: effectiveTokens.encryptedAccessToken || (effectiveTokens.accessToken ? encryptToken(effectiveTokens.accessToken) : null),
        encryptedRefreshToken: effectiveTokens.encryptedRefreshToken || (effectiveTokens.refreshToken ? encryptToken(effectiveTokens.refreshToken) : null)
      });
    }

    if (memStatus && memStatus.connected) {
      return res.json({
        success: true,
        connected: true,
        athleteName: memStatus.athleteName || null,
        athleteId: memStatus.athleteId || null,
        expiresAt: memStatus.expiresAt || null
      });
    }

    // 2. Check Firestore settings collection
    if (dbAdmin) {
      try {
        const doc = await dbAdmin.collection("settings").doc(authenticatedUid).get();
        if (doc.exists) {
          const stravaConfig = doc.data()?.stravaConfig;
          if (stravaConfig?.encryptedAccessToken || stravaConfig?.accessToken) {
            return res.json({
              success: true,
              connected: true,
              athleteName: stravaConfig.athleteName || null,
              athleteId: stravaConfig.athleteId || null,
              expiresAt: stravaConfig.expiresAt || null,
              encryptedAccessToken: stravaConfig.encryptedAccessToken || (stravaConfig.accessToken ? encryptToken(stravaConfig.accessToken) : null),
              encryptedRefreshToken: stravaConfig.encryptedRefreshToken || (stravaConfig.refreshToken ? encryptToken(stravaConfig.refreshToken) : null)
            });
          }
        }
      } catch (err) {
        logSecureError("StravaPollFirestore", err);
      }
    }

    res.json({ success: true, connected: false });
  });

  // Dedicated credentials endpoint to allow authenticated client to load and sync encrypted tokens
  app.get("/api/auth/strava/credentials", requireFirebaseUser, (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    const memTokens = tempStravaEncryptedTokens.get(authenticatedUid);
    const vaultTokens = getStravaVaultTokens(authenticatedUid);
    const tokens = memTokens || vaultTokens;

    if (!tokens || (!tokens.encryptedAccessToken && !tokens.accessToken)) {
      return res.json({ success: true, connected: false });
    }

    return res.json({
      success: true,
      connected: true,
      athleteName: tokens.athleteName || null,
      athleteId: tokens.athleteId || null,
      expiresAt: tokens.expiresAt || null,
      encryptedAccessToken: tokens.encryptedAccessToken || (tokens.accessToken ? encryptToken(tokens.accessToken) : null),
      encryptedRefreshToken: tokens.encryptedRefreshToken || (tokens.refreshToken ? encryptToken(tokens.refreshToken) : null)
    });
  });

  // Generates Strava authorization URL with an opaque one-time state (Protected by Firebase Auth)
  app.get("/api/auth/strava/url", requireFirebaseUser, (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;

    try {
      // Determine origin securely from request headers, strictly validated against allowlist
      const incomingOrigin = (req.headers.origin as string) || (req.headers.referer as string);
      const safeOrigin = sanitizeReturnOrigin(incomingOrigin);

      const authData = buildStravaAuthorizeUrl(authenticatedUid, safeOrigin);
      res.json({
        success: true,
        url: authData.url,
        state: authData.state,
        expiresAt: authData.expiresAt
      });
    } catch (err: any) {
      logSecureError("StravaAuthorizeUrl", err);
      res.status(500).json({
        success: false,
        error: "Error al generar la URL de autorización de Strava."
      });
    }
  });

  // OAuth Callback Handler (Single-use opaque state, encrypted token storage, zero tokens in HTML/URL, nonce-based CSP, postMessage strictly to production)
  app.get("/api/auth/strava/callback", async (req, res) => {
    const { code, state, error } = req.query;
    const incomingOrigin = (req.headers.origin as string) || (req.headers.referer as string);
    const safeOrigin = sanitizeReturnOrigin(incomingOrigin);

    // Cryptographic per-request nonce for CSP (Strictly NO 'unsafe-inline')
    const nonce = crypto.randomBytes(16).toString("base64");
    res.setHeader("Content-Security-Policy", getSecureCallbackCsp(nonce));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");

    // 1. Check for authorization errors reported by Strava
    if (error) {
      const sanitizedError = String(error).replace(/[^a-zA-Z0-9_\-\s]/g, "");
      return res.status(400).send(renderSecureCallbackHtml({
        success: false,
        errorMessage: `Strava denegó el acceso: ${sanitizedError}`,
        targetOrigin: safeOrigin,
        nonce
      }));
    }

    // 2. Validate presence of code and state
    if (!code || !state) {
      const isMissingState = !state;
      const errorMsg = isMissingState
        ? "Estado OAuth no proporcionado. La solicitud ha sido rechazada por seguridad."
        : "Código de autorización no proporcionado por Strava.";

      if (req.query.format === "json" || req.headers.accept?.includes("application/json")) {
        return res.status(400).json({
          success: false,
          error: errorMsg,
          code: isMissingState ? "MISSING_STATE" : "MISSING_CODE"
        });
      }

      return res.status(400).send(renderSecureCallbackHtml({
        success: false,
        errorMessage: errorMsg,
        targetOrigin: safeOrigin,
        nonce
      }));
    }

    // 3. Exchange authorization code for tokens and encrypt them immediately
    // consumeOAuthState enforces single-use: state is consumed and deleted immediately!
    try {
      const exchangeResult = await exchangeStravaCode(String(code), String(state));
      const { uid, encryptedTokens, athleteName, athleteId } = exchangeResult;

      // Persist encrypted credentials in Firestore settings document
      if (dbAdmin && uid) {
        try {
          const docRef = dbAdmin.collection("settings").doc(uid);
          await docRef.set({
            stravaConfig: encryptedTokens
          }, { merge: true });
        } catch (dbErr: any) {
          logSecureError("StravaSaveEncryptedTokens", dbErr);
        }
      }

      // Update in-memory encrypted cache, disk vault & status flag for instant access
      tempStravaEncryptedTokens.set(uid, encryptedTokens);
      saveStravaVaultTokens(uid, encryptedTokens);
      tempStravaStatus.set(uid, {
        connected: true,
        athleteName,
        athleteId,
        expiresAt: encryptedTokens.expiresAt,
        connectedAt: encryptedTokens.connectedAt
      });

      // API / JSON response format
      if (req.query.format === "json" || req.headers.accept?.includes("application/json")) {
        return res.json({
          success: true,
          connected: true,
          athleteName,
          athleteId,
          expiresAt: encryptedTokens.expiresAt,
          encryptedAccessToken: encryptedTokens.encryptedAccessToken,
          encryptedRefreshToken: encryptedTokens.encryptedRefreshToken
        });
      }

      // Render secure HTML view (Zero tokens in HTML, zero tokens in URL, postMessage strictly to production origin)
      return res.send(renderSecureCallbackHtml({
        success: true,
        athleteName,
        targetOrigin: safeOrigin,
        nonce
      }));
    } catch (err: any) {
      logSecureError("StravaCallbackExchange", err);
      const isClientError = err.message?.includes("OAuth") ||
                            err.message?.includes("expirado") ||
                            err.message?.includes("utilizado") ||
                            err.message?.includes("manipulado");
      const statusCode = isClientError ? 400 : 502;

      if (req.query.format === "json" || req.headers.accept?.includes("application/json")) {
        return res.status(statusCode).json({
          success: false,
          error: err.message || "Error al completar la autorización con Strava"
        });
      }

      return res.status(statusCode).send(renderSecureCallbackHtml({
        success: false,
        errorMessage: err.message || "No se pudo completar la conexión con Strava.",
        targetOrigin: safeOrigin,
        nonce
      }));
    }
  });

  // Token Renewal Endpoint (Protected by Firebase Auth)
  app.post("/api/auth/strava/refresh", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;

    if (!dbAdmin) {
      return res.status(500).json({ success: false, error: "Base de datos no inicializada." });
    }

    try {
      const docRef = dbAdmin.collection("settings").doc(authenticatedUid);
      const doc = await docRef.get();
      if (!doc.exists) {
        return res.status(404).json({ success: false, error: "Configuración no encontrada para el usuario." });
      }

      const stravaConfig = doc.data()?.stravaConfig;
      if (!stravaConfig?.encryptedRefreshToken && !stravaConfig?.refreshToken) {
        return res.status(400).json({ success: false, error: "No hay cuenta de Strava conectada." });
      }

      const encryptedRefresh = stravaConfig.encryptedRefreshToken || encryptToken(stravaConfig.refreshToken);
      const customClientId = req.body?.customClientId || stravaConfig?.customClientId;
      const customClientSecret = req.body?.customClientSecret || stravaConfig?.customClientSecret;
      const refreshed = await refreshStravaTokenEncrypted(encryptedRefresh, customClientId, customClientSecret);

      // Save renewed encrypted tokens to Firestore
      await docRef.set({
        stravaConfig: {
          ...stravaConfig,
          encryptedAccessToken: refreshed.encryptedAccessToken,
          encryptedRefreshToken: refreshed.encryptedRefreshToken,
          expiresAt: refreshed.expiresAt,
          updatedAt: new Date().toISOString()
        }
      }, { merge: true });

      const newAccessToken = decryptToken(refreshed.encryptedAccessToken);
      const newRefreshToken = decryptToken(refreshed.encryptedRefreshToken);

      res.json({
        success: true,
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresAt: refreshed.expiresAt,
        message: "Sesión de Strava renovada exitosamente."
      });
    } catch (err: any) {
      logSecureError("StravaRefresh", err);
      res.status(502).json({ success: false, error: "No se pudo renovar la sesión con Strava." });
    }
  });

  // Revocation & Disconnection Endpoint (Protected by Firebase Auth)
  app.post("/api/auth/strava/disconnect", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;

    try {
      if (dbAdmin) {
        const docRef = dbAdmin.collection("settings").doc(authenticatedUid);
        const doc = await docRef.get();
        if (doc.exists) {
          const stravaConfig = doc.data()?.stravaConfig;
          const tokenToRevoke = stravaConfig?.encryptedAccessToken;
          if (tokenToRevoke) {
            await revokeStravaAccessToken(tokenToRevoke);
          }
          // Remove stravaConfig from settings
          const { FieldValue } = await import("firebase-admin/firestore");
          await docRef.update({
            stravaConfig: FieldValue.delete()
          });
        }
      }

      // Clear memory status, vault and token cache
      tempStravaStatus.delete(authenticatedUid);
      tempStravaEncryptedTokens.delete(authenticatedUid);
      deleteStravaVaultTokens(authenticatedUid);

      res.json({
        success: true,
        message: "Cuenta de Strava desconectada y credenciales revocadas exitosamente."
      });
    } catch (err: any) {
      logSecureError("StravaDisconnect", err);
      res.status(500).json({ success: false, error: "Error al desconectar Strava." });
    }
  });

  // Endpoints de prueba desactivados en producción y restringidos por seguridad
  app.all(["/api/auth/strava/test-popup", "/api/auth/strava/test-exchange", "/api/auth/strava/test-token"], (req, res) => {
    res.status(404).json({ success: false, error: "Endpoint no disponible." });
  });

  app.get("/api/strava/activities", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    const tokenInfo = await getEffectiveStravaToken(authenticatedUid, req, res);
    let effectiveToken = tokenInfo?.token || (req.headers["x-strava-token"] as string) || "";
    let refreshTokenEnc = tokenInfo?.refreshTokenEnc || "";
    let docRef: any = tokenInfo?.docRef || null;
    let currentConfig: any = tokenInfo?.config || null;

    if (!effectiveToken) {
      return res.status(400).json({
        success: false,
        error: "No se encontraron credenciales de Strava activas para tu cuenta. Por favor, conecta tu cuenta de Strava en Ajustes."
      });
    }

    const before = req.query.before;
    const after = req.query.after;
    const perPage = Math.min(Number(req.query.per_page) || 50, 100);
    const page = Number(req.query.page) || 1;

    const params: any = { per_page: perPage, page };
    if (before) params.before = before;
    if (after) params.after = after;

    try {
      const response = await axios.get("https://www.strava.com/api/v3/athlete/activities", {
        headers: { Authorization: `Bearer ${effectiveToken}` },
        params
      });

      return res.json(response.data);
    } catch (err: any) {
      // If 401 Unauthorized, attempt automatic token refresh and retry once
      if (err.response?.status === 401 && refreshTokenEnc) {
        try {
          const refreshed = await refreshStravaTokenEncrypted(
            refreshTokenEnc,
            currentConfig?.customClientId,
            currentConfig?.customClientSecret
          );
          const newAccessToken = decryptToken(refreshed.encryptedAccessToken);
          const updatedConfig = {
            ...(currentConfig || {}),
            encryptedAccessToken: refreshed.encryptedAccessToken,
            encryptedRefreshToken: refreshed.encryptedRefreshToken,
            expiresAt: refreshed.expiresAt,
            updatedAt: new Date().toISOString()
          };

          tempStravaEncryptedTokens.set(authenticatedUid, updatedConfig);
          saveStravaVaultTokens(authenticatedUid, updatedConfig);
          if (res && !res.headersSent) {
            res.setHeader("x-strava-refreshed-access", refreshed.encryptedAccessToken);
            res.setHeader("x-strava-refreshed-refresh", refreshed.encryptedRefreshToken);
            res.setHeader("x-strava-refreshed-expires", String(refreshed.expiresAt));
            res.setHeader("Access-Control-Expose-Headers", "x-strava-refreshed-access, x-strava-refreshed-refresh, x-strava-refreshed-expires");
          }
          if (docRef) {
            await docRef.set({ stravaConfig: updatedConfig }, { merge: true }).catch(() => {});
          }

          const retryRes = await axios.get("https://www.strava.com/api/v3/athlete/activities", {
            headers: { Authorization: `Bearer ${newAccessToken}` },
            params
          });
          return res.json(retryRes.data);
        } catch (retryErr) {
          logSecureError("StravaActivitiesRetryRefresh", retryErr);
        }
      }

      logSecureError("StravaActivities", err);
      return res.status(err.response?.status || 502).json({
        success: false,
        error: err.response?.data?.message || "Error al consultar actividades en Strava."
      });
    }
  });

  app.get("/api/strava/activities/:id", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    const tokenInfo = await getEffectiveStravaToken(authenticatedUid, req, res);
    let effectiveToken = tokenInfo?.token || (req.headers["x-strava-token"] as string) || "";
    let refreshTokenEnc = tokenInfo?.refreshTokenEnc || "";
    let docRef: any = tokenInfo?.docRef || null;
    let currentConfig: any = tokenInfo?.config || null;

    if (!effectiveToken) {
      return res.status(400).json({ success: false, error: "Token de acceso de Strava no disponible." });
    }
    const { id } = req.params;

    try {
      const response = await axios.get(`https://www.strava.com/api/v3/activities/${id}`, {
        headers: { Authorization: `Bearer ${effectiveToken}` },
        params: { include_all_efforts: true }
      });
      return res.json(response.data);
    } catch (err: any) {
      if (err.response?.status === 401 && refreshTokenEnc) {
        try {
          const refreshed = await refreshStravaTokenEncrypted(
            refreshTokenEnc,
            currentConfig?.customClientId,
            currentConfig?.customClientSecret
          );
          const newAccessToken = decryptToken(refreshed.encryptedAccessToken);
          const updatedConfig = {
            ...(currentConfig || {}),
            encryptedAccessToken: refreshed.encryptedAccessToken,
            encryptedRefreshToken: refreshed.encryptedRefreshToken,
            expiresAt: refreshed.expiresAt,
            updatedAt: new Date().toISOString()
          };
          tempStravaEncryptedTokens.set(authenticatedUid, updatedConfig);
          saveStravaVaultTokens(authenticatedUid, updatedConfig);
          if (res && !res.headersSent) {
            res.setHeader("x-strava-refreshed-access", refreshed.encryptedAccessToken);
            res.setHeader("x-strava-refreshed-refresh", refreshed.encryptedRefreshToken);
            res.setHeader("x-strava-refreshed-expires", String(refreshed.expiresAt));
            res.setHeader("Access-Control-Expose-Headers", "x-strava-refreshed-access, x-strava-refreshed-refresh, x-strava-refreshed-expires");
          }
          if (docRef) {
            await docRef.set({ stravaConfig: updatedConfig }, { merge: true }).catch(() => {});
          }
          const retryRes = await axios.get(`https://www.strava.com/api/v3/activities/${id}`, {
            headers: { Authorization: `Bearer ${newAccessToken}` },
            params: { include_all_efforts: true }
          });
          return res.json(retryRes.data);
        } catch (retryErr) {
          logSecureError("StravaActivityDetailRetry", retryErr);
        }
      }
      logSecureError("StravaActivityDetail", err);
      return res.status(err.response?.status || 502).json({ success: false, error: "Error al consultar actividad en Strava." });
    }
  });

  app.get("/api/strava/activities/:id/streams", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    const tokenInfo = await getEffectiveStravaToken(authenticatedUid, req, res);
    let effectiveToken = tokenInfo?.token || (req.headers["x-strava-token"] as string) || "";
    let refreshTokenEnc = tokenInfo?.refreshTokenEnc || "";
    let docRef: any = tokenInfo?.docRef || null;
    let currentConfig: any = tokenInfo?.config || null;

    if (!effectiveToken) {
      return res.status(400).json({ success: false, error: "Token de acceso de Strava no disponible." });
    }
    const { id } = req.params;

    try {
      const response = await axios.get(`https://www.strava.com/api/v3/activities/${id}/streams`, {
        headers: { Authorization: `Bearer ${effectiveToken}` },
        params: {
          keys: "latlng,altitude,time",
          key_by_type: true
        }
      });
      return res.json(response.data);
    } catch (err: any) {
      if (err.response?.status === 401 && refreshTokenEnc) {
        try {
          const refreshed = await refreshStravaTokenEncrypted(
            refreshTokenEnc,
            currentConfig?.customClientId,
            currentConfig?.customClientSecret
          );
          const newAccessToken = decryptToken(refreshed.encryptedAccessToken);
          const updatedConfig = {
            ...(currentConfig || {}),
            encryptedAccessToken: refreshed.encryptedAccessToken,
            encryptedRefreshToken: refreshed.encryptedRefreshToken,
            expiresAt: refreshed.expiresAt,
            updatedAt: new Date().toISOString()
          };
          tempStravaEncryptedTokens.set(authenticatedUid, updatedConfig);
          saveStravaVaultTokens(authenticatedUid, updatedConfig);
          if (res && !res.headersSent) {
            res.setHeader("x-strava-refreshed-access", refreshed.encryptedAccessToken);
            res.setHeader("x-strava-refreshed-refresh", refreshed.encryptedRefreshToken);
            res.setHeader("x-strava-refreshed-expires", String(refreshed.expiresAt));
            res.setHeader("Access-Control-Expose-Headers", "x-strava-refreshed-access, x-strava-refreshed-refresh, x-strava-refreshed-expires");
          }
          if (docRef) {
            await docRef.set({ stravaConfig: updatedConfig }, { merge: true }).catch(() => {});
          }
          const retryRes = await axios.get(`https://www.strava.com/api/v3/activities/${id}/streams`, {
            headers: { Authorization: `Bearer ${newAccessToken}` },
            params: {
              keys: "latlng,altitude,time",
              key_by_type: true
            }
          });
          return res.json(retryRes.data);
        } catch (retryErr) {
          logSecureError("StravaStreamsRetry", retryErr);
        }
      }
      logSecureError("StravaStreams", err);
      return res.status(err.response?.status || 502).json({ success: false, error: "Error al consultar streams en Strava." });
    }
  });

  // ==========================================
  // COROS Watch Integration Endpoints (OAuth & MCP)
  // ==========================================

  // In-memory cache for pending COROS OAuth tokens
  const tempCorosEncryptedTokens = new Map<string, any>();

  // Generates COROS authorization URL
  app.get("/api/auth/coros/url", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    try {
      const incomingOrigin = (req.headers.origin as string) || (req.headers.referer as string);
      const hostOrigin = req.headers.host ? `${req.protocol}://${req.headers.host}` : "";
      const safeOrigin = sanitizeCorosOrigin(incomingOrigin || hostOrigin);
      let issuer = DEFAULT_COROS_ISSUER;
      try {
        issuer = sanitizeCorosIssuer((req.query.issuer as string) || DEFAULT_COROS_ISSUER);
      } catch (issuerErr: any) {
        return res.status(400).json({ success: false, error: issuerErr.message || "Emisor COROS no permitido." });
      }
      const authData = await buildCorosAuthorizeUrl(authenticatedUid, safeOrigin, issuer);

      res.json({
        success: true,
        url: authData.url,
        state: authData.state,
        sessionId: authData.sessionId,
        loginUrl: authData.loginUrl,
        expiresAt: authData.expiresAt
      });
    } catch (err: any) {
      logSecureError("CorosAuthorizeUrl", err);
      res.status(500).json({
        success: false,
        error: "Error al generar la URL de autorización de COROS."
      });
    }
  });

  // COROS OAuth Callback Handler
  app.get(["/api/auth/coros/callback", "/api/auth/coros/callback/"], async (req, res) => {
    const { code, state, error } = req.query;

    if (error) {
      logSecureError("CorosCallbackErrorParam", new Error(String(error)));
      const safeErrorJson = JSON.stringify(String(error)).replace(/</g, "\\u003c");
      return res.status(400).send(`
        <!DOCTYPE html>
        <html>
        <head><title>COROS Error</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:40px;">
          <h2>Error de autenticación con COROS</h2>
          <p>${escapeHtml(String(error))}</p>
          <script>
            try {
              if (window.opener) {
                window.opener.postMessage({ type: 'COROS_AUTH_ERROR', error: ${safeErrorJson} }, '*');
              }
              const bc = new BroadcastChannel('coros_oauth_channel');
              bc.postMessage({ type: 'COROS_AUTH_ERROR', error: ${safeErrorJson} });
              bc.close();
            } catch(e) {}
            setTimeout(() => { try { window.close(); } catch(e) {} }, 3000);
          </script>
        </body>
        </html>
      `);
    }

    if (!code || !state || typeof code !== "string" || typeof state !== "string") {
      return res.status(400).send("Parámetros de autorización incompletos.");
    }

    try {
      const { uid, tokens } = await exchangeCorosCode(code, state);
      tempCorosEncryptedTokens.set(uid, tokens);

      const dbAdmin = getAdminFirestore();
      if (dbAdmin) {
        try {
          const userDocRef = dbAdmin.collection("settings").doc(uid);
          await userDocRef.set({
            corosConfig: tokens
          }, { merge: true });
        } catch (dbErr) {
          logSecureError("CorosCallbackFirestoreSave", dbErr);
        }
      }

      const safeTokensJson = JSON.stringify(tokens).replace(/</g, "\\u003c");
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>COROS Conectado</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
            .card { background: #1e293b; border-radius: 20px; padding: 32px; text-align: center; max-width: 400px; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.3); border: 1px solid rgba(255,255,255,0.1); }
            h2 { color: #f97316; margin-top: 0; font-size: 20px; }
            p { color: #94a3b8; font-size: 14px; margin-bottom: 24px; }
            .btn { background: #f97316; color: white; border: none; border-radius: 12px; padding: 10px 20px; font-weight: bold; cursor: pointer; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2>¡Cuenta de COROS Conectada!</h2>
            <p>Tu reloj COROS se ha sincronizado correctamente. Esta ventana se cerrará automáticamente.</p>
            <button class="btn" onclick="window.close()">Cerrar Ventana</button>
          </div>
          <script>
            try {
              const payload = { type: 'COROS_AUTH_SUCCESS', tokens: ${safeTokensJson} };
              if (window.opener) {
                window.opener.postMessage(payload, '*');
              }
              const bc = new BroadcastChannel('coros_oauth_channel');
              bc.postMessage(payload);
              bc.close();
            } catch(e) {}
            setTimeout(() => {
              try { window.close(); } catch(e) {}
            }, 1200);
          </script>
        </body>
        </html>
      `);
    } catch (err: any) {
      logSecureError("CorosCallbackExchange", err);
      const safeErrMsg = JSON.stringify(err.message || "Error").replace(/</g, "\\u003c");
      return res.status(500).send(`
        <!DOCTYPE html>
        <html>
        <head><title>COROS Error</title></head>
        <body style="font-family:sans-serif;text-align:center;padding:40px;">
          <h2>Error al conectar con COROS</h2>
          <p>${escapeHtml(err.message || "Fallo en el intercambio de tokens")}</p>
          <script>
            try {
              if (window.opener) {
                window.opener.postMessage({ type: 'COROS_AUTH_ERROR', error: ${safeErrMsg} }, '*');
              }
              const bc = new BroadcastChannel('coros_oauth_channel');
              bc.postMessage({ type: 'COROS_AUTH_ERROR', error: ${safeErrMsg} });
              bc.close();
            } catch(e) {}
          </script>
        </body>
        </html>
      `);
    }
  });

  // Polling endpoint for COROS OAuth completion
  app.get(["/api/auth/coros/poll", "/api/auth/coros/poll/:userId"], requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    const requestedUid = req.params.userId;
    if (requestedUid && requestedUid !== authenticatedUid) {
      return res.status(403).json({ success: false, error: "Acceso no autorizado a tokens." });
    }

    const tokens = tempCorosEncryptedTokens.get(authenticatedUid);
    if (tokens) {
      tempCorosEncryptedTokens.delete(authenticatedUid);
      return res.json({
        success: true,
        status: "ready",
        tokens
      });
    }

    return res.json({
      success: true,
      status: "pending"
    });
  });

  // Simulate a COROS connection for diagnostic/testing mode
  app.post("/api/coros/simulate-connection", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    try {
      let safeIssuer = DEFAULT_COROS_ISSUER;
      if (req.body?.issuer) {
        try {
          safeIssuer = sanitizeCorosIssuer(String(req.body.issuer));
        } catch (issuerErr: any) {
          return res.status(400).json({ success: false, error: issuerErr.message || "Emisor COROS no permitido." });
        }
      }
      const athleteName = typeof req.body?.athleteName === "string" && req.body.athleteName.trim()
        ? req.body.athleteName.trim().slice(0, 80)
        : "Atleta COROS (Simulación)";

      const simulatedTokens: any = {
        encryptedAccessToken: encryptCorosToken("SIMULATED_TEST_TOKEN"),
        encryptedRefreshToken: encryptCorosToken("SIMULATED_REFRESH_TOKEN"),
        expiresAt: Math.floor(Date.now() / 1000) + 86400,
        issuer: safeIssuer,
        athleteId: `sim_${authenticatedUid.slice(0, 8)}`,
        athleteName,
        connectedAt: new Date().toISOString(),
        status: "connected",
        simulated: true
      };

      tempCorosEncryptedTokens.set(authenticatedUid, simulatedTokens);
      const dbAdmin = getAdminFirestore();
      if (dbAdmin) {
        await dbAdmin.collection("settings").doc(authenticatedUid).set({
          corosConfig: simulatedTokens,
          corosSyncMethod: "mcp"
        }, { merge: true });
      }

      return res.json({ success: true, tokens: simulatedTokens });
    } catch (err: any) {
      logSecureError("CorosSimulateConnection", err);
      return res.status(500).json({ success: false, error: "Error al simular conexión con COROS." });
    }
  });

  // Disconnect COROS
  app.post("/api/auth/coros/disconnect", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    try {
      tempCorosEncryptedTokens.delete(authenticatedUid);
      const dbAdmin = getAdminFirestore();
      if (dbAdmin) {
        try {
          const { FieldValue } = await import("firebase-admin/firestore");
          await dbAdmin.collection("settings").doc(authenticatedUid).update({
            corosConfig: FieldValue.delete()
          });
        } catch (_) {
          // If update fails (e.g. document does not exist yet), set empty record
          await dbAdmin.collection("settings").doc(authenticatedUid).set({
            corosConfig: {
              status: "disconnected",
              disconnectedAt: new Date().toISOString(),
              encryptedAccessToken: null,
              encryptedRefreshToken: null,
              athleteId: null,
              athleteName: null
            }
          }, { merge: true });
        }
      }
      return res.json({ success: true, message: "COROS desconectado exitosamente." });
    } catch (err: any) {
      logSecureError("CorosDisconnect", err);
      return res.status(500).json({ success: false, error: "Error al desconectar COROS." });
    }
  });

  // Query COROS activities (via MCP querySportRecords)
  app.get("/api/coros/activities", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const authenticatedUid = req.user!.uid;
    let accessToken = "";
    let refreshTokenEnc = "";
    let clientId = "";
    let existingAthleteId: string | number | null = null;
    let existingAthleteName: string | null = null;
    let existingIncludeLinkInNotes: boolean | undefined = undefined;
    let isSimulatedConfig = false;
    let issuer = DEFAULT_COROS_ISSUER;
    try {
      issuer = sanitizeCorosIssuer((req.query.issuer as string) || (req.headers["x-coros-issuer"] as string) || DEFAULT_COROS_ISSUER);
    } catch (issuerErr: any) {
      return res.status(400).json({ success: false, error: issuerErr.message || "Emisor COROS no permitido." });
    }
    const isSimulate = req.query.simulate === "true" || req.query.simulation === "true";

    // 1. Direct simulation request
    if (isSimulate) {
      try {
        const simulated = await fetchCorosActivities("SIMULATED_TEST_TOKEN", issuer, { simulate: true });
        return res.json(simulated);
      } catch (simErr: any) {
        return res.status(500).json({ success: false, error: simErr.message });
      }
    }

    // 2. Check header overrides (client-side encrypted token or raw token)
    const rawTokenHeader = req.headers["x-coros-token"] as string;
    const encTokenHeader = req.headers["x-coros-encrypted-token"] as string;
    if (rawTokenHeader) {
      accessToken = rawTokenHeader;
    } else if (encTokenHeader) {
      try {
        accessToken = decryptCorosToken(encTokenHeader);
      } catch (decErr) {
        logSecureError("CorosHeaderTokenDecrypt", decErr);
      }
    }

    // 3. Check server-side memory cache & Firestore settings collection for tokens and refresh metadata
    const tempTokens = tempCorosEncryptedTokens.get(authenticatedUid);
    if (tempTokens) {
      refreshTokenEnc = tempTokens.encryptedRefreshToken || refreshTokenEnc;
      clientId = tempTokens.clientId || clientId;
      if (tempTokens.simulated) isSimulatedConfig = true;
      if (tempTokens.athleteId !== undefined) existingAthleteId = tempTokens.athleteId;
      if (tempTokens.athleteName !== undefined) existingAthleteName = tempTokens.athleteName;
      if (tempTokens.issuer && !req.query.issuer && !req.headers["x-coros-issuer"]) {
        try { issuer = sanitizeCorosIssuer(tempTokens.issuer); } catch (_) {}
      }
      if (!accessToken && tempTokens.encryptedAccessToken) {
        try {
          accessToken = decryptCorosToken(tempTokens.encryptedAccessToken);
        } catch (_) {}
      }
    }

    const dbAdmin = getAdminFirestore();
    if (dbAdmin) {
      try {
        const snap = await dbAdmin.collection("settings").doc(authenticatedUid).get();
        const conf = snap.data()?.corosConfig;
        if (conf && conf.status !== "disconnected") {
          clientId = clientId || conf.clientId || "";
          if (conf.simulated) isSimulatedConfig = true;
          if (existingAthleteId === null && conf.athleteId !== undefined) existingAthleteId = conf.athleteId;
          if (existingAthleteName === null && conf.athleteName !== undefined) existingAthleteName = conf.athleteName;
          if (conf.includeLinkInNotes !== undefined) existingIncludeLinkInNotes = conf.includeLinkInNotes;
          if (conf.issuer && !req.query.issuer && !req.headers["x-coros-issuer"]) {
            try { issuer = sanitizeCorosIssuer(conf.issuer); } catch (_) {}
          }
          refreshTokenEnc = refreshTokenEnc || conf.encryptedRefreshToken || "";
          if (!accessToken && conf.encryptedAccessToken) {
            accessToken = decryptCorosToken(conf.encryptedAccessToken);
          }
        }
      } catch (err) {
        logSecureError("CorosFetchConfig", err);
      }
    }

    if (isSimulatedConfig || accessToken === "SIMULATED_TEST_TOKEN") {
      const simulated = await fetchCorosActivities("SIMULATED_TEST_TOKEN", issuer, { simulate: true });
      return res.json(simulated);
    }

    if (!accessToken) {
      return res.status(400).json({
        success: false,
        error: "No se encontraron credenciales de COROS activas. Por favor, conecta tu cuenta de COROS."
      });
    }

    try {
      const records = await fetchCorosActivities(accessToken, issuer, {
        startDate: req.query.startDate,
        endDate: req.query.endDate,
        limit: Number(req.query.limit || req.query.size) || 50,
        size: Number(req.query.size || req.query.limit) || 50
      });

      return res.json(records);
    } catch (err: any) {
      // If 401/403 Unauthorized or expired token, attempt refresh
      const statusCode = err.response?.status || err.status;
      const isAuthError = statusCode === 401 || statusCode === 403 || (err.message && (err.message.includes("401") || err.message.toLowerCase().includes("token expired") || err.message.toLowerCase().includes("unauthorized")));
      if (isAuthError && refreshTokenEnc) {
        try {
          const refreshed = await refreshCorosToken(refreshTokenEnc, clientId, issuer);
          const mergedConfig: any = {
            ...refreshed,
            ...(existingAthleteId !== null ? { athleteId: existingAthleteId } : {}),
            ...(existingAthleteName !== null ? { athleteName: existingAthleteName } : {}),
            ...(existingIncludeLinkInNotes !== undefined ? { includeLinkInNotes: existingIncludeLinkInNotes } : {})
          };
          if (dbAdmin) {
            await dbAdmin.collection("settings").doc(authenticatedUid).set({
              corosConfig: mergedConfig
            }, { merge: true });
          }
          tempCorosEncryptedTokens.set(authenticatedUid, mergedConfig);
          const newAccess = decryptCorosToken(mergedConfig.encryptedAccessToken);
          const records = await fetchCorosActivities(newAccess, issuer, {
            startDate: req.query.startDate,
            endDate: req.query.endDate,
            limit: Number(req.query.limit || req.query.size) || 50,
            size: Number(req.query.size || req.query.limit) || 50
          });
          return res.json(records);
        } catch (refreshErr) {
          logSecureError("CorosTokenRefreshRetry", refreshErr);
        }
      }

      logSecureError("CorosActivitiesList", err);
      return res.status(err.response?.status || 502).json({
        success: false,
        error: err.message || "Error al obtener actividades de COROS."
      });
    }
  });

  // Intervals.icu Bridge API Endpoints (Complementary bridge for COROS auto-sync & GPX export)
  app.get("/api/intervals/status", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
      try {
        const authenticatedUid = req.user!.uid;
        const resolved = await resolveIntervalsCredentials(authenticatedUid);
        return res.json({
          connected: resolved.connected,
          hasApiKey: resolved.connected,
          athleteId: resolved.connected && resolved.athleteId !== "0" ? resolved.athleteId : null,
          athleteName: resolved.athleteName || null,
          source: resolved.source,
        });
      } catch (err: any) {
        logSecureError("IntervalsStatus", err);
        return res.status(500).json({
          connected: false,
          hasApiKey: false,
          error: "Error al comprobar el estado de Intervals.icu.",
        });
      }
    });

    app.post("/api/intervals/test-connection", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
      const authenticatedUid = req.user!.uid;
      const bodyApiKey = String(req.body?.apiKey || "").trim();
      const rawBodyAthleteId = String(req.body?.athleteId || "").trim();
      const bodyAthleteId = rawBodyAthleteId && rawBodyAthleteId !== "0" ? rawBodyAthleteId : "";

      const resolved = await resolveIntervalsCredentials(authenticatedUid, bodyApiKey, bodyAthleteId);
      const apiKey = bodyApiKey || resolved.apiKey;
      const athleteId = bodyAthleteId || (resolved.athleteId && resolved.athleteId !== "0" ? resolved.athleteId : "0");

      if (!apiKey) {
        return res.status(400).json({
          success: false,
          error: "Por favor, introduce tu API Key de Intervals.icu."
        });
      }

      try {
        const result = await testIntervalsCredentials(apiKey, athleteId || "0");
        if (!result.success) {
          return res.status(400).json(result);
        }
        const verifiedAthleteId = String(result.athlete?.id || "").trim();
        const finalAthleteId = verifiedAthleteId && verifiedAthleteId !== "0"
          ? verifiedAthleteId
          : (athleteId && athleteId !== "0" ? athleteId : "");
        const finalAthleteName = result.athlete?.name || resolved.athleteName || null;
        let persistedToFirestore = false;
        if (req.body?.save !== false) {
          const saved = await saveIntervalsVaultCredentials(
            authenticatedUid,
            apiKey,
            finalAthleteId || null,
            finalAthleteName
          );
          persistedToFirestore = saved.persistedToFirestore;
        }
        return res.json({
          ...result,
          hasApiKey: true,
          athleteId: finalAthleteId || null,
          persistedToFirestore,
        });
      } catch (err: any) {
        logSecureError("IntervalsTestConnectionRoute", err);
        return res.status(500).json({
          success: false,
          error: err.message || "Error al verificar conexión con Intervals.icu."
        });
      }
    });

    app.get("/api/intervals/activities", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
      const authenticatedUid = req.user!.uid;
      const headerApiKey = (req.headers["x-intervals-api-key"] as string || "").trim();
      const headerAthleteId = (req.headers["x-intervals-athlete-id"] as string || "").trim();

      const resolved = await resolveIntervalsCredentials(authenticatedUid, headerApiKey, headerAthleteId);
      const apiKey = resolved.apiKey;
      const athleteId = resolved.athleteId || "0";

      if (!apiKey) {
        return res.status(400).json({
          success: false,
          error: "No se ha configurado la API Key de Intervals.icu. Añádela en Ajustes."
        });
      }

      try {
        const activities = await fetchIntervalsActivities(apiKey, athleteId, {
          oldest: req.query.oldest as string,
          newest: req.query.newest as string,
          limit: req.query.limit ? Number(req.query.limit) : undefined
        });
        return res.json(activities);
      } catch (err: any) {
        logSecureError("IntervalsActivitiesList", err);
        const status = err.response?.status || 500;
        return res.status(status).json({
          success: false,
          error: err.response?.data?.message || err.message || "Error al obtener actividades de Intervals.icu."
        });
      }
    });

    app.get("/api/intervals/activity/:id/streams", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
      const authenticatedUid = req.user!.uid;
      const actId = String(req.params.id);
      const headerApiKey = (req.headers["x-intervals-api-key"] as string || "").trim();
      const resolved = await resolveIntervalsCredentials(authenticatedUid, headerApiKey);
      const apiKey = resolved.apiKey;

      if (!apiKey) {
        return res.status(400).json({
          success: false,
          error: "No se ha configurado la API Key de Intervals.icu."
        });
      }

      try {
        const streams = await fetchIntervalsActivityStreams(apiKey, actId);
        return res.json(streams);
      } catch (err: any) {
        logSecureError("IntervalsActivityStreams", err);
        const status = err.response?.status || 500;
        return res.status(status).json({
          success: false,
          error: err.response?.data?.message || err.message || "Error al obtener series temporales (streams) de la actividad."
        });
      }
    });

    app.get("/api/intervals/activity/:id/file", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
      const authenticatedUid = req.user!.uid;
      const actId = String(req.params.id);
      const headerApiKey = (req.headers["x-intervals-api-key"] as string || "").trim();
      const resolved = await resolveIntervalsCredentials(authenticatedUid, headerApiKey);
      const apiKey = resolved.apiKey;

      if (!apiKey) {
        return res.status(400).json({
          success: false,
          error: "No se ha configurado la API Key de Intervals.icu."
        });
      }

      try {
        const fileData = await fetchIntervalsActivityFile(apiKey, actId);
        res.setHeader("Content-Type", fileData.contentType);
        res.setHeader("Content-Disposition", fileData.contentDisposition);
        return res.send(fileData.data);
      } catch (err: any) {
        logSecureError("IntervalsActivityFile", err);
        const status = err.response?.status || 500;
        return res.status(status).json({
          success: false,
          error: err.response?.data?.message || err.message || "Error al descargar el archivo original de la actividad."
        });
      }
    });

    app.post("/api/intervals/disconnect", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
      const authenticatedUid = req.user!.uid;
      await deleteIntervalsVaultCredentials(authenticatedUid);
      return res.json({ success: true, message: "Intervals.icu desconectado exitosamente." });
    });

  // Garmin Connect API Endpoints (proxied to Python FastAPI microservice, protected with Firebase Auth)
  app.get("/api/garmin/health", async (req, res) => {
    return proxyToGarminService(req, res, "/garmin/health", "GET");
  });

  app.get("/api/garmin/status", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    try {
      const uid = req.user!.uid;
      const session = await getGarminSessionForUser(uid);
      const hasStoredSession = !!session;
      return res.json({
        success: true,
        connected: hasStoredSession,
        hasStoredSession
      });
    } catch (err: any) {
      return res.json({
        success: false,
        connected: false,
        hasStoredSession: false,
        error: err.message || "Error al comprobar estado de Garmin"
      });
    }
  });

  // Dedicated Render Ping & Diagnostic Endpoint (Safely probes Render without CORS / cold-start browser errors)
  app.get("/api/garmin/ping-render", async (req, res) => {
    const customRemote = (req.query?.url as string) || (req.headers["x-garmin-remote-url"] as string) || DEFAULT_RENDER_URL;
    const cleanBase = customRemote.replace(/\/+$/, "");
    const targetUrl = `${cleanBase}/api/garmin/health`;

    const startTime = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      const pingRes = await fetch(targetUrl, {
        method: "GET",
        headers: { "Accept": "application/json" },
        signal: controller.signal
      });
      clearTimeout(timeout);
      const duration = Date.now() - startTime;
      const rawText = await pingRes.text();
      let data: any = null;
      try {
        data = rawText && rawText.trim() ? JSON.parse(rawText) : {};
      } catch (_) {
        data = { rawText: rawText.slice(0, 500) };
      }

      const isHibernating = pingRes.status === 503 || rawText.includes("hibernat") || rawText.includes("Render");

      return res.json({
        success: pingRes.ok,
        status: pingRes.status,
        statusText: pingRes.statusText,
        latencyMs: duration,
        isHibernating,
        data,
        targetUrl,
        headers: Object.fromEntries(pingRes.headers.entries())
      });
    } catch (err: any) {
      const duration = Date.now() - startTime;
      return res.status(200).json({
        success: false,
        status: 0,
        statusText: "Network Error",
        latencyMs: duration,
        isHibernating: false,
        error: err.message || "Failed to reach remote Render service",
        targetUrl
      });
    }
  });

  app.post("/api/garmin/login", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ success: false, error: "Email de cuenta Garmin es requerido." });
    }
    return proxyToGarminServiceWithSession(req, res, "/garmin/login", "POST", email);
  });

  app.post("/api/garmin/test", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, error: "Email y contraseña son requeridos para verificar credenciales de Garmin." });
    }
    return proxyToGarminServiceWithSession(req, res, "/garmin/test", "POST", email);
  });

  app.post("/api/garmin/activities", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ success: false, error: "Email de cuenta Garmin es requerido." });
    }
    return proxyToGarminServiceWithSession(req, res, "/garmin/activities", "POST", email);
  });

  app.post("/api/garmin/stats", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ success: false, error: "Email de cuenta Garmin es requerido." });
    }
    return proxyToGarminServiceWithSession(req, res, "/garmin/stats", "POST", email);
  });

  app.post("/api/garmin/mfa", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    return proxyToGarminService(req, res, "/garmin/mfa", "POST");
  });

  app.post("/api/garmin/disconnect", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    try {
      await revokeGarminSession(req.user!.uid);
      return res.json({ success: true, message: "Sesión de Garmin revocada y eliminada del servidor." });
    } catch (err: any) {
      logSecureError("GarminDisconnect", err);
      return res.status(500).json({ success: false, error: "Error al desconectar Garmin." });
    }
  });

  // Cloudinary Signed Upload Endpoint (Protected by Firebase Auth)
  app.post("/api/cloudinary/sign", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    try {
      const { tags, customCloudName } = req.body || {};
      const uid = req.user!.uid;

      // Attempt to retrieve user-specific Cloudinary credentials from Firestore if global env is not set
      let customApiKey: string | undefined;
      let customApiSecret: string | undefined;
      let effectiveCloudName = customCloudName;

      if (dbAdmin && uid) {
        try {
          const userDoc = await dbAdmin.collection("settings").doc(uid).get();
          if (userDoc.exists) {
            const uData = userDoc.data();
            if (uData?.cloudinaryCloudName && !effectiveCloudName) {
              effectiveCloudName = uData.cloudinaryCloudName;
            }
            if (uData?.cloudinaryApiKey) customApiKey = uData.cloudinaryApiKey;
            if (uData?.cloudinaryApiSecret) customApiSecret = uData.cloudinaryApiSecret;
          }
        } catch (_) {}
      }

      const signatureData = createUploadSignature({
        userId: uid,
        tags,
        customCloudName: effectiveCloudName,
        customApiKey,
        customApiSecret
      });

      if (!signatureData.isConfigured) {
        return res.json({
          success: false,
          notConfigured: true,
          message: "Cloudinary signing credentials not configured on backend."
        });
      }

      return res.json({
        success: true,
        ...signatureData
      });
    } catch (err: any) {
      logSecureError("CloudinarySign", err);
      return res.status(500).json({
        success: false,
        error: err.message || "Error al generar firma segura de subida."
      });
    }
  });

  // Cloudinary Secure Asset Deletion Endpoint (Protected by Firebase Auth)
  app.post("/api/cloudinary/delete", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    try {
      const { imageUrl, publicId, activityId, cloudName, apiKey, apiSecret } = req.body || {};
      const target = imageUrl || publicId;
      if (!target) {
        return res.status(400).json({ success: false, error: "Identificador o URL de imagen requerida." });
      }

      const result = await deleteCloudinaryAsset(req.user!.uid, target, activityId, {
        cloudName,
        apiKey,
        apiSecret,
      });
      if (!result.success) {
        if (result.notConfigured) {
          return res.json({ success: false, notConfigured: true, message: result.error });
        }
        return res.status(403).json({ success: false, error: result.error });
      }
      return res.json({ success: true, result: result.result });
    } catch (err: any) {
      logSecureError("CloudinaryDelete", err);
      return res.status(500).json({ success: false, error: err.message || "Error al eliminar imagen." });
    }
  });

  // Cloudinary Verify Credentials & Deletion Capability Endpoint (Protected by Firebase Auth)
  app.post("/api/cloudinary/verify", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    try {
      const { cloudName, apiKey, apiSecret } = req.body || {};
      const result = await verifyCloudinaryConnection(req.user!.uid, { cloudName, apiKey, apiSecret });
      return res.json(result);
    } catch (err: any) {
      logSecureError("CloudinaryVerify", err);
      return res.status(500).json({ success: false, error: err.message || "Error al verificar conexión con Cloudinary." });
    }
  });

  // --- PRIVACY & DATA CONTROL ENDPOINTS ---

  // 1. Revoke all active sessions (Protected by Firebase Auth)
  app.post("/api/privacy/revoke-sessions", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    try {
      if (adminAuth) {
        await adminAuth.revokeRefreshTokens(uid);
      }
      return res.json({
        success: true,
        message: "Todas las sesiones activas han sido revocadas. Deberás volver a iniciar sesión."
      });
    } catch (err: any) {
      logSecureError("RevokeSessions", err);
      return res.status(500).json({ success: false, error: "Error al revocar sesiones activas." });
    }
  });

  // 2. Bulk update visibility across user's activities (Protected by Firebase Auth)
  app.post("/api/privacy/bulk-visibility", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const { visibility } = req.body || {};
    if (!visibility || !['private', 'shared', 'public'].includes(visibility)) {
      return res.status(400).json({ success: false, error: "Visibilidad inválida. Debe ser 'private', 'shared' o 'public'." });
    }

    try {
      if (!dbAdmin) {
        return res.json({ success: true, count: 0 });
      }

      const activitiesRef = dbAdmin.collection("activities");
      const snapshot = await activitiesRef.where("userId", "==", uid).get();
      
      const batchSize = 400;
      let count = 0;
      let batch = dbAdmin.batch();

      for (const doc of snapshot.docs) {
        batch.update(doc.ref, {
          visibility,
          isPublic: visibility === 'public',
          updatedAt: new Date().toISOString()
        });
        count++;
        if (count % batchSize === 0) {
          await batch.commit();
          batch = dbAdmin.batch();
        }
      }

      if (count % batchSize !== 0) {
        await batch.commit();
      }

      return res.json({ success: true, count, message: `Visibilidad actualizada a '${visibility}' para ${count} actividades.` });
    } catch (err: any) {
      logSecureError("BulkVisibility", err);
      return res.status(500).json({ success: false, error: "Error al actualizar visibilidad de actividades." });
    }
  });

  // 3. Delete all photos from user's activities (Protected by Firebase Auth)
  app.post("/api/privacy/delete-all-photos", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    try {
      if (!dbAdmin) {
        return res.json({ success: true, count: 0 });
      }

      const activitiesRef = dbAdmin.collection("activities");
      const snapshot = await activitiesRef.where("userId", "==", uid).get();

      let modifiedCount = 0;
      const batchSize = 400;
      let batch = dbAdmin.batch();
      const cloudinaryUrlsToPurge: string[] = [];

      for (const doc of snapshot.docs) {
        const data = doc.data();
        if (data.imageUrl || data.croquisUrl || data.receiptImageUrl || (Array.isArray(data.photos) && data.photos.length > 0)) {
          // Collect Cloudinary URLs for physical deletion
          const candidateUrls = [
            data.imageUrl,
            data.croquisUrl,
            data.receiptImageUrl,
            ...(Array.isArray(data.photos) ? data.photos : [])
          ].filter(u => typeof u === "string" && u.includes("cloudinary.com"));

          for (const u of candidateUrls) {
            cloudinaryUrlsToPurge.push(u);
          }

          batch.update(doc.ref, {
            imageUrl: null,
            croquisUrl: null,
            receiptImageUrl: null,
            photos: [],
            updatedAt: new Date().toISOString()
          });
          modifiedCount++;
          if (modifiedCount % batchSize === 0) {
            await batch.commit();
            batch = dbAdmin.batch();
          }
        }
      }

      if (modifiedCount % batchSize !== 0) {
        await batch.commit();
      }

      // Concurrently purge from Cloudinary without blocking the response
      if (cloudinaryUrlsToPurge.length > 0) {
        Promise.allSettled(
          cloudinaryUrlsToPurge.map(url => deleteCloudinaryAsset(uid, url).catch(() => {}))
        ).catch(e => console.warn("[Privacy] Cloudinary batch deletion warning:", e));
      }

      return res.json({ success: true, count: modifiedCount, message: `Se eliminaron las fotos de ${modifiedCount} actividades.` });
    } catch (err: any) {
      logSecureError("DeleteAllPhotos", err);
      return res.status(500).json({ success: false, error: "Error al eliminar fotografías de actividades." });
    }
  });

  // 4. Delete Complete Account & Associated Data (Protected by Firebase Auth, Right to be forgotten / GDPR Art. 17)
  app.post("/api/privacy/delete-account", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const { confirmText } = req.body || {};

    if (confirmText !== "BORRAR" && confirmText !== "DELETE") {
      return res.status(400).json({
        success: false,
        error: "Debes confirmar la eliminación escribiendo 'BORRAR' o 'DELETE'."
      });
    }

    try {
      // 1. Revoke Strava tokens if present
      if (dbAdmin) {
        try {
          const sDoc = await dbAdmin.collection("settings").doc(uid).get();
          if (sDoc.exists) {
            const tokenToRevoke = sDoc.data()?.stravaConfig?.encryptedAccessToken;
            if (tokenToRevoke) {
              await revokeStravaAccessToken(tokenToRevoke).catch(() => {});
            }
          }
        } catch (_) {}
      }

      // 2. Revoke Garmin session
      await revokeGarminSession(uid).catch(() => {});

      // 3. Delete all user data in Firestore collections & Cloudinary assets
      if (dbAdmin) {
        const cloudinaryUrlsToPurge: string[] = [];
        const collectionsToPurge = ["activities", "gear", "packs", "guides"];
        for (const colName of collectionsToPurge) {
          const colRef = dbAdmin.collection(colName);
          const snap = await colRef.where("userId", "==", uid).get();
          const batchSize = 400;
          let b = dbAdmin.batch();
          let c = 0;
          for (const d of snap.docs) {
            const data = d.data();
            // Collect Cloudinary images from activities and gear
            if (colName === "activities" || colName === "gear") {
              const urls = [
                data.imageUrl,
                data.croquisUrl,
                data.receiptImageUrl,
                data.gpxUrl,
                ...(Array.isArray(data.photos) ? data.photos : [])
              ].filter(u => typeof u === "string" && u.includes("cloudinary.com"));
              cloudinaryUrlsToPurge.push(...urls);
            }

            if (colName === "activities") {
              try {
                const trkSnap = await d.ref.collection("tracks").get();
                trkSnap.forEach((trk: any) => b.delete(trk.ref));
              } catch (_) {}
            }
            b.delete(d.ref);
            c++;
            if (c % batchSize === 0) {
              await b.commit();
              b = dbAdmin.batch();
            }
          }
          if (c % batchSize !== 0) {
            await b.commit();
          }
        }

        // Trigger Cloudinary deletion for all collected assets
        if (cloudinaryUrlsToPurge.length > 0) {
          Promise.allSettled(
            cloudinaryUrlsToPurge.map(url => deleteCloudinaryAsset(uid, url).catch(() => {}))
          ).catch(e => console.warn("[AccountDelete] Cloudinary asset cleanup warning:", e));
        }

        // Delete user settings doc
        await dbAdmin.collection("settings").doc(uid).delete().catch(() => {});

        // Delete user stats docs
        const statsSnap = await dbAdmin.collection("user_stats").where("userId", "==", uid).get();
        const statBatch = dbAdmin.batch();
        statsSnap.forEach((s: any) => statBatch.delete(s.ref));
        await statBatch.commit().catch(() => {});
      }

      // 4. Delete user in Firebase Authentication
      if (adminAuth) {
        try {
          await adminAuth.deleteUser(uid);
        } catch (authErr: any) {
          console.warn("[Privacy] deleteUser warning:", authErr.message || authErr);
        }
      }

      return res.json({
        success: true,
        message: "Cuenta y todos los datos asociados han sido eliminados de forma permanente."
      });
    } catch (err: any) {
      logSecureError("DeleteAccount", err);
      return res.status(500).json({ success: false, error: "Error al eliminar la cuenta y datos." });
    }
  });

  app.post("/api/sheets/sync", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    let { webhookUrl, syncData } = req.body || {};

    // Fallback to Firestore settings if webhookUrl was omitted in request
    if ((!webhookUrl || typeof webhookUrl !== "string" || !webhookUrl.trim()) && req.user?.uid && dbAdmin) {
      try {
        const settingsDoc = await dbAdmin.collection("settings").doc(req.user.uid).get();
        if (settingsDoc.exists) {
          const dbUrl = settingsDoc.data()?.sheetsConfig?.webhookUrl;
          if (dbUrl && typeof dbUrl === "string") {
            webhookUrl = dbUrl;
          }
        }
      } catch (dbErr) {
        console.warn("[Google Sheets Proxy] Could not load user webhook from settings:", dbErr);
      }
    }

    let targetWebhookUrl = typeof webhookUrl === "string" ? webhookUrl.trim() : "";
    if (!targetWebhookUrl) {
      return res.status(400).json({ success: false, error: "La URL del webhook de Google Sheets no está configurada." });
    }
    if (!syncData) {
      return res.status(400).json({ success: false, error: "Los datos de sincronización son obligatorios." });
    }

    // Check if user accidentally pasted the spreadsheet URL
    if (targetWebhookUrl.includes("docs.google.com/spreadsheets/")) {
      return res.status(400).json({ 
        success: false, 
        error: "La URL introducida es de una hoja de cálculo. Debes pegar la URL de la Aplicación Web de Apps Script (que termina en /exec)" 
      });
    }

    // SSRF & Protocol validation: HTTPS only, strictly restricted to Google Apps Script
    let host = "";
    try {
      const parsed = new URL(targetWebhookUrl);
      if (parsed.protocol !== "https:") {
        return res.status(400).json({ success: false, error: "Solo se permite HTTPS para sincronización externa." });
      }
      host = parsed.hostname.toLowerCase();
      const isAllowedGoogleDomain = host === "script.google.com" || 
                                    host === "script.googleusercontent.com" ||
                                    host.endsWith(".google.com") || 
                                    host.endsWith(".googleusercontent.com");
      if (!isAllowedGoogleDomain) {
        return res.status(400).json({ 
          success: false, 
          error: "URL no permitida. Solo se admiten webhooks oficiales de Google Apps Script (script.google.com)." 
        });
      }

      // Automatically convert test /dev URLs to production /exec URLs
      if (targetWebhookUrl.includes("/macros/s/") && /\/dev(\?.*)?$/.test(targetWebhookUrl)) {
        targetWebhookUrl = targetWebhookUrl.replace(/\/dev(\?.*)?$/, "/exec$1");
      }

      // Verify that the webhook URL is an Apps Script /exec URL
      if (!targetWebhookUrl.includes("script.google.com/macros/s/") || (!targetWebhookUrl.includes("/exec") && !targetWebhookUrl.endsWith("/exec"))) {
        return res.status(400).json({
          success: false,
          error: "Debes pegar la URL de la Aplicación Web de Apps Script (que pertenece a script.google.com/macros/s/ y termina en /exec)."
        });
      }

      // Pre-resolve DNS and validate IP to prevent SSRF against metadata/internal endpoints
      const dnsCheck = await resolveAndValidateHost(host);
      if (!dnsCheck.safe) {
        return res.status(400).json({ success: false, error: dnsCheck.error });
      }
    } catch (urlErr) {
      return res.status(400).json({ success: false, error: "Formato de URL de webhook inválido." });
    }

    try {
      console.log(`[Google Sheets Proxy] Forwarding sync request for user ${req.user!.uid}`);
      const controller = new AbortController();
      // Google Apps Script cold starts can take 8-15s, allow up to 35s
      const timeoutId = setTimeout(() => controller.abort(), 35000);

      const response = await fetch(targetWebhookUrl, {
        method: "POST",
        body: JSON.stringify(syncData),
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      let textResponse = "";
      try {
        textResponse = await response.text();
      } catch (textErr) {
        // Safe fallback
      }

      // Detect if Google redirected to HTML login page or permission denial
      const isHtmlResponse = textResponse.includes("<!DOCTYPE html>") ||
        textResponse.includes("<html") ||
        response.url.includes("accounts.google.com") ||
        response.url.includes("ServiceLogin") ||
        textResponse.includes("accounts.google.com") ||
        textResponse.includes("ServiceLogin");

      if (isHtmlResponse) {
        return res.status(403).json({
          success: false,
          status: "auth_required",
          error: "Google denegó el acceso porque los permisos del Webhook no están configurados como 'Cualquier persona' (Anyone). Revisa la implementación en Apps Script."
        });
      }

      if (response.ok) {
        let parsedData: any = textResponse;
        try {
          parsedData = JSON.parse(textResponse);
        } catch {}

        if (parsedData && typeof parsedData === 'object') {
          if (parsedData.status === 'error' || parsedData.error) {
            const scriptErr = parsedData.error || parsedData.message || "Error devuelto por el script de Google Sheets.";
            console.warn(`[Google Sheets Proxy] Script returned error:`, scriptErr);
            return res.status(400).json({
              success: false,
              status: "error",
              statusCode: response.status,
              error: scriptErr,
              data: parsedData
            });
          }
        }

        return res.status(200).json({ success: true, status: "success", statusCode: response.status, data: parsedData });
      } else {
        let errorMsg = "Error devuelto por el webhook de Google Sheets (" + response.status + ").";
        if (response.status === 404) {
          errorMsg = "Google Apps Script respondió con Error 404 (No encontrado). Comprueba en tu hoja de Google Sheets que hayas pulsado en Apps Script: 'Implementar' > 'Nueva implementación' > tipo 'Aplicación web' > 'Quién tiene acceso: Cualquier persona', y hayas copiado la URL que termina en /exec.";
        }
        return res.status(response.status).json({ success: false, status: "error", statusCode: response.status, error: errorMsg });
      }
    } catch (err: any) {
      logSecureError("GoogleSheetsSync", err);
      const isAbort = err?.name === 'AbortError' || err?.message?.includes('aborted');
      if (isAbort) {
        return res.status(504).json({ success: false, status: "timeout", error: "Tiempo de espera agotado al conectar con Google Sheets. Comprueba que el script esté implementado correctamente." });
      }
      const status = err.status || 500;
      return res.status(status).json({ success: false, status: "error", error: "No se pudo comunicar con Google Sheets." });
    }
  });

  app.post("/api/sheets/verify", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    let { webhookUrl } = req.body || {};

    if ((!webhookUrl || typeof webhookUrl !== "string" || !webhookUrl.trim()) && req.user?.uid && dbAdmin) {
      try {
        const settingsDoc = await dbAdmin.collection("settings").doc(req.user.uid).get();
        if (settingsDoc.exists) {
          const dbUrl = settingsDoc.data()?.sheetsConfig?.webhookUrl;
          if (dbUrl && typeof dbUrl === "string") {
            webhookUrl = dbUrl;
          }
        }
      } catch (dbErr) {
        console.warn("[Google Sheets Verify] Could not load user webhook from settings:", dbErr);
      }
    }

    let targetWebhookUrl = typeof webhookUrl === "string" ? webhookUrl.trim() : "";
    if (!targetWebhookUrl) {
      return res.status(400).json({ success: false, error: "Introduce la URL del webhook de Google Sheets para verificar." });
    }

    if (targetWebhookUrl.includes("docs.google.com/spreadsheets/")) {
      return res.status(400).json({ 
        success: false, 
        error: "La URL introducida es de una hoja de cálculo. Debes pegar la URL de la Aplicación Web de Apps Script (que termina en /exec)" 
      });
    }

    let host = "";
    try {
      const parsed = new URL(targetWebhookUrl);
      if (parsed.protocol !== "https:") {
        return res.status(400).json({ success: false, error: "Solo se permite HTTPS para el webhook." });
      }
      host = parsed.hostname.toLowerCase();
      const isAllowedGoogleDomain = host === "script.google.com" || 
                                    host === "script.googleusercontent.com" ||
                                    host.endsWith(".google.com") || 
                                    host.endsWith(".googleusercontent.com");
      if (!isAllowedGoogleDomain) {
        return res.status(400).json({ 
          success: false, 
          error: "URL no permitida. Solo se admiten webhooks oficiales de Google Apps Script (script.google.com)." 
        });
      }

      if (targetWebhookUrl.includes("/macros/s/") && /\/dev(\?.*)?$/.test(targetWebhookUrl)) {
        targetWebhookUrl = targetWebhookUrl.replace(/\/dev(\?.*)?$/, "/exec$1");
      }

      if (!targetWebhookUrl.includes("script.google.com/macros/s/") || (!targetWebhookUrl.includes("/exec") && !targetWebhookUrl.endsWith("/exec"))) {
        return res.status(400).json({
          success: false,
          error: "Debes pegar la URL de la Aplicación Web de Apps Script (que pertenece a script.google.com/macros/s/ y termina en /exec)."
        });
      }

      const dnsCheck = await resolveAndValidateHost(host);
      if (!dnsCheck.safe) {
        return res.status(400).json({ success: false, error: dnsCheck.error });
      }
    } catch (urlErr) {
      return res.status(400).json({ success: false, error: "Formato de URL de webhook inválido." });
    }

    try {
      console.log(`[Google Sheets Verify] Verifying connection for user ${req.user!.uid}`);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 35000);

      const response = await fetch(targetWebhookUrl, {
        method: "POST",
        body: JSON.stringify({ action: "ping", id: "test_connection", test: true, timestamp: new Date().toISOString() }),
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      let textResponse = "";
      try {
        textResponse = await response.text();
      } catch (textErr) {}

      const isHtmlResponse = textResponse.includes("<!DOCTYPE html>") ||
        textResponse.includes("<html") ||
        response.url.includes("accounts.google.com") ||
        response.url.includes("ServiceLogin") ||
        textResponse.includes("accounts.google.com") ||
        textResponse.includes("ServiceLogin");

      if (isHtmlResponse) {
        return res.status(403).json({
          success: false,
          error: "Google denegó el acceso porque los permisos del Webhook no están configurados como 'Cualquier persona' (Anyone). Revisa la implementación en Apps Script."
        });
      }

      if (response.ok) {
        let parsedData: any = null;
        try {
          parsedData = JSON.parse(textResponse);
        } catch {}

        if (parsedData && typeof parsedData === 'object' && (parsedData.status === 'error' || parsedData.error)) {
          const scriptErr = parsedData.error || parsedData.message || "Error en el script de Google Sheets.";
          return res.status(400).json({
            success: false,
            error: scriptErr
          });
        }

        return res.status(200).json({
          success: true,
          message: "¡Conexión correcta con Google Sheets!",
          normalizedUrl: targetWebhookUrl
        });
      } else {
        let errorMsg = `Google Apps Script respondió con código ${response.status}.`;
        if (response.status === 404) {
          errorMsg = "Google Apps Script respondió con Error 404 (No encontrado). Verifica que el script esté implementado como 'Aplicación web' con acceso para 'Cualquier persona' (Anyone) y que la URL termine en /exec.";
        }
        return res.status(response.status).json({
          success: false,
          error: errorMsg
        });
      }
    } catch (err: any) {
      logSecureError("GoogleSheetsVerify", err);
      const isAbort = err?.name === 'AbortError' || err?.message?.includes('aborted');
      if (isAbort) {
        return res.status(504).json({ success: false, error: "Tiempo de espera agotado al verificar Google Sheets. Comprueba que el script esté publicado como Aplicación Web." });
      }
      return res.status(500).json({ success: false, error: "No se pudo conectar con el webhook de Google Sheets." });
    }
  });

  // -----------------------------------------------------------------
  // Companion Activity Sharing Endpoints (Protected by Firebase Auth)
  // Complies with Mandatory Rules 3, 4, 8 & 9:
  // - Firebase ID token validated via Firebase Admin SDK
  // - Authorization checks resource ownership or valid sharing relationship
  // - GPX tracks, photos, and health metrics are protected and never public by default
  // -----------------------------------------------------------------

  app.get("/api/activities/companion/shared", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user;
      if (!user?.uid) {
        return res.status(401).json({ success: false, error: "Usuario no autenticado." });
      }

      if (!dbAdmin) {
        return res.status(503).json({ success: false, error: "Servicio de base de datos no disponible temporalmente." });
      }

      const userEmail = user.email ? user.email.trim() : "";
      const userEmailLower = userEmail.toLowerCase();
      const friendEmailFilter = typeof req.query.friendEmail === "string" ? req.query.friendEmail.trim().toLowerCase() : "";

      const activitiesMap = new Map<string, any>();

      // 1. Search by lowercase email in partnerEmails
      if (userEmailLower) {
        const snapLower = await dbAdmin.collection("activities")
          .where("partnerEmails", "array-contains", userEmailLower)
          .get();
        snapLower.forEach((doc: any) => {
          activitiesMap.set(doc.id, { id: doc.id, ...doc.data() });
        });

        // If email has uppercase, also query original casing
        if (userEmail && userEmail !== userEmailLower) {
          const snapOriginal = await dbAdmin.collection("activities")
            .where("partnerEmails", "array-contains", userEmail)
            .get();
          snapOriginal.forEach((doc: any) => {
            activitiesMap.set(doc.id, { id: doc.id, ...doc.data() });
          });
        }
      }

      // 2. Search by UID in partnerUids
      const snapUid = await dbAdmin.collection("activities")
        .where("partnerUids", "array-contains", user.uid)
        .get();
      snapUid.forEach((doc: any) => {
        activitiesMap.set(doc.id, { id: doc.id, ...doc.data() });
      });

      // Filter out user's own activities (only companion/friend activities)
      let activities = Array.from(activitiesMap.values()).filter((act: any) => act.userId !== user.uid);

      // Optional filter by author's email or companion name
      if (friendEmailFilter) {
        activities = activities.filter((act: any) => {
          const authorEmail = String(act.userEmail || act.originalAuthorEmail || "").trim().toLowerCase();
          const authorName = String(act.authorName || "").trim().toLowerCase();
          const partners = String(act.partners || act.ropePartners || "").trim().toLowerCase();
          return (
            authorEmail.includes(friendEmailFilter) ||
            authorName.includes(friendEmailFilter) ||
            partners.includes(friendEmailFilter)
          );
        });
      }

      // Sort descending by date
      activities.sort((a: any, b: any) => {
        const dateA = a.date ? new Date(a.date).getTime() : 0;
        const dateB = b.date ? new Date(b.date).getTime() : 0;
        return dateB - dateA;
      });

      return res.json({
        success: true,
        activities
      });
    } catch (err: any) {
      logSecureError("CompanionSharedActivities", err);
      // If server-side dbAdmin encounters permission or network issues, signal fallbackRequired gracefully
      return res.json({
        success: true,
        activities: [],
        fallbackRequired: true,
        message: "Firestore query delegated to client authentication context."
      });
    }
  });

  app.post("/api/activities/:id/share", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user;
      if (!user?.uid) {
        return res.status(401).json({ success: false, error: "Usuario no autenticado." });
      }

      if (!dbAdmin) {
        return res.status(503).json({ success: false, error: "Servicio de base de datos no disponible temporalmente." });
      }

      const activityId = req.params.id;
      if (!activityId || typeof activityId !== "string") {
        return res.status(400).json({ success: false, error: "ID de actividad inválido." });
      }

      const actRef = dbAdmin.collection("activities").doc(activityId);
      const actDoc = await actRef.get();

      if (!actDoc.exists) {
        return res.status(404).json({ success: false, error: "Actividad no encontrada." });
      }

      const actData = actDoc.data();
      // Mandatory Rule 4: Verify resource ownership
      if (actData?.userId !== user.uid) {
        return res.status(403).json({ success: false, error: "No tienes permiso para compartir esta actividad." });
      }

      const rawEmails = Array.isArray(req.body?.emails)
        ? req.body.emails
        : typeof req.body?.email === "string"
        ? [req.body.email]
        : [];

      if (rawEmails.length === 0) {
        return res.status(400).json({ success: false, error: "Debe proporcionar al menos un correo electrónico válido." });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const currentEmails: string[] = Array.isArray(actData?.partnerEmails) ? [...actData.partnerEmails] : [];
      const addedEmails: string[] = [];

      for (const email of rawEmails) {
        if (typeof email === "string" && emailRegex.test(email.trim())) {
          const cleanEmail = email.trim();
          const cleanLower = cleanEmail.toLowerCase();
          if (!currentEmails.includes(cleanLower)) {
            currentEmails.push(cleanLower);
            addedEmails.push(cleanLower);
          }
          if (cleanEmail !== cleanLower && !currentEmails.includes(cleanEmail)) {
            currentEmails.push(cleanEmail);
          }
        }
      }

      if (addedEmails.length === 0) {
        return res.json({
          success: true,
          message: "Los correos ya estaban asociados a la actividad.",
          partnerEmails: currentEmails
        });
      }

      await actRef.update({
        partnerEmails: currentEmails,
        updatedAt: new Date().toISOString()
      });

      return res.json({
        success: true,
        message: `Actividad compartida con éxito con ${addedEmails.join(", ")}.`,
        partnerEmails: currentEmails
      });
    } catch (err: any) {
      logSecureError("ActivityShare", err);
      return res.status(500).json({ success: false, error: "Error al compartir la actividad." });
    }
  });

  app.get("/api/activities/:id/track", requireFirebaseUser, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user;
      if (!user?.uid) {
        return res.status(401).json({ success: false, error: "Usuario no autenticado." });
      }

      if (!dbAdmin) {
        return res.status(503).json({ success: false, error: "Servicio de base de datos no disponible temporalmente." });
      }

      const activityId = req.params.id;
      if (!activityId || typeof activityId !== "string") {
        return res.status(400).json({ success: false, error: "ID de actividad inválido." });
      }

      const actRef = dbAdmin.collection("activities").doc(activityId);
      const actDoc = await actRef.get();

      if (!actDoc.exists) {
        return res.status(404).json({ success: false, error: "Actividad no encontrada." });
      }

      const actData = actDoc.data();
      const userEmail = user.email ? user.email.trim().toLowerCase() : "";

      // Mandatory Rule 4 & 8: Verify ownership or valid sharing relationship
      const isOwner = actData?.userId === user.uid;
      const partnerEmails = Array.isArray(actData?.partnerEmails) ? actData.partnerEmails.map((e: string) => String(e).toLowerCase()) : [];
      const isPartnerEmail = userEmail && partnerEmails.includes(userEmail);
      const partnerUids = Array.isArray(actData?.partnerUids) ? actData.partnerUids : [];
      const isPartnerUid = partnerUids.includes(user.uid);
      const isPublic = actData?.isPublic === true || actData?.visibility === "public";

      if (!isOwner && !isPartnerEmail && !isPartnerUid && !isPublic) {
        return res.status(403).json({ success: false, error: "Acceso no autorizado al track de esta actividad." });
      }

      // Check 'main' track document
      const mainTrack = await actRef.collection("tracks").doc("main").get();
      if (mainTrack.exists && Array.isArray(mainTrack.data()?.points)) {
        return res.json({ success: true, points: mainTrack.data()?.points });
      }

      // Check subcollection
      const allTracks = await actRef.collection("tracks").limit(1).get();
      if (!allTracks.empty && Array.isArray(allTracks.docs[0].data()?.points)) {
        return res.json({ success: true, points: allTracks.docs[0].data()?.points });
      }

      return res.json({ success: true, points: [] });
    } catch (err: any) {
      logSecureError("ActivityTrackAccess", err);
      return res.status(500).json({ success: false, error: "Error al recuperar el track de la actividad." });
    }
  });

  // Dedicated File & GPX Validation Endpoint (Protected by Firebase Auth)
  app.post("/api/files/validate", requireFirebaseUser, express.raw({ type: "*/*", limit: "10mb" }), async (req: AuthenticatedRequest, res) => {
    try {
      const expectedType = (req.query.type as "gpx" | "image" | "csv") || "gpx";
      const fileName = String(req.query.filename || "file");

      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
      const validation = validateUploadedFile(buffer, fileName, expectedType);

      if (!validation.valid) {
        return res.status(400).json({ success: false, error: validation.error });
      }

      return res.json({
        success: true,
        detectedMime: validation.detectedMime,
        fileSizeBytes: validation.fileSizeBytes
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message || "Error al validar archivo." });
    }
  });

  // Check if running compiled bundle (dist/server.cjs) or production
  const isCompiledBundle = typeof __filename !== "undefined" && (__filename.endsWith("server.cjs") || __filename.endsWith("server.js"));
  const isProduction = process.env.NODE_ENV === "production" || isCompiledBundle;

  // Vite middleware only for development from source
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // In production or compiled bundle, serve the built dist directory
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("index.html") || filePath.endsWith("sw.js") || filePath.endsWith("manifest.webmanifest")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
        }
      }
    }));
    app.get("*all", (req, res) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
