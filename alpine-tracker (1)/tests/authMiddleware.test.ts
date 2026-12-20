import { describe, it, expect, vi } from "vitest";
import { createRequireFirebaseUser, type AuthenticatedRequest } from "../src/server/authMiddleware";
import type { Response, NextFunction } from "express";

function createMockResponse() {
  const res: Partial<Response> = {};
  res.statusCode = 200;
  res.status = vi.fn().mockImplementation((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn().mockImplementation((data: any) => {
    (res as any).body = data;
    return res;
  });
  return res as Response & { statusCode: number; body?: any };
}

describe("requireFirebaseUser Middleware", () => {
  describe("Acceso anónimo y tokens ausentes / inválidos", () => {
    it("debe rechazar con 401 cuando no se envía la cabecera Authorization", async () => {
      const mockAuth: any = { verifyIdToken: vi.fn() };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: {},
        params: {},
        query: {},
        body: {}
      } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.body).toEqual({
        success: false,
        error: "Acceso no autorizado. Se requiere token de autenticación.",
        code: "UNAUTHORIZED"
      });
      expect(next).not.toHaveBeenCalled();
      expect(mockAuth.verifyIdToken).not.toHaveBeenCalled();
    });

    it("debe rechazar con 401 si el cliente envía userId en el body para intentar autenticarse de forma anónima", async () => {
      const mockAuth: any = { verifyIdToken: vi.fn() };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: {},
        params: {},
        query: {},
        body: { userId: "hacker_target" }
      } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(req.user).toBeUndefined();
      expect(next).not.toHaveBeenCalled();
    });

    it("debe rechazar con 401 si la cabecera no inicia con 'Bearer '", async () => {
      const mockAuth: any = { verifyIdToken: vi.fn() };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Basic some-token" },
        params: {},
        query: {},
        body: {}
      } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.body.code).toBe("INVALID_AUTH_FORMAT");
      expect(next).not.toHaveBeenCalled();
    });

    it("debe rechazar con 401 si el token después de 'Bearer ' está vacío", async () => {
      const mockAuth: any = { verifyIdToken: vi.fn() };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Bearer    " },
        params: {},
        query: {},
        body: {}
      } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.body.code).toBe("EMPTY_TOKEN");
      expect(next).not.toHaveBeenCalled();
    });

    it("debe rechazar con 401 cuando el token es inválido o no reconocido por Firebase", async () => {
      const mockAuth: any = {
        verifyIdToken: vi.fn().mockRejectedValue({
          code: "auth/invalid-id-token",
          message: "Decoding Firebase ID token failed"
        })
      };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Bearer token_falsificado_o_malformado" },
        params: {},
        query: {},
        body: {}
      } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.body).toEqual({
        success: false,
        error: "Token de autenticación inválido o no reconocido.",
        code: "INVALID_TOKEN"
      });
      expect(req.user).toBeUndefined();
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("Tokens expirados", () => {
    it("debe rechazar con 401 y código TOKEN_EXPIRED cuando el token ha expirado", async () => {
      const mockAuth: any = {
        verifyIdToken: vi.fn().mockRejectedValue({
          code: "auth/id-token-expired",
          message: "Firebase ID token has expired. Get a fresh ID token from your client app."
        })
      };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Bearer token_antiguo_expirado" },
        params: {},
        query: {},
        body: {}
      } as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.body).toEqual({
        success: false,
        error: "La sesión ha expirado. Por favor, inicia sesión nuevamente.",
        code: "TOKEN_EXPIRED"
      });
      expect(req.user).toBeUndefined();
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("Acceso cruzado entre usuarios (Cross-User Access)", () => {
    const authenticatedUserAlice = {
      uid: "user_alice_123",
      email: "alice@example.com"
    };

    it("debe rechazar con 403 cuando un usuario autenticado intenta acceder a la ruta con userId de otro usuario en params", async () => {
      const mockAuth: any = {
        verifyIdToken: vi.fn().mockResolvedValue(authenticatedUserAlice)
      };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Bearer valid_token_for_alice" },
        params: { userId: "user_bob_456" }, // Intento de acceso a Bob
        query: {},
        body: {}
      } as unknown as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.body).toEqual({
        success: false,
        error: "Acceso denegado. No tienes permisos para acceder o modificar recursos de otro usuario.",
        code: "FORBIDDEN_CROSS_USER"
      });
      expect(next).not.toHaveBeenCalled();
    });

    it("debe rechazar con 403 cuando un usuario autenticado envía userId de otro usuario en query params", async () => {
      const mockAuth: any = {
        verifyIdToken: vi.fn().mockResolvedValue(authenticatedUserAlice)
      };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Bearer valid_token_for_alice" },
        params: {},
        query: { userId: "user_bob_456" },
        body: {}
      } as unknown as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.body.code).toBe("FORBIDDEN_CROSS_USER");
      expect(next).not.toHaveBeenCalled();
    });

    it("debe rechazar con 403 cuando un usuario autenticado envía userId de otro usuario en el body", async () => {
      const mockAuth: any = {
        verifyIdToken: vi.fn().mockResolvedValue(authenticatedUserAlice)
      };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Bearer valid_token_for_alice" },
        params: {},
        query: {},
        body: { userId: "user_bob_456" }
      } as unknown as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.body.code).toBe("FORBIDDEN_CROSS_USER");
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("Acceso autorizado y asignación estricta de req.user.uid", () => {
    it("debe autenticar con éxito y asignar req.user.uid con el UID del token", async () => {
      const validDecodedUser = {
        uid: "user_authorized_789",
        email: "climber@alps.org",
        name: "Alpine User"
      };
      const mockAuth: any = {
        verifyIdToken: vi.fn().mockResolvedValue(validDecodedUser)
      };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Bearer valid_token_here" },
        params: {},
        query: {},
        body: {}
      } as unknown as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(req.user).toBeDefined();
      expect(req.user?.uid).toBe("user_authorized_789");
      expect(req.user?.email).toBe("climber@alps.org");
      expect(res.status).not.toHaveBeenCalled();
    });

    it("debe permitir el acceso si el userId proporcionado en params coincide exactamente con el UID autenticado", async () => {
      const validDecodedUser = {
        uid: "user_authorized_789",
        email: "climber@alps.org"
      };
      const mockAuth: any = {
        verifyIdToken: vi.fn().mockResolvedValue(validDecodedUser)
      };
      const middleware = createRequireFirebaseUser(() => mockAuth);

      const req = {
        headers: { authorization: "Bearer valid_token_here" },
        params: { userId: "user_authorized_789" },
        query: {},
        body: {}
      } as unknown as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(req.user?.uid).toBe("user_authorized_789");
    });
  });
});
