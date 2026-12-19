import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import api from '../api/axios';
import { ENDPOINTS } from '../constants/api';
import { evaluatePosition } from './positionEngine';
import { getLocalPackStatus } from './boundaryDownload';
import { initAlertNotifications, triggerBorderAlert, notifyTrackingStopped } from './alerts';
import {
  appendTripAlert,
  appendTripPosition,
  createOfflineTrip,
  endOfflineTrip,
  getActiveOfflineTrip,
  getLocalBorderConsent,
  getPendingTripsForSync,
  markTripDataSynced,
} from '../db/helpers';

export const IMBL_TRACKING_TASK = 'IMBL_BACKGROUND_TRACKING_TASK';
const ACTIVE_TRIP_META_KEY = 'imbl_active_trip_meta';
const ENGINE_STATE_KEY = 'imbl_engine_state';

const generateUuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });

// Register background location task at module scope (required by expo-task-manager)
if (!TaskManager.isTaskDefined(IMBL_TRACKING_TASK)) {
  TaskManager.defineTask(IMBL_TRACKING_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;

    try {
      const metaRaw = await AsyncStorage.getItem(ACTIVE_TRIP_META_KEY);
      if (!metaRaw) return;
      const meta = JSON.parse(metaRaw);

      // Edge case: verify consent is still active
      const consent = getLocalBorderConsent(meta.fishermanId);
      if (consent && (consent.consentWithdrawnAt || !consent.enabled)) {
        await stopActiveTrip('Consent withdrawn or border alert disabled.');
        return;
      }

      const pack = await getLocalPackStatus();
      const stateRaw = await AsyncStorage.getItem(ENGINE_STATE_KEY);
      let engineState = stateRaw
        ? JSON.parse(stateRaw)
        : { consecutiveLkCount: 0, lastConfirmedLevel: 'safe', lastConfirmedSide: 'IN' };

      for (const loc of data.locations) {
        const fix = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
          acc: loc.coords.accuracy,
        };
        const evalRes = evaluatePosition(fix, engineState, {
          geojson: pack.geoJsonData,
          thresholds: pack.thresholds,
        });
        engineState = evalRes.nextState;

        const tIso = new Date(loc.timestamp || Date.now()).toISOString();
        appendTripPosition(meta.tripId, {
          t: tIso,
          lat: fix.lat,
          lng: fix.lng,
          acc: fix.acc,
          side: evalRes.side,
          distKm: evalRes.distKm,
          lowAccuracy: evalRes.lowAccuracy,
        });

        if (!evalRes.lowAccuracy && evalRes.level !== 'safe') {
          if (evalRes.levelChanged || evalRes.level === 'crossed' || evalRes.level === 'danger') {
            appendTripAlert(meta.tripId, {
              t: tIso,
              level: evalRes.level,
              lat: fix.lat,
              lng: fix.lng,
            });
          }
          await triggerBorderAlert(evalRes.level, evalRes.distKm);
        }
      }

      await AsyncStorage.setItem(ENGINE_STATE_KEY, JSON.stringify(engineState));
    } catch (e) {
      console.warn('Background IMBL task error:', e.message);
    }
  });
}

