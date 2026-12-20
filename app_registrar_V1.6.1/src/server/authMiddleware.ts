import type { Request, Response, NextFunction } from "express";
import type { Auth } from "firebase-admin/auth";

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  [key: string]: any;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * Sanitized error logger that strictly prevents logging tokens, secrets, or credentials.
 * Complies with security rules: no credentials in logs.
 */
export function logSecureError(context: string, err: any): void {
  const errorCode = err?.code || err?.name || "UNKNOWN_ERROR";
  const errorMessage = err?.message ? String(err.message).split("\n")[0] : "No message";
  // Filter out any potential bearer tokens or secrets from message
  const sanitizedMessage = errorMessage.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
                                       .replace(/(key=|secret=|password=|token=)[^&\s]+/gi, "$1[REDACTED]");
  console.error(`[SecureLog] [${context}] Code: ${errorCode} - ${sanitizedMessage}`);
}

/**
 * Creates the requireFirebaseUser middleware with a provided Firebase Admin Auth instance.
 * Allows dependency injection for automated testing and runtime flexibility.
 */
export function createRequireFirebaseUser(getAuthInstance: () => Auth | null) {
  return async function requireFirebaseUser(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const authHeader = req.headers.authorization;

    if (!authHeader || typeof authHeader !== "string") {
      res.status(401).json({
        success: false,
        error: "Acceso no autorizado. Se requiere token de autenticación.",
        code: "UNAUTHORIZED"
      });
      return;
    }

    if (!authHeader.startsWith("Bearer ")) {
      res.status(401).json({
        success: false,
        error: "Formato de autorización inválido. Debe ser 'Bearer <token>'.",
        code: "INVALID_AUTH_FORMAT"
      });
      return;
    }

    const token = authHeader.substring(7).trim();

    if (!token) {
      res.status(401).json({
        success: false,
        error: "Token de autenticación vacío.",
        code: "EMPTY_TOKEN"
      });
      return;
    }

    const auth = getAuthInstance();
    if (!auth) {
      logSecureError("AuthMiddleware", new Error("Firebase Admin Auth not initialized"));
      res.status(500).json({
        success: false,
        error: "Error interno en el servicio de autenticación.",
        code: "AUTH_SERVICE_UNAVAILABLE"
      });
      return;
    }

    try {
      const decodedToken = await auth.verifyIdToken(token);
      
      if (!decodedToken || !decodedToken.uid) {
        res.status(401).json({
          success: false,
          error: "Token de autenticación no válido.",
          code: "INVALID_TOKEN"
        });
        return;
      }

      // Enforce authenticated UID
      req.user = {
        uid: decodedToken.uid,
        email: decodedToken.email,
        ...decodedToken
      };

      // Strict Cross-User Access Prevention:
      // If the client provided a target userId in route params, query string, or body,
      // it MUST match the authenticated user's UID. Never allow operating on another user's behalf.
      const paramUserId = req.params?.userId;
      const queryUserId = typeof req.query?.userId === "string" ? req.query.userId : undefined;
      const bodyUserId = typeof req.body?.userId === "string" ? req.body.userId : undefined;

      const declaredUserId = paramUserId || queryUserId || bodyUserId;
      if (declaredUserId && declaredUserId !== req.user.uid) {
        logSecureError("CrossUserAccessAttempt", new Error(`User ${req.user.uid} attempted access to resource of ${declaredUserId}`));
        res.status(403).json({
          success: false,
          error: "Acceso denegado. No tienes permisos para acceder o modificar recursos de otro usuario.",
          code: "FORBIDDEN_CROSS_USER"
        });
        return;
      }

      next();
    } catch (err: any) {
      const isExpired = err?.code === "auth/id-token-expired" || 
                        (err?.message && String(err.message).toLowerCase().includes("expired"));
      
      logSecureError("TokenVerification", err);

      if (isExpired) {
        res.status(401).json({
          success: false,
          error: "La sesión ha expirado. Por favor, inicia sesión nuevamente.",
          code: "TOKEN_EXPIRED"
        });
        return;
      }

      res.status(401).json({
        success: false,
        error: "Token de autenticación inválido o no reconocido.",
        code: "INVALID_TOKEN"
      });
      return;
    }
  };
}
