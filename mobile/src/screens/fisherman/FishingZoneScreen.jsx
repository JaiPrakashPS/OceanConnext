import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Polygon, Polyline, Marker } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../../api/axios';
import { ENDPOINTS } from '../../constants/api';
import { cacheRecommendations, getCachedRecommendations } from '../../db/helpers';
import { computeBoundaryMetrics, DEFAULT_IMBL_GEOJSON } from '../../services/positionEngine';
import { CATCH_SPECIES, getSpeciesLabel, RECOMMENDATION_DISCLAIMER } from '../../constants/catchCatalog';
import { useLanguage } from '../../store/LanguageContext';
import { COLORS, SPACING, RADIUS } from '../../constants/colors';

const CELL_SIZE = 0.05;

const getCellPolygonCoords = (cellId) => {
  const [latStr, lonStr] = String(cellId).split('_');
  const minLat = parseFloat(latStr);
  const minLon = parseFloat(lonStr);
  const maxLat = minLat + CELL_SIZE;
  const maxLon = minLon + CELL_SIZE;
  return [
    { latitude: minLat, longitude: minLon },
    { latitude: minLat, longitude: maxLon },
    { latitude: maxLat, longitude: maxLon },
    { latitude: maxLat, longitude: minLon },
  ];
};

const getCellFillColor = (rec) => {
  if (rec.border_suppressed) return 'rgba(239, 68, 68, 0.55)';
  if (rec.catch_per_hour_kg >= 25) return 'rgba(16, 185, 129, 0.60)';
  if (rec.catch_per_hour_kg >= 12) return 'rgba(245, 158, 11, 0.55)';
  return 'rgba(56, 189, 248, 0.55)';
};

