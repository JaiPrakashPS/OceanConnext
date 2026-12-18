import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Switch,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/axios';
import { ENDPOINTS } from '../../constants/api';
import { COLORS, SPACING, RADIUS } from '../../constants/colors';

const LEVEL_BADGE = {
  safe: { color: '#10B981', label: 'SAFE' },
  caution: { color: '#F59E0B', label: 'CAUTION' },
  danger: { color: '#F97316', label: 'DANGER' },
  crossed: { color: '#EF4444', label: 'CROSSED' },
};

export default function CrewStatusScreen({ navigation }) {
  const [crew, setCrew] = useState([]);
  const [fishermen, setFishermen] = useState([]);
  const [tab, setTab] = useState('trips'); // 'trips' | 'manage'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [statusRes, usersRes] = await Promise.all([
        api.get(ENDPOINTS.TRIPS_BOAT_STATUS('all')),
        api.get('/admin/users?role=fisherman&limit=50'),
      ]);
      setCrew(statusRes.data.data || []);

      const users = usersRes.data.data || [];
      const withConsent = await Promise.all(
        users.map(async (u) => {
          try {
            const cRes = await api.get(ENDPOINTS.CONSENT_FISHERMAN(u._id));
            return { ...u, borderEnabled: Boolean(cRes.data.data?.enabled) };
          } catch (_) {
            return { ...u, borderEnabled: false };
          }
        })
      );
      setFishermen(withConsent);
    } catch (err) {
      Alert.alert('Load Error', err?.response?.data?.message || 'Unable to load crew border status.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleEnable = async (fisherman) => {
    const nextVal = !fisherman.borderEnabled;
    try {
      await api.put(ENDPOINTS.CONSENT_ENABLE(fisherman._id), { enabled: nextVal });
      setFishermen((prev) =>
        prev.map((f) => (f._id === fisherman._id ? { ...f, borderEnabled: nextVal } : f))
      );
    } catch (err) {
      Alert.alert('Error', err?.response?.data?.message || 'Failed to update border alert setting.');
    }
  };

  const renderTripItem = ({ item }) => {
    const badge = LEVEL_BADGE[item.lastAlertLevel] || LEVEL_BADGE.safe;
    const pos = item.lastPosition;
    const syncText = item.lastSyncedAt ? new Date(item.lastSyncedAt).toLocaleString() : 'Never';
    return (
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <Text style={styles.name}>{item.name}</Text>
          <View style={[styles.badge, { backgroundColor: badge.color }]}>
            <Text style={styles.badgeText}>{badge.label}</Text>
          </View>
        </View>
        <Text style={styles.sub}>
          Boat: {item.boatName} {item.boatRegNo ? `(${item.boatRegNo})` : ''}
        </Text>
        <Text style={styles.sub}>
          {pos
            ? `Last Fix: ${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)} • Side: ${pos.side} • ${pos.dist_km ?? '--'} km`
            : `No data since ${new Date(item.startedAt).toLocaleTimeString()}`}
        </Text>
        <Text style={styles.meta}>
          {item.isActiveTrip ? '🟢 Active Trip' : '⚪ Ended'} • Last Sync: {syncText}
        </Text>
      </View>
    );
  };

  const renderManageItem = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.cardRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.sub}>{item.email} {item.phone ? `• ${item.phone}` : ''}</Text>
        </View>
        <Switch
          value={Boolean(item.borderEnabled)}
          onValueChange={() => toggleEnable(item)}
          trackColor={{ false: COLORS.border, true: COLORS.primary }}
          thumbColor="#fff"
        />
      </View>
      <Text style={styles.meta}>
        Border Alert: {item.borderEnabled ? 'Enabled for fisherman' : 'Disabled'}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginRight: 12 }}>
          <Ionicons name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Crew Border Status</Text>
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, tab === 'trips' && styles.tabActive]}
          onPress={() => setTab('trips')}
        >
          <Text style={[styles.tabText, tab === 'trips' && styles.tabTextActive]}>Live & Synced Trips</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'manage' && styles.tabActive]}
          onPress={() => setTab('manage')}
        >
          <Text style={[styles.tabText, tab === 'manage' && styles.tabTextActive]}>Enable Crew</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primaryLight} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={tab === 'trips' ? crew : fishermen}
          keyExtractor={(item, idx) => String(item.fishermanId || item._id || idx)}
          renderItem={tab === 'trips' ? renderTripItem : renderManageItem}
          contentContainerStyle={{ padding: SPACING.md }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); loadData(); }}
              tintColor={COLORS.primaryLight}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              {tab === 'trips' ? 'No crew border trips synced yet.' : 'No fishermen found.'}
            </Text>
          }
        />
      )}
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
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  tabs: { flexDirection: 'row', padding: SPACING.sm, gap: 8 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { color: COLORS.textSecondary, fontWeight: '600' },
  tabTextActive: { color: '#fff', fontWeight: '700' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  sub: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
  meta: { fontSize: 12, color: COLORS.textMuted, marginTop: 6 },
  empty: { textAlign: 'center', color: COLORS.textMuted, marginTop: 40, fontSize: 14 },
});
