/**
 * SellerOrdersScreen — seller ke saare forwarded sections, status filter ke sath.
 */
import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { ScreenLoader } from '../components/ScreenLoader';
import { EmptyState } from '../components/EmptyState';
import { useSeller } from './SellerContext';
import { SectionCard } from './SectionCard';

type FilterId = 'all' | 'new' | 'accepted' | 'ready' | 'completed';

const FILTERS: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'ready', label: 'Ready' },
  { id: 'completed', label: 'Completed' },
];

export const SellerOrdersScreen = () => {
  const insets = useSafeAreaInsets();
  const {
    seller,
    loading,
    mySections,
    busyKey,
    acceptSection,
    rejectSection,
    markReady,
    sendToManager,
    callOrderManager,
  } = useSeller();
  const [filter, setFilter] = useState<FilterId>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return mySections;
    if (filter === 'completed') {
      return mySections.filter((m) => m.order.status === 'completed');
    }
    return mySections.filter((m) => m.section.status === filter);
  }, [mySections, filter]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>My Orders</Text>
        <Text style={styles.headerSub} numberOfLines={1}>
          {seller ? `${seller.shop_name} — ${seller.area}` : 'Shopkeeper'}
        </Text>
      </View>

      <View style={styles.filterRow}>
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <TouchableOpacity
              key={f.id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setFilter(f.id)}
              activeOpacity={0.8}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <ScreenLoader />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title="No Orders Here"
          subtitle="Orders forwarded to you by the Order Manager will appear here."
          iconSize={72}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => `${item.order.id}-${item.section.id}`}
          contentContainerStyle={[styles.list, { paddingBottom: 110 + insets.bottom }]}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const key = `${item.order.id}-${item.section.id}`;
            return (
              <SectionCard
                item={item}
                busy={busyKey === key}
                onAccept={() => acceptSection(item)}
                onReject={() => rejectSection(item)}
                onReady={() => markReady(item)}
                onSend={() => sendToManager(item)}
                onCall={callOrderManager}
              />
            );
          }}
          ListHeaderComponent={
            <View style={styles.countRow}>
              <Icon name="receipt-outline" size={14} color={colors.textMuted} />
              <Text style={styles.countText}> {filtered.length} order section(s)</Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, paddingBottom: 6 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: colors.textMain },
  headerSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  chipTextActive: { color: '#FFFFFF' },
  list: { paddingHorizontal: 16, paddingTop: 10 },
  countRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, marginLeft: 2 },
  countText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
});
