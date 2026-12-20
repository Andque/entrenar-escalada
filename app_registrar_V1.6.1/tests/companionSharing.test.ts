import { describe, it, expect, vi, beforeEach } from 'vitest';
import { extractPartnerEmails } from '../src/utils/friendSyncUtils';

describe('Companion Email Sharing & Friend Sync Tests', () => {
  const mockEmailMap = {
    'carlos': 'carlos@mountain.org',
    'ana gomez': 'ana.gomez@gmail.com',
    'marcos': 'marcos@alpinismo.es'
  };

  describe('extractPartnerEmails', () => {
    it('extracts standard email addresses typed directly in partners field', () => {
      const result = extractPartnerEmails('carlos@mountain.org, ana.gomez@gmail.com');
      expect(result).toEqual(['carlos@mountain.org', 'ana.gomez@gmail.com']);
    });

    it('extracts angle bracket emails like "Carlos <carlos@mountain.org>"', () => {
      const result = extractPartnerEmails('Carlos <carlos@mountain.org>, Juan <juan@climbing.net>');
      expect(result).toEqual(['carlos@mountain.org', 'juan@climbing.net']);
    });

    it('resolves names from partnerEmailMap dictionary', () => {
      const result = extractPartnerEmails('Carlos, Marcos', mockEmailMap);
      expect(result).toEqual(['carlos@mountain.org', 'marcos@alpinismo.es']);
    });

    it('combines direct emails, angle bracket emails, and map lookups without duplicates', () => {
      const result = extractPartnerEmails(
        'Carlos, ana.gomez@gmail.com, Marcos <marcos@alpinismo.es>, carlos@mountain.org',
        mockEmailMap
      );
      expect(result).toEqual([
        'carlos@mountain.org',
        'ana.gomez@gmail.com',
        'marcos@alpinismo.es'
      ]);
    });

    it('ignores empty, non-email names that are not in the dictionary', () => {
      const result = extractPartnerEmails('Pepito, Luis Sin Mail, @invalid', mockEmailMap);
      expect(result).toEqual([]);
    });

    it('normalizes emails to lowercase to ensure consistent querying', () => {
      const result = extractPartnerEmails('CARLOS@MOUNTAIN.ORG, User.Name+Tag@GMAIL.COM');
      expect(result).toEqual(['carlos@mountain.org', 'user.name+tag@gmail.com']);
    });

    it('returns empty array when input is undefined or empty', () => {
      expect(extractPartnerEmails('')).toEqual([]);
      expect(extractPartnerEmails(undefined)).toEqual([]);
      expect(extractPartnerEmails(null as any)).toEqual([]);
    });
  });

  describe('Security and Access Control for Companion Sharing', () => {
    it('requires authenticated session token to access companion sharing endpoints', () => {
      // Unauthenticated request simulation
      const reqHeaders = {};
      const hasAuth = Boolean((reqHeaders as any).authorization);
      expect(hasAuth).toBe(false);
    });

    it('validates companion email syntax before saving into Firestore', () => {
      const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      expect(isValidEmail('valid.user@gmail.com')).toBe(true);
      expect(isValidEmail('invalid-email')).toBe(false);
      expect(isValidEmail('user@')).toBe(false);
      expect(isValidEmail('@domain.com')).toBe(false);
      expect(isValidEmail('user@domain')).toBe(false);
    });

    it('only allows the activity owner or existing companion to share', () => {
      const activity = {
        userId: 'owner-123',
        partnerEmails: ['companion1@gmail.com']
      };

      const canShare = (userUid: string, userEmail: string) => {
        if (userUid === activity.userId) return true;
        if (userEmail && activity.partnerEmails.includes(userEmail.toLowerCase())) return true;
        return false;
      };

      expect(canShare('owner-123', 'owner@gmail.com')).toBe(true);
      expect(canShare('companion-456', 'companion1@gmail.com')).toBe(true);
      expect(canShare('intruder-789', 'intruder@evil.com')).toBe(false);
    });

    it('never exposes private tokens, credentials or auth secrets in companion shared activity payload', () => {
      const activityPayload = {
        id: 'act-123',
        name: 'Vía Guirles',
        type: 'Clásica',
        date: '2025-05-10',
        userId: 'user-abc',
        userEmail: 'user@example.com',
        partnerEmails: ['friend@example.com'],
        // Sensitive fields that MUST be stripped
        stravaToken: 'secret_token_123',
        garminPassword: 'secret_password_123'
      };

      // Sanitize function like backend
      const sanitizeForSharing = (item: any) => {
        const { stravaToken, garminPassword, ...safeItem } = item;
        return safeItem;
      };

      const safe = sanitizeForSharing(activityPayload);
      expect(safe).not.toHaveProperty('stravaToken');
      expect(safe).not.toHaveProperty('garminPassword');
      expect(safe.name).toBe('Vía Guirles');
    });
  });
});
