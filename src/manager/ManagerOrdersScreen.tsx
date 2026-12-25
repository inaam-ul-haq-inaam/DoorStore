/**
 * ManagerOrdersScreen — Order Status card se khulne wali orders list.
 * Bucket ke hisaab se orders filter hote hain. Order par tap karke manager
 * accept / reject, sections shopkeeper ko forward, aur rider assign kar sakta hai.
 */
import React, { useMemo, useState, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { formatOrderItemQuantity } from '../utils/itemQuantity';
import { orderStatusLabel } from '../constants/orderFlow';
import { SectionsForward } from '../admin/screens/OrdersScreen/SectionsForward';
import { AssignRiderModal } from '../admin/screens/OrdersScreen/AssignRiderModal';
import {
  BUCKET_STATUSES,
  OrderBucket,
  ManagerOrder,
  useManager,
} from './ManagerContext';
import { formatRs, shortOrderId, formatOrderDate } from './format';

const BUCKET_TITLES: Record<OrderBucket, string> = {
  new: 'New Orders',
  accepted: 'Accepted Orders',
  onTheWay: 'Orders On The Way',
  delivered: 'Delivered Orders',
};

const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  incoming: { bg: '#DCFCE7', fg: '#15803D' },
  pending: { bg: '#DBEAFE', fg: '#1D4ED8' },
  forwarded: { bg: '#E0E7FF', fg: '#4338CA' },
  ready: { bg: '#DCFCE7', fg: '#15803D' },
  accepted: { bg: '#FFEDD5', fg: '#C2410C' },
  rider_assigned: { bg: '#FFEDD5', fg: '#C2410C' },
  picked: { bg: '#FFEDD5', fg: '#C2410C' },
  on_delivery: { bg: '#FFEDD5', fg: '#C2410C' },
  completed: { bg: '#DCFCE7', fg: '#15803D' },
  delivered: { bg: '#DCFCE7', fg: '#15803D' },
  cancelled: { bg: '#FEE2E2', fg: '#B91C1C' },
  rejected: { bg: '#FEE2E2', fg: '#B91C1C' },
};

interface Props {
  visible: boolean;
  bucket: OrderBucket | null;
  onClose: () => void;
}

const OrderCard = memo(({ order, onPress }: { order: ManagerOrder; onPress: () => void }) => {
  const colors = STATUS_COLORS[order.status || ''] || { bg: '#E2E8F0', fg: '#475569' };
  const itemCount = (order.items || []).reduce(
    (sum: number, it: any) => sum + (Number(it?.quantity) || 0),
    0,
  );
  return (
    <TouchableOpacity
      style={styles.orderCard}
      activeOpacity={0.8}
      onPress={onPress}
    >
      <View style={styles.orderTop}>
        <Text style={styles.orderId}>{shortOrderId(order.id)}</Text>
        <View style={[styles.statusChip, { backgroundColor: colors.bg }]}>
          <Text style={[styles.statusChipText, { color: colors.fg }]}>
            {orderStatusLabel(order.status)}
          </Text>
        </View>
      </View>
      <Text style={styles.customerName} numberOfLines={1}>
        {order.customer_name || 'Customer'}
      </Text>
      <View style={styles.metaRow}>
        <Icon name="call-outline" size={13} color="#64748B" />
        <Text style={styles.metaText} numberOfLines={1}>
          {' '}
          {order.customer_phone || 'No phone'}
        </Text>
      </View>
      <View style={styles.metaRow}>
        <Icon name="location-outline" size={13} color="#64748B" />
        <Text style={styles.metaText} numberOfLines={2}>
          {' '}
          {order.delivery_address || 'No address'}
        </Text>
      </View>
      <View style={styles.orderBottom}>
        <Text style={styles.orderItems}>
          {itemCount} item{itemCount === 1 ? '' : 's'}
        </Text>
        <Text style={styles.orderTotal}>{formatRs(order.total_amount)}</Text>
      </View>
    </TouchableOpacity>
  );
});

