const fs = require('fs');
const path = require('path');

const CELL_SIZE_DEG = 0.05;
const IMBL_PATH = path.resolve(__dirname, '../../storage/boundary/2026.12.1/imbl.geojson');

const SPECIES_CONFIG = {
  Mackerel: { maxKg: 1500, maxHours: 48 },
  Sardine: { maxKg: 2500, maxHours: 48 },
  Tuna: { maxKg: 3000, maxHours: 72 },
  Pomfret: { maxKg: 800, maxHours: 48 },
  'Seer Fish': { maxKg: 1000, maxHours: 72 },
  Prawn: { maxKg: 600, maxHours: 36 },
  Squid: { maxKg: 800, maxHours: 48 },
  Anchovy: { maxKg: 2000, maxHours: 36 },
};

const toRad = (deg) => (deg * Math.PI) / 180;

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const getCellId = (lat, lon) => {
  const cLat = (Math.floor(lat / CELL_SIZE_DEG) * CELL_SIZE_DEG).toFixed(2);
  const cLon = (Math.floor(lon / CELL_SIZE_DEG) * CELL_SIZE_DEG).toFixed(2);
  return `${cLat}_${cLon}`;
};

const getCellCenter = (cellId) => {
  const [latStr, lonStr] = String(cellId).split('_');
  const baseLat = parseFloat(latStr);
  const baseLon = parseFloat(lonStr);
  return {
    lat: Number((baseLat + CELL_SIZE_DEG / 2).toFixed(4)),
    lon: Number((baseLon + CELL_SIZE_DEG / 2).toFixed(4)),
    minLat: baseLat,
    maxLat: Number((baseLat + CELL_SIZE_DEG).toFixed(4)),
    minLon: baseLon,
    maxLon: Number((baseLon + CELL_SIZE_DEG).toFixed(4)),
  };
};

// Southern Indian coastal waters bounding box
const isWithinIndiaCoastalBox = (lat, lon) => {
  if (typeof lat !== 'number' || typeof lon !== 'number') return false;
  return lat >= 6.5 && lat <= 14.5 && lon >= 74.5 && lon <= 82.5;
};

let cachedImblSegments = null;
const loadImblSegments = () => {
  if (cachedImblSegments) return cachedImblSegments;
  if (!fs.existsSync(IMBL_PATH)) return [];
  const geo = JSON.parse(fs.readFileSync(IMBL_PATH, 'utf8'));
  const segments = [];
  for (const feature of geo.features || []) {
    const coords = feature?.geometry?.coordinates || [];
    const first = coords[0];
    const last = coords[coords.length - 1];
    const isSwToNe = last[1] > first[1] || (last[1] === first[1] && last[0] > first[0]);
    const ordered = isSwToNe ? [...coords].reverse() : coords;
    for (let i = 0; i < ordered.length - 1; i++) {
      segments.push({
        p1: { lon: ordered[i][0], lat: ordered[i][1] },
        p2: { lon: ordered[i + 1][0], lat: ordered[i + 1][1] },
      });
    }
  }
  cachedImblSegments = segments;
  return segments;
};

const distanceToImblKm = (lat, lon) => {
  const segments = loadImblSegments();
  if (!segments.length) return { distKm: 999, side: 'IN' };

  let minDist = Infinity;
  let bestSeg = null;

  for (const seg of segments) {
    const cosLat = Math.cos(toRad((seg.p1.lat + seg.p2.lat) / 2));
    const x1 = seg.p1.lon * cosLat;
    const y1 = seg.p1.lat;
    const x2 = seg.p2.lon * cosLat;
    const y2 = seg.p2.lat;
    const xp = lon * cosLat;
    const yp = lat;

    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, ((xp - x1) * dx + (yp - y1) * dy) / lenSq));
    }
    const nearLon = seg.p1.lon + t * (seg.p2.lon - seg.p1.lon);
    const nearLat = seg.p1.lat + t * (seg.p2.lat - seg.p1.lat);
    const d = haversineKm(lat, lon, nearLat, nearLon);
    if (d < minDist) {
      minDist = d;
      bestSeg = seg;
    }
  }

  const segDx = bestSeg.p2.lon - bestSeg.p1.lon;
  const segDy = bestSeg.p2.lat - bestSeg.p1.lat;
  const ptDx = lon - bestSeg.p1.lon;
  const ptDy = lat - bestSeg.p1.lat;
  const cross = segDx * ptDy - segDy * ptDx;
  const side = cross > 0 ? 'LK' : 'IN';

  return { distKm: Number(minDist.toFixed(3)), side };
};

module.exports = {
  CELL_SIZE_DEG,
  SPECIES_CONFIG,
  haversineKm,
  getCellId,
  getCellCenter,
  isWithinIndiaCoastalBox,
  distanceToImblKm,
};
