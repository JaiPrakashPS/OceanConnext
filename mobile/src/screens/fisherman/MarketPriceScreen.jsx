import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  RefreshControl,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Search, RefreshCw, AlertTriangle, ArrowLeftRight, Info } from 'lucide-react-native';
import api from '../../api/axios';
import { ENDPOINTS } from '../../constants/api';
import { getCachedHarbourPrices, cacheHarbourPrices } from '../../db/helpers';
import { CustomHeader, EmptyState, StatusBadge } from '../../components/ui';
import { COLORS, SPACING, RADIUS, SHADOWS } from '../../constants/colors';

const DEFAULT_MARKETS = [
  'Chennai (Kasimedu)',
  'Chennai (Chintadripet)',
  'Tiruvallur (Ennore)',
  'Chengalpattu (Kovalam)',
  'Cuddalore Harbour',
  'Nagapattinam',
  'Mayiladuthurai (Poompuhar)',
  'Pudukkottai (Kottaipattinam)',
  'Ramanathapuram (Rameswaram)',
  'Ramanathapuram (Mandapam)',
  'Thoothukudi',
  'Tirunelveli (Uvari)',
  'Kanyakumari (Chinnamuttom)',
  'Kanyakumari (Colachel)',
];
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

const FMPIS_DISCLAIMER =
  'Prices shown are daily figures from the Fish Market Price Information System of the National Fisheries Development Board (source: fmpisnfdb.in), retrieved by this student project. They are averages and may differ from the price you receive on the day of sale, depending on quality, size and market conditions. Check the "Updated on" date before you decide where to land. This app is not affiliated with NFDB or the Department of Fisheries.';

