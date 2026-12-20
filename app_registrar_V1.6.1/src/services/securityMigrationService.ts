/**
 * Security Migration Service
 * 
 * Automatically detects and eradicates legacy unencrypted secrets from:
 * - localStorage (cloudinaryApiSecret, aiApiKey, garmin_session_files, pending_strava_tokens, etc.)
 * - Firestore settings collection (cloudinaryApiSecret, aiApiKey, plaintext tokens, etc.)
 * 
 * Informs the user when a service needs reconnection due to security hardening.
 */

import { doc, getDoc, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '../firebase';

export interface MigrationReport {
  cleanedLocalStorage: string[];
  cleanedFirestoreFields: string[];
  servicesNeedingReconnect: string[];
  migrationCompleted: boolean;
}

const SENSITIVE_LOCAL_STORAGE_KEYS = [
  'cloudinaryApiSecret',
  'cloudinaryApiKey',
  'aiApiKey',
  'garmin_session_files',
  'pending_strava_tokens',
  'last_received_strava_params',
  'stravaCustomClientSecret',
  'strava_token',
  'strava_access_token',
  'garmin_password',
];

const FIRESTORE_SECRET_FIELDS = [
  'cloudinaryApiSecret',
  'cloudinaryApiKey',
  'aiApiKey',
  'stravaCustomClientSecret',
];

/**
 * Executes the security migration for the currently authenticated user
 */
export async function runSecurityMigration(userId?: string): Promise<MigrationReport> {
  const report: MigrationReport = {
    cleanedLocalStorage: [],
    cleanedFirestoreFields: [],
    servicesNeedingReconnect: [],
    migrationCompleted: true,
  };

  // 1. Purge client-side localStorage secrets
  if (typeof window !== 'undefined' && window.localStorage) {
    for (const key of SENSITIVE_LOCAL_STORAGE_KEYS) {
      if (localStorage.getItem(key) !== null) {
        localStorage.removeItem(key);
        report.cleanedLocalStorage.push(key);
        if (key.includes('strava') && !report.servicesNeedingReconnect.includes('Strava')) {
          report.servicesNeedingReconnect.push('Strava');
        }
        if (key.includes('garmin') && !report.servicesNeedingReconnect.includes('Garmin')) {
          report.servicesNeedingReconnect.push('Garmin');
        }
      }
    }
  }

  // 2. Clean Firestore settings if user is logged in
  if (userId) {
    try {
      const userSettingsRef = doc(db, 'settings', userId);
      const snapshot = await getDoc(userSettingsRef);

      if (snapshot.exists()) {
        const data = snapshot.data();
        const updates: Record<string, any> = {};

        // Detect top-level legacy secret fields
        for (const field of FIRESTORE_SECRET_FIELDS) {
          if (data[field] !== undefined) {
            updates[field] = deleteField();
            report.cleanedFirestoreFields.push(field);
          }
        }

        // Clean unencrypted Strava tokens if found
        if (data.stravaConfig) {
          const cfg = data.stravaConfig;
          if (cfg.accessToken && !cfg.encryptedAccessToken) {
            updates['stravaConfig.accessToken'] = deleteField();
            report.cleanedFirestoreFields.push('stravaConfig.accessToken');
            if (!report.servicesNeedingReconnect.includes('Strava')) {
              report.servicesNeedingReconnect.push('Strava');
            }
          }
          if (cfg.refreshToken && !cfg.encryptedRefreshToken) {
            updates['stravaConfig.refreshToken'] = deleteField();
            report.cleanedFirestoreFields.push('stravaConfig.refreshToken');
          }
          if (cfg.customClientSecret) {
            updates['stravaConfig.customClientSecret'] = deleteField();
            report.cleanedFirestoreFields.push('stravaConfig.customClientSecret');
          }
        }

        // Clean unencrypted Garmin session files in settings
        if (data.garminConfig) {
          const gcfg = data.garminConfig;
          if (gcfg.sessionFiles) {
            updates['garminConfig.sessionFiles'] = deleteField();
            report.cleanedFirestoreFields.push('garminConfig.sessionFiles');
          }
          if (gcfg.password) {
            updates['garminConfig.password'] = deleteField();
            report.cleanedFirestoreFields.push('garminConfig.password');
          }
        }

        // Apply deletion updates if any secret was found
        if (Object.keys(updates).length > 0) {
          await updateDoc(userSettingsRef, updates);
        }
      }
    } catch (error) {
      console.warn('[SecurityMigration] Firestore migration notice:', error);
    }
  }

  return report;
}
