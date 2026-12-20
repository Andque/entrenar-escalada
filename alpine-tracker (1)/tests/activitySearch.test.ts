import { describe, it, expect } from 'vitest';
import { activityMatchesSearch } from '../src/utils/activityUtils';

describe('activityMatchesSearch for Planned Activities', () => {
  const plannedClimbing = {
    id: 'plan-1',
    name: 'Directísima al Naranjo de Bulnes',
    type: 'Clásica',
    status: 'Planned',
    date: '2025-07-20',
    technical: {
      grade: '6a+',
      style: 'En libre',
      rockType: 'Caliza',
      pitches: 12
    },
    location: {
      sector: 'Cara Oeste',
      area: 'Urriellu',
      town: 'Bulnes',
      range: 'Picos de Europa',
      country: 'España'
    },
    comment: 'Llevar juego completo de friends y microfriends. Proyecto de verano.',
    referenceUrl: 'https://enacordados.com/croquis-directisima-urriellu'
  };

  const plannedSport = {
    id: 'plan-2',
    name: 'Gálvez Pascual',
    type: 'Deportiva',
    status: 'Planned',
    technical: {
      grade: '6b',
      rockType: 'Granito'
    },
    location: {
      sector: 'El Yelmo',
      area: 'Pedriza',
      town: 'Manzanares el Real',
      range: 'Sierra de Guadarrama',
      country: 'España'
    },
    comment: 'Llevar 14 cintas y cuerda de 80m. Placa técnica adherencia pura.'
  };

  const plannedMountaineering = {
    id: 'plan-3',
    name: 'Arista de los Murciélagos',
    type: 'Alpinismo',
    status: 'Planned',
    date: '2025-09-15',
    technical: {
      grade: 'D+',
      rockType: 'Granito'
    },
    location: {
      sector: 'Aspe',
      area: 'Valle de Aísa',
      range: 'Pirineos',
      country: 'España'
    },
    comment: 'Crampones, piolet y material de autoprotección.'
  };

  const plannedSki = {
    id: 'plan-4',
    name: 'Circular al Pico Aneto',
    type: 'Esquí de travesía',
    status: 'Planned',
    location: {
      sector: 'Aneto - Maladeta',
      area: 'Benasque',
      range: 'Pirineos',
      country: 'España'
    },
    comment: 'Salida desde La Besurta. Cuchillas y crampones imprescindibles.'
  };

  it('matches basic names and accents', () => {
    expect(activityMatchesSearch(plannedClimbing, 'directisima')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'directísima')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'naranjo')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'galvez')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'gálvez')).toBe(true);
    expect(activityMatchesSearch(plannedMountaineering, 'murcielagos')).toBe(true);
    expect(activityMatchesSearch(plannedMountaineering, 'murciélagos')).toBe(true);
  });

  it('matches location fields (sector, area, range, town, country)', () => {
    expect(activityMatchesSearch(plannedClimbing, 'cara oeste')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'urriellu')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'bulnes')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'picos de europa')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'yelmo')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'pedriza')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'manzanares')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'guadarrama')).toBe(true);
    expect(activityMatchesSearch(plannedSki, 'benasque')).toBe(true);
    expect(activityMatchesSearch(plannedSki, 'aneto')).toBe(true);
  });

  it('matches natural queries with articles, prepositions and stop words', () => {
    // "la pedriza" when area is "Pedriza"
    expect(activityMatchesSearch(plannedSport, 'la pedriza')).toBe(true);
    // "el yelmo"
    expect(activityMatchesSearch(plannedSport, 'el yelmo')).toBe(true);
    // "en la pedriza"
    expect(activityMatchesSearch(plannedSport, 'galvez en la pedriza')).toBe(true);
    // "al urriellu"
    expect(activityMatchesSearch(plannedClimbing, 'directisima al urriellu')).toBe(true);
    // "de los picos de europa"
    expect(activityMatchesSearch(plannedClimbing, 'directisima en picos de europa')).toBe(true);
    // "en benasque"
    expect(activityMatchesSearch(plannedSki, 'aneto en benasque')).toBe(true);
  });

  it('matches domain keywords (sector, zona, proyecto, croquis, via)', () => {
    // Searching for sector + name
    expect(activityMatchesSearch(plannedSport, 'sector yelmo')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'sector el yelmo')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'sector cara oeste')).toBe(true);

    // Searching for via / proyecto
    expect(activityMatchesSearch(plannedClimbing, 'via directisima')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'proyecto directisima')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'proyecto pedriza')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'proyecto')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'planeado')).toBe(true);

    // Searching for croquis / topo
    expect(activityMatchesSearch(plannedClimbing, 'croquis')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'croquis urriellu')).toBe(true);
  });

  it('matches activity type synonyms and translations', () => {
    // Clásica -> trad, clásica, escalada clasica
    expect(activityMatchesSearch(plannedClimbing, 'clasica')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'clásica')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'trad')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'escalada clasica')).toBe(true);

    // Deportiva -> sport, deportiva, escalada deportiva
    expect(activityMatchesSearch(plannedSport, 'deportiva')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'sport')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'escalada deportiva')).toBe(true);

    // Alpinismo -> alpinism, montañismo
    expect(activityMatchesSearch(plannedMountaineering, 'alpinismo')).toBe(true);
    expect(activityMatchesSearch(plannedMountaineering, 'alpinism')).toBe(true);

    // Esquí de travesía -> skimo, travesia, esqui
    expect(activityMatchesSearch(plannedSki, 'skimo')).toBe(true);
    expect(activityMatchesSearch(plannedSki, 'travesia')).toBe(true);
    expect(activityMatchesSearch(plannedSki, 'esqui')).toBe(true);
  });

  it('matches technical grades and attributes accurately', () => {
    expect(activityMatchesSearch(plannedClimbing, '6a+')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, '6a')).toBe(true);
    expect(activityMatchesSearch(plannedSport, '6b')).toBe(true);
    expect(activityMatchesSearch(plannedMountaineering, 'D+')).toBe(true);

    // 6a+ query should NOT match an activity that is only 6b
    expect(activityMatchesSearch(plannedSport, '6a+')).toBe(false);
  });

  it('matches comments and notes content', () => {
    expect(activityMatchesSearch(plannedClimbing, 'friends')).toBe(true);
    expect(activityMatchesSearch(plannedClimbing, 'microfriends')).toBe(true);
    expect(activityMatchesSearch(plannedSport, 'adherencia')).toBe(true);
    expect(activityMatchesSearch(plannedMountaineering, 'crampones')).toBe(true);
    expect(activityMatchesSearch(plannedSki, 'cuchillas')).toBe(true);
  });

  it('handles typos with fuzzy matching', () => {
    expect(activityMatchesSearch(plannedSport, 'pedrzia')).toBe(true); // pedriza typo
    expect(activityMatchesSearch(plannedSport, 'galbes')).toBe(true); // galvez typo
    expect(activityMatchesSearch(plannedClimbing, 'urriello')).toBe(true); // urriellu typo
  });

  it('returns false when no fields match', () => {
    expect(activityMatchesSearch(plannedClimbing, 'montserrat')).toBe(false);
    expect(activityMatchesSearch(plannedSport, 'chulilla')).toBe(false);
    expect(activityMatchesSearch(plannedSki, 'marbella')).toBe(false);
  });
});