export default function MarketPriceScreen({ navigation }) {
  const [markets, setMarkets] = useState(DEFAULT_MARKETS);
  const [selectedMarket, setSelectedMarket] = useState(DEFAULT_MARKETS[0]);
  const [compareMode, setCompareMode] = useState(false);
  const [compareMarket, setCompareMarket] = useState(DEFAULT_MARKETS[1]);
  const [prices, setPrices] = useState([]);
  const [comparePrices, setComparePrices] = useState([]);
  const [search, setSearch] = useState('');
  const [lastChecked, setLastChecked] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadMarketPrices = useCallback(async (marketName, forceFetch = false) => {
    setLoading(true);
    // 1. Load local SQLite cache first (instant, Section 9.7)
    const cached = getCachedHarbourPrices(marketName);
    if (cached.length > 0) {
      setPrices(cached);
    } else {
      setPrices([]);
    }

    try {
      const lastKey = `fmpis_last_fetch_${marketName}`;
      const lastTsStr = await AsyncStorage.getItem(lastKey);
      const lastTs = lastTsStr ? Number(lastTsStr) : 0;
      if (lastTs) setLastChecked(new Date(lastTs).toISOString());

      // A2: Fetch when online at most once every 12h, or on pull-to-refresh
      if (forceFetch || Date.now() - lastTs > TWELVE_HOURS_MS || cached.length === 0) {
        const res = await api.get(ENDPOINTS.HARBOUR_PRICES_LATEST, {
          params: { market: marketName },
        });
        const list = res.data?.data || [];
        const nowTs = Date.now();
        await AsyncStorage.setItem(lastKey, String(nowTs));
        setLastChecked(new Date(nowTs).toISOString());
        if (list.length > 0) {
          setPrices(list);
          cacheHarbourPrices(marketName, list);
        }
      }
    } catch (_) {
      // Offline: keep cached data
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get(ENDPOINTS.HARBOUR_PRICES_MARKETS);
        const list = (res.data?.data || []).map((m) => m.market);
        if (list.length > 0) {
          setMarkets(list);
          if (!list.includes(selectedMarket)) setSelectedMarket(list[0]);
          if (list[1]) setCompareMarket(list[1]);
        }
      } catch (_) {}
    })();
  }, []);

  useEffect(() => {
    loadMarketPrices(selectedMarket, false);
  }, [selectedMarket, loadMarketPrices]);

  useEffect(() => {
    if (!compareMode) return;
    const cached = getCachedHarbourPrices(compareMarket);
    if (cached.length > 0) setComparePrices(cached);
    api
      .get(ENDPOINTS.HARBOUR_PRICES_LATEST, { params: { market: compareMarket } })
      .then((res) => {
        const list = res.data?.data || [];
        if (list.length > 0) {
          setComparePrices(list);
          cacheHarbourPrices(compareMarket, list);
        }
      })
      .catch(() => {});
  }, [compareMode, compareMarket]);

  const newestUpdatedOn = prices.reduce((best, p) => {
    if (!p.updatedOn) return best;
    return !best || new Date(p.updatedOn) > new Date(best) ? p.updatedOn : best;
  }, null);

  const isStale = newestUpdatedOn
    ? (Date.now() - new Date(newestUpdatedOn).getTime()) / (1000 * 60 * 60 * 24) > 2
    : false;

  const filtered = prices.filter(
    (p) => !search || p.species?.toLowerCase().includes(search.toLowerCase())
  );

  const renderPriceCard = ({ item }) => {
    const compItem = compareMode
      ? comparePrices.find((c) => c.species?.toLowerCase() === item.species?.toLowerCase())
      : null;

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.species}>{item.species}</Text>
            <Text style={styles.sourceText}>Source: FMPIS (NFDB)</Text>
          </View>
          <StatusBadge
            label={item.updatedOn ? `Updated ${new Date(item.updatedOn).toLocaleDateString('en-IN')}` : 'No Date'}
            variant={isStale ? 'caution' : 'info'}
          />
        </View>

        <View style={styles.gradeRow}>
          <View style={styles.gradeBox}>
            <Text style={styles.gradeLabel}>Small</Text>
            <Text style={styles.gradeVal}>{item.small ? `₹${item.small}` : '—'}</Text>
          </View>
          <View style={styles.gradeBox}>
            <Text style={styles.gradeLabel}>Medium</Text>
            <Text style={styles.gradeVal}>{item.medium ? `₹${item.medium}` : '—'}</Text>
          </View>
          <View style={styles.gradeBox}>
            <Text style={styles.gradeLabel}>Large</Text>
            <Text style={styles.gradeVal}>{item.large ? `₹${item.large}` : '—'}</Text>
          </View>
        </View>

        {compareMode && (
          <View style={styles.compareBox}>
            <Text style={styles.compareTitle}>
              {compareMarket} ({compItem?.updatedOn ? new Date(compItem.updatedOn).toLocaleDateString('en-IN') : 'No data'}):
            </Text>
            <Text style={styles.compareVals}>
              S: {compItem?.small ? `₹${compItem.small}` : '—'}  ·  M: {compItem?.medium ? `₹${compItem.medium}` : '—'}  ·  L: {compItem?.large ? `₹${compItem.large}` : '—'}
            </Text>
          </View>
        )}

        <Text style={styles.metaNote}>
          Checked: {item.retrievedAt ? new Date(item.retrievedAt).toLocaleString('en-IN') : lastChecked ? new Date(lastChecked).toLocaleString('en-IN') : 'Cached'} · Prices/kg may differ on day of sale.
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <CustomHeader
        title="Tamil Nadu Market Prices"
        subtitle={
          newestUpdatedOn
            ? `Prices updated on: ${new Date(newestUpdatedOn).toLocaleDateString('en-IN')}`
            : 'Daily FMPIS (NFDB) Price Board'
        }
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() => setCompareMode(!compareMode)}
            style={styles.compareBtn}
          >
            <ArrowLeftRight size={15} color="#FFFFFF" />
            <Text style={styles.compareBtnText}>{compareMode ? 'Single' : 'Compare'}</Text>
          </TouchableOpacity>
        }
      />

      {/* Stale warning (> 2 days old, A4) */}
      {isStale && (
        <View style={styles.staleBanner}>
          <AlertTriangle size={16} color="#92400E" />
          <Text style={styles.staleText}>Prices may be out of date (more than 2 days old)</Text>
        </View>
      )}

      {/* Tamil Nadu Market Selector (No state selector per Revision 0.2) */}
      <View style={styles.marketBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8 }}>
          {markets.map((m) => {
            const active = selectedMarket === m;
            return (
              <TouchableOpacity
                key={m}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSelectedMarket(m)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{m}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {compareMode && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8, marginTop: 8 }}>
            <Text style={{ alignSelf: 'center', fontSize: 12, color: COLORS.slate, fontWeight: '600' }}>vs:</Text>
            {markets.filter((m) => m !== selectedMarket).map((m) => {
              const active = compareMarket === m;
              return (
                <TouchableOpacity
                  key={m}
                  style={[styles.chip, active && { backgroundColor: COLORS.teal, borderColor: COLORS.teal }]}
                  onPress={() => setCompareMarket(m)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{m}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* Search */}
      <View style={styles.searchWrap}>
        <Search size={16} color={COLORS.slate} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search fish species..."
          placeholderTextColor={COLORS.slate}
          value={search}
          onChangeText={setSearch}
        />
        <TouchableOpacity onPress={() => { setRefreshing(true); loadMarketPrices(selectedMarket, true); }}>
          <RefreshCw size={17} color={COLORS.oceanBlue} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item, idx) => `${item.market}_${item.species}_${idx}`}
        renderItem={renderPriceCard}
        contentContainerStyle={{ padding: SPACING.md, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); loadMarketPrices(selectedMarket, true); }}
            colors={[COLORS.oceanBlue]}
          />
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              title="No prices saved yet."
              subtitle="Connect to the internet to load prices."
            />
          ) : null
        }
        ListFooterComponent={
          <View style={styles.disclaimerBox}>
            <Info size={15} color={COLORS.navy} />
            <Text style={styles.disclaimerText}>{FMPIS_DISCLAIMER}</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.iceWhite },
  compareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  compareBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  staleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#FCD34D',
  },
  staleText: { color: '#92400E', fontSize: 12, fontWeight: '700' },
  marketBar: {
    backgroundColor: COLORS.pureWhite,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.iceWhite,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.oceanBlue, borderColor: COLORS.oceanBlue },
  chipText: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary },
  chipTextActive: { color: '#FFFFFF' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.pureWhite,
    marginHorizontal: SPACING.md,
    marginTop: SPACING.sm,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.textPrimary },
  card: {
    backgroundColor: COLORS.pureWhite,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.sm,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  species: { fontSize: 16, fontWeight: '700', color: COLORS.navy },
  sourceText: { fontSize: 12, color: COLORS.teal, fontWeight: '600', marginTop: 2 },
  gradeRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  gradeBox: {
    flex: 1,
    backgroundColor: COLORS.seaMist,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  gradeLabel: { fontSize: 11, color: COLORS.slate, fontWeight: '600' },
  gradeVal: { fontSize: 16, color: COLORS.navy, fontWeight: '800', marginTop: 2 },
  compareBox: {
    backgroundColor: COLORS.iceWhite,
    borderRadius: RADIUS.sm,
    padding: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  compareTitle: { fontSize: 12, fontWeight: '700', color: COLORS.navy },
  compareVals: { fontSize: 13, color: COLORS.oceanBlue, fontWeight: '700', marginTop: 2 },
  metaNote: { fontSize: 11, color: COLORS.slate },
  disclaimerBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.seaMist,
    borderRadius: RADIUS.md,
    padding: 12,
    marginTop: 8,
  },
  disclaimerText: { flex: 1, fontSize: 11, color: COLORS.textPrimary, lineHeight: 16 },
});
