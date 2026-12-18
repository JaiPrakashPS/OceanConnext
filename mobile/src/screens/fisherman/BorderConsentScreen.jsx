import React, { useState, useEffect } from 'react';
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
import api from '../../api/axios';
import { ENDPOINTS } from '../../constants/api';
import { COLORS, SPACING, RADIUS } from '../../constants/colors';
import { useAuth } from '../../store/AuthContext';
import { getLocalBorderConsent, saveLocalBorderConsent } from '../../db/helpers';
import { stopActiveTrip } from '../../services/tripSync';

const CONSENT_TEXT_VERSION = 'v1.0';

export default function BorderConsentScreen({ navigation }) {
  const { user } = useAuth();
  const [consent, setConsent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConsent = async () => {
    setLoading(true);
    try {
      const res = await api.get(ENDPOINTS.CONSENT_FISHERMAN(user.id));
      const data = res.data.data;
      setConsent(data);
      saveLocalBorderConsent(user.id, data);
    } catch (_) {
      const local = getLocalBorderConsent(user.id);
      if (local) setConsent(local);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConsent();
  }, []);

  const hasActiveConsent = Boolean(consent?.consentGivenAt && !consent?.consentWithdrawnAt);

  const handleAction = async (action) => {
    setSaving(true);
    try {
      const res = await api.post(ENDPOINTS.CONSENT_FISHERMAN(user.id), {
        action,
        consentTextVersion: CONSENT_TEXT_VERSION,
      });
      const updated = res.data.data;
      setConsent(updated);
      saveLocalBorderConsent(user.id, updated);

      if (action === 'withdraw') {
        await stopActiveTrip('Consent withdrawn by fisherman.');
        Alert.alert('Consent Withdrawn', 'Location tracking has been stopped and consent withdrawn.');
      } else {
        Alert.alert('Consent Recorded', 'You can now run the pre-trip check and start border alert tracking.');
      }
    } catch (err) {
      // Offline fallback: update local SQLite so withdrawal mid-trip still stops tracking immediately
      const localUpdate = {
        enabled: action === 'grant' ? true : consent?.enabled ?? false,
        consentGivenAt: action === 'grant' ? new Date().toISOString() : consent?.consentGivenAt,
        consentWithdrawnAt: action === 'withdraw' ? new Date().toISOString() : null,
        consentTextVersion: CONSENT_TEXT_VERSION,
      };
      saveLocalBorderConsent(user.id, localUpdate);
      setConsent(localUpdate);
      if (action === 'withdraw') {
        await stopActiveTrip('Consent withdrawn offline.');
        Alert.alert('Consent Withdrawn (Offline)', 'Tracking stopped immediately.');
      } else {
        Alert.alert('Saved Offline', 'Consent recorded locally and will sync when online.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Border Alert Consent</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primaryLight} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={[styles.statusCard, hasActiveConsent ? styles.statusGranted : styles.statusPending]}>
              <Ionicons
                name={hasActiveConsent ? 'shield-checkmark' : 'shield-outline'}
                size={28}
                color={hasActiveConsent ? COLORS.success : COLORS.secondary}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.statusTitle}>
                  {hasActiveConsent ? 'Consent Active' : 'Consent Required'}
                </Text>
                <Text style={styles.statusSub}>
                  {hasActiveConsent
                    ? `Granted on ${new Date(consent.consentGivenAt).toLocaleString()}`
                    : consent?.consentWithdrawnAt
                    ? `Withdrawn on ${new Date(consent.consentWithdrawnAt).toLocaleString()}`
                    : 'Please review and accept before starting an IMBL trip.'}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>What Is Tracked</Text>
              <Text style={styles.bodyText}>
                • Your GPS coordinates (latitude, longitude, accuracy) and computed distance/side relative to the India-Sri Lanka International Maritime Boundary Line (IMBL).
                {'\n'}• Border proximity and crossing alert events.
              </Text>

              <Text style={styles.sectionTitle}>When Tracking Runs</Text>
              <Text style={styles.bodyText}>
                • ONLY during an active trip (between tapping "Start Trip" and "End Trip").
                {'\n'}• No location data is collected outside active trips or in shore/non-trip hours.
              </Text>

              <Text style={styles.sectionTitle}>Who Can See Your Location</Text>
              <Text style={styles.bodyText}>
                • Only you and the authorized Fisheries Officer / supervisor assigned to your boat.
                {'\n'}• Location data is not used for any other purpose and is not shared with third parties.
              </Text>
            </View>

            <View style={styles.disclaimerCard}>
              <Text style={styles.disclaimerTitle}>Advisory Disclaimer</Text>
              <Text style={styles.disclaimerText}>
                The border alert is an advisory aid that helps you understand your approximate position relative to the India-Sri Lanka maritime boundary. It is not a legal or navigational authority. Follow official nautical charts, Coast Guard and Navy instructions, and fisheries department rules. Check the boundary data version and date before you go to sea.
              </Text>
            </View>

            {!hasActiveConsent ? (
              <TouchableOpacity
                style={[styles.btn, styles.btnPrimary]}
                onPress={() => handleAction('grant')}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>I Understand & Grant Consent</Text>
                )}
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.btn, styles.btnPrimary]}
                  onPress={() => navigation.navigate('TripStart')}
                >
                  <Text style={styles.btnText}>Continue to Pre-Trip Check</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.btn, styles.btnDanger]}
                  onPress={() =>
                    Alert.alert(
                      'Withdraw Consent?',
                      'Withdrawing consent will immediately stop any active border tracking.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Withdraw', style: 'destructive', onPress: () => handleAction('withdraw') },
                      ]
                    )
                  }
                  disabled={saving}
                >
                  <Text style={styles.btnText}>Withdraw Consent</Text>
                </TouchableOpacity>
              </>
            )}
          </>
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
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.md,
    borderWidth: 1,
  },
  statusGranted: { backgroundColor: 'rgba(16,185,129,0.12)', borderColor: COLORS.success },
  statusPending: { backgroundColor: 'rgba(245,158,11,0.12)', borderColor: COLORS.secondary },
  statusTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  statusSub: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.accentLight, marginTop: 10, marginBottom: 4 },
  bodyText: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 21 },
  disclaimerCard: {
    backgroundColor: 'rgba(245,158,11,0.1)',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
  },
  disclaimerTitle: { fontSize: 14, fontWeight: '700', color: COLORS.secondary, marginBottom: 4 },
  disclaimerText: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 20 },
  btn: {
    paddingVertical: 15,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  btnPrimary: { backgroundColor: COLORS.primary },
  btnDanger: { backgroundColor: COLORS.danger },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
