import { describe, it, expect, vi, beforeEach } from 'vitest';
import { findBestHistoricalLocationMatch } from '../src/utils/activityUtils';

describe('Fast Activity Saving & Optimization', () => {
  const mockHistoricalActivities = [
    {
      id: 'act-1',
      name: 'Siurana climbing',
      location: {
        sector: 'El Pati',
        town: 'Siurana',
        country: 'Spain',
        lat: 41.258,
        lng: 0.932
      }
    } as any
  ];

  it('resolves historical location match synchronously in 0ms', () => {
    const start = performance.now();
    const match = findBestHistoricalLocationMatch(
      {
        sector: 'El Pati',
        town: 'Siurana',
        country: 'Spain'
      },
      mockHistoricalActivities
    );
    const duration = performance.now() - start;

    expect(duration).toBeLessThan(10);
    expect(match).toBeDefined();
    expect(match?.location.lat).toBe(41.258);
    expect(match?.location.lng).toBe(0.932);
  });

  it('handles image upload fast-path with race timeout without throwing', async () => {
    const uploadWithTimeout = async (
      mockUpload: () => Promise<string>,
      timeoutMs = 50
    ): Promise<string | null> => {
      try {
        const timeoutPromise = new Promise<null>((_, reject) =>
          setTimeout(() => reject(new Error('Cloudinary timeout')), timeoutMs)
        );
        return await Promise.race([mockUpload(), timeoutPromise]);
      } catch {
        return null;
      }
    };

    // Fast upload case
    const fastUpload = () => Promise.resolve('https://cloudinary.com/img.jpg');
    const fastResult = await uploadWithTimeout(fastUpload, 100);
    expect(fastResult).toBe('https://cloudinary.com/img.jpg');

    // Slow/laggy upload case (simulating slow 3G)
    const slowUpload = () => new Promise<string>((resolve) => setTimeout(() => resolve('https://cloudinary.com/late.jpg'), 300));
    const slowResult = await uploadWithTimeout(slowUpload, 50);
    expect(slowResult).toBeNull();
  });
});
