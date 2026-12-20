// @vitest-environment happy-dom
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { translations } from '../src/i18n/translations';

// 25+ realistic planned activities covering various schools, sectors, towns, municipalities, massifs, countries, comments, and types
const mockActivitiesData = [
  {
    id: 'plan-1',
    name: 'Directísima al Naranjo de Bulnes',
    type: 'Clásica',
    status: 'Planned',
    date: '2025-07-20',
    technical: { grade: '6a+', style: 'En libre', rockType: 'Caliza' },
    location: { sector: 'Cara Oeste', area: 'Urriellu', town: 'Bulnes', range: 'Picos de Europa', country: 'España' },
    comment: 'Llevar friends medianos. Proyecto de verano.',
    referenceUrl: 'https://ejemplo.com/croquis-urriellu'
  },
  {
    id: 'plan-2',
    name: 'Gálvez Pascual',
    type: 'Deportiva',
    status: 'Planned',
    technical: { grade: '6b', rockType: 'Granito' },
    location: { sector: 'El Yelmo', area: 'Pedriza', town: 'Manzanares el Real', range: 'Sierra de Guadarrama', country: 'España' },
    comment: '14 cintas y cuerda de 80m.'
  },
  {
    id: 'plan-3',
    name: 'Espolón de los Franceses',
    type: 'Clásica',
    status: 'Planned',
    technical: { grade: 'V+' },
    location: { sector: 'Peña Vieja', area: 'Picos de Europa', town: 'Camaleño', country: 'España' },
    notes: 'Aproximación por el teleférico de Fuente Dé.'
  },
  {
    id: 'plan-4',
    name: 'Cresta de Salenques Tempestades',
    type: 'Alpinismo',
    status: 'Planned',
    location: { sector: 'Aneto', area: 'Benasque', town: 'Benasque', range: 'Pirineos', country: 'España' },
    comment: 'Gran clásica pirenaica de arista y vivac.'
  },
  {
    id: 'plan-5',
    name: 'Cara Norte del Vignemale',
    type: 'Alpinismo',
    status: 'Planned',
    location: { sector: 'Gaube', area: 'Vignemale', town: 'Cauterets', range: 'Pirineos', country: 'Francia' },
    comment: 'Corredor de Gaube en invierno con piolets técnicos.'
  },
  {
    id: 'plan-6',
    name: 'Vía de la Araña',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'Risco del Pájaro', area: 'La Pedriza', town: 'Manzanares el Real', range: 'Sierra de Guadarrama', country: 'España' },
    comment: 'Travesía mítica en granito.'
  },
  {
    id: 'plan-7',
    name: 'Murciana al Peñón de Ifach',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'Cara Sur', area: 'Peñón de Ifach', town: 'Calpe', range: 'Marina Baixa', country: 'España' },
    comment: 'Vía sobre el mar con gaviotas.'
  },
  {
    id: 'plan-8',
    name: 'Rabada Navarro en Peña Rueba',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'Espolón Sur', area: 'Peña Rueba', town: 'Murillo de Gállego', range: 'Prepirineo', country: 'España' },
    comment: 'Cintas largas y parabolts.'
  },
  {
    id: 'plan-9',
    name: 'Zaratustra en Montrebei',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'Pared de Aragón', area: 'Montrebei', town: 'Pont de Montanyana', range: 'Prepirineo', country: 'España' },
    comment: 'Pared de aventura sin equipamiento fijo.'
  },
  {
    id: 'plan-10',
    name: 'Fiesta de los Biceps en Riglos',
    type: 'Deportiva',
    status: 'Planned',
    location: { sector: 'Mallo Visera', area: 'Mallos de Riglos', town: 'Riglos', range: 'Prepirineo', country: 'España' },
    comment: 'Panzas y bolos de conglomerado desplomado.'
  },
  {
    id: 'plan-11',
    name: 'Toreador en Cuenca',
    type: 'Deportiva',
    status: 'Planned',
    location: { sector: 'Valdecabras', area: 'Cuenca', town: 'Cuenca', range: 'Serranía de Cuenca', country: 'España' },
    comment: 'Regletas netas en caliza gris.'
  },
  {
    id: 'plan-12',
    name: 'Aresta Brucs a l\'Agulla del Frare',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'Agulles', area: 'Montserrat', town: 'El Bruc', range: 'Macizo de Montserrat', country: 'España' },
    comment: 'Escalada en bolos y merlets.'
  },
  {
    id: 'plan-13',
    name: 'Chilam Balam',
    type: 'Deportiva',
    status: 'Planned',
    location: { sector: 'Cueva de Chilam', area: 'Villanueva del Rosario', town: 'Villanueva del Rosario', range: 'Cordillera Bética', country: 'España' },
    comment: 'Resistencia sobre chorreras infinitas.'
  },
  {
    id: 'plan-14',
    name: 'El Silfo en La Pedriza',
    type: 'Bloque',
    status: 'Planned',
    location: { sector: 'El Rodaje', area: 'La Pedriza', town: 'Manzanares el Real', range: 'Sierra de Guadarrama', country: 'España' },
    comment: 'Bloque técnico de adherencia y cantos ínfimos.'
  },
  {
    id: 'plan-15',
    name: 'Pilar del Cantábrico',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'Cara Oeste', area: 'Urriellu', town: 'Bulnes', range: 'Picos de Europa', country: 'España' },
    comment: 'Granito y caliza épica de varios largos.'
  },
  {
    id: 'plan-16',
    name: 'Sur Directa a la Peña Santa',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'Cara Sur', area: 'Peña Santa de Castilla', town: 'Soto de Sajambre', range: 'Picos de Europa', country: 'España' },
    comment: 'Canal estrecha y muros de gotas de agua.'
  },
  {
    id: 'plan-17',
    name: 'The Nose on El Capitan',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'El Capitan', area: 'Yosemite Valley', town: 'Yosemite Village', range: 'Sierra Nevada', country: 'Estados Unidos' },
    comment: 'King Swing y Great Roof en big wall.'
  },
  {
    id: 'plan-18',
    name: 'Supercanaleta en Fitz Roy',
    type: 'Alpinismo',
    status: 'Planned',
    location: { sector: 'Cerro Chaltén', area: 'Fitz Roy', town: 'El Chaltén', range: 'Andes Patagónicos', country: 'Argentina' },
    comment: 'Nieve, hielo y mixto vertical con vientos patagónicos.'
  },
  {
    id: 'plan-19',
    name: 'Cassin a las Grandes Jorasses',
    type: 'Alpinismo',
    status: 'Planned',
    location: { sector: 'Punta Walker', area: 'Grandes Jorasses', town: 'Chamonix', range: 'Macizo del Mont Blanc', country: 'Francia' },
    comment: 'Espolón Walker en la cara norte.'
  },
  {
    id: 'plan-20',
    name: 'Travesía Integral de Galayos',
    type: 'Clásica',
    status: 'Planned',
    location: { sector: 'Torreón de Galayos', area: 'Los Galayos', town: 'El Arenal', range: 'Sierra de Gredos', country: 'España' },
    comment: 'Agujas afiladas de granito de Gredos.'
  },
  {
    id: 'plan-21',
    name: 'Esquí de travesía al Pico Maladeta',
    type: 'Esquí de travesía',
    status: 'Planned',
    location: { sector: 'Corredor de la Rimaya', area: 'Macizo de la Maladeta', town: 'Benasque', range: 'Pirineos', country: 'España' },
    comment: 'Ascensión con pieles de foca y crampones en la rimaya.'
  },
  {
    id: 'plan-22',
    name: 'Sendero Circular de Ordesa y Cola de Caballo',
    type: 'Andar',
    status: 'Planned',
    location: { sector: 'Cañón de Ordesa', area: 'Parque Nacional de Ordesa', town: 'Torla', range: 'Pirineos', country: 'España' },
    comment: 'Faja de Pelay y vistas del valle.'
  },
  {
    id: 'plan-23',
    name: 'Kalliste en Siurana',
    type: 'Deportiva',
    status: 'Planned',
    location: { sector: 'El Pati', area: 'Siurana', town: 'Cornudella de Montsant', range: 'Priorat', country: 'España' },
    comment: 'Largo desplome en roca caliza de resistencia pura.'
  },
  {
    id: 'plan-24',
    name: 'Papagayo en Albarracín',
    type: 'Bloque',
    status: 'Planned',
    location: { sector: 'Arrastradero', area: 'Albarracín', town: 'Albarracín', range: 'Sierra de Albarracín', country: 'España' },
    comment: 'Arenisca roja con romos característicos.'
  },
  {
    id: 'plan-25',
    name: 'Vía Ferrata Regina de Oliana',
    type: 'Other',
    status: 'Planned',
    location: { sector: 'Roca de la Regina', area: 'Oliana', town: 'Oliana', range: 'Prepirineo', country: 'España' },
    comment: 'Puentes tibetanos y grapas atléticas sobre el embalse.'
  }
];

