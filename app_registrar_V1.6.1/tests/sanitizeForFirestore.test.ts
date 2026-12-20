import { describe, it, expect } from 'vitest';
import { sanitizeForFirestore } from '../src/utils/activityUtils';

describe('sanitizeForFirestore', () => {
  it('recursively removes undefined values from objects', () => {
    const input = {
      name: 'Via ferrata',
      location: {
        sector: 'Sector 1',
        origin: undefined,
        coordinates: {
          lat: 42.5,
          lng: undefined
        }
      },
      tags: ['climb', undefined, 'mountain'],
      comment: undefined
    };

    const output = sanitizeForFirestore(input);

    expect(output).toEqual({
      name: 'Via ferrata',
      location: {
        sector: 'Sector 1',
        coordinates: {
          lat: 42.5
        }
      },
      tags: ['climb', undefined, 'mountain']
    });

    expect('origin' in (output as any).location).toBe(false);
    expect('lng' in (output as any).location.coordinates).toBe(false);
    expect('comment' in (output as any)).toBe(false);
  });

  it('preserves null values, numbers, booleans, and strings', () => {
    const input = {
      name: 'Route A',
      endDate: null,
      lat: 0,
      isManual: false
    };

    const output = sanitizeForFirestore(input);
    expect(output).toEqual({
      name: 'Route A',
      endDate: null,
      lat: 0,
      isManual: false
    });
  });

  it('handles null or primitive inputs gracefully', () => {
    expect(sanitizeForFirestore(null)).toBeNull();
    expect(sanitizeForFirestore(undefined)).toBeUndefined();
    expect(sanitizeForFirestore('hello')).toBe('hello');
    expect(sanitizeForFirestore(123)).toBe(123);
  });
});
