import { z } from 'zod';

export const GpxPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  ele: z.number().min(-500).max(9000).optional(),
  time: z.string().optional(),
  hr: z.number().optional(),
  distanceKm: z.number().optional(),
  speedKmh: z.number().optional(),
  slopePct: z.number().optional(),
  isEstimated: z.boolean().optional(),
  isFiltered: z.boolean().optional(),
});

export type GpxPoint = z.infer<typeof GpxPointSchema>;

export const ActivityStatusSchema = z.enum(['Logged', 'Planned']);
export type ActivityStatus = z.infer<typeof ActivityStatusSchema>;

export const ActivityTypeSchema = z.string().min(1).max(100);

export const ActivityLocationSchema = z.object({
  sector: z.string().max(200).optional(),
  area: z.string().max(200).optional(),
  town: z.string().max(200).optional(),
  range: z.string().max(200).optional(),
  country: z.string().max(200).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  altitude: z.number().optional(),
  elevation: z.number().optional(),
  origin: z.string().max(50).optional(), // 'photo_exif' | 'manual' | 'gpx' | 'external' | 'autocomplete'
}).optional();

export const ActivityTechnicalSchema = z.object({
  grade: z.string().max(50).optional(),
  sent: z.string().max(50).optional(),
  attempts: z.string().max(50).optional(),
  pitches: z.number().nonnegative().optional(),
  pitchesLed: z.string().max(50).optional(),
  style: z.string().max(100).optional(),
}).optional();

export const ActivityPerformanceSchema = z.object({
  distanceKm: z.number().nonnegative().optional(),
  elevationGainM: z.number().nonnegative().optional(),
  elevationLossM: z.number().nonnegative().optional(),
  maxAltitudeM: z.number().optional(),
  minAltitudeM: z.number().optional(),
  avgSpeedKmh: z.number().nonnegative().optional(),
  maxSpeedKmh: z.number().nonnegative().optional(),
  movingTimeSec: z.number().nonnegative().optional(),
  elapsedTimeSec: z.number().nonnegative().optional(),
}).optional();

export const ActivitySchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1).max(128),
  name: z.string().min(1, 'El nombre es obligatorio').max(500),
  date: z.string().min(1, 'La fecha es obligatoria'),
  endDate: z.string().optional().nullable(),
  type: ActivityTypeSchema,
  customType: z.string().max(200).optional(),
  status: ActivityStatusSchema,
  
  // Participants & Collaboration
  partners: z.string().max(500).optional(),
  ropePartners: z.string().max(500).optional(),
  partnerEmails: z.array(z.string().email().or(z.string())).max(50).optional(),
  partnerEmailMap: z.record(z.string(), z.any()).optional(),
  userEmail: z.string().email().or(z.string()).optional(),
  friendActivityId: z.string().max(200).optional(),
  originalAuthorEmail: z.string().email().or(z.string()).optional(),
  
  // Geography & Route
  location: ActivityLocationSchema,
  locationOrigin: z.string().max(50).optional(), // 'photo_exif' | 'manual' | 'gpx' | 'external' | 'autocomplete'
  isManualLocation: z.boolean().optional(),
  isManualGpx: z.boolean().optional(),
  hasGpx: z.boolean().optional(),
  gpxUrl: z.string().optional().nullable(),
  gpxTrack: z.union([z.array(GpxPointSchema), z.string()]).optional().nullable(),
  privacyZoneMeters: z.number().min(0).max(5000).optional(),
  
  // Technical details
  technical: ActivityTechnicalSchema,
  performance: ActivityPerformanceSchema,
  
  // Notes & Visuals
  comment: z.string().max(10000).optional(),
  comments: z.string().max(10000).optional(),
  climbingStyles: z.array(z.string()).max(50).optional(),
  imageUrl: z.string().max(5000000).optional(),
  croquisUrl: z.string().max(5000000).optional(),
  referenceUrl: z.string().max(2000).optional(),
  gearIds: z.array(z.string()).max(200).optional(),
  
  // Matada / Multi-stage expedition
  isMatada: z.boolean().optional(),
  matadaName: z.string().max(100).optional().nullable(),
  stageOrder: z.number().int().min(1).optional(),
  matadaStageOrder: z.number().int().min(1).optional(),
  
  // Metrics & Stats
  time: z.string().max(50).optional(),
  distance: z.number().nonnegative().optional(),
  duration: z.number().nonnegative().optional(),
  durationMinutes: z.number().nonnegative().optional(),
  elevationGain: z.number().nonnegative().optional(),
  calories: z.number().nonnegative().optional(),
  
  // Import tracking & deduplication
  source: z.string().max(50).optional(), // 'strava' | 'garmin' | 'coros' | 'gpx' | 'manual' | 'health_connect'
  stravaId: z.string().max(100).optional(),
  garminId: z.string().max(100).optional(),
  corosId: z.string().max(100).optional(),
  externalId: z.string().max(100).optional(),
  fingerprint: z.string().max(128).optional(),
  
  // Versioning, concurrency & audit trail
  revision: z.number().int().nonnegative().optional().default(1),
  updatedBy: z.string().max(128).optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  serverUpdatedAt: z.any().optional(),
  operationId: z.string().optional(),
});

export type Activity = z.infer<typeof ActivitySchema>;

export const ActivityCreateInputSchema = ActivitySchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  revision: true,
}).extend({
  id: z.string().optional(),
  revision: z.number().int().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

export type ActivityCreateInput = z.infer<typeof ActivityCreateInputSchema>;

export const ActivityUpdateInputSchema = ActivitySchema.partial().extend({
  id: z.string().min(1),
  userId: z.string().min(1),
});

export type ActivityUpdateInput = z.infer<typeof ActivityUpdateInputSchema>;

/**
 * Generates a unique fingerprint for an activity to prevent duplicate imports
 * across Strava, Garmin, GPX uploads, and manual entry.
 */
export function generateActivityFingerprint(act: Partial<Activity>): string {
  // 1. Direct external IDs take highest precedence
  if (act.stravaId) return `strava:${act.stravaId}`;
  if (act.garminId) return `garmin:${act.garminId}`;
  if (act.externalId) return `ext:${act.externalId}`;

  // 2. Synthetic cryptographic-like composite fingerprint
  const dateStr = (act.date || '').split('T')[0];
  const typeStr = (act.type || '').toLowerCase().trim();
  const titleNorm = (act.name || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
  
  // Approximate distance to nearest 0.1km and duration to nearest 2 minutes to tolerate sensor variance
  const distKey = act.distance !== undefined ? Math.round(act.distance * 10) : 0;
  const durMinutes = act.durationMinutes || (act.duration ? Math.round(act.duration / 60) : 0);
  const durKey = Math.round(durMinutes / 2);
  const elevKey = act.elevationGain !== undefined ? Math.round(act.elevationGain / 10) * 10 : 0;

  // Extract start point coordinates if present
  let coordKey = '';
  if (act.gpxTrack && Array.isArray(act.gpxTrack) && act.gpxTrack.length > 0) {
    const p0 = act.gpxTrack[0];
    if (p0 && typeof p0.lat === 'number' && typeof p0.lng === 'number') {
      coordKey = `@${p0.lat.toFixed(3)},${p0.lng.toFixed(3)}`;
    }
  }

  return `fp:${dateStr}:${typeStr}:${titleNorm}:${distKey}:${durKey}:${elevKey}${coordKey}`;
}


