import { describe, it, expect } from 'vitest';

describe('Privacy and Legal Pages Header & Navigation Logic', () => {
  // Helper to determine title and icon matching Layout.tsx logic
  const getHeaderInfo = (pathname: string, language: 'es' | 'en' | 'fr' = 'es') => {
    const isDetail = pathname.startsWith('/activity/') ||
      pathname.startsWith('/log') ||
      pathname.startsWith('/settings') ||
      pathname.startsWith('/gear') ||
      pathname.startsWith('/library') ||
      pathname.startsWith('/privacy') ||
      pathname.startsWith('/terms') ||
      pathname.startsWith('/cookies') ||
      pathname.startsWith('/legal');

    if (!isDetail) {
      return { title: 'Alpine Tracker', icon: 'landscape', isDetail: false };
    }

    if (pathname === '/privacy') {
      return {
        title: language === 'es' ? 'Privacidad' : language === 'fr' ? 'Confidentialité' : 'Privacy',
        icon: 'security',
        isDetail: true,
      };
    }

    if (pathname === '/privacy-policy') {
      return {
        title: language === 'es' ? 'Política de privacidad' : language === 'fr' ? 'Politique de confidentialité' : 'Privacy Policy',
        icon: 'policy',
        isDetail: true,
      };
    }

    if (pathname === '/terms') {
      return {
        title: language === 'es' ? 'Términos de uso' : language === 'fr' ? "Conditions d'utilisation" : 'Terms of Use',
        icon: 'gavel',
        isDetail: true,
      };
    }

    if (pathname === '/cookies') {
      return {
        title: language === 'es' ? 'Cookies y caché' : language === 'fr' ? 'Cookies et cache' : 'Cookies & Cache',
        icon: 'cookie',
        isDetail: true,
      };
    }

    if (pathname === '/legal') {
      return {
        title: language === 'es' ? 'Aviso Legal' : language === 'fr' ? 'Mentions légales' : 'Legal Notice',
        icon: 'contract',
        isDetail: true,
      };
    }

    return { title: 'Detail', icon: 'arrow_back', isDetail: true };
  };

  // Helper to test back navigation destination
  const getBackDestination = (pathname: string, prevPath: string | null, user: boolean = true) => {
    if (prevPath && !prevPath.includes('/login')) {
      return prevPath;
    }
    if (pathname.startsWith('/gear') || pathname.startsWith('/library') || pathname === '/privacy') {
      return '/settings';
    }
    if (
      pathname.startsWith('/privacy-policy') ||
      pathname.startsWith('/terms') ||
      pathname.startsWith('/cookies') ||
      pathname.startsWith('/legal')
    ) {
      return user ? '/privacy' : '/';
    }
    return '/';
  };

  describe('Header Titles and isDetail Status', () => {
    it('sets isDetail to true and displays "Privacidad" for /privacy', () => {
      const header = getHeaderInfo('/privacy', 'es');
      expect(header.isDetail).toBe(true);
      expect(header.title).toBe('Privacidad');
      expect(header.icon).toBe('security');
    });

    it('sets isDetail to true and displays "Política de privacidad" for /privacy-policy', () => {
      const header = getHeaderInfo('/privacy-policy', 'es');
      expect(header.isDetail).toBe(true);
      expect(header.title).toBe('Política de privacidad');
      expect(header.icon).toBe('policy');
    });

    it('sets isDetail to true and displays "Términos de uso" for /terms', () => {
      const header = getHeaderInfo('/terms', 'es');
      expect(header.isDetail).toBe(true);
      expect(header.title).toBe('Términos de uso');
      expect(header.icon).toBe('gavel');
    });

    it('sets isDetail to true and displays "Cookies y caché" for /cookies', () => {
      const header = getHeaderInfo('/cookies', 'es');
      expect(header.isDetail).toBe(true);
      expect(header.title).toBe('Cookies y caché');
      expect(header.icon).toBe('cookie');
    });

    it('supports English and French localization for privacy header', () => {
      expect(getHeaderInfo('/privacy', 'en').title).toBe('Privacy');
      expect(getHeaderInfo('/privacy', 'fr').title).toBe('Confidentialité');
      expect(getHeaderInfo('/privacy-policy', 'en').title).toBe('Privacy Policy');
      expect(getHeaderInfo('/terms', 'en').title).toBe('Terms of Use');
    });

    it('retains default "Alpine Tracker" title for root and dashboard pages', () => {
      const header = getHeaderInfo('/');
      expect(header.isDetail).toBe(false);
      expect(header.title).toBe('Alpine Tracker');
      expect(header.icon).toBe('landscape');
    });
  });

  describe('Back Navigation Logic', () => {
    it('returns to /settings when navigating back from /privacy without previous history', () => {
      const destination = getBackDestination('/privacy', null);
      expect(destination).toBe('/settings');
    });

    it('returns to previous path when available and not login', () => {
      const destination = getBackDestination('/privacy', '/settings?tab=security');
      expect(destination).toBe('/settings?tab=security');
    });

    it('returns to /privacy when navigating back from /terms or /privacy-policy for authenticated user', () => {
      expect(getBackDestination('/terms', null, true)).toBe('/privacy');
      expect(getBackDestination('/privacy-policy', null, true)).toBe('/privacy');
      expect(getBackDestination('/cookies', null, true)).toBe('/privacy');
    });

    it('returns to root for unauthenticated public visitor on /terms or /privacy-policy', () => {
      expect(getBackDestination('/terms', null, false)).toBe('/');
      expect(getBackDestination('/privacy-policy', null, false)).toBe('/');
    });
  });
});