export const startActiveTrip = async ({ fishermanId, boatId = null }) => {
  await initAlertNotifications();

  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    throw new Error('Location permission is required to start a trip.');
  }
  await Location.requestBackgroundPermissionsAsync().catch(() => null);

  const pack = await getLocalPackStatus();
  const tripId = generateUuid();
  const startedAt = new Date().toISOString();

  createOfflineTrip({
    tripId,
    fishermanId,
    boatId,
    boundaryVersion: pack.version,
    startedAt,
  });

  await AsyncStorage.setItem(
    ACTIVE_TRIP_META_KEY,
    JSON.stringify({ tripId, fishermanId: String(fishermanId), boatId, boundaryVersion: pack.version })
  );
  await AsyncStorage.setItem(
    ENGINE_STATE_KEY,
    JSON.stringify({ consecutiveLkCount: 0, lastConfirmedLevel: 'safe', lastConfirmedSide: 'IN' })
  );

  // Best-effort notify backend of trip start (does not block if offline)
  try {
    const net = await NetInfo.fetch();
    if (net.isConnected) {
      await api.post(ENDPOINTS.TRIPS_START, {
        tripId,
        boatId,
        boundaryVersion: pack.version,
        startedAt,
      });
    }
  } catch (_) {}

  const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(IMBL_TRACKING_TASK).catch(() => false);
  if (!alreadyRunning) {
    await Location.startLocationUpdatesAsync(IMBL_TRACKING_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 15000,
      distanceInterval: 30,
      pausesUpdatesAutomatically: false,
      foregroundService: {
        notificationTitle: 'OceanConnect Border Alert Active',
        notificationBody: 'Monitoring India-Sri Lanka maritime boundary offline.',
        notificationColor: '#0066CC',
      },
    });
  }

  return { tripId, boundaryVersion: pack.version, startedAt };
};

export const stopActiveTrip = async (reason = null) => {
  const metaRaw = await AsyncStorage.getItem(ACTIVE_TRIP_META_KEY);
  const meta = metaRaw ? JSON.parse(metaRaw) : null;

  try {
    const running = await Location.hasStartedLocationUpdatesAsync(IMBL_TRACKING_TASK);
    if (running) {
      await Location.stopLocationUpdatesAsync(IMBL_TRACKING_TASK);
    }
  } catch (_) {}

  if (meta?.tripId) {
    endOfflineTrip(meta.tripId, new Date().toISOString());
  }

  await AsyncStorage.multiRemove([ACTIVE_TRIP_META_KEY, ENGINE_STATE_KEY]);

  if (reason) {
    await notifyTrackingStopped(reason);
  }

  // Try immediate sync if online
  await syncPendingTrips().catch(() => null);
};

export const getCurrentActiveTrip = async (fishermanId) => {
  const metaRaw = await AsyncStorage.getItem(ACTIVE_TRIP_META_KEY);
  if (metaRaw) {
    return JSON.parse(metaRaw);
  }
  const dbTrip = getActiveOfflineTrip(fishermanId);
  return dbTrip
    ? {
        tripId: dbTrip.trip_id,
        fishermanId: dbTrip.fisherman_id,
        boatId: dbTrip.boat_id,
        boundaryVersion: dbTrip.boundary_version,
      }
    : null;
};

export const syncPendingTrips = async () => {
  const net = await NetInfo.fetch();
  if (!net.isConnected) return { synced: 0 };

  const token = await AsyncStorage.getItem('accessToken');
  if (!token) return { synced: 0 };

  const pending = getPendingTripsForSync();
  let syncedCount = 0;

  for (const item of pending) {
    const { trip, positions, alerts } = item;
    if (!trip.ended_at && positions.length === 0 && alerts.length === 0) continue;

    try {
      await api.post(ENDPOINTS.TRIPS_SYNC, {
        tripId: trip.trip_id,
        boatId: trip.boat_id || undefined,
        startedAt: trip.started_at,
        endedAt: trip.ended_at || undefined,
        boundaryVersion: trip.boundary_version,
        positions: positions.map((p) => ({
          t: p.t,
          lat: p.lat,
          lng: p.lng,
          acc: p.acc,
          side: p.side,
          dist_km: p.dist_km,
          low_accuracy: p.low_accuracy === 1,
        })),
        alerts: alerts.map((a) => ({
          t: a.t,
          level: a.level,
          lat: a.lat,
          lng: a.lng,
        })),
      });

      const maxPosId = positions.length ? positions[positions.length - 1].id : null;
      const maxAlertId = alerts.length ? alerts[alerts.length - 1].id : null;
      markTripDataSynced(trip.trip_id, maxPosId, maxAlertId);
      syncedCount += 1;
    } catch (err) {
      // Stop on auth errors; retry later for transient errors
      if (err?.response?.status === 401) break;
    }
  }

  return { synced: syncedCount };
};
