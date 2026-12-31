import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseGitHubRepoFullName,
  syncWithGitHubCloudMobile,
} from '../lib/githubCloudSync.ts';
import {
  buildMobileSyncBundle,
  mergeIncomingSyncBundle,
  syncWithDashboardLanDetailed,
} from '../lib/syncEngine.ts';
import type { UserBenchmarksState, WorkoutLogEntry } from '../types.ts';

const MOBILE_ROOT = path.resolve(__dirname, '..', '..');

const SAMPLE_USER: UserBenchmarksState = {
  bodyWeightKg: 70,
  maxHang20mmPctBw: 125,
  weightedPullupPctBw: 130,
  currentRouteGrade: '7a',
  currentBoulderGrade: '6B+',
  equipment: ['hangboard', 'boulder_gym', 'weights_rings'],
  activeInjuries: [],
};

function makeLocalLog(id: string, loggedAt: string): WorkoutLogEntry {
  return {
    schemaVersion: 2,
    id,
    loggedAt,
    sessionTitle: 'Martes: Dedos + Bloque',
    durationMinutes: 75,
    rpe: 8,
    fingerPain: 1,
    elbowPain: 0,
    shoulderPain: 0,
    sleepHoursLastNight: 7.5,
    notes: 'Buen tacto',
  };
}

