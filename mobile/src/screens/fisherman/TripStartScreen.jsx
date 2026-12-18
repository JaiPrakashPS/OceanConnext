import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import api from '../../api/axios';
import { ENDPOINTS } from '../../constants/api';
import { COLORS, SPACING, RADIUS } from '../../constants/colors';
import { useAuth } from '../../store/AuthContext';
import { downloadBoundaryPack, getLocalPackStatus } from '../../services/boundaryDownload';
import { getLocalBorderConsent, saveLocalBorderConsent } from '../../db/helpers';
import { getCurrentActiveTrip, startActiveTrip } from '../../services/tripSync';

export default function TripStartScreen({ navigation }) {
  const { user } = useAuth();
  const [pack, setPack] = useState(null);
  const [consent, setConsent] = useState(null);
  const [gpsFix, setGpsFix] = useState(null);
  const [activeTrip, setActiveTrip] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [starting, setStarting] = useState(false);

  const loadChecks = useCallback(async () => {
    const [packStatus, trip] = await Promise.all([
      getLocalPackStatus(),
      getCurrentActiveTrip(user.id),
    ]);
    setPack(packStatus);
    setActiveTrip(trip);

    try {
      const res = await api.get(ENDPOINTS.CONSENT_FISHERMAN(user.id));
      setConsent(res.data.data);
      saveLocalBorderConsent(user.id, res.data.data);
    } catch (_) {
      setConsent(getLocalBorderConsent(user.id));
    }

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setGpsFix(loc.coords);
      }
    } catch (_) {}
  }, [user.id]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', loadChecks);
    loadChecks();
    return unsub;
  }, [navigation, loadChecks]);

  const hasConsent = Boolean(consent?.consentGivenAt && !consent?.consentWithdrawnAt);

  const handleDownload = async (includeBaseMap) => {
    setDownloading(true);
    setProgress(null);
    try {
      const updated = await downloadBoundaryPack({
        includeBaseMap,
        wifiOnly: true,
        onProgress: (p) => setProgress(p),
      });
      setPack(updated);
      Alert.alert(
        'Download Complete',
        includeBaseMap
          ? 'IMBL boundary and 907 MB offline base map verified and ready.'
          : 'IMBL boundary line verified with SHA-256 and ready for offline use.'
      );
    } catch (err) {
      Alert.alert('Download Error', err.message || 'Could not download boundary pack.');
    } finally {
      setDownloading(false);
      setProgress(null);
    }
  };

  const handleStartTrip = async () => {
    if (!hasConsent) {
      navigation.navigate('BorderConsent');
      return;
    }
    setStarting(true);
    try {
      await startActiveTrip({ fishermanId: user.id });
      navigation.replace('BorderMap');
    } catch (err) {
      Alert.alert('Cannot Start Trip', err.message || 'Please check GPS permissions.');
    } finally {
      setStarting(false);
    }
  };

  const CheckRow = ({ ok, title, subtitle, actionLabel, onAction }) => (
    <View style={styles.checkRow}>
      <Ionicons
        name={ok ? 'checkmark-circle' : 'alert-circle'}
        size={26}
        color={ok ? COLORS.success : COLORS.secondary}
      />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.checkTitle}>{title}</Text>
        <Text style={styles.checkSub}>{subtitle}</Text>
      </View>
      {actionLabel && (
        <TouchableOpacity style={styles.smallBtn} onPress={onAction}>
          <Text style={styles.smallBtnText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pre-Trip Border Check</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Offline Readiness</Text>

          <CheckRow
            ok={hasConsent}
            title="1. Tracking Consent"
            subtitle={hasConsent ? 'Consent granted and active' : 'Consent required before tracking'}
            actionLabel={hasConsent ? 'Review' : 'Grant'}
            onAction={() => navigation.navigate('BorderConsent')}
          />

          <CheckRow
            ok={Boolean(pack?.hasGeoJson)}
            title={`2. IMBL Boundary Pack (v${pack?.version || '2026.12.1'})`}
            subtitle={`Date: ${pack?.sourceDate || '2026-12-17'} • Approval: ${pack?.approvedBy || 'PENDING'}\n${
              pack?.hasGeoJson ? 'Boundary GeoJSON verified (SHA-256)' : 'Using embedded fallback; sync latest over Wi-Fi'
            }`}
          />

          <CheckRow
            ok={Boolean(pack?.hasMbtiles)}
            title="3. Offline Base Map (907 MB)"
            subtitle={
              pack?.hasMbtiles
                ? 'South India & Sri Lanka MBTiles downloaded'
                : 'Optional 907 MB vector map (Wi-Fi recommended)'
            }
          />

          <CheckRow
            ok={Boolean(gpsFix)}
            title="4. GPS Signal"
            subtitle={
              gpsFix
                ? `Fix: ${gpsFix.latitude.toFixed(4)}, ${gpsFix.longitude.toFixed(4)} (±${Math.round(gpsFix.accuracy || 0)}m)`
                : 'Acquiring GPS fix...'
            }
            actionLabel="Refresh"
            onAction={loadChecks}
          />

          <CheckRow
            ok={true}
            title="5. Battery & Power"
            subtitle="Ensure phone has sufficient charge for an 8-hour sea trip."
          />
        </View>

        {/* Download Controls */}
        <View style={styles.card}>
          <Text style={styles.cardHeading}>Download Offline Data</Text>
          {downloading && progress && (
            <Text style={styles.progressText}>
              Downloading base map: {progress.percent}% ({Math.round(progress.written / 1048576)} / {Math.round(progress.total / 1048576)} MB)
            </Text>
          )}
          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.dlBtn, { backgroundColor: COLORS.primary }]}
              onPress={() => handleDownload(false)}
              disabled={downloading}
            >
              {downloading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.dlBtnText}>Sync Boundary Line (2.4 KB)</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.dlBtn, { backgroundColor: COLORS.surfaceLight }]}
              onPress={() => handleDownload(true)}
              disabled={downloading}
            >
              <Text style={styles.dlBtnText}>Download Map (907 MB Wi-Fi)</Text>
            </TouchableOpacity>
          </View>
        </View>

        {activeTrip ? (
          <TouchableOpacity
            style={[styles.startBtn, { backgroundColor: COLORS.success }]}
            onPress={() => navigation.replace('BorderMap')}
          >
            <Ionicons name="navigate" size={22} color="#fff" />
            <Text style={styles.startBtnText}>Open Active Border Map</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.startBtn, !hasConsent && { opacity: 0.6 }]}
            onPress={handleStartTrip}
            disabled={starting}
          >
            {starting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="play-circle" size={22} color="#fff" />
                <Text style={styles.startBtnText}>Start Sea Trip & Border Alert</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </ScrollView>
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
  backBtn: { marginRight: SPACING.md },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  content: { padding: SPACING.md, paddingBottom: 40 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeading: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: SPACING.sm },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  checkTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  checkSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  smallBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  smallBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  progressText: { color: COLORS.accentLight, fontSize: 13, fontWeight: '600', marginBottom: 8 },
  btnRow: { gap: 10 },
  dlBtn: {
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  dlBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  startBtn: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.sm,
  },
  startBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