export const ManagerOrdersScreen = ({ visible, bucket, onClose }: Props) => {
  const insets = useSafeAreaInsets();
  const { orders, sellers, busyOrderId, acceptOrder, rejectOrder } = useManager();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);

  const filtered = useMemo(() => {
    if (!bucket) return [];
    const statuses = BUCKET_STATUSES[bucket];
    return orders.filter((o) => statuses.includes(o.status || ''));
  }, [orders, bucket]);

  const selected: ManagerOrder | null = useMemo(
    () => (selectedId ? orders.find((o) => o.id === selectedId) || null : null),
    [orders, selectedId],
  );

  const closeAll = () => {
    setSelectedId(null);
    setAssignOpen(false);
    onClose();
  };

  const sectionReady =
    Array.isArray(selected?.order_sections) &&
    selected!.order_sections.length > 0 &&
    selected!.order_sections.every((s: any) => s.status === 'ready' || s.status === 'completed');

  const status = selected?.status || '';
  const canAccept = status === 'incoming';
  const canReject = status === 'incoming' || status === 'pending';
  const canAssign =
    !!selected &&
    !['completed', 'delivered', 'cancelled', 'rejected'].includes(status);

  const callCustomer = () => {
    const phone = selected?.customer_phone;
    if (!phone) {
      Alert.alert('Customer', 'Phone number is not available.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Customer', 'Call could not be opened.');
    });
  };

  const renderHeader = () => (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      {selected ? (
        <TouchableOpacity style={styles.backBtn} onPress={() => setSelectedId(null)}>
          <Icon name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={styles.backBtn} onPress={closeAll}>
          <Icon name="close" size={24} color="#0F172A" />
        </TouchableOpacity>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {selected ? `Order ${shortOrderId(selected.id)}` : bucket ? BUCKET_TITLES[bucket] : ''}
        </Text>
        <Text style={styles.headerSub}>
          {selected ? formatOrderDate(selected.created_at) : `${filtered.length} order${filtered.length === 1 ? '' : 's'}`}
        </Text>
      </View>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={closeAll}>
      <View style={styles.container}>
        {renderHeader()}

        {!selected ? (
          filtered.length === 0 ? (
            <View style={styles.emptyBox}>
              <Icon name="receipt-outline" size={56} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No orders here</Text>
              <Text style={styles.emptySub}>
                Orders in this stage will show up here.
              </Text>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <OrderCard order={item} onPress={() => setSelectedId(item.id)} />
              )}
              contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 30 }]}
              showsVerticalScrollIndicator={false}
            />
          )
        ) : (
          <>
            <ScrollView
              contentContainerStyle={[styles.scroll, { paddingBottom: 130 + insets.bottom }]}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.detailCard}>
                <Text style={styles.sectionLabel}>Customer</Text>
                <Text style={styles.detailValue}>{selected.customer_name || 'Customer'}</Text>
                <View style={styles.detailRow}>
                  <Text style={styles.detailSub}>{selected.customer_phone || 'No phone'}</Text>
                  {!!selected.customer_phone && (
                    <TouchableOpacity style={styles.callChip} onPress={callCustomer}>
                      <Icon name="call" size={14} color="#15803D" />
                      <Text style={styles.callChipText}>Call</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <Text style={[styles.detailValue, { marginTop: 12 }]}>Delivery Address</Text>
                <Text style={styles.detailSub}>{selected.delivery_address || 'No address'}</Text>
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.sectionLabel}>Order Items</Text>
                {(selected.items || []).map((it: any, idx: number) => (
                  <View key={idx} style={styles.itemRow}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {it?.name || 'Item'}
                    </Text>
                    <Text style={styles.itemQty}>{formatOrderItemQuantity(it)}</Text>
                    <Text style={styles.itemPrice}>
                      {formatRs((Number(it?.price) || 0) * (Number(it?.quantity) || 0))}
                    </Text>
                  </View>
                ))}
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total</Text>
                  <Text style={styles.totalValue}>{formatRs(selected.total_amount)}</Text>
                </View>
              </View>

              {Array.isArray(selected.order_sections) && selected.order_sections.length > 0 && (
                <SectionsForward order={selected} sellers={sellers} />
              )}
            </ScrollView>

            <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 14 }]}>
              {(canAccept || canReject) && (
                <View style={styles.actionRow}>
                  {canReject && (
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        styles.rejectBtn,
                        busyOrderId === selected.id && styles.disabled,
                      ]}
                      disabled={busyOrderId === selected.id}
                      onPress={() => rejectOrder(selected)}
                    >
                      <Icon name="close-circle-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.actionText}>Reject Order</Text>
                    </TouchableOpacity>
                  )}
                  {canAccept && (
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        styles.acceptBtn,
                        busyOrderId === selected.id && styles.disabled,
                      ]}
                      disabled={busyOrderId === selected.id}
                      onPress={() => acceptOrder(selected)}
                    >
                      {busyOrderId === selected.id ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Icon name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                          <Text style={styles.actionText}>Accept Order</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              )}
              {canAssign && (
                <TouchableOpacity
                  style={styles.assignBtn}
                  onPress={() => setAssignOpen(true)}
                >
                  <Icon name="bicycle-outline" size={19} color="#FFFFFF" />
                  <Text style={styles.actionText}>
                    {sectionReady ? 'Assign Rider' : 'Assign Rider Without Ready'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}
      </View>

      <AssignRiderModal
        visible={assignOpen}
        order={selected}
        onClose={() => setAssignOpen(false)}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  scroll: { padding: 16 },
  emptyBox: { alignItems: 'center', paddingVertical: 70 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#64748B', marginTop: 6, textAlign: 'center' },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  orderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  orderId: { fontSize: 13, fontWeight: '800', color: '#16A34A' },
  statusChip: { borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  statusChipText: { fontSize: 11, fontWeight: '700' },
  customerName: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 3 },
  metaText: { fontSize: 12, color: '#64748B', flex: 1, marginLeft: 2 },
  orderBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  orderItems: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  orderTotal: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  detailValue: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  detailSub: { fontSize: 13, color: '#64748B', flex: 1 },
  callChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginLeft: 8,
  },
  callChipText: { fontSize: 12, fontWeight: '800', color: '#15803D', marginLeft: 4 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  itemName: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#0F172A', paddingRight: 8 },
  itemQty: { width: 52, fontSize: 12.5, color: '#64748B', textAlign: 'center' },
  itemPrice: { width: 78, fontSize: 13, fontWeight: '700', color: '#0F172A', textAlign: 'right' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  totalLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  totalValue: { fontSize: 17, fontWeight: '800', color: '#16A34A' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 6,
  },
  acceptBtn: { backgroundColor: '#16A34A' },
  rejectBtn: { backgroundColor: '#EF4444' },
  assignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F766E',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  actionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  disabled: { opacity: 0.5 },
});
