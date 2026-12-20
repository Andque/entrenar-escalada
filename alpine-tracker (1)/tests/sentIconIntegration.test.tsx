// @vitest-environment happy-dom
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { isValidSent } from '../src/constants/activityTypes';
import { translations } from '../src/i18n/translations';

describe('isValidSent unit tests', () => {
  it('returns true for valid send types in different casings', () => {
    expect(isValidSent('redpoint')).toBe(true);
    expect(isValidSent('Redpoint')).toBe(true);
    expect(isValidSent('REDPOINT')).toBe(true);
    expect(isValidSent('pinkpoint')).toBe(true);
    expect(isValidSent('flash')).toBe(true);
    expect(isValidSent('Flash')).toBe(true);
    expect(isValidSent('onsight')).toBe(true);
    expect(isValidSent('Onsight')).toBe(true);
    expect(isValidSent('a vista')).toBe(true);
  });

  it('returns false for empty, hyphen, null, undefined, and non-send markers', () => {
    expect(isValidSent('-')).toBe(false);
    expect(isValidSent(' - ')).toBe(false);
    expect(isValidSent('')).toBe(false);
    expect(isValidSent('   ')).toBe(false);
    expect(isValidSent(null)).toBe(false);
    expect(isValidSent(undefined)).toBe(false);
    expect(isValidSent('null')).toBe(false);
    expect(isValidSent('undefined')).toBe(false);
    expect(isValidSent('no')).toBe(false);
  });
});

const mockActivities = [
  {
    id: 'act-redpoint',
    name: 'Vía del Redpoint',
    type: 'Deportiva',
    status: 'Logged',
    date: '2025-06-10',
    technical: { grade: '7a', sent: 'redpoint' },
    location: { area: 'Siurana', sector: 'El Pati' }
  },
  {
    id: 'act-onsight',
    name: 'Vía Onsight',
    type: 'Clásica',
    status: 'Logged',
    date: '2025-06-11',
    technical: { grade: '6b+', sent: 'onsight' },
    location: { area: 'Pedriza', sector: 'El Yelmo' }
  },
  {
    id: 'act-flash',
    name: 'Bloque Flash',
    type: 'Bloque',
    status: 'Logged',
    date: '2025-06-12',
    technical: { grade: '7A+', sent: 'flash' },
    location: { area: 'Albarracín', sector: 'Arrastradero' }
  },
  {
    id: 'act-pinkpoint',
    name: 'Vía Pinkpoint',
    type: 'Deportiva',
    status: 'Logged',
    date: '2025-06-13',
    technical: { grade: '8a', sent: 'pinkpoint' },
    location: { area: 'Cuenca', sector: 'Valdecabras' }
  },
  {
    id: 'act-no-sent-hyphen',
    name: 'Intento Fallido Guión',
    type: 'Deportiva',
    status: 'Logged',
    date: '2025-06-14',
    technical: { grade: '7b', sent: '-' },
    location: { area: 'Margalef' }
  },
  {
    id: 'act-no-sent-empty',
    name: 'Intento Sin Datos',
    type: 'Deportiva',
    status: 'Logged',
    date: '2025-06-15',
    technical: { grade: '6c', sent: '' },
    location: { area: 'Margalef' }
  },
  {
    id: 'act-no-sent-null',
    name: 'Intento Nulo',
    type: 'Deportiva',
    status: 'Logged',
    date: '2025-06-16',
    technical: { grade: '6a', sent: null },
    location: { area: 'Chulilla' }
  },
  {
    id: 'act-no-tech',
    name: 'Paseo por el bosque',
    type: 'Andar',
    status: 'Logged',
    date: '2025-06-17',
    location: { area: 'Guadarrama' }
  }
];

const mockNavigate = vi.fn();
const mockSearchParams = new URLSearchParams();
const mockSetSearchParams = vi.fn();
const mockTuple = [mockSearchParams, mockSetSearchParams];

vi.mock('react-router-dom', () => ({
  Link: ({ children, to, onClick, className, 'aria-label': ariaLabel, title }: any) => (
    <a href={to} onClick={onClick} className={className} aria-label={ariaLabel} title={title}>
      {children}
    </a>
  ),
  useNavigate: () => mockNavigate,
  useSearchParams: () => mockTuple
}));

vi.mock('../src/contexts/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'es',
    t: (key: string, defaultVal?: string) => (translations.es as any)[key] || defaultVal || key
  })
}));

