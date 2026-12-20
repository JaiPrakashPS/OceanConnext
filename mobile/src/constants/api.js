import { NativeModules } from 'react-native';

// Automatically derive the PC's LAN IP from Expo Metro's bundle URL so Wi-Fi IP changes work automatically
const getMetroHost = () => {
  try {
    const scriptURL = NativeModules?.SourceCode?.scriptURL;
    if (scriptURL) {
      const match = scriptURL.match(/^https?:\/\/([^/:]+)/);
      if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
        return match[1];
      }
    }
  } catch (_) {}
  return '10.58.84.123';
};

export const API_BASE_URL = `http://${getMetroHost()}:5000/api/v1`;

export const ENDPOINTS = {
  // Auth
  REGISTER: '/auth/register',
  LOGIN: '/auth/login',
  REFRESH: '/auth/refresh',
  FORGOT_PASSWORD: '/auth/forgot-password',
  RESET_PASSWORD: '/auth/reset-password',

  // Profile
  MY_PROFILE: '/profile/me',
  PROFILE_BY_ID: (id) => `/profile/${id}`,

  // Boats
  BOATS: '/boats',
  BOAT_BY_ID: (id) => `/boats/${id}`,

  // Catches
  CATCHES: '/catches',
  CATCHES_SYNC: '/catches/sync',
  CATCHES_MONTHLY: '/catches/summary/monthly',

  // Fishing zones
  FISHING_ZONES: '/fishing-zones',
  FISHING_ZONE_BY_ID: (id) => `/fishing-zones/${id}`,
  MAP_DATA: '/officer/map-data',

  // SOS
  SOS: '/sos',
  SOS_SYNC: '/sos/sync',
  SOS_ACTIVE: '/sos/active',
  SOS_STATUS: (id) => `/sos/${id}/status`,
  SOS_LORA_STATUS: (messageId) => `/sos/status/${messageId}`,

  // Complaints
  COMPLAINTS: '/complaints',
  COMPLAINTS_SYNC: '/complaints/sync',
  COMPLAINT_BY_ID: (id) => `/complaints/${id}`,

  // Market prices
  MARKET_PRICES: '/fish-prices',
  MARKET_PRICES_LIVE: '/fish-prices/sync',
  MARKET_PRICES_TRENDS: '/fish-prices/trends',

  // Schemes
  SCHEMES: '/schemes',
  SCHEME_BY_ID: (id) => `/schemes/${id}`,

  // Notifications
  NOTIFICATIONS: '/notifications',
  NOTIFICATIONS_BROADCAST: '/notifications/broadcast',
  NOTIFICATION_READ: (id) => `/notifications/${id}/read`,

  // Weather
  WEATHER: '/weather',

  // Analytics
  ANALYTICS_OVERVIEW: '/analytics/overview',
  ANALYTICS_CATCHES: '/analytics/catches',

  // Offline IMBL Border Alert & Trips
  BOUNDARY_MANIFEST: '/boundary/manifest',
  BOUNDARY_FILE: (version, name) => `/boundary/files/${version}/${name}`,
  CONSENT_FISHERMAN: (id) => `/consent/fisherman/${id}`,
  CONSENT_ENABLE: (id) => `/consent/fisherman/${id}/enable`,
  TRIPS_START: '/trips/start',
  TRIPS_SYNC: '/trips/sync',
  TRIPS_MY: '/trips/my',
  TRIPS_BOAT_STATUS: (boatId) => `/trips/boat/${boatId}/status`,

  // Community Catch Recommendations
  RECOMMENDATIONS: '/recommendations',
  RECOMMENDATIONS_FILE: '/recommendations/file',
  FEEDBACK: '/feedback',
  BOAT_CATCHES: (boatId) => `/boat/${boatId}/catches`,
  CATCH_FLAG: (uuid) => `/catches/${uuid}`,

  // Daily FMPIS Harbour Prices (Tamil Nadu)
  HARBOUR_PRICES_LATEST: '/harbour-prices/latest',
  HARBOUR_PRICES_MARKETS: '/harbour-prices/markets',
  ANALYTICS_SOS: '/analytics/sos',
  ANALYTICS_INCIDENTS: '/analytics/incidents',

  // Admin
  ADMIN_USERS: '/admin/users',
  ADMIN_USER_STATUS: (id) => `/admin/users/${id}/status`,
  ADMIN_OFFICERS: '/admin/officers',
  ADMIN_OFFICER_BY_ID: (id) => `/admin/officers/${id}`,
  ADMIN_AUDIT_LOGS: '/admin/audit-logs',
};
