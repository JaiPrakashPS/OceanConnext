/**
 * On-device India-Sri Lanka IMBL Position Engine (Pure JS, offline-first)
 * Computes side of boundary ('IN' | 'LK'), distance in km, accuracy gating,
 * hysteresis for crossing confirmation, and alert levels.
 */

// Default embedded 1974/1976 IMBL segments (longitude, latitude) as fallback
// Matches backend/storage/boundary/2026.12.1/imbl.geojson
export const DEFAULT_IMBL_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'IMBL Bay of Bengal (1976)' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [80.05, 10.08333333],
          [80.08333333, 10.09666667],
          [80.15833333, 10.14],
          [80.76666667, 10.55],
          [81.04166667, 10.695],
          [81.93333333, 11.045],
          [82.40666667, 11.26666667],
          [83.36666667, 11.44333333],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'IMBL Palk Bay (1974)' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [80.05, 10.08333333],
          [79.58333333, 9.95],
          [79.37666667, 9.66916667],
          [79.51166667, 9.36333333],
          [79.53333333, 9.21666667],
          [79.53333333, 9.1],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'IMBL Gulf of Mannar (1976)' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [79.53333333, 9.1],
          [79.52166667, 9.0],
          [79.48833333, 8.89666667],
          [79.30333333, 8.66666667],
          [79.21666667, 8.62],
          [79.07833333, 8.52],
          [78.92333333, 8.37],
          [78.895, 8.20333333],
          [78.76166667, 7.58833333],
          [78.64666667, 7.35],
          [78.20333333, 6.51333333],
          [77.845, 5.89833333],
          [77.17666667, 5.0],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'IMBL Gulf of Mannar extension (1976)' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [77.17666667, 5.0],
          [77.02333333, 4.784],
        ],
      },
    },
  ],
};

const toRad = (deg) => (deg * Math.PI) / 180;

export const haversineKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/**
 * Convert GeoJSON FeatureCollection into oriented segments (NE -> SW)
 * so cross-product side test is consistent across all 4 IMBL segments.
 */
export const extractOrientedSegments = (geojson = DEFAULT_IMBL_GEOJSON) => {
  const segments = [];
  const features = geojson?.features || [];

  for (const feature of features) {
    const coords = feature?.geometry?.coordinates || [];
    if (coords.length < 2) continue;

    // Ensure each polyline is ordered from North/East toward South/West
    const first = coords[0];
    const last = coords[coords.length - 1];
    const isSwToNe = last[1] > first[1] || (last[1] === first[1] && last[0] > first[0]);
    const ordered = isSwToNe ? [...coords].reverse() : coords;

    for (let i = 0; i < ordered.length - 1; i++) {
      segments.push({
        p1: { lng: ordered[i][0], lat: ordered[i][1] },
        p2: { lng: ordered[i + 1][0], lat: ordered[i + 1][1] },
      });
    }
  }
  return segments;
};

/**
 * Closest point on segment [p1, p2] to (lat, lng) using equirectangular projection,
 * then exact Haversine distance in km.
 */
