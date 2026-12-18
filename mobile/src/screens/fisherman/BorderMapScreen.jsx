import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, Polyline } from 'react-native-maps';
import * as Location from 'expo-location';
import { COLORS, SPACING, RADIUS } from '../../constants/colors';
import { useAuth } from '../../store/AuthContext';
import { DEFAULT_IMBL_GEOJSON, evaluatePosition } from '../../services/positionEngine';
import { getLocalPackStatus } from '../../services/boundaryDownload';
import { triggerBorderAlert } from '../../services/alerts';
import { getCurrentActiveTrip, stopActiveTrip, syncPendingTrips } from '../../services/tripSync';

const LEVEL_STYLES = {
  safe: { bg: '#065F46', border: '#10B981', label: 'SAFE — INDIAN WATERS' },
  caution: { bg: '#92400E', border: '#F59E0B', label: 'CAUTION — APPROACHING IMBL' },
  danger: { bg: '#9A3412', border: '#F97316', label: 'DANGER — NEAR BOUNDARY' },
  crossed: { bg: '#991B1B', border: '#EF4444', label: 'CROSSED IMBL — TURN BACK' },
};

export default function BorderMapScreen({ navigation }) {
  const { user } = useAuth();
  const mapRef = useRef(null);
  const engineStateRef = useRef({
    consecutiveLkCount: 0,
    lastConfirmedLevel: 'safe',
    lastConfirmedSide: 'IN',
  });

  const [pack, setPack] = useState(null);
  const [activeTrip, setActiveTrip] = useState(null);
  const [position, setPosition] = useState(null);
  const [evalResult, setEvalResult] = useState({
    side: 'IN',
    distKm: null,
    level: 'safe',
    lowAccuracy: false,
    acc: null,
  });
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    let sub = null;
    let mounted = true;

    const init = async () => {
      const [packStatus, trip] = await Promise.all([
        getLocalPackStatus(),
        getCurrentActiveTrip(user.id),
      ]);
      if (!mounted) return;
      setPack(packStatus);
      setActiveTrip(trip);

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;

      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 10 },
        (loc) => {
          if (!mounted) return;
          const fix = {
            lat: loc.coords.latitude,
            lng: loc.coords.longitude,
            acc: loc.coords.accuracy,
          };
          setPosition(fix);
          const res = evaluatePosition(fix, engineStateRef.current, {
            geojson: packStatus.geoJsonData,
            thresholds: packStatus.thresholds,
          });
          engineStateRef.current = res.nextState;
          setEvalResult(res);

          if (!res.lowAccuracy && res.level !== 'safe') {
            triggerBorderAlert(res.level, res.distKm);
          }
        }
      );
    };

    init();
    return () => {
      mounted = false;
      if (sub) sub.remove();
    };
  }, [user.id]);

  const geojson = pack?.geoJsonData || DEFAULT_IMBL_GEOJSON;
  const polylines = (geojson.features || []).map((f, idx) => ({
    id: idx,
    coords: (f.geometry?.coordinates || []).map(([lng, lat]) => ({
      latitude: lat,
      longitude: lng,
    })),
  }));

  const badge = LEVEL_STYLES[evalResult.level] || LEVEL_STYLES.safe;

  const handleEndTrip = () => {
    Alert.alert('End Sea Trip?', 'Background border tracking will stop and your trip will sync when online.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End Trip',
        style: 'destructive',
        onPress: async () => {
          setSyncing(true);
          await stopActiveTrip();
          setSyncing(false);
          navigation.goBack();
        },
      },
    ]);
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const res = await syncPendingTrips();
      Alert.alert('Sync Complete', `Synced ${res.synced} pending trip(s) to server.`);
    } catch (e) {
      Alert.alert('Sync Pending', 'Offline right now. Data is safely stored on device.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* High-Contrast Status Banner */}
      <View style={[styles.banner, { backgroundColor: badge.bg, borderColor: badge.border }]}>
        <View style={styles.bannerTop}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.bannerTitle}>{badge.label}</Text>
        </View>
        <View style={styles.metricsRow}>
          <Text style={styles.metricBig}>
            {evalResult.distKm !== null ? `${evalResult.distKm.toFixed(2)} km` : '-- km'}
          </Text>
          <Text style={styles.metricSide}>Side: {evalResult.side}</Text>
          <Text style={styles.metricSide}>
            Ver: {pack?.version || '2026.12.1'}
          </Text>
        </View>
        {evalResult.lowAccuracy && (
          <Text style={styles.lowAccText}>
            ⚠️ Low GPS accuracy (±{Math.round(evalResult.acc || 0)}m) — ignored for crossing
          </Text>
        )}
      </View>

      {/* Map */}
      <View style={styles.mapWrap}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={{
            latitude: position?.lat || 9.28,
            longitude: position?.lng || 79.31,
            latitudeDelta: 2.2,
            longitudeDelta: 2.2,
          }}
        >
          {polylines.map((line) => (
            <Polyline
              key={line.id}
              coordinates={line.coords}
              strokeColor="#EF4444"
              strokeWidth={3}
              lineDashPattern={[8, 4]}
            />
          ))}
          {position && (
            <Marker
              coordinate={{ latitude: position.lat, longitude: position.lng }}
              title="Your Boat"
              description={`Side: ${evalResult.side} | ${evalResult.distKm ?? '--'} km`}
              pinColor={evalResult.level === 'safe' ? 'green' : 'red'}
            />
          )}
        </MapView>

        {/* Mandatory Map Credit (Section 18.5) */}
        <View style={styles.creditBox}>
          <Text style={styles.creditText}>© OpenMapTiles © OpenStreetMap contributors</Text>
        </View>
      </View>

      {/* Bottom Controls */}
      <View style={styles.footer}>
        <TouchableOpacity style={[styles.footerBtn, { backgroundColor: COLORS.primary }]} onPress={handleManualSync} disabled={syncing}>
          {syncing ? <ActivityIndicator color="#fff" /> : <Text style={styles.footerBtnText}>Sync Trips</Text>}
        </TouchableOpacity>
        {activeTrip ? (
          <TouchableOpacity style={[styles.footerBtn, { backgroundColor: COLORS.danger }]} onPress={handleEndTrip}>
            <Text style={styles.footerBtnText}>End Trip</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.footerBtn, { backgroundColor: COLORS.success }]} onPress={() => navigation.navigate('TripStart')}>
            <Text style={styles.footerBtnText}>Start Trip</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  banner: {
    padding: SPACING.md,
    borderBottomWidth: 2,
  },
  bannerTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  backBtn: { marginRight: 10 },
  bannerTitle: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
  metricsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  metricBig: { color: '#fff', fontSize: 26, fontWeight: '800' },
  metricSide: { color: '#E2E8F0', fontSize: 14, fontWeight: '700' },
  lowAccText: { color: '#FEF08A', fontSize: 12, fontWeight: '700', marginTop: 4 },
  mapWrap: { flex: 1, position: 'relative' },
  map: { flex: 1 },
  creditBox: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  creditText: { color: '#E2E8F0', fontSize: 11 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  footerBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  footerBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
