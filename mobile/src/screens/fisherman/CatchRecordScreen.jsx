import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MapPin, CheckSquare, Square, ArrowLeft } from 'lucide-react-native';
import { CustomHeader } from '../../components/ui';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetwork } from '../../store/NetworkContext';
import { useAuth } from '../../store/AuthContext';
import { useLanguage } from '../../store/LanguageContext';
import api from '../../api/axios';
import { ENDPOINTS } from '../../constants/api';
import {
  saveCatchOffline,
  markCatchSynced,
  saveCatchReportOffline,
  markCatchReportSynced,
  getCachedBoats,
} from '../../db/helpers';
import { CATCH_SPECIES, GEAR_TYPES } from '../../constants/catchCatalog';
import { COLORS, SPACING, RADIUS } from '../../constants/colors';

const generateUuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });

const getDeviceHash = async () => {
  let hash = await AsyncStorage.getItem('device_hash_id');
  if (!hash) {
    hash = `dev-${generateUuid().slice(0, 12)}`;
    await AsyncStorage.setItem('device_hash_id', hash);
  }
  return hash;
};

export default function CatchRecordScreen({ navigation }) {
  const { isConnected } = useNetwork();
  const { user } = useAuth();
  const { lang } = useLanguage();

  const [boats, setBoats] = useState([]);
  const [selectedBoat, setSelectedBoat] = useState(null);
  const [species, setSpecies] = useState(CATCH_SPECIES[0]);
  const [quantityKg, setQuantityKg] = useState('');
  const [gear, setGear] = useState(GEAR_TYPES[0].id);
  const [tripHours, setTripHours] = useState('');
  const [coords, setCoords] = useState(null);
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [consentShare, setConsentShare] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const list = getCachedBoats(user?.id) || [];
    setBoats(list);
    if (list.length > 0) setSelectedBoat(list[0]);
    detectGPS();
  }, []);

  const detectGPS = async () => {
    setDetectingLoc(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location Required', 'Enable GPS permission to attach catch coordinates.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords({
        lat: loc.coords.latitude,
        lon: loc.coords.longitude,
        acc: loc.coords.accuracy,
      });
    } catch (_) {
      Alert.alert('GPS Error', 'Unable to acquire GPS fix. Move to open sky and retry.');
    } finally {
      setDetectingLoc(false);
    }
  };

  const handleSave = async () => {
    const qty = parseFloat(quantityKg);
    const hours = parseFloat(tripHours);

    if (!species) {
      Alert.alert('Select Species', 'Please select a fish species.');
      return;
    }
    if (Number.isNaN(qty) || qty <= 0 || qty > species.maxKg) {
      Alert.alert('Invalid Quantity', `Enter weight between 0.1 and ${species.maxKg} kg for ${species.en}.`);
      return;
    }
    if (Number.isNaN(hours) || hours <= 0 || hours > species.maxHours) {
      Alert.alert('Invalid Trip Hours', `Enter trip duration between 0.1 and ${species.maxHours} hours.`);
      return;
    }
    if (!coords) {
      Alert.alert('GPS Missing', 'Please capture GPS location before saving.');
      return;
    }
    if (coords.acc && coords.acc > 150) {
      Alert.alert('Low GPS Accuracy', `GPS accuracy is ±${Math.round(coords.acc)}m (limit 150m). Tap Refresh GPS.`);
      return;
    }

    setSubmitting(true);
    try {
      const uuid = generateUuid();
      const deviceHash = await getDeviceHash();
      const reportedAt = new Date().toISOString();

      // Always save to phone SQLite first (R2)
      const localId = saveCatchOffline({
        species: species.en,
        speciesTamil: species.ta,
        quantity: qty,
        weight: qty,
        weightUnit: 'kg',
        earnings: 0,
        location: { lat: coords.lat, lng: coords.lon, name: `${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)}` },
        boatId: selectedBoat?.server_id || null,
        catchDate: reportedAt,
        fishermanId: user?.id,
      });

      const legacyRecord = {
        localId: String(localId),
        species: species.en,
        speciesTamil: species.ta,
        quantity: qty,
        weight: qty,
        weightUnit: 'kg',
        earnings: 0,
        location: { lat: coords.lat, lng: coords.lon, name: `${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)}` },
        boatId: selectedBoat?.server_id || null,
        catchDate: reportedAt,
      };

      const reportPayload = {
        uuid,
        device_hash: deviceHash,
        boat_id: selectedBoat?.server_id || null,
        species: species.en,
        quantity_kg: qty,
        gear,
        trip_hours: hours,
        lat: coords.lat,
        lon: coords.lon,
        gps_accuracy_m: coords.acc ?? null,
        reported_at: reportedAt,
      };

      if (consentShare) {
        saveCatchReportOffline(reportPayload);
      }

      if (isConnected) {
        try {
          const res = await api.post(ENDPOINTS.CATCHES_SYNC, {
            records: [legacyRecord],
            reports: consentShare ? [reportPayload] : [],
          });
          const recRes = res.data?.data?.[0];
          if (recRes?.success) {
            markCatchSynced(localId, recRes.serverId);
          }
          const r0 = res.data?.reportResults?.[0];
          if (r0?.success) {
            markCatchReportSynced(uuid);
            Alert.alert('Catch Saved & Uploaded', `${species.en} (${qty} kg) uploaded to your catch log.`);
            navigation.goBack();
            return;
          } else if (r0?.error) {
            Alert.alert('Saved Locally (Validation Notice)', `${r0.error}`);
            navigation.goBack();
            return;
          }
        } catch (_) {}
      }

      // R9.6: Offline message
      Alert.alert(
        'Saved on Phone',
        'Saved on phone, will upload later when signal returns.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CustomHeader
        title={lang === 'ta' ? 'பிடிப்பு பதிவு' : 'Record Catch Report'}
        subtitle="Works offline at sea • Auto-syncs on signal"
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Species Grid (Fixed List with Icons & Multilingual Names) */}
        <Text style={styles.label}>1. Fish Species *</Text>
        <View style={styles.speciesGrid}>
          {CATCH_SPECIES.map((sp) => {
            const active = species.id === sp.id;
            return (
              <TouchableOpacity
                key={sp.id}
                style={[styles.speciesCard, active && styles.speciesCardActive]}
                onPress={() => setSpecies(sp)}
              >
                <Text style={styles.speciesIcon}>{sp.icon}</Text>
                <Text style={[styles.speciesName, active && styles.speciesNameActive]}>{sp.en}</Text>
                <Text style={styles.speciesSub}>{sp.ta} / {sp.ml}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Quantity & Trip Hours */}
        <View style={styles.row}>
          <View style={styles.half}>
            <Text style={styles.label}>2. Quantity (kg) *</Text>
            <TextInput
              style={styles.input}
              placeholder={`e.g. 45 (max ${species.maxKg})`}
              placeholderTextColor={COLORS.textMuted}
              keyboardType="decimal-pad"
              value={quantityKg}
              onChangeText={setQuantityKg}
            />
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>3. Trip Hours *</Text>
            <TextInput
              style={styles.input}
              placeholder={`e.g. 4.5 (max ${species.maxHours})`}
              placeholderTextColor={COLORS.textMuted}
              keyboardType="decimal-pad"
              value={tripHours}
              onChangeText={setTripHours}
            />
          </View>
        </View>

        {/* Gear Type */}
        <Text style={styles.label}>4. Gear Type *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: SPACING.md }}>
          {GEAR_TYPES.map((g) => {
            const active = gear === g.id;
            return (
              <TouchableOpacity
                key={g.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setGear(g.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {g[lang] || g.en}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Boat selector (if available) */}
        {boats.length > 0 && (
          <>
            <Text style={styles.label}>Boat (Optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: SPACING.md }}>
              {boats.map((b) => {
                const active = selectedBoat?.id === b.id;
                return (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSelectedBoat(b)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{b.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}

        {/* GPS Location */}
        <Text style={styles.label}>5. GPS Location *</Text>
        <View style={styles.gpsBox}>
          <View style={{ flex: 1 }}>
            <Text style={styles.gpsText}>
              {coords
                ? `${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)} (±${Math.round(coords.acc || 0)}m)`
                : 'Acquiring GPS coordinates...'}
            </Text>
          </View>
          <TouchableOpacity style={styles.gpsBtn} onPress={detectGPS} disabled={detectingLoc}>
            {detectingLoc ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <MapPin size={18} color="#fff" />
            )}
          </TouchableOpacity>
        </View>

        {/* Opt-in Consent Notice (Section 8) */}
        <TouchableOpacity style={styles.consentBox} onPress={() => setConsentShare(!consentShare)}>
          {consentShare ? (
            <CheckSquare size={22} color={COLORS.success} />
          ) : (
            <Square size={22} color={COLORS.slate} />
          )}
          <Text style={styles.consentText}>
            Share catch in aggregated 5.5 km grid form to help the fishing community (exact spot & name are never shown publicly).
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveBtnText}>Save Catch Report</Text>
          )}
        </TouchableOpacity>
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
  backBtn: { marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  headerSub: { fontSize: 12, color: COLORS.textSecondary },
  content: { padding: SPACING.md, paddingBottom: 40 },
  label: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 8, marginTop: 4 },
  speciesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: SPACING.md,
  },
  speciesCard: {
    width: '48.5%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  speciesCardActive: {
    backgroundColor: 'rgba(0,102,204,0.22)',
    borderColor: COLORS.primaryLight,
  },
  speciesIcon: { fontSize: 22, marginBottom: 2 },
  speciesName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  speciesNameActive: { color: '#fff' },
  speciesSub: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  row: { flexDirection: 'row', gap: 10, marginBottom: SPACING.md },
  half: { flex: 1 },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primaryLight },
  chipText: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#fff', fontWeight: '700' },
  gpsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    marginBottom: SPACING.md,
  },
  gpsText: { color: COLORS.text, fontSize: 13 },
  gpsBtn: {
    backgroundColor: COLORS.primary,
    padding: 10,
    borderRadius: RADIUS.sm,
  },
  consentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: COLORS.surface,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.lg,
  },
  consentText: { flex: 1, color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
  saveBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 16,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