vi.mock('react-router-dom', () => ({
  Link: ({ children, to, onClick }: any) => <a href={to} onClick={onClick}>{children}</a>,
  useNavigate: () => vi.fn()
}));

vi.mock('../src/contexts/LanguageContext', () => ({
  useLanguage: () => ({
    language: 'es',
    t: (key: string, defaultVal?: string) => {
      return (translations.es as any)[key] || defaultVal || key;
    }
  })
}));

vi.mock('../src/contexts/ActivitiesContext', () => ({
  useActivities: () => ({
    activities: mockActivitiesData,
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
  LayersControl: ({ children }: any) => <div>{children}</div>
}));

import Planned from '../src/pages/Planned';

function setInputValue(input: HTMLInputElement, value: string) {
  const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set;
  nativeInputValueSetter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Planned Search & Filter System (>20 Activities Dataset)', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    sessionStorage.clear();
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
    sessionStorage.clear();
  });

  it('1. Displays the real translated placeholder: "Buscar proyecto, escuela, sector o vía..."', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;
    expect(searchInput).toBeTruthy();
    expect(searchInput.placeholder).toBe('Buscar proyecto, escuela, sector o vía...');
    expect(searchInput.placeholder).not.toBe('searchPlaceholder');
  });

  it('2. Renders initial list (first 20 of >20 activities) and shows "Cargar más" button', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    // Check first few activities
    expect(container!.textContent).toContain('Directísima al Naranjo de Bulnes');
    expect(container!.textContent).toContain('Gálvez Pascual');
    expect(container!.textContent).toContain('Cassin a las Grandes Jorasses');

    // 25 items total, page limit is 20 -> "Cargar más" button is present
    const buttons = Array.from(container!.querySelectorAll('button'));
    const loadMoreBtn = buttons.find(b => b.textContent?.includes('Cargar más'));
    expect(loadMoreBtn).toBeTruthy();

    // Clicking "Cargar más" reveals the 21st+ activities
    await act(async () => {
      loadMoreBtn?.click();
    });

    expect(container!.textContent).toContain('Esquí de travesía al Pico Maladeta');
    expect(container!.textContent).toContain('Sendero Circular de Ordesa');
    expect(container!.textContent).toContain('Kalliste en Siurana');
    expect(container!.textContent).toContain('Vía Ferrata Regina de Oliana');
  });

  it('3. Searches by activity name (e.g. "Gálvez", "The Nose", "Salenques")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'Gálvez');
    });

    expect(container!.textContent).toContain('Gálvez Pascual');
    expect(container!.textContent).not.toContain('Directísima al Naranjo de Bulnes');
    expect(container!.textContent).not.toContain('Cassin a las Grandes Jorasses');

    await act(async () => {
      setInputValue(searchInput, 'Salenques');
    });

    expect(container!.textContent).toContain('Cresta de Salenques Tempestades');
    expect(container!.textContent).not.toContain('Gálvez Pascual');
  });

  it('4. Searches by escuela / crag (e.g. "Pedriza", "Siurana", "Urriellu", "Albarracín")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'Siurana');
    });

    expect(container!.textContent).toContain('Kalliste en Siurana');
    expect(container!.textContent).not.toContain('Gálvez Pascual');

    await act(async () => {
      setInputValue(searchInput, 'Albarracín');
    });

    expect(container!.textContent).toContain('Papagayo en Albarracín');
  });

  it('5. Searches by sector (e.g. "El Yelmo", "Cara Oeste", "Pared de Aragón", "Arrastradero")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'Arrastradero');
    });

    expect(container!.textContent).toContain('Papagayo en Albarracín');
    expect(container!.textContent).not.toContain('Kalliste en Siurana');

    await act(async () => {
      setInputValue(searchInput, 'Pared de Aragón');
    });

    expect(container!.textContent).toContain('Zaratustra en Montrebei');
  });

  it('6. Searches by pueblo / town (e.g. "Manzanares el Real", "Benasque", "Cauterets", "Chamonix")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'Benasque');
    });

    expect(container!.textContent).toContain('Cresta de Salenques Tempestades');
    expect(container!.textContent).toContain('Esquí de travesía al Pico Maladeta');
    expect(container!.textContent).not.toContain('Gálvez Pascual');

    await act(async () => {
      setInputValue(searchInput, 'Chamonix');
    });

    expect(container!.textContent).toContain('Cassin a las Grandes Jorasses');
  });

  it('7. Searches by municipio / macizo / cordillera (e.g. "Guadarrama", "Picos de Europa", "Pirineos", "Gredos")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'Sierra de Gredos');
    });

    expect(container!.textContent).toContain('Travesía Integral de Galayos');
    expect(container!.textContent).not.toContain('Kalliste en Siurana');

    await act(async () => {
      setInputValue(searchInput, 'Guadarrama');
    });

    expect(container!.textContent).toContain('Gálvez Pascual');
    expect(container!.textContent).toContain('Vía de la Araña');
    expect(container!.textContent).toContain('El Silfo en La Pedriza');
  });

  it('8. Searches by country (e.g. "Francia", "Argentina", "Estados Unidos")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'Argentina');
    });

    expect(container!.textContent).toContain('Supercanaleta en Fitz Roy');
    expect(container!.textContent).not.toContain('Gálvez Pascual');

    await act(async () => {
      setInputValue(searchInput, 'Francia');
    });

    expect(container!.textContent).toContain('Cara Norte del Vignemale');
    expect(container!.textContent).toContain('Cassin a las Grandes Jorasses');
  });

  it('9. Searches by comment / notes (e.g. "friends medianos", "gaviotas", "regletas")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'gaviotas');
    });

    expect(container!.textContent).toContain('Murciana al Peñón de Ifach');
    expect(container!.textContent).not.toContain('Gálvez Pascual');

    await act(async () => {
      setInputValue(searchInput, 'friends medianos');
    });

    expect(container!.textContent).toContain('Directísima al Naranjo de Bulnes');
  });

  it('10. Searches by activity type and synonyms (e.g. "Alpinismo", "Esquí de travesía", "Bloque")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'Bloque');
    });

    expect(container!.textContent).toContain('El Silfo en La Pedriza');
    expect(container!.textContent).toContain('Papagayo en Albarracín');
    expect(container!.textContent).not.toContain('Gálvez Pascual');

    await act(async () => {
      setInputValue(searchInput, 'Esquí de travesía');
    });

    expect(container!.textContent).toContain('Esquí de travesía al Pico Maladeta');
  });

  it('11. Handles normalization: tildes, uppercase, spaces and articles ("la Pedriza", "el Yelmo", "sector Cara Oeste")', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    // Search with article "la Pedriza" and extra spaces
    await act(async () => {
      setInputValue(searchInput, '   la   Pedriza  ');
    });

    expect(container!.textContent).toContain('Gálvez Pascual');
    expect(container!.textContent).toContain('Vía de la Araña');
    expect(container!.textContent).toContain('El Silfo en La Pedriza');
    expect(container!.textContent).not.toContain('Supercanaleta en Fitz Roy');

    // Search with article "el Yelmo"
    await act(async () => {
      setInputValue(searchInput, 'el Yelmo');
    });

    expect(container!.textContent).toContain('Gálvez Pascual');
    expect(container!.textContent).not.toContain('Directísima al Naranjo de Bulnes');

    // Search "sector Cara Oeste"
    await act(async () => {
      setInputValue(searchInput, 'sector Cara Oeste');
    });

    expect(container!.textContent).toContain('Directísima al Naranjo de Bulnes');
    expect(container!.textContent).toContain('Pilar del Cantábrico');
    expect(container!.textContent).not.toContain('Gálvez Pascual');

    // Search without tilde "Benasque" vs "Pirineos"
    await act(async () => {
      setInputValue(searchInput, 'picos de europa');
    });

    expect(container!.textContent).toContain('Directísima al Naranjo de Bulnes');
    expect(container!.textContent).toContain('Espolón de los Franceses');
    expect(container!.textContent).toContain('Pilar del Cantábrico');
    expect(container!.textContent).toContain('Sur Directa a la Peña Santa');
  });

  it('12. Clear search button resets search, clears sessionStorage, and resets pagination', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'Riglos');
    });

    expect(container!.textContent).toContain('Fiesta de los Biceps en Riglos');
    expect(container!.textContent).not.toContain('Gálvez Pascual');
    expect(sessionStorage.getItem('planned-filterSearch')).toBe('Riglos');

    // Clear search button is visible
    const clearBtn = container!.querySelector('#btn-clear-planned-search') as HTMLButtonElement;
    expect(clearBtn).toBeTruthy();

    await act(async () => {
      clearBtn.click();
    });

    expect(searchInput.value).toBe('');
    expect(sessionStorage.getItem('planned-filterSearch')).toBeNull();
    expect(container!.textContent).toContain('Directísima al Naranjo de Bulnes');
    expect(container!.textContent).toContain('Gálvez Pascual');
  });

  it('13. Empty search results display clear filters button to restore all items', async () => {
    await act(async () => {
      root!.render(<Planned />);
    });

    const searchInput = container!.querySelector('#planned-search-input') as HTMLInputElement;

    await act(async () => {
      setInputValue(searchInput, 'inexistenteproyectoxzy999');
    });

    expect(container!.textContent).toContain('No hay actividades planeadas');

    const resetEmptyBtn = container!.querySelector('#btn-reset-filters-empty') as HTMLButtonElement;
    expect(resetEmptyBtn).toBeTruthy();

    await act(async () => {
      resetEmptyBtn.click();
    });

    expect(searchInput.value).toBe('');
    expect(container!.textContent).toContain('Directísima al Naranjo de Bulnes');
  });
});
