import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, TextInput, RefreshControl, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/axios';
import { ENDPOINTS } from '../../constants/api';
import { COLORS, SPACING, RADIUS, SHADOWS } from '../../constants/colors';
import { useLanguage } from '../../store/LanguageContext';
import { getAllCatches } from '../../db/helpers';

export default function CatchMonitorScreen({ navigation }) {
  const { t, lang } = useLanguage();
  const [catches, setCatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [stats, setStats] = useState({ totalWeight: 0, totalEarnings: 0, count: 0 });

  const load = useCallback(async (isRefresh = false) => {
    if (!isRefresh) setLoading(true);
    try {
      const res = await api.get(ENDPOINTS.BOAT_CATCHES('all'));
      const list = (res.data?.data || []).filter(
        (item) => !search || item.species?.toLowerCase().includes(search.toLowerCase())
      );
      setCatches(list);
      setStats({
        totalWeight: list.reduce((sum, item) => sum + (item.quantity_kg || 0), 0),
        totalEarnings: list.filter((i) => i.status === 'flagged').length,
        count: list.length,
      });
    } catch (_) {
      const local = getAllCatches(100).filter((item) =>
        !search || item.species.toLowerCase().includes(search.toLowerCase())
      );
      setCatches(local.map((item) => ({
        ...item,
        _id: `local-catch-${item.local_id}`,
        quantity_kg: item.weight,
        reported_at: item.catch_date,
      })));
      setStats({
        totalWeight: local.reduce((sum, item) => sum + (item.weight || 0), 0),
        totalEarnings: 0,
        count: local.length,
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search]);

  const handleFlag = async (item) => {
    if (!item.uuid) return;
    const nextStatus = item.status === 'flagged' ? 'valid' : 'flagged';
    try {
      await api.patch(ENDPOINTS.CATCH_FLAG(item.uuid), { status: nextStatus });
      setCatches((prev) =>
        prev.map((c) => (c.uuid === item.uuid ? { ...c, status: nextStatus } : c))
      );
    } catch (err) {
      Alert.alert('Error', err?.response?.data?.message || 'Unable to update report status.');
    }
  };

  useEffect(() => { load(); }, []);

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.speciesRow}>
        <View style={styles.fishIcon}>
          <Ionicons name="fish" size={20} color={COLORS.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.species}>{item.species}</Text>
          <Text style={styles.fisherman}>
            {item.fisherman_id?.name || item.fishermenId?.name || (lang === 'ta' ? 'அறியப்படாத மீனவர்' : 'Crew Member')}
          </Text>
        </View>
        <View style={styles.statsCol}>
          <Text style={styles.weight}>{item.quantity_kg ?? item.weight} kg</Text>
          <Text style={styles.earnings}>
            {item.trip_hours ? `${item.trip_hours}h • ${item.gear || ''}` : ''}
          </Text>
        </View>
      </View>
      <View style={[styles.metaRow, { justifyContent: 'space-between' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="calendar-outline" size={12} color={COLORS.textMuted} />
          <Text style={styles.metaText}>
            {' '}{(item.reported_at || item.catchDate) ? new Date(item.reported_at || item.catchDate).toLocaleDateString('en-IN') : 'N/A'}
          </Text>
          {item.boat_id?.name && <>
            <Text style={styles.metaDot}>·</Text>
            <Text style={styles.metaText}>{item.boat_id.name}</Text>
          </>}
        </View>
        {item.uuid && (
          <TouchableOpacity
            onPress={() => handleFlag(item)}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 6,
              backgroundColor: item.status === 'flagged' ? 'rgba(239,68,68,0.2)' : 'rgba(245,158,11,0.18)',
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: item.status === 'flagged' ? COLORS.danger : COLORS.secondary }}>
              {item.status === 'flagged' ? 'Flagged (Restore)' : 'Flag Incorrect'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{lang === 'ta' ? 'மீன்பிடி கண்காணிப்பு' : 'Catch Monitor'}</Text>
        <View style={{ width: 36 }} />
      </View>
      <View style={styles.statsRow}>
        {[
          { label: lang === 'ta' ? 'மொத்த மீன்பிடிப்பு' : 'Total Catches', value: stats.count, icon: 'fish', color: COLORS.primary },
          { label: lang === 'ta' ? 'மொத்த எடை' : 'Total Weight', value: `${stats.totalWeight.toFixed(0)} kg`, icon: 'scale', color: COLORS.success },
          { label: lang === 'ta' ? 'மொத்த வருவாய்' : 'Total Revenue', value: `₹${(stats.totalEarnings / 1000).toFixed(0)}K`, icon: 'cash', color: COLORS.secondary },
        ].map(s => (
          <View key={s.label} style={[styles.statCard, { borderColor: s.color + '44' }]}>
            <Ionicons name={s.icon} size={16} color={s.color} />
            <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.searchBar}>
        <Ionicons name="search" size={18} color={COLORS.textMuted} />
        <TextInput style={styles.searchInput} value={search} onChangeText={setSearch} placeholder={t('catch.searchPlaceholder') || 'Search by species...'} placeholderTextColor={COLORS.textMuted} returnKeyType="search" onSubmitEditing={() => load()} />
      </View>
      {loading ? <ActivityIndicator color={COLORS.primary} size="large" style={{ marginTop: 60 }} /> : (
        <FlatList
          data={catches}
          renderItem={renderItem}
          keyExtractor={i => i._id || String(i.local_id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(true); }} tintColor={COLORS.primary} />}
          ListEmptyComponent={<View style={styles.empty}><Ionicons name="fish-outline" size={48} color={COLORS.textMuted} /><Text style={styles.emptyText}>{t('catch.noCatches') || 'No catches found'}</Text></View>}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.backgroundLight, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  statsRow: { flexDirection: 'row', paddingHorizontal: SPACING.md, gap: SPACING.sm, marginBottom: SPACING.sm },
  statCard: { flex: 1, backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, padding: SPACING.sm, alignItems: 'center', borderWidth: 1, gap: 3 },
  statValue: { fontSize: 15, fontWeight: '800' },
  statLabel: { fontSize: 9, color: COLORS.textMuted, textAlign: 'center' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, marginHorizontal: SPACING.md, marginBottom: SPACING.sm, paddingHorizontal: SPACING.md, borderWidth: 1, borderColor: COLORS.border },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 14, paddingVertical: 12 },
  list: { paddingHorizontal: SPACING.md, gap: 10, paddingBottom: 40 },
  card: { backgroundColor: COLORS.surface, borderRadius: RADIUS.lg, padding: SPACING.md, borderWidth: 1, borderColor: COLORS.border, ...SHADOWS.sm },
  speciesRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  fishIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.primary + '22', justifyContent: 'center', alignItems: 'center' },
  species: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  fisherman: { fontSize: 12, color: COLORS.textSecondary },
  statsCol: { alignItems: 'flex-end' },
  weight: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  earnings: { fontSize: 12, color: COLORS.success, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 12, color: COLORS.textMuted },
  metaDot: { color: COLORS.textMuted },
  empty: { alignItems: 'center', marginTop: 80, gap: 12 },
  emptyText: { fontSize: 16, color: COLORS.textMuted },
});
