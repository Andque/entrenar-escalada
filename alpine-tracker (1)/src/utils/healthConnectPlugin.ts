import { registerPlugin } from '@capacitor/core';

export interface HealthConnectActivity {
  id: string;
  title: string;
  exerciseType: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  distanceKm: number;
  elevationGainedM: number;
  avgHeartRate: number;
  steps: number;
  hasRoute: boolean;
  routeConsentRequired?: boolean;
  lat?: number;
  lng?: number;
  gpxTrack?: string;
}

export interface HealthConnectWritePayload {
  title: string;
  exerciseType: string;
  startTimeISO: string;
  endTimeISO: string;
  distanceKm: number;
  elevationGainedM: number;
  notes?: string;
}

export interface HealthConnectPlugin {
  checkAvailability(): Promise<{available: boolean, status: string, sdkStatus: number}>;
  checkPermissions(): Promise<{granted: boolean, permissions: string[]}>;
  requestPermissions(): Promise<{granted: boolean, permissions: string[]}>;
  readActivities(options: {limit: number}): Promise<{activities: HealthConnectActivity[]}>;
  writeActivity(activity: HealthConnectWritePayload): Promise<{id: string}>;
  openHealthConnectSettings(): Promise<void>;
}

export const HealthConnect = registerPlugin<HealthConnectPlugin>('HealthConnectPlugin');
