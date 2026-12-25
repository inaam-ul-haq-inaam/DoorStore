/**
 * ManagerZoneScreen — Order Manager panel ka Zone tab.
 * Cities / zones (stores): open status, service radius aur delivery fees.
 */
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useManager } from './ManagerContext';
import { formatRs } from './format';

export const ManagerZoneScreen = () => {
  const insets = useSafeAreaInsets();
  const { zones, storeId } = useManager();
  // Manager apni city ka zone dekhta hai; city assign na ho to sab.
  const visibleZones = storeId ? zones.filter((z) => z.id === storeId) : zones;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#16A34A" />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>Zone</Text>
        <Text style={styles.headerSub}>
          {visibleZones.length} zone{visibleZones.length === 1 ? '' : 's'}
        </Text>
      </View>

      <FlatList
        data={visibleZones}
        keyExtractor={(z) => z.id}
        renderItem={({ item: z }) => {
          const mine = !!storeId && storeId === z.id;
          return (
            <View style={[styles.card, mine && styles.cardMine]}>
              <View style={styles.topRow}>
                <View style={styles.iconCircle}>
                  <Icon name="location" size={20} color="#16A34A" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.city} numberOfLines={1}>
                    {z.city}
                  </Text>
                  <Text style={styles.name} numberOfLines={1}>
                    {z.name}
                  </Text>
                </View>
                <View style={styles.badges}>
                  {mine && (
                    <View style={[styles.chip, { backgroundColor: '#DBEAFE' }]}>
                      <Text style={[styles.chipText, { color: '#1D4ED8' }]}>My Zone</Text>
                    </View>
                  )}
                  <View
                    style={[
                      styles.chip,
                      { backgroundColor: z.is_open ? '#DCFCE7' : '#FEE2E2' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: z.is_open ? '#15803D' : '#B91C1C' },
                      ]}
                    >
                      {z.is_open ? 'Open' : 'Closed'}
                    </Text>
                  </View>
                </View>
              </View>

              {!!z.address && (
                <View style={styles.infoRow}>
                  <Icon name="map-outline" size={14} color="#64748B" />
                  <Text style={styles.infoText}> {z.address}</Text>
                </View>
              )}
              <View style={styles.infoRow}>
                <Icon name="call-outline" size={14} color="#64748B" />
                <Text style={styles.infoText}> {z.phone || 'No phone'}</Text>
              </View>

              <View style={styles.metaGrid}>
                <View style={styles.metaBox}>
                  <Text style={styles.metaLabel}>Service radius</Text>
                  <Text style={styles.metaValue}>{z.radius_km} KM</Text>
                </View>
                <View style={styles.metaBox}>
                  <Text style={styles.metaLabel}>Base fee</Text>
                  <Text style={styles.metaValue}>{formatRs(z.base_fee)}</Text>
                </View>
                <View style={styles.metaBox}>
                  <Text style={styles.metaLabel}>Per KM</Text>
                  <Text style={styles.metaValue}>{formatRs(z.per_km_fee)}</Text>
                </View>
              </View>
            </View>
          );
        }}
        contentContainerStyle={[styles.scroll, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Icon name="location-outline" size={56} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No zones yet</Text>
            <Text style={styles.emptySub}>
              Cities and delivery zones added by the admin will appear here.
            </Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#16A34A',
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  headerSub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 3 },
  scroll: { padding: 16 },
  emptyBox: { alignItems: 'center', paddingVertical: 70 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#64748B', marginTop: 6, textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  cardMine: { borderColor: '#86EFAC' },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  city: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  name: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  badges: { alignItems: 'flex-end', gap: 4 },
  chip: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { fontSize: 10.5, fontWeight: '800' },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  infoText: { fontSize: 12.5, color: '#475569', flex: 1 },
  metaGrid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  metaBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 8,
  },
  metaLabel: { fontSize: 10, color: '#94A3B8', fontWeight: '700' },
  metaValue: { fontSize: 13, color: '#0F172A', fontWeight: '800', marginTop: 2 },
});