export const closestPointOnSegment = (lat, lng, p1, p2) => {
  const cosLat = Math.cos(toRad((p1.lat + p2.lat) / 2));
  const x1 = p1.lng * cosLat;
  const y1 = p1.lat;
  const x2 = p2.lng * cosLat;
  const y2 = p2.lat;
  const xp = lng * cosLat;
  const yp = lat;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;

  let t = 0;
  if (lenSq > 0) {
    t = ((xp - x1) * dx + (yp - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
  }

  const nearLng = p1.lng + t * (p2.lng - p1.lng);
  const nearLat = p1.lat + t * (p2.lat - p1.lat);
  const distKm = haversineKm(lat, lng, nearLat, nearLng);

  return { lat: nearLat, lng: nearLng, distKm };
};

/**
 * Determine side ('IN' or 'LK') and minimum distance (km) to the IMBL.
 */
export const computeBoundaryMetrics = (lat, lng, geojson = DEFAULT_IMBL_GEOJSON) => {
  const segments = extractOrientedSegments(geojson);
  if (segments.length === 0) {
    return { side: 'UNKNOWN', distKm: null, nearestPoint: null };
  }

  let best = null;
  let bestSeg = null;

  for (const seg of segments) {
    const candidate = closestPointOnSegment(lat, lng, seg.p1, seg.p2);
    if (!best || candidate.distKm < best.distKm) {
      best = candidate;
      bestSeg = seg;
    }
  }

  // Oriented NE -> SW:
  // Vector seg = (p2.lng - p1.lng, p2.lat - p1.lat)
  // Vector pt  = (lng - p1.lng, lat - p1.lat)
  // Cross = seg.x * pt.y - seg.y * pt.x
  // Right of NE->SW vector (West / North-West = India) => cross < 0
  // Left of NE->SW vector (East / South-East = Sri Lanka) => cross > 0
  const segDx = bestSeg.p2.lng - bestSeg.p1.lng;
  const segDy = bestSeg.p2.lat - bestSeg.p1.lat;
  const ptDx = lng - bestSeg.p1.lng;
  const ptDy = lat - bestSeg.p1.lat;
  const cross = segDx * ptDy - segDy * ptDx;

  const side = cross > 0 ? 'LK' : 'IN';

  return {
    side,
    distKm: Number(best.distKm.toFixed(3)),
    nearestPoint: { lat: best.lat, lng: best.lng },
  };
};

/**
 * Evaluate a GPS fix with accuracy gating (F12) and crossing hysteresis (Section 12/13).
 *
 * @param {object} fix - { lat, lng, acc }
 * @param {object} state - { consecutiveLkCount, lastConfirmedLevel, lastConfirmedSide }
 * @param {object} options - { geojson, thresholds: { caution, danger }, maxAccuracyMeters }
 */
export const evaluatePosition = (
  fix,
  state = { consecutiveLkCount: 0, lastConfirmedLevel: 'safe', lastConfirmedSide: 'IN' },
  options = {}
) => {
  const {
    geojson = DEFAULT_IMBL_GEOJSON,
    thresholds = { caution: 2, danger: 0.5 },
    maxAccuracyMeters = 50,
  } = options;

  const acc = typeof fix.acc === 'number' ? fix.acc : null;
  const lowAccuracy = acc !== null && acc > maxAccuracyMeters;
  const metrics = computeBoundaryMetrics(fix.lat, fix.lng, geojson);

  // F12: Low-accuracy GPS fixes are flagged and not used for crossing decisions
  if (lowAccuracy) {
    return {
      ...metrics,
      acc,
      lowAccuracy: true,
      level: state.lastConfirmedLevel || 'safe',
      nextState: state,
      levelChanged: false,
    };
  }

  let consecutiveLkCount = state.consecutiveLkCount || 0;
  if (metrics.side === 'LK') {
    consecutiveLkCount += 1;
  } else {
    consecutiveLkCount = 0;
  }

  let level = 'safe';
  let confirmedSide = metrics.side;

  if (metrics.side === 'LK') {
    // Hysteresis: require 2 consecutive high-accuracy fixes on LK side (or > 0.1 km deep)
    if (consecutiveLkCount >= 2 || metrics.distKm > 0.1) {
      level = 'crossed';
      confirmedSide = 'LK';
    } else {
      // First jitter fix near the line stays at danger until confirmed
      level = 'danger';
      confirmedSide = state.lastConfirmedSide || 'IN';
    }
  } else if (metrics.distKm <= thresholds.danger) {
    level = 'danger';
  } else if (metrics.distKm <= thresholds.caution) {
    level = 'caution';
  } else {
    level = 'safe';
  }

  const levelChanged = level !== state.lastConfirmedLevel;

  return {
    side: confirmedSide,
    rawSide: metrics.side,
    distKm: metrics.distKm,
    nearestPoint: metrics.nearestPoint,
    acc,
    lowAccuracy: false,
    level,
    levelChanged,
    nextState: {
      consecutiveLkCount,
      lastConfirmedLevel: level,
      lastConfirmedSide: confirmedSide,
    },
  };
};
