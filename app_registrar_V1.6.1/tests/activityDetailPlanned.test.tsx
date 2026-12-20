// @vitest-environment happy-dom
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

// Mock offlineImageStore before importing ActivityDetail
vi.mock('../src/utils/offlineImageStore', () => ({
  initOfflineImageStore: vi.fn(),
  getOfflineImage: vi.fn(),
  setOfflineImage: vi.fn(),
  deleteOfflineImage: vi.fn(),
  clearOfflineImageStore: vi.fn(),
}));

import ActivityDetail from '../src/pages/ActivityDetail';

// Hoisted mocks
const { mockParams, mockActivity } = vi.hoisted(() => ({
  mockParams: { id: 'planned_activity_123' },
  mockActivity: {
    current: {
      id: 'planned_activity_123',
      name: 'Pilar del Cantábrico',
      type: 'Clásica',
      status: 'Planned',
      date: '',
      userId: 'user_1',
      location: { country: 'España', area: 'Picos de Europa' },
    } as any,
  },
}));

vi.mock('react-router-dom', () => ({
  useParams: () => mockParams,
  useNavigate: () => vi.fn(),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  Link: ({ children, to }: any) => <a href={to}>{children}</a>,
}));

vi.mock('../src/contexts/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'es',
    t: (key: string) => {
      const dict: Record<string, string> = {
        planned: 'Planeado',
        unknownDate: 'Fecha desconocida',
        delete: 'Eliminar',
        edit: 'Editar',
        partners: 'Compañeros',
        basicInfo: 'Información básica',
      };
      return dict[key] || key;
    },
  }),
}));

vi.mock('../src/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { uid: 'user_1' },
    authReady: true,
  }),
}));

vi.mock('../src/contexts/ActivitiesContext', () => ({
  useActivities: () => ({
    activities: [mockActivity.current],
    allActivities: [mockActivity.current],
    loading: false,
  }),
}));

vi.mock('../src/firebase', () => ({
  db: {},
  auth: { currentUser: { uid: 'user_1' } },
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn().mockImplementation(() => Promise.resolve({
    exists: () => true,
    data: () => mockActivity.current,
  })),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn().mockResolvedValue({ docs: [] }),
  writeBatch: vi.fn(),
  increment: vi.fn(),
}));

vi.mock('../src/utils/cloudinary', () => ({
  deleteFromCloudinary: vi.fn(),
  getOptimizedCloudinaryUrl: vi.fn((url) => url),
}));

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: any) => <div>{children}</div>,
  TileLayer: () => <div />,
  Marker: () => <div />,
  LayersControl: ({ children }: any) => <div>{children}</div>,
  useMap: () => ({}),
  Polyline: () => <div />,
  Tooltip: () => <div />,
  CircleMarker: () => <div />,
}));

vi.mock('leaflet', () => ({
  default: {
    icon: vi.fn().mockReturnValue({}),
  },
}));

vi.mock('motion/react', () => ({
  motion: {
    div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));

describe('ActivityDetail Planned Activity Date and Status Badges', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('does NOT duplicate the "Planeado" text or icon when planned activity has no date', async () => {
    mockActivity.current = {
      id: 'planned_activity_123',
      name: 'Directísima al Urriellu',
      type: 'Clásica',
      status: 'Planned',
      date: '',
      userId: 'user_1',
    };

    await act(async () => {
      root.render(<ActivityDetail />);
    });
    // Wait for async state updates and effect
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const html = container.innerHTML;

    // Count occurrences of "Planeado" in the output
    const matches = html.match(/Planeado/g) || [];
    // Should appear exactly once in the status badge, NOT in the date pill
    expect(matches.length).toBe(1);

    // Event upcoming icon must be present once for the Planned badge
    expect(html).toContain('event_upcoming');

    // Calendar today icon should NOT be rendered when no date exists
    expect(html).not.toContain('calendar_today');
  });

  it('hides the date pill and shows only the planned badge for planned activities even if a date string is present', async () => {
    mockActivity.current = {
      id: 'planned_activity_123',
      name: 'Directísima al Urriellu',
      type: 'Clásica',
      status: 'Planned',
      date: '2026-10-15',
      userId: 'user_1',
    };

    await act(async () => {
      root.render(<ActivityDetail />);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const html = container.innerHTML;

    // Count occurrences of "Planeado"
    const matches = html.match(/Planeado/g) || [];
    expect(matches.length).toBe(1);

    // Planned activities intentionally do NOT show a date pill
    expect(html).not.toContain('15/10/2026');
    expect(html).not.toContain('calendar_today');

    // Planned status badge must be present with event_upcoming icon
    expect(html).toContain('event_upcoming');
  });

  it('renders logged activity date and does NOT show the planned badge', async () => {
    mockParams.id = 'logged_activity_456';
    mockActivity.current = {
      id: 'logged_activity_456',
      name: 'Espolón de los Franceses',
      type: 'Alpinismo',
      status: 'Logged',
      date: '2026-08-10',
      userId: 'user_1',
    };

    await act(async () => {
      root.render(<ActivityDetail />);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const html = container.innerHTML;

    // Planned badge should NOT appear
    expect(html).not.toContain('Planeado');
    expect(html).not.toContain('event_upcoming');

    // Date pill should be rendered
    expect(html).toContain('10/08/2026');
    expect(html).toContain('calendar_today');
  });
});
