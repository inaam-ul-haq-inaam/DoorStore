import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  Modal,
  Linking,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useRider, RiderDelivery } from './RiderContext';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

const formatRs = (n?: number) =>
  typeof n === 'number' ? `Rs. ${n.toLocaleString()}` : '—';

const RIDER_STATUS_LABELS: Record<string, string> = {
  accepted: 'Accepted',
  rider_assigned: 'Accepted',
  picked: 'Picked',
  on_delivery: 'On the Way',
  completed: 'Delivered',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const riderStatusLabel = (status?: string) => {
  if (!status) return '—';
  return RIDER_STATUS_LABELS[status] || status.charAt(0).toUpperCase() + status.slice(1);
};

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

const pickupCoords = (order: RiderDelivery) => {
  const sections: any[] = Array.isArray(order.order_sections) ? order.order_sections : [];
  const loc = sections.find(
    (s: any) => isFiniteNumber(s?.seller_location?.lat) && isFiniteNumber(s?.seller_location?.lng),
  )?.seller_location;
  return loc ? { lat: loc.lat as number, lng: loc.lng as number } : null;
};

const openMaps = (lat: unknown, lng: unknown, address?: string) => {
  let url = '';
  if (isFiniteNumber(lat) && isFiniteNumber(lng)) {
    url = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  } else {
    const text = (address || '').trim();
    if (text) {
      url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`;
    }
  }
  if (!url) {
    Alert.alert('Location missing', 'This order does not have this location.');
    return;
  }
  Linking.openURL(url).catch(() => {
    Alert.alert('Map error', 'Could not open Google Maps.');
  });
};

export const RiderHomeScreen = () => {
  const insets = useSafeAreaInsets();
  const {
    riderName,
    riderPhone,
    loading,
    available,
    mine,
    busyOrderId,
    acceptDelivery,
    logout,
  } = useRider();
  const [profileOpen, setProfileOpen] = useState(false);
  const [detailOrder, setDetailOrder] = useState<RiderDelivery | null>(null);

  const renderDetail = (o: RiderDelivery) => {
    const b = o.rider_broadcast;
    const isOpen = b?.status === 'open';
    const items: any[] = Array.isArray(o.items) ? o.items : [];
    const pick = pickupCoords(o);
    const pickupAddress = b?.pickup || '';
    const deliveryAddress = b?.delivery || o.delivery_address || '';
    return (
      <View style={styles.detailCard}>
        <View style={styles.detailHeader}>
          <Text style={styles.detailTitle}>
            Order #{String(o.id).slice(0, 8).toUpperCase()}
          </Text>
          <Text style={styles.detailStatus}>
            {isOpen ? 'Open' : riderStatusLabel(o.status)}
          </Text>
        </View>

        <Text style={styles.detailLabel}>Pickup location</Text>
        <Text style={styles.detailValue}>{pickupAddress || '—'}</Text>
        <TouchableOpacity
          style={styles.mapBtn}
          onPress={() => openMaps(pick?.lat, pick?.lng, pickupAddress)}
        >
          <Icon name="map-outline" size={16} color="#FFFFFF" />
          <Text style={styles.mapBtnText}> Open Pickup in Google Maps</Text>
        </TouchableOpacity>

        <Text style={styles.detailLabel}>Drop location</Text>
        <Text style={styles.detailValue}>{deliveryAddress || '—'}</Text>
        <TouchableOpacity
          style={styles.mapBtn}
          onPress={() => openMaps(o.delivery_lat, o.delivery_lng, deliveryAddress)}
        >
          <Icon name="map-outline" size={16} color="#FFFFFF" />
          <Text style={styles.mapBtnText}> Open Drop in Google Maps</Text>
        </TouchableOpacity>

        <View style={styles.detailDivider} />

        <Text style={styles.detailLabel}>Payment</Text>
        <Text style={styles.detailValue}>
          {b?.payment_type === 'cod' ? 'COD' : 'Advance'} • Total collect {formatRs(b?.total_collect)}
        </Text>
        <Text style={styles.detailValue}>
          Order cost {formatRs(b?.order_cost ?? o.total_amount)} • Delivery charges {formatRs(b?.delivery_charges)}
        </Text>
        <Text style={styles.detailValue}>Distance {b?.distance_km ?? o.distance_km ?? 0} km</Text>

        <View style={styles.detailDivider} />

        <Text style={styles.detailLabel}>Order items</Text>
        {items.length === 0 ? (
          <Text style={styles.detailValue}>No items in this order.</Text>
        ) : (
          items.map((it: any, idx: number) => {
            const qty = Number(it?.quantity) || 1;
            const lineTotal = Math.round((Number(it?.price) || 0) * qty);
            return (
              <View key={idx} style={styles.detailItemRow}>
                <Text style={styles.detailItemName}>
                  {it?.name || 'Item'} x {qty}
                </Text>
                <Text style={styles.detailItemPrice}>{formatRs(lineTotal)}</Text>
              </View>
            );
          })
        )}

        {(o.customer_name || o.customer_phone) && (
          <>
            <View style={styles.detailDivider} />
            <Text style={styles.detailLabel}>Customer</Text>
            <Text style={styles.detailValue}>
              {o.customer_name || 'Customer'}
              {o.customer_phone ? ` • ${o.customer_phone}` : ''}
            </Text>
          </>
        )}

        {isOpen && (
          <TouchableOpacity
            style={[styles.acceptBtn, busyOrderId === o.id && styles.acceptBtnDisabled]}
            disabled={busyOrderId === o.id}
            onPress={() => {
              setDetailOrder(null);
              acceptDelivery(o);
            }}
          >
            {busyOrderId === o.id ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.acceptBtnText}>Accept</Text>
            )}
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.closeDetailBtn}
          onPress={() => setDetailOrder(null)}
        >
          <Text style={styles.closeDetailText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 12, paddingBottom: 40 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={styles.logoBox}>
            <Icon name="bicycle" size={24} color="#FFFFFF" />
          </View>
          <View style={styles.headerTitles}>
            <Text style={styles.brandName}>Door Store</Text>
            <Text style={styles.brandRole}>- Rider</Text>
          </View>
          <TouchableOpacity
            style={styles.profileCircle}
            activeOpacity={0.8}
            onPress={() => setProfileOpen(true)}
          >
            <Icon name="person" size={23} color="#16A34A" />
          </TouchableOpacity>
        </View>

        <Text style={styles.welcomeText} numberOfLines={1}>
          Welcome back, {riderName}
        </Text>

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={colors.primaryDark} />
          </View>
        ) : (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Available Deliveries</Text>
              <Text style={styles.sectionCount}>{available.length}</Text>
            </View>
            {available.length === 0 ? (
              <Text style={styles.emptyText}>No open deliveries right now.</Text>
            ) : (
              available.map((o) => {
                const b = o.rider_broadcast;
                return (
                  <TouchableOpacity
                    key={o.id}
                    style={styles.card}
                    activeOpacity={0.85}
                    onPress={() => setDetailOrder(o)}
                  >
                    <Text style={styles.cardTitle}>
                      {b?.pickup || 'Pickup'} → {b?.delivery || 'Delivery'}
                    </Text>
                    <Text style={styles.cardSub}>
                      {b?.payment_type === 'cod' ? 'COD' : 'Advance'} • Total collect {formatRs(b?.total_collect)}
                    </Text>
                    <Text style={styles.cardSub}>
                      Distance {b?.distance_km ?? 0} km • Order {formatRs(o.total_amount)}
                    </Text>
                    <Text style={styles.cardSub}>Tap to view details</Text>
                    <TouchableOpacity
                      style={[
                        styles.acceptBtn,
                        busyOrderId === o.id && styles.acceptBtnDisabled,
                      ]}
                      disabled={busyOrderId === o.id}
                      onPress={() => acceptDelivery(o)}
                    >
                      {busyOrderId === o.id ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.acceptBtnText}>Accept</Text>
                      )}
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })
            )}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>My Deliveries</Text>
              <Text style={styles.sectionCount}>{mine.length}</Text>
            </View>
            {mine.length === 0 ? (
              <Text style={styles.emptyText}>You have no assigned deliveries yet.</Text>
            ) : (
              mine.map((o) => (
                <TouchableOpacity
                  key={o.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => setDetailOrder(o)}
                >
                  <Text style={styles.cardTitle}>
                    {o.customer_name || 'Customer'} • {riderStatusLabel(o.status)}
                  </Text>
                  <Text style={styles.cardSub}>
                    {o.delivery_address || '—'}
                  </Text>
                  <Text style={styles.cardSub}>
                    Total {formatRs(o.total_amount)}
                  </Text>
                  <Text style={styles.cardSub}>Tap to view details</Text>
                </TouchableOpacity>
              ))
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={!!detailOrder}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailOrder(null)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView
            style={styles.detailScroll}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
            showsVerticalScrollIndicator={false}
          >
            {detailOrder && renderDetail(detailOrder)}
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={profileOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.profileCard}>
            <View style={styles.profileAvatar}>
              <Icon name="person" size={30} color="#16A34A" />
            </View>
            <Text style={styles.profileName}>{riderName}</Text>
            <Text style={styles.profileRole}>Rider</Text>
            {!!riderPhone && <Text style={styles.profilePhone}>{riderPhone}</Text>}
            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={() => {
                setProfileOpen(false);
                logout();
              }}
            >
              <Icon name="log-out-outline" size={18} color="#FFFFFF" />
              <Text style={styles.logoutText}> Logout</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => setProfileOpen(false)}
            >
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  scroll: { paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  logoBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: { flex: 1, marginLeft: 10 },
  brandName: { fontSize: 20, fontWeight: '900', color: '#16A34A' },
  brandRole: { fontSize: 13.5, fontWeight: '800', color: '#F59E0B', marginTop: 1 },
  profileCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeText: { fontSize: 13, color: '#64748B', fontWeight: '600', marginBottom: 16 },
  loaderWrap: { paddingVertical: 40, alignItems: 'center' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  sectionCount: {
    backgroundColor: '#DCFCE7',
    color: '#15803D',
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 10,
    fontSize: 12,
  },
  emptyText: { fontSize: 13, color: '#94A3B8', marginBottom: 16, paddingHorizontal: 4 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  cardSub: { fontSize: 12, color: '#64748B', marginTop: 4 },
  acceptBtn: {
    marginTop: 10,
    backgroundColor: '#16A34A',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  acceptBtnDisabled: { opacity: 0.6 },
  acceptBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  detailScroll: { width: '100%' },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    width: '100%',
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  detailTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  detailStatus: {
    fontSize: 12,
    fontWeight: '800',
    color: '#15803D',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
  },
  detailLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#94A3B8',
    marginTop: 12,
    textTransform: 'uppercase',
  },
  detailValue: { fontSize: 13, color: '#334155', marginTop: 4, fontWeight: '600' },
  detailDivider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 12 },
  detailItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
    marginTop: 2,
  },
  detailItemName: { fontSize: 13, color: '#334155', flex: 1, fontWeight: '600' },
  detailItemPrice: { fontSize: 13, color: '#0F172A', fontWeight: '700', marginLeft: 8 },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563EB',
    paddingVertical: 9,
    borderRadius: 10,
    marginTop: 8,
  },
  mapBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  closeDetailBtn: { paddingVertical: 10, alignItems: 'center', marginTop: 10 },
  closeDetailText: { fontSize: 14, fontWeight: '700', color: '#64748B' },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    width: '100%',
    alignItems: 'center',
  },
  profileAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  profileName: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  profileRole: { fontSize: 12.5, color: '#16A34A', fontWeight: '700', marginTop: 2 },
  profilePhone: { fontSize: 13, color: '#64748B', marginTop: 4 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EF4444',
    borderRadius: 12,
    paddingVertical: 12,
    width: '100%',
    marginTop: 18,
  },
  logoutText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  closeBtn: { paddingVertical: 10, marginTop: 4 },
  closeText: { fontSize: 14, fontWeight: '700', color: '#64748B' },
});
