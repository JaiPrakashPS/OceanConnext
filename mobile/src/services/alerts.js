import { Platform, Vibration } from 'react-native';
import * as Notifications from 'expo-notifications';

let initialized = false;
let lastAlertAt = 0;
let lastAlertLevel = 'safe';

export const initAlertNotifications = async () => {
  if (initialized) return;
  initialized = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('imbl-alerts', {
      name: 'Maritime Border Alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 250, 500, 250, 800],
      sound: 'default',
      enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    await Notifications.requestPermissionsAsync();
  }
};

const ALERT_COPY = {
  caution: (distKm) => ({
    title: '⚠️ Approaching Maritime Border',
    body: `You are ${distKm.toFixed(2)} km from the India-Sri Lanka IMBL. Prepare to turn back.`,
    vibrate: [0, 300, 150, 300],
  }),
  danger: (distKm) => ({
    title: '🚨 DANGER: Very Close to Border',
    body: `Only ${distKm.toFixed(2)} km from the IMBL! Turn back toward Indian waters immediately.`,
    vibrate: [0, 500, 200, 500, 200, 500],
  }),
  crossed: (distKm) => ({
    title: '🛑 BORDER CROSSED — TURN BACK NOW',
    body: `You have crossed ${distKm.toFixed(2)} km past the India-Sri Lanka IMBL. Return immediately.`,
    vibrate: [0, 800, 200, 800, 200, 800],
  }),
};

export const triggerBorderAlert = async (level, distKm) => {
  if (!level || level === 'safe') {
    lastAlertLevel = 'safe';
    return;
  }

  const now = Date.now();
  const isEscalation = level !== lastAlertLevel;
  // Cooldown 25s for same level so it repeats urgently without flooding every fix
  if (!isEscalation && now - lastAlertAt < 25000) {
    return;
  }

  lastAlertAt = now;
  lastAlertLevel = level;

  const copy = ALERT_COPY[level]?.(distKm ?? 0);
  if (!copy) return;

  try {
    Vibration.vibrate(copy.vibrate);
  } catch (_) {}

  try {
    await initAlertNotifications();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: copy.title,
        body: copy.body,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        ...(Platform.OS === 'android' ? { channelId: 'imbl-alerts' } : {}),
      },
      trigger: null,
    });
  } catch (_) {}
};

export const notifyTrackingStopped = async (reason) => {
  try {
    await initAlertNotifications();
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Border Tracking Stopped',
        body: reason || 'Active trip tracking has ended.',
        sound: 'default',
      },
      trigger: null,
    });
  } catch (_) {}
};
