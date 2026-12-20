import { describe, it, expect } from 'vitest';
import { 
  activityMatchesSearch, 
  extractCompanionsFromActivities, 
  extractZonesFromActivities, 
  extractYearsFromActivities,
  getActivityIsoDate
} from '../src/utils/activityUtils';

describe('Global Combined Search', () => {
  const mockActivities = [
    {
      id: '1',
      name: 'Pilar Cordier al Grand Charmoz',
      location: 'Chamonix, Mont Blanc',
      partners: 'David, Marc',
      date: '2024-07-20',
      type: 'Clásica',
      technical: { pitches: 12, grade: '6b' }
    },
    {
      id: '2',
      name: 'Espolón de los Elegidos',
      location: 'Riglos',
      partners: 'David',
      date: '2023-05-15',
      type: 'Clásica',
      technical: { pitches: 8, grade: '6a+' }
    },
    {
      id: '3',
      name: 'Arista de los Cósmicos',
      location: 'Chamonix',
      partners: 'Laura',
      date: '2024-08-10',
      type: 'Alpinismo',
      technical: { grade: 'AD' }
    },
    {
      id: '4',
      name: 'Roca dels Arcs',
      location: 'Vilanova de Meia',
      partners: 'Marc',
      date: '2021-10-04',
      type: 'Deportiva'
    }
  ];

  it('matches location + companion + year combined query ("Chamonix con David en 2024")', () => {
    const query = 'Chamonix con David en 2024';
    
    // Should match activity 1 (Chamonix, David, 2024)
    expect(activityMatchesSearch(mockActivities[0], query)).toBe(true);
    
    // Should NOT match activity 2 (Riglos, not Chamonix; 2023, not 2024)
    expect(activityMatchesSearch(mockActivities[1], query)).toBe(false);
    
    // Should NOT match activity 3 (Chamonix & 2024, but Laura not David)
    expect(activityMatchesSearch(mockActivities[2], query)).toBe(false);
  });

  it('matches year ranges e.g. "Chamonix con David 2022-2024"', () => {
    const query = 'Chamonix con David 2022-2024';
    expect(activityMatchesSearch(mockActivities[0], query)).toBe(true);
    // Riglos is not Chamonix
    expect(activityMatchesSearch(mockActivities[1], query)).toBe(false);
  });

  it('extracts companions correctly', () => {
    const companions = extractCompanionsFromActivities(mockActivities);
    expect(companions.map(c => c.name)).toContain('David');
    expect(companions.map(c => c.name)).toContain('Marc');
    expect(companions.map(c => c.name)).toContain('Laura');
    const david = companions.find(c => c.name === 'David');
    expect(david?.count).toBe(2);
  });

  it('extracts zones correctly', () => {
    const zones = extractZonesFromActivities(mockActivities);
    expect(zones.map(z => z.name)).toContain('Chamonix, Mont Blanc');
    expect(zones.map(z => z.name)).toContain('Riglos');
  });

  it('extracts years correctly', () => {
    const years = extractYearsFromActivities(mockActivities);
    expect(years).toEqual([2024, 2023, 2021]);
  });

  it('gets ISO date safely from various formats', () => {
    expect(getActivityIsoDate({ date: '2024-07-20T10:00:00Z' })).toBe('2024-07-20');
    expect(getActivityIsoDate({ date: '2024-07-20' })).toBe('2024-07-20');
    expect(getActivityIsoDate({ targetDate: '2025-01-15' })).toBe('2025-01-15');
    expect(getActivityIsoDate(null)).toBe('');
  });
});
