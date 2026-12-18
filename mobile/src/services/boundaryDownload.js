import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import api from '../api/axios';
import { API_BASE_URL, ENDPOINTS } from '../constants/api';
import { DEFAULT_IMBL_GEOJSON } from './positionEngine';

const BOUNDARY_DIR = `${FileSystem.documentDirectory}boundary/`;
const MANIFEST_PATH = `${BOUNDARY_DIR}manifest.json`;
const GEOJSON_PATH = `${BOUNDARY_DIR}imbl.geojson`;
const MBTILES_PATH = `${BOUNDARY_DIR}india-srilanka.mbtiles`;
const RESUME_STATE_KEY = 'boundary_mbtiles_resume';

// Minimal pure-JS SHA-256 for verifying imbl.geojson (2.3 KB) offline without native deps
const sha256Hex = (str) => {
  const utf8 = unescape(encodeURIComponent(str));
  const bytes = new Array(utf8.length);
  for (let i = 0; i < utf8.length; i++) bytes[i] = utf8.charCodeAt(i);

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push((bitLen / Math.pow(2, i * 8)) & 0xff);

  const rotr = (n, x) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < bytes.length; i += 64) {
    const w = new Array(64);
    for (let j = 0; j < 16; j++) {
      w[j] = (bytes[i + j * 4] << 24) | (bytes[i + j * 4 + 1] << 16) | (bytes[i + j * 4 + 2] << 8) | bytes[i + j * 4 + 3];
    }
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(7, w[j - 15]) ^ rotr(18, w[j - 15]) ^ (w[j - 15] >>> 3);
      const s1 = rotr(17, w[j - 2]) ^ rotr(19, w[j - 2]) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[j] + w[j]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0; d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
};

const ensureDir = async () => {
  const info = await FileSystem.getInfoAsync(BOUNDARY_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(BOUNDARY_DIR, { intermediates: true });
  }
};

export const fetchManifest = async () => {
  await ensureDir();
  const res = await api.get(`${ENDPOINTS.BOUNDARY_MANIFEST}?region=IN-LK`);
  const manifest = res.data.data;
  await FileSystem.writeAsStringAsync(MANIFEST_PATH, JSON.stringify(manifest));
  return manifest;
};

export const getLocalPackStatus = async () => {
  await ensureDir();
  const [manifestInfo, geoInfo, mbtilesInfo] = await Promise.all([
    FileSystem.getInfoAsync(MANIFEST_PATH),
    FileSystem.getInfoAsync(GEOJSON_PATH, { size: true }),
    FileSystem.getInfoAsync(MBTILES_PATH, { size: true }),
  ]);

  let manifest = null;
  if (manifestInfo.exists) {
    try {
      manifest = JSON.parse(await FileSystem.readAsStringAsync(MANIFEST_PATH));
    } catch (_) {}
  }

  let geoJsonData = DEFAULT_IMBL_GEOJSON;
  if (geoInfo.exists) {
    try {
      geoJsonData = JSON.parse(await FileSystem.readAsStringAsync(GEOJSON_PATH));
    } catch (_) {}
  }

  return {
    hasManifest: manifestInfo.exists,
    hasGeoJson: geoInfo.exists,
    hasMbtiles: mbtilesInfo.exists,
    mbtilesSizeBytes: mbtilesInfo.exists ? mbtilesInfo.size : 0,
    version: manifest?.version || '2026.12.1',
    sourceDate: manifest?.source_date || '2026-12-17',
    approvedBy: manifest?.approved_by || 'PENDING',
    thresholds: manifest?.alert_thresholds_km || { caution: 2, danger: 0.5 },
    manifest,
    geoJsonData,
  };
};

export const downloadBoundaryPack = async ({ includeBaseMap = false, wifiOnly = true, onProgress } = {}) => {
  await ensureDir();

  const net = await NetInfo.fetch();
  if (!net.isConnected) {
    throw new Error('No internet connection. Connect to Wi-Fi to download boundary data.');
  }
  if (includeBaseMap && wifiOnly && net.type !== 'wifi') {
    throw new Error('Offline base map is 907 MB. Please connect to Wi-Fi before downloading.');
  }

  const token = await AsyncStorage.getItem('accessToken');
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  const manifest = await fetchManifest();
  const geoFile = manifest.files.find((f) => f.type === 'geojson');
  const mbtilesFile = manifest.files.find((f) => f.type === 'mbtiles');

  // 1. Download and SHA-256 verify imbl.geojson
  if (geoFile) {
    const geoUrl = `${API_BASE_URL.replace(/\/api\/v1$/, '')}${geoFile.url}`;
    const res = await FileSystem.downloadAsync(geoUrl, GEOJSON_PATH, {
      headers: authHeaders,
    });
    if (res.status !== 200) {
      await FileSystem.deleteAsync(GEOJSON_PATH, { idempotent: true });
      throw new Error(`Failed to download boundary line (HTTP ${res.status}).`);
    }
    const content = await FileSystem.readAsStringAsync(GEOJSON_PATH);
    const actualHash = sha256Hex(content);
    if (geoFile.sha256 && actualHash !== geoFile.sha256) {
      await FileSystem.deleteAsync(GEOJSON_PATH, { idempotent: true });
      throw new Error('Checksum mismatch on IMBL boundary file. Download rejected.');
    }
  }

  // 2. Optionally download 907 MB offline base map with resume support
  if (includeBaseMap && mbtilesFile) {
    const mbUrl = `${API_BASE_URL.replace(/\/api\/v1$/, '')}${mbtilesFile.url}`;
    const savedSnapshot = await AsyncStorage.getItem(RESUME_STATE_KEY);

    const callback = (dp) => {
      if (onProgress && dp.totalBytesExpectedToWrite > 0) {
        onProgress({
          written: dp.totalBytesWritten,
          total: dp.totalBytesExpectedToWrite,
          percent: Math.round((dp.totalBytesWritten / dp.totalBytesExpectedToWrite) * 100),
        });
      }
    };

    const downloadResumable = savedSnapshot
      ? FileSystem.createDownloadResumable(
          mbUrl,
          MBTILES_PATH,
          { headers: authHeaders },
          callback,
          JSON.parse(savedSnapshot).resumeData
        )
      : FileSystem.createDownloadResumable(
          mbUrl,
          MBTILES_PATH,
          { headers: authHeaders },
          callback
        );

    try {
      const result = await downloadResumable.downloadAsync();
      await AsyncStorage.removeItem(RESUME_STATE_KEY);
      const info = await FileSystem.getInfoAsync(result.uri, { size: true });
      if (mbtilesFile.size_bytes && info.size !== mbtilesFile.size_bytes) {
        throw new Error(`Incomplete map pack (${info.size} / ${mbtilesFile.size_bytes} bytes).`);
      }
    } catch (err) {
      try {
        const snap = downloadResumable.savable();
        await AsyncStorage.setItem(RESUME_STATE_KEY, JSON.stringify(snap));
      } catch (_) {}
      throw err;
    }
  }

  return getLocalPackStatus();
};
