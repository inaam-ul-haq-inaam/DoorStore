/**
 * AssignRiderModal — Assign Rider screen (admin app).
 *
 * Pickup, delivery, auto KM, payment type, manager ka order cost, delivery
 * charges (rider ki payment) aur auto total collect. Broadcast bhejne par
 * order doc par rider_broadcast (status open) save hota hai.
 *
 * Demo riders se Accept karke First Accept Wins yahan test ho sakta hai.
 */
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../../../theme/colors';
import { firebaseDb } from '../../../services/firebase';
import {
  acceptRiderBroadcast,
  DEMO_RIDERS,
  PAYMENT_TYPE_LABELS,
  sendRiderBroadcast,
  totalCollect,
  type PaymentType,
  type RiderBroadcast,
} from '../../../services/riderDispatch';

export interface AssignRiderOrder {
  id: string;
  delivery_address?: string;
  distance_km?: number;
  delivery_fee?: number | 'Pending';
  items?: any[];
  order_sections?: any[];
  rider_broadcast?: RiderBroadcast | null;
  rider_name?: string | null;
  rider_phone?: string | null;
}

interface Props {
  visible: boolean;
  order: AssignRiderOrder | null;
  onClose: () => void;
}

export const AssignRiderModal = ({ visible, order, onClose }: Props) => {
  const [pickup, setPickup] = useState('');
  const [delivery, setDelivery] = useState('');
  const [distance, setDistance] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>('cod');
  const [orderCost, setOrderCost] = useState('');
  const [deliveryCharges, setDeliveryCharges] = useState('');
  const [busy, setBusy] = useState(false);
  const [broadcast, setBroadcast] = useState<RiderBroadcast | null>(null);

  // Live broadcast — koi rider accept kare to turant dikhe.
  useEffect(() => {
    if (!visible || !order) return undefined;
    const unsub = firebaseDb
      .collection('orders')
      .doc(order.id)
      .onSnapshot((snap: any) => {
        const data = snap?.data?.() || {};
        setBroadcast(data.rider_broadcast || null);
      });
    return unsub;
  }, [visible, order]);

  // Form order se bharo: distance auto, cost items se, charges delivery fee se.
  useEffect(() => {
    if (!visible || !order) return;
    const items = order.items || [];
    const subtotal = items.reduce(
      (sum: number, it: any) => sum + (Number(it?.price) || 0) * (Number(it?.quantity) || 0),
      0
    );
    const saved = order.rider_broadcast;
    const sections = order.order_sections || [];
    const firstSeller = sections.find(
      (s: any) => s.status !== 'new' && (s.seller_shop || s.seller_name),
    );
    const suggestedPickup = firstSeller
      ? [
          firstSeller.seller_shop || firstSeller.seller_name,
          [firstSeller.seller_area, firstSeller.seller_address].filter(Boolean).join(', '),
        ]
          .filter(Boolean)
          .join(', ')
      : '';
    setPickup(saved?.pickup || suggestedPickup);
    setDelivery(order.delivery_address || '');
    setDistance(order.distance_km ? String(order.distance_km) : '');
    setPaymentType(saved?.payment_type || 'cod');
    setOrderCost(String(saved?.order_cost ?? Math.round(subtotal)));
    setDeliveryCharges(
      saved?.delivery_charges != null
        ? String(saved.delivery_charges)
        : typeof order.delivery_fee === 'number'
          ? String(order.delivery_fee)
          : ''
    );
  }, [visible, order]);

  const collect = totalCollect(paymentType, Number(orderCost), Number(deliveryCharges));
  const live = broadcast || order?.rider_broadcast || null;
  const isOpen = live?.status === 'open';

  const handleSend = async () => {
    if (!order) return;
    if (!pickup.trim()) {
      Alert.alert('Pickup missing', 'Enter the shop address where the rider will pick up the items.');
      return;
    }
    if (!delivery.trim()) {
      Alert.alert('Delivery missing', 'Enter the delivery address.');
      return;
    }
    const charges = Number(deliveryCharges);
    if (!deliveryCharges.trim() || Number.isNaN(charges) || charges < 0) {
      Alert.alert('Delivery charges', 'Enter valid delivery charges.');
      return;
    }
    setBusy(true);
    try {
      const data = await sendRiderBroadcast(order.id, {
        pickup,
        delivery,
        distance_km: Number(distance) || 0,
        payment_type: paymentType,
        order_cost: Number(orderCost) || 0,
        delivery_charges: charges,
      });
      setBroadcast(data);
      Alert.alert('Broadcast sent', 'Order sent to riders. First Accept Wins.');
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Broadcast was not saved.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptAsRider = async (riderId: string, name: string, phone: string) => {
    if (!order) return;
    setBusy(true);
    try {
      await acceptRiderBroadcast(order.id, { id: riderId, name, phone });
    } catch (e: any) {
      Alert.alert('Accept failed', e?.message || 'Another rider accepted first.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Icon name="close" size={26} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Assign Rider</Text>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 28 }}>
          <Text style={styles.label}>Pickup location</Text>
          <TextInput
            style={styles.input}
            value={pickup}
            editable={!isOpen}
            placeholder="Shop address"
            placeholderTextColor={colors.textMuted}
            onChangeText={setPickup}
          />

          <Text style={styles.label}>Delivery location</Text>
          <TextInput
            style={[styles.input, { height: 70 }]}
            value={delivery}
            editable={!isOpen}
            multiline
            placeholder="Delivery address"
            placeholderTextColor={colors.textMuted}
            onChangeText={setDelivery}
          />

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Distance (KM)</Text>
              <TextInput
                style={styles.input}
                value={distance}
                editable={!isOpen}
                keyboardType="numeric"
                placeholder="Auto"
                placeholderTextColor={colors.textMuted}
                onChangeText={setDistance}
              />
              <Text style={styles.hint}>Auto from order</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.label}>Order cost (Rs.)</Text>
              <TextInput
                style={styles.input}
                value={orderCost}
                editable={!isOpen}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                onChangeText={setOrderCost}
              />
              <Text style={styles.hint}>Entered by the manager</Text>
            </View>
          </View>

          <Text style={styles.label}>Payment type</Text>
          <View style={styles.row}>
            {(['cod', 'advance'] as PaymentType[]).map((type) => {
              const active = paymentType === type;
              return (
                <TouchableOpacity
                  key={type}
                  disabled={isOpen}
                  onPress={() => setPaymentType(type)}
                  style={[styles.toggle, active && styles.toggleActive]}
                >
                  <Text style={[styles.toggleText, active && styles.toggleTextActive]}>
                    {type === 'cod' ? 'COD' : 'Advance'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.hint}>{PAYMENT_TYPE_LABELS[paymentType]}</Text>

          <Text style={styles.label}>Delivery charges (rider payment) Rs.</Text>
          <TextInput
            style={styles.input}
            value={deliveryCharges}
            editable={!isOpen}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            onChangeText={setDeliveryCharges}
          />

          <View style={styles.collectBox}>
            <Text style={styles.collectLabel}>Total collect (auto)</Text>
            <Text style={styles.collectValue}>Rs. {collect.toFixed(2)}</Text>
          </View>
          {paymentType === 'advance' && (
            <Text style={styles.hint}>Advance paid: the rider collects delivery charges only.</Text>
          )}

          {!isOpen && (
            <TouchableOpacity
              style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
              disabled={busy}
              onPress={handleSend}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Icon name="megaphone-outline" size={18} color="#fff" />
                  <Text style={styles.primaryBtnText}>
                    {live ? 'Resend Broadcast' : 'Send to Riders (Broadcast)'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {live && (
            <View style={styles.broadcastCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionLabel}>Broadcast</Text>
                <Text style={[styles.badge, isOpen ? styles.badgeOpen : styles.badgeDone]}>
                  {isOpen ? 'Waiting for rider' : 'Rider assigned'}
                </Text>
              </View>
              <Text style={styles.hint}>
                {live.distance_km} KM • Collect Rs. {Number(live.total_collect).toFixed(2)}
              </Text>

              {isOpen && (
                <>
                  <Text style={styles.hint}>
                    First Accept Wins: the first rider who accepts gets the order.
                  </Text>
                  {DEMO_RIDERS.map((r) => (
                    <TouchableOpacity
                      key={r.id}
                      disabled={busy}
                      style={styles.riderRow}
                      onPress={() => handleAcceptAsRider(r.id, r.name, r.phone)}
                    >
                      <Text style={styles.riderName}>{r.name}</Text>
                      <Text style={styles.riderAccept}>Accept</Text>
                    </TouchableOpacity>
                  ))}
                </>
              )}

              {live.status === 'assigned' && (
                <Text style={styles.riderName}>
                  Rider: {live.rider?.name || order?.rider_name || '-'}
                  {live.rider?.phone ? ` • ${live.rider.phone}` : ''}
                </Text>
              )}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  closeBtn: { padding: 4, marginRight: 12 },
  title: { fontSize: 20, fontWeight: 'bold', color: colors.text },
  body: { flex: 1, padding: 16 },
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginTop: 12, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggle: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginRight: 10,
  },
  toggleActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleText: { color: colors.text, fontWeight: '600' },
  toggleTextActive: { color: '#fff' },
  collectBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 8,
    padding: 14,
    marginTop: 14,
  },
  collectLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  collectValue: { fontSize: 18, fontWeight: 'bold', color: colors.primary },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 8,
    marginTop: 16,
    gap: 8,
  },
  primaryBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  broadcastCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginTop: 18,
  },
  sectionLabel: { fontSize: 14, fontWeight: '700', color: colors.text, textTransform: 'uppercase' },
  badge: { fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  badgeOpen: { backgroundColor: '#fef3c7', color: '#92400e' },
  badgeDone: { backgroundColor: '#dcfce7', color: '#166534' },
  riderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  riderName: { fontSize: 15, color: colors.text, fontWeight: '600' },
  riderAccept: { color: colors.primary, fontWeight: 'bold' },
});
