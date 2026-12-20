import { describe, it, expect } from 'vitest';
import { getRouteProjectSummary } from '../src/components/RouteProjectHistory';
import { Activity } from '../src/schemas/activitySchema';

describe('RouteProjectHistory & getRouteProjectSummary', () => {
  const baseClimbingActivity: Activity = {
    id: 'act_1',
    name: 'Silencio',
    type: 'Deportiva',
    date: '2026-05-01T10:00:00Z',
    userId: 'user_123',
    location: { country: 'España', area: 'Margalef', sector: 'Laboratori' },
    technical: {
      grade: '9c',
      attempts: '2',
      sent: 'No',
    },
  };

  it('calculates summary for first attempt on a route (single session)', () => {
    const summary = getRouteProjectSummary(baseClimbingActivity, [baseClimbingActivity]);
    expect(summary).not.toBeNull();
    expect(summary?.isEligible).toBe(true);
    expect(summary?.totalSessions).toBe(1);
    expect(summary?.sessionNumber).toBe(1);
    expect(summary?.isFirstTimeEver).toBe(true);
    expect(summary?.totalAttemptsAllTime).toBe(2);
  });

  it('calculates multiple sessions when user repeats the same climbing route', () => {
    const secondActivity: Activity = {
      ...baseClimbingActivity,
      id: 'act_2',
      date: '2026-05-05T10:00:00Z',
      technical: {
        grade: '9c',
        attempts: '3',
        sent: 'Rotpunkt',
      },
    };

    const summaryFirst = getRouteProjectSummary(baseClimbingActivity, [baseClimbingActivity, secondActivity]);
    expect(summaryFirst?.totalSessions).toBe(2);
    expect(summaryFirst?.sessionNumber).toBe(1);
    expect(summaryFirst?.hasBeenSentEver).toBe(true);
    expect(summaryFirst?.isCurrentSessionSend).toBe(false);

    const summarySecond = getRouteProjectSummary(secondActivity, [baseClimbingActivity, secondActivity]);
    expect(summarySecond?.totalSessions).toBe(2);
    expect(summarySecond?.sessionNumber).toBe(2);
    expect(summarySecond?.isCurrentSessionSend).toBe(true);
    expect(summarySecond?.totalAttemptsAllTime).toBe(5);
  });

  it('returns null for non-climbing activities without climbing fields', () => {
    const walkingActivity: Activity = {
      id: 'walk_1',
      name: 'Paseo Matutino',
      type: 'Andar',
      date: '2026-05-01T08:00:00Z',
      userId: 'user_123',
    };
    const summary = getRouteProjectSummary(walkingActivity, [walkingActivity]);
    expect(summary).toBeNull();
  });
});
