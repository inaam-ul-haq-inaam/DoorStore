/**
 * ManagerRidersScreen — Order Manager panel ka Riders tab.
 * `riders` collection + orders me assigned riders (deliveries count ke sath).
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

export const ManagerRidersScreen = () => {
  const insets = useSafeAreaInsets();
  const { riders } = useManager();

  const callRider = (phone: string) => {
    if (!phone) {
      Alert.alert('Rider', 'Phone number is not available.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Rider', 'Call could not be opened.');
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#16A34A" />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.headerTitle}>Riders</Text>
        <Text style={styles.headerSub}>
          {riders.length} rider{riders.length === 1 ? '' : 's'}
        </Text>
      </View>

      <FlatList
        data={riders}
        keyExtractor={(r) => r.id}
        renderItem={({ item: r }) => (
          <View style={styles.card}>
            <View style={styles.avatar}>
              <Icon name="bicycle" size={20} color="#16A34A" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <View style={styles.nameRow}>
                <Text style={styles.name} numberOfLines={1}>
                  {r.name}
                </Text>
                <View
                  style={[
                    styles.chip,
                    { backgroundColor: r.active ? '#DCFCE7' : '#F1F5F9' },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: r.active ? '#15803D' : '#64748B' },
                    ]}
                  >
                    {r.active ? (r.online ? 'Online' : 'Active') : 'Inactive'}
                  </Text>
                </View>
              </View>
              <Text style={styles.phone}>{r.phone || 'No phone'}</Text>
              <Text style={styles.meta}>
                {r.deliveries} deliver{r.deliveries === 1 ? 'y' : 'ies'}
                {r.area ? ` • ${r.area}` : ''}
              </Text>
            </View>
            {!!r.phone && (
              <TouchableOpacity
                style={styles.callBtn}
                onPress={() => callRider(r.phone)}
                activeOpacity={0.8}
              >
                <Icon name="call" size={17} color="#FFFFFF" />
              </TouchableOpacity>
            )}
          </View>
        )}
        contentContainerStyle={[styles.scroll, { paddingBottom: 110 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Icon name="bicycle-outline" size={56} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No riders yet</Text>
            <Text style={styles.emptySub}>
              Riders will appear here when they are added or accept an order.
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
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '800', color: '#0F172A', flexShrink: 1 },
  chip: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  chipText: { fontSize: 10.5, fontWeight: '800' },
  phone: { fontSize: 13, color: '#475569', marginTop: 3 },
  meta: { fontSize: 11.5, color: '#94A3B8', marginTop: 2 },
  callBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
});