describe('Phase 5 (Mobile): 1-Button Private GitHub Cloud Sync & Optional LAN/Tailscale Token', () => {
  it('parses owner/repo formats and blocks PUBLIC GitHub repositories before any upload', async () => {
    expect(parseGitHubRepoFullName('https://github.com/Andque/entrenar-escalada-datos.git')).toEqual(
      {
        owner: 'Andque',
        repo: 'entrenar-escalada-datos',
      }
    );

    let putCalled = false;
    const mockPublicFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (init?.method === 'PUT') putCalled = true;
      if (url.endsWith('/repos/Andque/entrenar-escalada')) {
        return new Response(JSON.stringify({ private: false }), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const localLog = makeLocalLog('log_mobile_1', '2026-04-07T19:00:00.000Z');
    const localBundle = buildMobileSyncBundle({
      user: SAMPLE_USER,
      workoutLogs: [localLog],
      climbingSends: [],
      weeklyCheckIns: [],
      masterPlan: null,
    });

    await expect(
      syncWithGitHubCloudMobile({
        config: {
          repoFullName: 'Andque/entrenar-escalada',
          token: 'github_pat_dummy',
        },
        buildOutgoingBundle: () => localBundle,
        applyIncomingBundle: () => ({
          addedLogs: 0,
          addedSends: 0,
          addedCheckins: 0,
          updatedPlan: false,
        }),
        buildMergedBundleAfterPull: () => localBundle,
        fetchImpl: mockPublicFetch,
      })
    ).rejects.toThrow(/Bloqueado por privacidad.*PÚBLICO/);

    expect(putCalled).toBe(false);
  });

  it('performs 1-button bidirectional pull-merge-push on a PRIVATE GitHub repo without losing local or remote logs', async () => {
    const localLogs: WorkoutLogEntry[] = [makeLocalLog('log_mobile_only', '2026-04-07T19:00:00.000Z')];
    const remoteBundle = buildMobileSyncBundle({
      user: SAMPLE_USER,
      workoutLogs: [makeLocalLog('log_pc_only', '2026-04-06T18:00:00.000Z')],
      climbingSends: [],
      weeklyCheckIns: [],
      masterPlan: null,
    });

    const remoteBase64 = Buffer.from(JSON.stringify(remoteBundle), 'utf-8').toString('base64');
    const pushedPayloads: Array<Record<string, unknown>> = [];

    const mockPrivateFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/repos/Andque/entrenar-escalada-datos')) {
        return new Response(JSON.stringify({ private: true }), { status: 200 });
      }
      if (url.includes('/contents/coach-sync-bundle.json') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({ sha: 'prev_blob_sha_1', content: remoteBase64 }),
          { status: 200 }
        );
      }
      if (url.includes('/contents/coach-sync-bundle.json') && init?.method === 'PUT') {
        pushedPayloads.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ commit: { sha: 'abc1234567890' } }), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    let currentLogs = [...localLogs];
    const result = await syncWithGitHubCloudMobile({
      config: {
        repoFullName: 'Andque/entrenar-escalada-datos',
        token: 'github_pat_private_only',
      },
      buildOutgoingBundle: () =>
        buildMobileSyncBundle({
          user: SAMPLE_USER,
          workoutLogs: currentLogs,
          climbingSends: [],
          weeklyCheckIns: [],
          masterPlan: null,
        }),
      applyIncomingBundle: (incoming) => {
        const merged = mergeIncomingSyncBundle(
          {
            workoutLogs: currentLogs,
            climbingSends: [],
            weeklyCheckIns: [],
            masterPlan: null,
          },
          incoming
        );
        currentLogs = merged.workoutLogs;
        return merged.stats;
      },
      buildMergedBundleAfterPull: (incoming) => {
        const merged = incoming
          ? mergeIncomingSyncBundle(
              {
                workoutLogs: localLogs,
                climbingSends: [],
                weeklyCheckIns: [],
                masterPlan: null,
              },
              incoming
            )
          : {
              workoutLogs: localLogs,
              climbingSends: [],
              weeklyCheckIns: [],
              masterPlan: null,
            };
        return buildMobileSyncBundle({
          user: SAMPLE_USER,
          workoutLogs: merged.workoutLogs,
          climbingSends: merged.climbingSends,
          weeklyCheckIns: merged.weeklyCheckIns,
          masterPlan: merged.masterPlan,
        });
      },
      fetchImpl: mockPrivateFetch,
    });

    expect(result.commitSha).toBe('abc1234567890');
    expect(result.mergeStats.addedLogs).toBe(1);
    expect(pushedPayloads[0]?.sha).toBe('prev_blob_sha_1');

    const decodedPushed = JSON.parse(
      Buffer.from(String(pushedPayloads[0]?.content), 'base64').toString('utf-8')
    ) as { logs: Array<{ id: string }> };
    const pushedIds = decodedPushed.logs.map((l) => l.id).sort();
    expect(pushedIds).toEqual(['log_mobile_only', 'log_pc_only']);
  });

  it('creates coach-sync-bundle.json cleanly on first sync when remote returns 404', async () => {
    const pushedBodies: Array<Record<string, unknown>> = [];
    const mockFirstSyncFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/repos/Andque/entrenar-escalada-datos')) {
        return new Response(JSON.stringify({ private: true }), { status: 200 });
      }
      if (url.includes('/contents/coach-sync-bundle.json') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }
      if (url.includes('/contents/coach-sync-bundle.json') && init?.method === 'PUT') {
        pushedBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(JSON.stringify({ commit: { sha: 'first_commit_sha' } }), { status: 201 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const bundle = buildMobileSyncBundle({
      user: SAMPLE_USER,
      workoutLogs: [makeLocalLog('log_first', '2026-04-07T19:00:00.000Z')],
      climbingSends: [],
      weeklyCheckIns: [],
      masterPlan: null,
    });

    const res = await syncWithGitHubCloudMobile({
      config: { repoFullName: 'Andque/entrenar-escalada-datos', token: 'github_pat_first' },
      buildOutgoingBundle: () => bundle,
      applyIncomingBundle: () => ({
        addedLogs: 0,
        addedSends: 0,
        addedCheckins: 0,
        updatedPlan: false,
      }),
      buildMergedBundleAfterPull: () => bundle,
      fetchImpl: mockFirstSyncFetch,
    });

    expect(res.commitSha).toBe('first_commit_sha');
    expect(pushedBodies[0]?.sha).toBeUndefined();
  });

  it('sends X-Coach-Token on LAN/Tailscale sync and surfaces clear HTTP 401 message', async () => {
    let seenToken = '';
    const mock401Fetch: typeof fetch = async (_input, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      seenToken = headers['X-Coach-Token'] ?? '';
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    };

    const bundle = buildMobileSyncBundle({
      user: SAMPLE_USER,
      workoutLogs: [],
      climbingSends: [],
      weeklyCheckIns: [],
      masterPlan: null,
    });

    await expect(
      syncWithDashboardLanDetailed(
        'http://100.88.12.34:3001',
        bundle,
        mock401Fetch,
        'my-tailscale-token'
      )
    ).rejects.toThrow(/401/);

    expect(seenToken).toBe('my-tailscale-token');
  });

  it('renders 1-button GitHub cloud sync in CoachSyncModal without violating phase18 UI copy guard', () => {
    const modalSource = fs.readFileSync(
      path.join(MOBILE_ROOT, 'src', 'components', 'CoachSyncModal.tsx'),
      'utf-8'
    );
    expect(modalSource).toContain('Enviar y Traer de la Nube (GitHub)');
    expect(modalSource).toContain('syncWithGitHubCloudMobile');
    expect(modalSource).not.toContain('(`coach-sync-bundle.json`)');
  });
});
