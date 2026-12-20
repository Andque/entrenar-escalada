import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
  assertFails,
  assertSucceeds
} from '@firebase/rules-unit-testing';
import * as fs from 'fs';
import * as path from 'path';
import { serverTimestamp } from 'firebase/firestore';

describe('Firestore Security Rules - Hardened Suite', () => {
  let testEnv: RulesTestEnvironment;

  const userA = { uid: 'user_alice_123', email: 'alice@example.com' };
  const userB = { uid: 'user_bob_456', email: 'bob@example.com' };

  let emulatorAvailable = false;

  beforeAll(async () => {
    const hostPort = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8085';
    const [host, portStr] = hostPort.split(':');
    const port = parseInt(portStr, 10) || 8085;

    // Fast check if Firestore Emulator is reachable
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`http://${host}:${port}/`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.status === 200 || res.status === 404 || res.status === 400) {
        emulatorAvailable = true;
      }
    } catch {
      emulatorAvailable = false;
    }

    if (!emulatorAvailable) {
      console.warn(`[FirestoreRulesTest] Firebase Emulator not reachable at ${hostPort}. Tests will be skipped.`);
      return;
    }

    const rules = fs.readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-alpine-tracker-test',
      firestore: {
        rules,
        host,
        port
      }
    });
  }, 5000);

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async (context) => {
    if (!testEnv) {
      context.skip();
      return;
    }
    await testEnv.clearFirestore();
  });

  // =========================================================================
  // 1. GLOBAL DENY-BY-DEFAULT
  // =========================================================================
  describe('Global Deny-by-Default', () => {
    it('denies unauthenticated read and write to arbitrary paths', async () => {
      const unauthDb = testEnv.unauthenticatedContext().firestore();
      await assertFails(unauthDb.collection('unknown_coll').doc('item1').get());
      await assertFails(unauthDb.collection('unknown_coll').doc('item1').set({ foo: 'bar' }));
    });

    it('denies unauthenticated read and write across all core collections', async () => {
      const unauthDb = testEnv.unauthenticatedContext().firestore();
      await assertFails(unauthDb.collection('activities').doc('act1').get());
      await assertFails(unauthDb.collection('gear').doc('gear1').get());
      await assertFails(unauthDb.collection('guides').doc('guide1').get());
      await assertFails(unauthDb.collection('packs').doc('pack1').get());
      await assertFails(unauthDb.collection('settings').doc(userA.uid).get());
      await assertFails(unauthDb.collection('user_stats').doc(`${userA.uid}_2024`).get());
    });
  });

  // =========================================================================
  // 2. ACTIVITIES COLLECTION & IDOR
  // =========================================================================
  describe('Activities Collection', () => {
    const validActivityA = {
      userId: userA.uid,
      name: 'Mont Blanc Normal Route',
      type: 'Alpine',
      status: 'Logged',
      date: '2024-07-15'
    };

    it('allows owner to create their own activity with valid fields', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('activities').doc('act_a_1').set(validActivityA));
    });

    it('IDOR: prevents User B from creating an activity with User A as owner', async () => {
      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      // Attacker B attempts to forge userId = User A
      await assertFails(dbB.collection('activities').doc('act_forged').set({
        ...validActivityA,
        userId: userA.uid
      }));
    });

    it('IDOR: prevents User B from reading User A private activity', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_private').set(validActivityA);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(dbB.collection('activities').doc('act_private').get());
    });

    it('IDOR: prevents User B from updating User A activity', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_a_1').set(validActivityA);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(dbB.collection('activities').doc('act_a_1').update({
        name: 'Hacked by Bob'
      }));
    });

    it('IDOR: prevents User B from deleting User A activity', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_a_1').set(validActivityA);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(dbB.collection('activities').doc('act_a_1').delete());
    });

    it('enforces userId immutability on update', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_a_1').set(validActivityA);

      // User A attempts to reassign activity to User B
      await assertFails(dbA.collection('activities').doc('act_a_1').update({
        userId: userB.uid
      }));
    });

    it('rejects unknown fields in activity (strict schema)', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertFails(dbA.collection('activities').doc('act_invalid').set({
        ...validActivityA,
        unknownEvilField: 'malicious'
      }));
    });

    it('rejects invalid activity type enum', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertFails(dbA.collection('activities').doc('act_invalid_type').set({
        ...validActivityA,
        type: 'InvalidTypeEnum'
      }));
    });

    it('rejects invalid activity status enum', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertFails(dbA.collection('activities').doc('act_invalid_status').set({
        ...validActivityA,
        status: 'Finished' // Only 'Logged' or 'Planned' allowed
      }));
    });

    it('validates geographic boundaries on activity location', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      // Valid coordinates: succeed
      await assertSucceeds(dbA.collection('activities').doc('act_geo_ok').set({
        ...validActivityA,
        location: { lat: 45.8326, lng: 6.8652, altitude: 4808 }
      }));

      // Invalid latitude (> 90): fail
      await assertFails(dbA.collection('activities').doc('act_geo_bad_lat').set({
        ...validActivityA,
        location: { lat: 95.0, lng: 6.8652 }
      }));

      // Invalid longitude (> 180): fail
      await assertFails(dbA.collection('activities').doc('act_geo_bad_lng').set({
        ...validActivityA,
        location: { lat: 45.0, lng: 185.0 }
      }));

      // Invalid altitude (> 9000): fail
      await assertFails(dbA.collection('activities').doc('act_geo_bad_alt').set({
        ...validActivityA,
        location: { altitude: 15000 }
      }));
    });

    it('allows creating activity without location (null location and null locationOrigin)', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('activities').doc('act_no_loc').set({
        ...validActivityA,
        location: null,
        locationOrigin: null,
        isManualLocation: false,
        isManualGpx: false
      }));
    });

    it('allows creating activity with full location details and origin', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('activities').doc('act_with_loc').set({
        ...validActivityA,
        location: {
          sector: 'Sector A',
          area: 'Area B',
          town: 'Chamonix',
          range: 'Mont Blanc',
          country: 'France',
          lat: 45.8326,
          lng: 6.8652,
          altitude: 4808,
          elevation: 4808,
          origin: 'auto',
          isManual: false
        },
        locationOrigin: 'auto',
        isManualLocation: false
      }));
    });

    it('allows creating activity with GPX track subcollection', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('activities').doc('act_gpx_parent').set({
        ...validActivityA,
        hasGpx: true
      }));

      await assertSucceeds(dbA.collection('activities').doc('act_gpx_parent').collection('tracks').doc('main').set({
        userId: userA.uid,
        points: [
          { lat: 45.8326, lng: 6.8652, ele: 4808 },
          { lat: 45.8330, lng: 6.8660, ele: 4810 }
        ]
      }));
    });

    it('allows creating activity and GPX track in the same write batch (atomic creation)', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      const batch = dbA.batch();
      const actRef = dbA.collection('activities').doc('act_atomic_gpx');
      const trackRef = actRef.collection('tracks').doc('main');

      batch.set(actRef, {
        ...validActivityA,
        hasGpx: true,
        location: {
          sector: 'Vallot',
          area: 'Mont Blanc',
          town: 'Chamonix',
          range: 'Alps',
          country: 'France',
          lat: 45.8326,
          lng: 6.8652,
          altitude: 4808,
          elevation: 4808,
          origin: 'auto',
          isManual: false
        },
        locationOrigin: 'auto'
      });
      batch.set(trackRef, {
        userId: userA.uid,
        points: [
          { lat: 45.8326, lng: 6.8652, ele: 4808 },
          { lat: 45.8330, lng: 6.8660, ele: 4810 }
        ]
      });

      await assertSucceeds(batch.commit());
    });

    it('rejects base64 images in activities', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertFails(dbA.collection('activities').doc('act_base64_img').set({
        ...validActivityA,
        imageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP...'
      }));
    });

    it('allows editing an existing activity with merged fields', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_to_edit').set(validActivityA);

      await assertSucceeds(dbA.collection('activities').doc('act_to_edit').update({
        name: 'Edited Name',
        locationOrigin: 'manual',
        updatedAt: new Date().toISOString()
      }));
    });

    it('allows owner to save activities created while offline (ISO createdAt, null coordinates, revision, operationId, serverUpdatedAt, stageOrder, partnerEmailMap)', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('activities').doc('act_offline_sync_1').set({
        ...validActivityA,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        operationId: 'op_offline_123',
        revision: 1,
        stageOrder: 1,
        matadaStageOrder: 1,
        locationOrigin: 'manual',
        partnerEmailMap: { 'Alex': 'alex@example.com' },
        photos: [],
        location: {
          lat: null,
          lng: null,
          altitude: null
        }
      }));
    });

    it('allows owner to update activity synced from offline queue with monotonic revision and ISO updatedAt', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_offline_sync_2').set(validActivityA);

      await assertSucceeds(dbA.collection('activities').doc('act_offline_sync_2').update({
        updatedAt: new Date().toISOString(),
        updatedBy: userA.uid,
        revision: 2,
        operationId: 'op_offline_456',
        name: 'Updated Offline Name'
      }));
    });

    it('allows sharing exclusively by Firebase UID, NOT by email', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      const dbB = testEnv.authenticatedContext(userB.uid).firestore();

      // Activity shared with User B via partnerUids (UID)
      await dbA.collection('activities').doc('act_shared_uid').set({
        ...validActivityA,
        partnerUids: [userB.uid]
      });
      await assertSucceeds(dbB.collection('activities').doc('act_shared_uid').get());

      // Activity with partnerEmails only (no UID sharing) - User B cannot read via email!
      await dbA.collection('activities').doc('act_shared_email_only').set({
        ...validActivityA,
        partnerEmails: [userB.email]
      });
      await assertFails(dbB.collection('activities').doc('act_shared_email_only').get());
    });

    it('enforces that public activities cannot expose exact GPS coordinates or health metrics', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      const dbB = testEnv.authenticatedContext(userB.uid).firestore();

      // 1. Explicit public activity without GPS tracks or health metrics: readable by public/User B
      await dbA.collection('activities').doc('act_public_clean').set({
        ...validActivityA,
        isPublic: true
      });
      await assertSucceeds(dbB.collection('activities').doc('act_public_clean').get());

      // 2. Public activity WITH raw gpxTrack: reading by public/User B is DENIED to protect sensitive GPS
      await dbA.collection('activities').doc('act_public_with_gpx').set({
        ...validActivityA,
        isPublic: true,
        gpxTrack: [{ lat: 45.83, lng: 6.86 }]
      });
      await assertFails(dbB.collection('activities').doc('act_public_with_gpx').get());

      // 3. Public activity WITH health metrics: reading by public/User B is DENIED to protect health privacy
      await dbA.collection('activities').doc('act_public_with_health').set({
        ...validActivityA,
        isPublic: true,
        healthMetrics: { avgHr: 160 }
      });
      await assertFails(dbB.collection('activities').doc('act_public_with_health').get());
    });
  });

  // =========================================================================
  // 3. TRACKS SUBCOLLECTION (Activity Pre-existence & Owner-Only)
  // =========================================================================
  describe('Tracks Subcollection', () => {
    const validTrack = {
      points: [
        { lat: 45.8326, lng: 6.8652, ele: 4808 },
        { lat: 45.8330, lng: 6.8660, ele: 4810 }
      ],
      totalDistance: 15000,
      totalElevation: 1200
    };

    it('enforces that parent activity must exist before creating track', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      // Parent activity 'act_non_existent' does NOT exist
      await assertFails(dbA.collection('activities').doc('act_non_existent').collection('tracks').doc('main').set(validTrack));
    });

    it('allows owner to create track when parent activity exists and belongs to owner', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      // Create parent activity first
      await dbA.collection('activities').doc('act_with_track').set({
        userId: userA.uid,
        name: 'Chamonix Hike',
        type: 'Hike',
        status: 'Logged'
      });

      // Now create track
      await assertSucceeds(
        dbA.collection('activities').doc('act_with_track').collection('tracks').doc('main').set(validTrack)
      );
    });

    it('IDOR: prevents User B from creating track on User A activity', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_alice').set({
        userId: userA.uid,
        name: 'Alice Activity',
        type: 'Hike',
        status: 'Logged'
      });

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(
        dbB.collection('activities').doc('act_alice').collection('tracks').doc('main').set(validTrack)
      );
    });

    it('IDOR: prevents User B from reading, updating or deleting User A track', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_alice').set({
        userId: userA.uid,
        name: 'Alice Activity',
        type: 'Hike',
        status: 'Logged'
      });
      await dbA.collection('activities').doc('act_alice').collection('tracks').doc('main').set(validTrack);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      // Read
      await assertFails(dbB.collection('activities').doc('act_alice').collection('tracks').doc('main').get());
      // Update
      await assertFails(dbB.collection('activities').doc('act_alice').collection('tracks').doc('main').update({
        totalDistance: 99999
      }));
      // Delete
      await assertFails(dbB.collection('activities').doc('act_alice').collection('tracks').doc('main').delete());
    });

    it('tracks are strictly private even if parent activity is public', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_public_parent').set({
        userId: userA.uid,
        name: 'Public Route',
        type: 'Hike',
        status: 'Logged',
        isPublic: true
      });
      await dbA.collection('activities').doc('act_public_parent').collection('tracks').doc('main').set(validTrack);

      // Public users cannot read raw track subcollection
      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(dbB.collection('activities').doc('act_public_parent').collection('tracks').doc('main').get());
    });

    it('validates track point geographic coordinates', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('activities').doc('act_geo_test').set({
        userId: userA.uid,
        name: 'Track Geo Test',
        type: 'Hike',
        status: 'Logged'
      });

      // Track point with invalid lat (> 90)
      await assertFails(dbA.collection('activities').doc('act_geo_test').collection('tracks').doc('bad_lat').set({
        points: [{ lat: 99.0, lng: 10.0 }]
      }));
    });
  });

  // =========================================================================
  // 4. SETTINGS COLLECTION & IDOR
  // =========================================================================
  describe('Settings Collection', () => {
    const validSettings = {
      userId: userA.uid,
      units: 'metric',
      theme: 'dark',
      privacyZoneMeters: 500,
      defaultVisibility: 'private'
    };

    it('allows user to read and write their own settings (docId == userId)', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('settings').doc(userA.uid).set(validSettings));
      await assertSucceeds(dbA.collection('settings').doc(userA.uid).get());
    });

    it('IDOR: prevents User B from reading, creating, updating or deleting User A settings', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('settings').doc(userA.uid).set(validSettings);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      // Read
      await assertFails(dbB.collection('settings').doc(userA.uid).get());
      // Update
      await assertFails(dbB.collection('settings').doc(userA.uid).update({ theme: 'light' }));
      // Delete
      await assertFails(dbB.collection('settings').doc(userA.uid).delete());
      // Create under User A's path
      await assertFails(dbB.collection('settings').doc(userA.uid).set({
        userId: userA.uid,
        theme: 'hacked'
      }));
    });

    it('rejects invalid enum values in settings', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertFails(dbA.collection('settings').doc(userA.uid).set({
        ...validSettings,
        units: 'cubits' // Invalid unit
      }));
    });
  });

  // =========================================================================
  // 5. USER STATS COLLECTION & PREFIX MANIPULATION ATTACK DEFENSE
  // =========================================================================
  describe('User Stats Collection & Prefix Tampering Defense', () => {
    const validStats = {
      userId: userA.uid,
      year: 2024,
      totalDistance: 120.5,
      totalElevation: 4500,
      totalActivities: 10
    };

    it('allows owner to manage their own stats with matching doc ID and userId', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('user_stats').doc(`${userA.uid}_2024`).set(validStats));
      await assertSucceeds(dbA.collection('user_stats').doc(`${userA.uid}_2024`).get());
    });

    it('Prefix Tampering: prevents User A from creating stats prefixed with User A UID but userId of User B', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertFails(dbA.collection('user_stats').doc(`${userA.uid}_forged`).set({
        userId: userB.uid, // Mismatched userId!
        year: 2024
      }));
    });

    it('IDOR: prevents User B from reading, updating or deleting User A stats', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('user_stats').doc(`${userA.uid}_2024`).set(validStats);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(dbB.collection('user_stats').doc(`${userA.uid}_2024`).get());
      await assertFails(dbB.collection('user_stats').doc(`${userA.uid}_2024`).update({
        totalActivities: 0
      }));
      await assertFails(dbB.collection('user_stats').doc(`${userA.uid}_2024`).delete());
    });

    it('IDOR: prevents User B from writing directly to User A doc ID', async () => {
      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(dbB.collection('user_stats').doc(`${userA.uid}_2024`).set({
        userId: userB.uid,
        year: 2024
      }));
    });
  });

  // =========================================================================
  // 6. GEAR COLLECTION & IDOR
  // =========================================================================
  describe('Gear Collection', () => {
    const validGear = {
      userId: userA.uid,
      name: 'Petzl Sirocco Helmet',
      group: 'Safety',
      category: 'Helmets',
      status: 'Owned',
      weightGrams: 170
    };

    it('allows owner to manage gear', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('gear').doc('gear_helmet').set(validGear));
      await assertSucceeds(dbA.collection('gear').doc('gear_helmet').get());
      await assertSucceeds(dbA.collection('gear').doc('gear_helmet').update({
        notes: 'Ultralight helmet for alpine climbing'
      }));
      await assertSucceeds(dbA.collection('gear').doc('gear_helmet').delete());
    });

    it('IDOR: prevents User B from reading, modifying or deleting User A private gear', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('gear').doc('gear_rope').set(validGear);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      // Read
      await assertFails(dbB.collection('gear').doc('gear_rope').get());
      // Update
      await assertFails(dbB.collection('gear').doc('gear_rope').update({ name: 'Hacked' }));
      // Delete
      await assertFails(dbB.collection('gear').doc('gear_rope').delete());
    });

    it('allows reading gear when explicitly shared by UID or public', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      const dbB = testEnv.authenticatedContext(userB.uid).firestore();

      // Shared with User B
      await dbA.collection('gear').doc('gear_shared').set({
        ...validGear,
        sharedWith: [userB.uid]
      });
      await assertSucceeds(dbB.collection('gear').doc('gear_shared').get());

      // Explicitly public
      await dbA.collection('gear').doc('gear_public').set({
        ...validGear,
        isPublic: true
      });
      await assertSucceeds(dbB.collection('gear').doc('gear_public').get());
    });

    it('rejects invalid gear status enum', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertFails(dbA.collection('gear').doc('gear_bad_status').set({
        ...validGear,
        status: 'Borrowed' // Invalid enum
      }));
    });
  });

  // =========================================================================
  // 7. GUIDES COLLECTION & IDOR
  // =========================================================================
  describe('Guides Collection', () => {
    const validGuide = {
      userId: userA.uid,
      name: 'Camptocamp Topo - Grandes Jorasses',
      type: 'Topo',
      url: 'https://www.camptocamp.org/routes/54321',
      lat: 45.8672,
      lng: 6.9869
    };

    it('allows owner to manage guides', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('guides').doc('guide_1').set(validGuide));
      await assertSucceeds(dbA.collection('guides').doc('guide_1').get());
      await assertSucceeds(dbA.collection('guides').doc('guide_1').update({
        notes: 'Classic Walker Spur'
      }));
      await assertSucceeds(dbA.collection('guides').doc('guide_1').delete());
    });

    it('IDOR: prevents User B from accessing User A private guide', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('guides').doc('guide_private').set(validGuide);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(dbB.collection('guides').doc('guide_private').get());
      await assertFails(dbB.collection('guides').doc('guide_private').update({ name: 'Hacked' }));
      await assertFails(dbB.collection('guides').doc('guide_private').delete());
    });

    it('validates geographic coordinates on guides', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertFails(dbA.collection('guides').doc('guide_bad_geo').set({
        ...validGuide,
        lat: 91.0 // Invalid lat (> 90)
      }));
    });
  });

  // =========================================================================
  // 8. PACKS COLLECTION & IDOR
  // =========================================================================
  describe('Packs Collection', () => {
    const validPack = {
      userId: userA.uid,
      name: 'Alpine 4000m Pack',
      activityType: 'Alpine',
      gearIds: ['gear_helmet', 'gear_harness', 'gear_rope']
    };

    it('allows owner to manage packs', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await assertSucceeds(dbA.collection('packs').doc('pack_1').set(validPack));
      await assertSucceeds(dbA.collection('packs').doc('pack_1').get());
      await assertSucceeds(dbA.collection('packs').doc('pack_1').update({
        notes: 'Pack list for 3-day alpine tour'
      }));
      await assertSucceeds(dbA.collection('packs').doc('pack_1').delete());
    });

    it('IDOR: prevents User B from accessing User A private pack', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      await dbA.collection('packs').doc('pack_private').set(validPack);

      const dbB = testEnv.authenticatedContext(userB.uid).firestore();
      await assertFails(dbB.collection('packs').doc('pack_private').get());
      await assertFails(dbB.collection('packs').doc('pack_private').update({ name: 'Hacked' }));
      await assertFails(dbB.collection('packs').doc('pack_private').delete());
    });

    it('enforces array typing on gearIds in packs', async () => {
      const dbA = testEnv.authenticatedContext(userA.uid).firestore();
      // gearIds must be an array of valid IDs, not a string or malformed object
      await assertFails(dbA.collection('packs').doc('pack_bad_gear').set({
        ...validPack,
        gearIds: 'not_an_array'
      }));
    });
  });
});
