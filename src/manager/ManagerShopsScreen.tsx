/**
 * ManagerShopsScreen — Order Manager panel ka Shops tab.
 * City ke registered shopkeepers (sellers): shop, area, category, online status.
 */
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Linking,
  Alert,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useManager } from './ManagerContext';
import { CATEGORY_GROUPS } from '../constants/orderFlow';

const categoryLabel = (id?: string): string => {
  const found = CATEGORY_GROUPS.find((g) => g.id === id);
  return found ? found.label : id || 'General';
};

export const ManagerShopsScreen = () => {
  const insets = useSafeAreaInsets();
  const { sellers } = useManager();

  const callShop = (phone: string) => {
    if (!phone) {
      Alert.alert('Shopkeeper', 'Phone number is not available.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Shopkeeper', 'Call could not be opened.');
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#16A34A" />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>Shops</Text>
        <Text style={styles.headerSub}>
          {sellers.length} shopkeeper{sellers.length === 1 ? '' : 's'}
        </Text>
      </View>

      <FlatList
        data={sellers}
        keyExtractor={(s) => s.id}
        renderItem={({ item: s }) => {
          const isOnline = s.active !== false && s.online !== false;
          return (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <View style={styles.shopIcon}>
                  <Icon name="storefront" size={20} color="#16A34A" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.shopName} numberOfLines={1}>
                    {s.shop_name || s.name}
                  </Text>
                  <Text style={styles.owner} numberOfLines={1}>
                    {s.name} • {s.area || 'No area'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.chip,
                    { backgroundColor: isOnline ? '#DCFCE7' : '#F1F5F9' },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: isOnline ? '#15803D' : '#64748B' },
                    ]}
                  >
                    {s.active === false ? 'Inactive' : isOnline ? 'Online' : 'Offline'}
                  </Text>
                </View>
              </View>
              <View style={styles.bottomRow}>
                <Text style={styles.category}>{categoryLabel(s.category)}</Text>
                <TouchableOpacity
                  style={styles.callChip}
                  onPress={() => callShop(s.phone)}
                  activeOpacity={0.8}
                >
                  <Icon name="call" size={14} color="#15803D" />
                  <Text style={styles.callText}> {s.phone || 'No phone'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
        contentContainerStyle={[styles.scroll, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Icon name="storefront-outline" size={56} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No shops yet</Text>
            <Text style={styles.emptySub}>
              Shopkeepers added by the admin will appear here.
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
  topRow: { flexDirection: 'row', alignItems: 'center' },
  shopIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  owner: { fontSize: 12.5, color: '#64748B', marginTop: 3 },
  chip: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { fontSize: 10.5, fontWeight: '800' },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  category: { fontSize: 12, fontWeight: '700', color: '#475569' },
  callChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  callText: { fontSize: 12, fontWeight: '800', color: '#15803D' },
});