vi.mock('../src/contexts/ActivitiesContext', () => ({
  useActivities: () => ({
    activities: mockActivities,
    loading: false,
    settings: { customColors: {} }
  })
}));

vi.mock('../src/utils/haptics', () => ({
  triggerImpact: vi.fn(),
  ImpactStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' }
}));

vi.mock('../src/components/SafeImage', () => ({
  SafeImage: ({ src, alt, className }: any) => <img src={src} alt={alt} className={className} />
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: any) => <div>{children}</div>,
  TileLayer: () => <div />,
  Marker: () => <div />,
  Popup: ({ children }: any) => <div>{children}</div>,
  useMap: () => ({ fitBounds: vi.fn(), setView: vi.fn() }),
  LayersControl: ({ children }: any) => <div>{children}</div>
}));

vi.mock('react-leaflet-cluster', () => ({
  default: ({ children }: any) => <div>{children}</div>
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    button: ({ children, ...props }: any) => <button {...props}>{children}</button>,
    span: ({ children, ...props }: any) => <span {...props}>{children}</span>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

import Dashboard from '../src/pages/Dashboard';

describe('Dashboard Activity Cards - Discreet Sent Icon beside Grade', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
  });

  it('renders check_circle icon beside grade for sent activities (redpoint, onsight, flash, pinkpoint)', async () => {
    await act(async () => {
      root!.render(<Dashboard />);
    });

    const checkIcons = container!.querySelectorAll('.material-symbols-outlined');
    const sentIcons = Array.from(checkIcons).filter(icon => 
      icon.textContent?.trim() === 'check_circle' && 
      icon.getAttribute('aria-label')?.startsWith('Actividad encadenada:')
    );

    // 4 activities with valid sent: redpoint, onsight, flash, pinkpoint
    expect(sentIcons.length).toBe(4);

    // Verify aria-labels
    const ariaLabels = sentIcons.map(icon => icon.getAttribute('aria-label'));
    expect(ariaLabels).toContain('Actividad encadenada: redpoint');
    expect(ariaLabels).toContain('Actividad encadenada: onsight');
    expect(ariaLabels).toContain('Actividad encadenada: flash');
    expect(ariaLabels).toContain('Actividad encadenada: pinkpoint');
  });

  it('does NOT render sent icon for hyphen (-), empty, null or missing sent', async () => {
    await act(async () => {
      root!.render(<Dashboard />);
    });

    // Verify hyphen, empty, null cards do not have check_circle icon
    const links = Array.from(container!.querySelectorAll('a'));
    const hyphenCard = links.find(l => l.textContent?.includes('Intento Fallido Guión'));
    expect(hyphenCard).toBeTruthy();
    expect(hyphenCard?.textContent).toContain('7b');
    const hyphenCheck = hyphenCard?.querySelector('[aria-label^="Actividad encadenada:"]');
    expect(hyphenCheck).toBeNull();

    const emptyCard = links.find(l => l.textContent?.includes('Intento Sin Datos'));
    expect(emptyCard).toBeTruthy();
    expect(emptyCard?.textContent).toContain('6c');
    const emptyCheck = emptyCard?.querySelector('[aria-label^="Actividad encadenada:"]');
    expect(emptyCheck).toBeNull();

    const nullCard = links.find(l => l.textContent?.includes('Intento Nulo'));
    expect(nullCard).toBeTruthy();
    expect(nullCard?.textContent).toContain('6a');
    const nullCheck = nullCard?.querySelector('[aria-label^="Actividad encadenada:"]');
    expect(nullCheck).toBeNull();
  });

  it('does NOT display any raw text like "Encadene", "Redpoint", "A vista", "Flash" in the card badge', async () => {
    await act(async () => {
      root!.render(<Dashboard />);
    });

    // Check that inside the grade badge itself, there is only the grade and the icon
    const gradeBadges = container!.querySelectorAll('.bg-background\\/90');
    gradeBadges.forEach(badge => {
      const text = badge.textContent || '';
      expect(text).not.toMatch(/encadene/i);
      expect(text).not.toMatch(/redpoint/i);
      expect(text).not.toMatch(/pinkpoint/i);
      expect(text).not.toMatch(/flash/i);
      expect(text).not.toMatch(/onsight/i);
      expect(text).not.toMatch(/a vista/i);
    });
  });
});
