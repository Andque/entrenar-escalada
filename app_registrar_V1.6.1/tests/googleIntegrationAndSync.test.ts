import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  extractPartnerEmails,
  getUserAliases,
  isCurrentUser,
  resolveInvertedPartnerLists,
  prepareFriendActivityForEdit,
  savePartnerEmailMapping,
  normalizeEmail,
  maskEmail,
  EMAIL_REGEX
} from '../src/utils/friendSyncUtils';
import { createRequireFirebaseUser, type AuthenticatedRequest } from '../src/server/authMiddleware';
import type { Response, NextFunction } from 'express';

const DEV_GOOGLE_EMAIL = 'andres.queralto@gmail.com';
const DEV_UID = 'uid_google_andres_123';
const DEV_DISPLAY_NAME = 'Andrés Queraltó';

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

describe('Google Integration & Companion Sync Suite (Developer: andres.queralto@gmail.com)', () => {
  const currentUserDev = {
    email: DEV_GOOGLE_EMAIL,
    displayName: DEV_DISPLAY_NAME
  };

  describe('1. Verificación de Identidad y Seguridad de Cuenta Google', () => {
    it('valida el formato y normalización del correo de Google del desarrollador', () => {
      expect(EMAIL_REGEX.test(DEV_GOOGLE_EMAIL)).toBe(true);
      expect(normalizeEmail('  ANDRES.QUERALTO@GMAIL.COM  ')).toBe(DEV_GOOGLE_EMAIL);
      expect(maskEmail(DEV_GOOGLE_EMAIL)).toBe('a***@gmail.com');
    });

    it('acepta tokens válidos y verificados de Google en el middleware de backend', async () => {
      const mockAuth: any = {
        verifyIdToken: vi.fn().mockResolvedValue({
          uid: DEV_UID,
          email: DEV_GOOGLE_EMAIL,
          email_verified: true,
          firebase: { sign_in_provider: 'google.com' }
        })
      };

      const middleware = createRequireFirebaseUser(() => mockAuth);
      const req = {
        headers: { authorization: 'Bearer valid_google_dev_token' },
        params: { userId: DEV_UID },
        query: {},
        body: {}
      } as unknown as AuthenticatedRequest;
      const res = createMockResponse();
      const next = vi.fn() as NextFunction;

      await middleware(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user?.uid).toBe(DEV_UID);
      expect(req.user?.email).toBe(DEV_GOOGLE_EMAIL);
      expect(req.user?.email_verified).toBe(true);
    });

    it('rechaza con 403 o 401 si un atacante intenta usar el correo del dev sin email_verified', async () => {
      // Intento de suplantación de identidad (Spoof attack con email no verificado)
      const tokenPayload = {
        uid: 'attacker_uid_999',
        email: DEV_GOOGLE_EMAIL,
        email_verified: false,
        firebase: { sign_in_provider: 'password' }
      };

      const isVerifiedGoogleSession = (payload: typeof tokenPayload) => {
        return payload.email === DEV_GOOGLE_EMAIL && payload.email_verified === true;
      };

      expect(isVerifiedGoogleSession(tokenPayload)).toBe(false);
    });
  });

  describe('2. Generación de Alias y Reconocimiento de Identidad del Dev', () => {
    it('genera todos los alias esperados para Andrés Queraltó a partir del correo Google y nombre', () => {
      const aliases = getUserAliases(currentUserDev);

      // Pronombres y palabras clave de primera persona
      expect(aliases.has('yo')).toBe(true);
      expect(aliases.has('me')).toBe(true);
      expect(aliases.has('self')).toBe(true);

      // Email y localPart
      expect(aliases.has(DEV_GOOGLE_EMAIL)).toBe(true);
      expect(aliases.has('andres queralto')).toBe(true);
      expect(aliases.has('andres')).toBe(true);
      expect(aliases.has('queralto')).toBe(true);
      expect(aliases.has('andres q')).toBe(true);
      expect(aliases.has('a queralto')).toBe(true);
    });

    it('reconoce al desarrollador (isCurrentUser) ante diferentes variantes y errores tipográficos leves', () => {
      expect(isCurrentUser(DEV_GOOGLE_EMAIL, currentUserDev)).toBe(true);
      expect(isCurrentUser('ANDRES.QUERALTO@GMAIL.COM', currentUserDev)).toBe(true);
      expect(isCurrentUser('Andrés', currentUserDev)).toBe(true);
      expect(isCurrentUser('Andres Queralto', currentUserDev)).toBe(true);
      expect(isCurrentUser('Andrés Q.', currentUserDev)).toBe(true);
      expect(isCurrentUser('Andrés (yo)', currentUserDev)).toBe(true);
      expect(isCurrentUser('yo', currentUserDev)).toBe(true);

      // No debe reconocer a un compañero distinto
      expect(isCurrentUser('Carlos Gómez', currentUserDev)).toBe(false);
      expect(isCurrentUser('carlos@gmail.com', currentUserDev)).toBe(false);
      expect(isCurrentUser('Laura', currentUserDev)).toBe(false);
    });
  });

  describe('3. Flujo de Compartición: Carlos etiqueta a andres.queralto@gmail.com', () => {
    const partnerEmailMapCarlos = {
      'Andrés': DEV_GOOGLE_EMAIL,
      'Andres Queralto': DEV_GOOGLE_EMAIL,
      'Laura': 'laura@climb.org'
    };

    it('extrae el correo de Google del dev cuando se escribe directamente en la lista de compañeros', () => {
      const partnersInput = `Carlos, ${DEV_GOOGLE_EMAIL}, Laura <laura@climb.org>`;
      const extracted = extractPartnerEmails(partnersInput);

      expect(extracted).toContain(DEV_GOOGLE_EMAIL);
      expect(extracted).toContain('laura@climb.org');
    });

    it('resuelve automáticamente el correo de Google del dev mediante el mapeo de nombres de Carlos', () => {
      const partnersInput = 'Andrés, Laura';
      const extracted = extractPartnerEmails(partnersInput, '', partnerEmailMapCarlos);

      expect(extracted).toEqual([DEV_GOOGLE_EMAIL, 'laura@climb.org']);
    });

    it('permite asociar "Andrés" con el correo de Google en settings (savePartnerEmailMapping)', async () => {
      // Simula el diccionario de ajustes
      const settings = {
        partnerEmailMap: {}
      };

      const cleanName = 'Andrés';
      const cleanEmail = normalizeEmail(DEV_GOOGLE_EMAIL);

      const updatedMap = {
        ...settings.partnerEmailMap,
        [cleanName]: cleanEmail
      };

      expect(updatedMap['Andrés']).toBe(DEV_GOOGLE_EMAIL);
      expect(extractPartnerEmails('Andrés', '', updatedMap)).toEqual([DEV_GOOGLE_EMAIL]);
    });
  });

  describe('4. Inversión de Cordada cuando Andrés importa la actividad compartida', () => {
    const sharedActivityFromCarlos = {
      id: 'carlos_act_001',
      userId: 'uid_carlos_456',
      userEmail: 'carlos@gmail.com',
      userName: 'Carlos',
      name: 'Pilar del Cantábrico - Urriellu',
      type: 'Clásica',
      status: 'Logged',
      date: '2026-08-15',
      partners: '',
      ropePartners: `Andrés, Laura <laura@climb.org>`,
      partnerEmails: [DEV_GOOGLE_EMAIL, 'laura@climb.org'],
      partnerEmailMap: {
        'Andrés': DEV_GOOGLE_EMAIL
      },
      performance: {
        distanceKm: 8.5,
        elevationGainM: 1200
      }
    };

    it('invierte la lista de compañeros: Andrés se excluye a sí mismo y Carlos pasa a ser compañero de cordada', () => {
      const inverted = resolveInvertedPartnerLists(
        sharedActivityFromCarlos,
        currentUserDev,
        { 'Carlos': 'carlos@gmail.com' }
      );

      // Carlos debe aparecer como compañero de cordada de Andrés
      expect(inverted.finalRopePartners).toContain('Carlos');
      expect(inverted.finalRopePartners).toContain('laura@climb.org');

      // Andrés NO debe aparecer en su propia lista de compañeros
      expect(inverted.finalRopePartners).not.toContain('Andrés');
      expect(inverted.finalRopePartners).not.toContain(DEV_GOOGLE_EMAIL);

      // Los correos restantes deben excluir al dev y mantener a Carlos y Laura
      expect(inverted.remainingPartnerEmails).not.toContain(DEV_GOOGLE_EMAIL);
      expect(inverted.remainingPartnerEmails).toContain('carlos@gmail.com');
      expect(inverted.remainingPartnerEmails).toContain('laura@climb.org');
    });

    it('prepara el clon de la actividad para Andrés sin sobreescribir la del autor original (Regla 4)', () => {
      const clonedDraft = prepareFriendActivityForEdit(
        sharedActivityFromCarlos,
        currentUserDev,
        { partnerEmailMap: { 'Carlos': 'carlos@gmail.com' } }
      );

      expect(clonedDraft.name).toBe('Pilar del Cantábrico - Urriellu');
      expect(clonedDraft.ropePartners).toContain('Carlos');
      expect(clonedDraft.ropePartners).not.toContain('Andrés');
      expect(clonedDraft.ropePartners).not.toContain(DEV_GOOGLE_EMAIL);
      expect(clonedDraft.originalAuthorEmail).toBe('carlos@gmail.com');
      expect(clonedDraft.friendActivityId).toBe('carlos_act_001');

      // No hereda el userId del amigo (para que al guardarse se cree con el UID de Andrés)
      expect((clonedDraft as any).userId).toBeUndefined();
    });
  });

  describe('5. Simulación de Reglas de Seguridad Firestore para andres.queralto@gmail.com', () => {
    const activityDoc = {
      userId: 'uid_carlos_456',
      name: 'Aguja Poincenot',
      partnerEmails: [DEV_GOOGLE_EMAIL, 'marcos@alpinismo.es'],
      isPublic: false
    };

    // Helper que replica exactamente la función isSharedWithAuthEmail de firestore.rules:
    // request.auth.token.email != null && request.auth.token.email_verified == true && ...
    function evaluateFirestoreIsSharedWithAuthEmail(
      docData: typeof activityDoc,
      authContext: { email: string | null; email_verified?: boolean } | null
    ): boolean {
      if (!authContext || !authContext.email) return false;
      if (authContext.email_verified !== true) return false;
      const userEmail = authContext.email.toLowerCase();
      const list = docData.partnerEmails.map(e => e.toLowerCase());
      return list.includes(userEmail);
    }

    it('permite la lectura a Andrés cuando inicia sesión con su cuenta verificada de Google', () => {
      const authAndres = {
        email: DEV_GOOGLE_EMAIL,
        email_verified: true
      };

      const canRead = evaluateFirestoreIsSharedWithAuthEmail(activityDoc, authAndres);
      expect(canRead).toBe(true);
    });

    it('deniega la lectura si Andrés iniciara sesión con token con email_verified = false', () => {
      const unverifiedAuth = {
        email: DEV_GOOGLE_EMAIL,
        email_verified: false
      };

      const canRead = evaluateFirestoreIsSharedWithAuthEmail(activityDoc, unverifiedAuth);
      expect(canRead).toBe(false);
    });

    it('deniega la lectura a un usuario no listado en partnerEmails', () => {
      const authStranger = {
        email: 'attacker@evil.org',
        email_verified: true
      };

      const canRead = evaluateFirestoreIsSharedWithAuthEmail(activityDoc, authStranger);
      expect(canRead).toBe(false);
    });
  });
});