export default function FishingZoneScreen({ navigation }) {
  const { lang } = useLanguage();
  const mapRef = useRef(null);

  const [recs, setRecs] = useState([]);
  const [selectedSpecies, setSelectedSpecies] = useState('All');
  const [showSatellite, setShowSatellite] = useState(true);
  const [selectedCell, setSelectedCell] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [nearBorderKm, setNearBorderKm] = useState(null);
  const [voting, setVoting] = useState(false);

  const loadRecommendations = async () => {
    setLoading(true);
    setFetchError('');
    try {
      const cached = getCachedRecommendations();
      if (cached.length > 0) setRecs(cached);

      // Always attempt backend fetch (works on local LAN even if internetReachable is false)
      const res = await api.get(ENDPOINTS.RECOMMENDATIONS_FILE, { timeout: 6000 });
      const list = res.data?.data || [];
      setRecs(list);
      if (list.length > 0) {
        cacheRecommendations(list);
      }
    } catch (err) {
      const cached = getCachedRecommendations();
      if (cached.length === 0) {
        setFetchError(err?.response?.data?.message || err?.message || 'Unable to load recommendations from server.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecommendations();
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          const imbl = computeBoundaryMetrics(loc.coords.latitude, loc.coords.longitude);
          if (imbl.side === 'LK' || imbl.distKm <= 10) {
            setNearBorderKm(imbl.distKm);
          }
        }
      } catch (_) {}
    })();
  }, []);

  const filtered = recs.filter((r) => {
    const spMatch = selectedSpecies === 'All' || r.species.toLowerCase() === selectedSpecies.toLowerCase();
    const satMatch = showSatellite || !r.satellite_flag || r.real_trips > 0 || r.synthetic_weight > 0;
    return spMatch && satMatch;
  });

  // Deduplicate by cell_id for map polygon rendering (top species per cell)
  const cellMap = new Map();
  for (const r of filtered) {
    if (!cellMap.has(r.cell_id)) cellMap.set(r.cell_id, r);
  }
  const visibleCells = Array.from(cellMap.values());
  const hasSynthetic = visibleCells.some((c) => c.synthetic_weight > 0);

  const imblLines = (DEFAULT_IMBL_GEOJSON.features || []).map((f, idx) => ({
    id: idx,
    coords: f.geometry.coordinates.map(([lng, lat]) => ({ latitude: lat, longitude: lng })),
  }));

  const submitVote = async (vote) => {
    if (!selectedCell) return;
    setVoting(true);
    try {
      const deviceHash = (await AsyncStorage.getItem('device_hash_id')) || 'mobile-user';
      await api.post(ENDPOINTS.FEEDBACK, {
        cell_id: selectedCell.cell_id,
        species: selectedCell.species,
        device_hash: deviceHash,
        vote,
      });
      Alert.alert('Thank You', 'Your feedback helps improve community catch recommendations.');
    } catch (e) {
      Alert.alert('Sign In / Network Required', 'Sign in while online to submit recommendation feedback.');
    } finally {
      setVoting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 10 }}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Fish Recommendations</Text>
          <Text style={styles.headerSub}>
            {visibleCells.length} grid cells (0.05°) • 30-day weighted
          </Text>
        </View>
        <TouchableOpacity onPress={loadRecommendations} style={[styles.satBtn, { marginRight: 6 }]}>
          <Ionicons name="refresh" size={16} color={COLORS.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setShowSatellite(!showSatellite)} style={styles.satBtn}>
          <Ionicons name="planet" size={16} color={showSatellite ? '#38BDF8' : COLORS.textMuted} />
          <Text style={styles.satBtnText}>INCOIS</Text>
        </TouchableOpacity>
      </View>

      {/* R16 Synthetic Data Warning */}
      {hasSynthetic && (
        <View style={styles.synthBanner}>
          <Ionicons name="flask" size={16} color="#FEF08A" />
          <Text style={styles.synthBannerText}>Test data, not real catches</Text>
        </View>
      )}

      {/* Error banner if offline with no cache */}
      {fetchError ? (
        <View style={styles.borderBanner}>
          <Ionicons name="alert-circle" size={18} color="#fff" />
          <Text style={styles.borderBannerText}>{fetchError}</Text>
        </View>
      ) : null}

      {/* R12 Phone within 10 km of IMBL Warning */}
      {nearBorderKm !== null && (
        <View style={styles.borderBanner}>
          <Ionicons name="warning" size={18} color="#fff" />
          <Text style={styles.borderBannerText}>
            Border Warning: You are {nearBorderKm.toFixed(1)} km from IMBL (&lt; 10 km). Recommendations suppressed near border.
          </Text>
        </View>
      )}

      {/* Species Filter */}
      <View style={styles.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12 }}>
          <TouchableOpacity
            style={[styles.chip, selectedSpecies === 'All' && styles.chipActive]}
            onPress={() => setSelectedSpecies('All')}
          >
            <Text style={[styles.chipText, selectedSpecies === 'All' && styles.chipTextActive]}>All</Text>
          </TouchableOpacity>
          {CATCH_SPECIES.map((sp) => {
            const active = selectedSpecies === sp.id;
            return (
              <TouchableOpacity
                key={sp.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSelectedSpecies(sp.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {sp.icon} {sp[lang] || sp.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Map */}
      <View style={{ flex: 1 }}>
        {loading && visibleCells.length === 0 ? (
          <ActivityIndicator size="large" color={COLORS.primaryLight} style={{ marginTop: 60 }} />
        ) : (
          <MapView
            ref={mapRef}
            style={{ flex: 1 }}
            initialRegion={{
              latitude: 10.2,
              longitude: 78.8,
              latitudeDelta: 5.5,
              longitudeDelta: 5.5,
            }}
          >
            {imblLines.map((line) => (
              <Polyline
                key={line.id}
                coordinates={line.coords}
                strokeColor="#EF4444"
                strokeWidth={2.5}
                lineDashPattern={[6, 4]}
              />
            ))}

            {visibleCells.map((cell) => (
              <React.Fragment key={`${cell.cell_id}_${cell.species}`}>
                <Polygon
                  coordinates={getCellPolygonCoords(cell.cell_id)}
                  fillColor={getCellFillColor(cell)}
                  strokeColor={cell.border_suppressed ? '#EF4444' : cell.satellite_flag && showSatellite ? '#38BDF8' : '#10B981'}
                  strokeWidth={2}
                  tappable
                  onPress={() => setSelectedCell(cell)}
                />
                <Marker
                  coordinate={{ latitude: cell.center_lat, longitude: cell.center_lon }}
                  onPress={() => setSelectedCell(cell)}
                  pinColor={cell.border_suppressed ? 'red' : cell.catch_per_hour_kg >= 25 ? 'green' : 'orange'}
                />
              </React.Fragment>
            ))}
          </MapView>
        )}

        {/* Tap-through Card (R11, R13, Section 16) */}
        {selectedCell && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>
                  {selectedCell.border_suppressed
                    ? '⚠️ Boundary Warning (< 10 km to IMBL)'
                    : `${getSpeciesLabel(selectedCell.species, lang)} • ${selectedCell.catch_per_hour_kg} kg/hr`}
                </Text>
                <Text style={styles.cardSub}>
                  Cell {selectedCell.cell_id} •{' '}
                  {selectedCell.synthetic_weight > 0
                    ? 'Test data, not real catches'
                    : selectedCell.confidence === 'community'
                    ? 'Community Verified'
                    : 'Limited Data'}
                  {selectedCell.satellite_flag ? ' • INCOIS PFZ' : ''}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedCell(null)}>
                <Ionicons name="close-circle" size={24} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>

            {selectedCell.border_suppressed ? (
              <Text style={styles.suppressedText}>
                No fishing recommendation is shown within 10 km of the India–Sri Lanka boundary. Follow official charts and border warnings.
              </Text>
            ) : (
              <>
                <Text style={styles.evidenceText}>
                  Evidence: {selectedCell.real_trips} real trip(s) • {selectedCell.real_devices} boat/device(s)
                  {selectedCell.data_window_start
                    ? ` • ${new Date(selectedCell.data_window_start).toLocaleDateString()} – ${new Date(selectedCell.data_window_end).toLocaleDateString()}`
                    : ''}
                </Text>

                <View style={styles.feedbackRow}>
                  <TouchableOpacity
                    style={[styles.fbBtn, { backgroundColor: 'rgba(16,185,129,0.2)', borderColor: COLORS.success }]}
                    onPress={() => submitVote('accurate')}
                    disabled={voting}
                  >
                    <Text style={styles.fbText}>👍 This was accurate</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.fbBtn, { backgroundColor: 'rgba(239,68,68,0.2)', borderColor: COLORS.danger }]}
                    onPress={() => submitVote('not_accurate')}
                    disabled={voting}
                  >
                    <Text style={styles.fbText}>👎 Not accurate</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            <Text style={styles.disclaimer}>{RECOMMENDATION_DISCLAIMER}</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  headerSub: { fontSize: 11, color: COLORS.textSecondary },
  satBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  satBtnText: { color: COLORS.text, fontSize: 11, fontWeight: '700' },
  synthBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#713F12',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  synthBannerText: { color: '#FEF08A', fontSize: 12, fontWeight: '700' },
  borderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#991B1B',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  borderBannerText: { flex: 1, color: '#fff', fontSize: 12, fontWeight: '700' },
  filterWrap: { paddingVertical: 8, backgroundColor: COLORS.surface },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primaryLight },
  chipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: '#fff', fontWeight: '700' },
  card: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  cardSub: { fontSize: 12, color: COLORS.accentLight, marginTop: 2 },
  suppressedText: { color: '#FCA5A5', fontSize: 13, marginVertical: 6 },
  evidenceText: { color: COLORS.textSecondary, fontSize: 12, marginBottom: 10 },
  feedbackRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  fbBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
  },
  fbText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  disclaimer: { color: COLORS.textMuted, fontSize: 10, lineHeight: 14 },
});
