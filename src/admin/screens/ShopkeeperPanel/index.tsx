/**
 * ShopkeeperPanel — shopkeeper ka apna panel (mobile app admin side).
 *
 * Shopkeeper login kare to usay sirf woh sections dikhte hain jo usay
 * forward kiye gaye hain (order_sections me seller_id / seller_uid match).
 * Wahan se section Accept aur Mark Ready kar sakta hai. Jab saare sections
 * ready ho jayen to order status `ready` ho jata hai.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../../../theme/colors';
import { spacing } from '../../../theme/spacing';
import { ScreenLoader } from '../../../components/ScreenLoader';
import { EmptyState } from '../../../components/EmptyState';
import { firebaseAuth, firebaseDb } from '../../../services/firebase';
import { useAdminStore } from '../../../hooks/useAdminStore';
import type { Seller } from '../../../services/sellers';

const ACTIVE_STATUSES = [
  'incoming',
  'pending',
  'accepted',
  'forwarded',
  'ready',
  'rider_assigned',
  'picked',
  'on_delivery',
];

const SECTION_STATUS_LABELS: Record<string, string> = {
  new: 'Not forwarded',
  forwarded: 'Forwarded',
  accepted: 'Accepted',
  ready: 'Ready',
};

interface SectionView {
  id: string;
  label: string;
  items: any[];
  subtotal: number;
  status: string;
  seller_id?: string | null;
  seller_uid?: string | null;
  ready_at?: string | null;
  [key: string]: any;
}

const sectionsForOrder = (order: any): SectionView[] => {
  const saved = order?.order_sections || [];
  return saved
    .filter((s: any) => (s.items || []).length > 0)
    .map((s: any) => ({
      ...s,
      subtotal: Number(s.subtotal || 0),
      status: s.status || 'new',
      items: s.items || [],
    }));
};

interface MySection {
  order: any;
  section: SectionView;
}

export const ShopkeeperPanel = () => {
  const uid = firebaseAuth.currentUser?.uid || '';
  const { storeId } = useAdminStore();
  const [seller, setSeller] = useState<Seller | null>(null);
  const [sellerReady, setSellerReady] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [managerPhone, setManagerPhone] = useState<string | null>(null);

  // Order Manager = store ka phone, fallback legacy shop_info/contact.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      let phone: string | null = null;
      if (storeId) {
        try {
          const snap = await firebaseDb.collection('stores').doc(storeId).get();
          const data: any = snap.exists() ? snap.data() : null;
          phone = data?.phone || data?.whatsapp || null;
        } catch {
          // niche legacy fallback try hoga
        }
      }
      if (!phone) {
        try {
          const snap = await firebaseDb.collection('shop_info').doc('contact').get();
          const data: any = snap.exists() ? snap.data() : null;
          phone = data?.phone || null;
        } catch {
          // phone available nahi
        }
      }
      if (!cancelled) setManagerPhone(phone);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  const callOrderManager = () => {
    if (!managerPhone) {
      Alert.alert(
        'Order Manager',
        'Order Manager ka number set nahi hai. Admin se store phone add karwayein.',
      );
      return;
    }
    Linking.openURL(`tel:${managerPhone}`).catch(() => {
      Alert.alert('Order Manager', 'Call open nahi ho saka.');
    });
  };

  useEffect(() => {
    if (!uid) {
      setSellerReady(true);
      return undefined;
    }
    const unsub = firebaseDb
      .collection('sellers')
      .where('user_id', '==', uid)
      .onSnapshot(
        (snap: any) => {
          const first = snap?.docs && snap.docs[0];
          setSeller(first ? ({ id: first.id, ...(first.data() || {}) } as Seller) : null);
          setSellerReady(true);
        },
        (error: any) => {
          console.error('Seller snapshot error:', error);
          setSellerReady(true);
        },
      );
    return () => unsub();
  }, [uid]);

  useEffect(() => {
    let queryRef: any = firebaseDb
      .collection('orders')
      .where('status', 'in', ACTIVE_STATUSES);
    if (storeId) {
      queryRef = queryRef.where('store_id', '==', storeId);
    }
    const unsub = queryRef.onSnapshot(
      (snap: any) => {
        const list = (snap?.docs || []).map((d: any) => ({ id: d.id, ...(d.data() || {}) }));
        setOrders(list);
        setLoading(false);
      },
      (error: any) => {
        console.error('Shopkeeper orders error:', error);
        setLoading(false);
      },
    );
    return () => unsub();
  }, [storeId]);

  const mySections = useMemo<MySection[]>(() => {
    if (!uid) return [];
    const result: MySection[] = [];
    orders.forEach((o) => {
      sectionsForOrder(o).forEach((s) => {
        const mine =
          (seller && s.seller_id === seller.id) ||
          (s.seller_uid && s.seller_uid === uid) ||
          (!seller && s.seller_uid === uid);
        if (mine) result.push({ order: o, section: s });
      });
    });
    return result;
  }, [orders, seller, uid]);

  const setSectionStatus = async (item: MySection, status: 'accepted' | 'ready') => {
    const key = `${item.order.id}-${item.section.id}`;
    setBusyKey(key);
    try {
      const sections = sectionsForOrder(item.order).map((s) =>
        s.id === item.section.id
          ? {
              ...s,
              status,
              ready_at: status === 'ready' ? new Date().toISOString() : s.ready_at || null,
            }
          : s,
      );
      const patch: any = { order_sections: sections };
      if (
        status === 'ready' &&
        sections.length > 0 &&
        sections.every((s) => s.status === 'ready') &&
        ['forwarded', 'pending'].includes(item.order.status || '')
      ) {
        patch.status = 'ready';
      }
      await firebaseDb.collection('orders').doc(item.order.id).update(patch);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Update failed.');
    } finally {
      setBusyKey(null);
    }
  };

  const changePassword = async () => {
    if (newPw.length < 6) {
      Alert.alert('Password', 'Password must be at least 6 characters.');
      return;
    }
    const user = firebaseAuth.currentUser;
    if (!user) return;
    setPwBusy(true);
    try {
      await user.updatePassword(newPw);
      Alert.alert('Done', 'Password changed.');
      setNewPw('');
      setPwOpen(false);
    } catch (e: any) {
      const code = e?.code || '';
      Alert.alert(
        'Error',
        code === 'auth/requires-recent-login'
          ? 'Log out and log in again, then try to change the password.'
          : e?.message || 'Password was not changed.',
      );
    } finally {
      setPwBusy(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Do you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => firebaseAuth.signOut() },
    ]);
  };

  const displayName = seller ? `${seller.shop_name} — ${seller.area}` : 'Shopkeeper';

  const renderItem = ({ item }: { item: MySection }) => {
    const key = `${item.order.id}-${item.section.id}`;
    const busy = busyKey === key;
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>
              {item.section.label} — Order #{String(item.order.id).slice(0, 8).toUpperCase()}
            </Text>
            <Text style={styles.cardSub}>
              {item.order.delivery_area ? `Area: ${item.order.delivery_area}` : 'New order section'}
            </Text>
          </View>
          <View style={styles.statusChip}>
            <Text style={styles.statusChipText}>
              {SECTION_STATUS_LABELS[item.section.status] || item.section.status}
            </Text>
          </View>
        </View>

        {(item.section.items || []).map((it: any, idx: number) => (
          <View key={idx} style={styles.itemRow}>
            <Text style={styles.itemName}>
              {it.name || 'Item'} x {Number(it.quantity ?? 1)}
            </Text>
            <Text style={styles.itemPrice}>
              Rs. {((Number(it.price) || 0) * (Number(it.quantity) || 0)).toFixed(0)}
            </Text>
          </View>
        ))}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Section total</Text>
          <Text style={styles.totalValue}>Rs. {Number(item.section.subtotal).toFixed(0)}</Text>
        </View>

        <Text style={styles.hiddenNote}>
          Customer details hidden — only Order Manager can see them.
        </Text>

        <View style={styles.actionsRow}>
          {item.section.status === 'forwarded' && (
            <TouchableOpacity
              style={[styles.acceptBtn, busy && { opacity: 0.6 }]}
              disabled={busy}
              onPress={() => setSectionStatus(item, 'accepted')}
            >
              <Text style={styles.acceptBtnText}>Accept Section</Text>
            </TouchableOpacity>
          )}
          {item.section.status !== 'ready' && (
            <TouchableOpacity
              style={[styles.readyBtn, busy && { opacity: 0.6 }]}
              disabled={busy}
              onPress={() => setSectionStatus(item, 'ready')}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Icon name="checkmark-circle-outline" size={16} color="#fff" />
                  <Text style={styles.acceptBtnText}>  Mark Ready</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity style={styles.callBtn} onPress={callOrderManager}>
          <Icon name="call" size={18} color="#fff" />
          <Text style={styles.callBtnText}>  Call to Order Manager</Text>
        </TouchableOpacity>
        <Text style={styles.callNote}>Call goes to Order Manager, NOT to Customer.</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            My Orders
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {displayName}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.headerBtn}
          onPress={() => setPwOpen(true)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="lock-closed-outline" size={22} color={colors.surface} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.headerBtn}
          onPress={handleLogout}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="log-out-outline" size={24} color={colors.surface} />
        </TouchableOpacity>
      </View>

      {!sellerReady || loading ? (
        <ScreenLoader />
      ) : mySections.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title="No Sections Yet"
          subtitle="Sections forwarded to you will appear here."
        />
      ) : (
        <FlatList
          data={mySections}
          keyExtractor={(item) => `${item.order.id}-${item.section.id}`}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}

      <Modal visible={pwOpen} transparent animationType="fade" onRequestClose={() => setPwOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Change Password</Text>
            <TextInput
              style={styles.input}
              value={newPw}
              onChangeText={setNewPw}
              placeholder="New password (at least 6 characters)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              secureTextEntry={false}
            />
            <TouchableOpacity
              style={styles.saveButton}
              onPress={changePassword}
              disabled={pwBusy}
            >
              {pwBusy ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.saveButtonText}>Save Password</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setPwOpen(false)}
              disabled={pwBusy}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    backgroundColor: colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: 52,
    elevation: 4,
  },
  headerTitle: { color: colors.surface, fontSize: 22, fontWeight: 'bold' },
  headerSubtitle: { color: '#a0aab5', fontSize: 13, marginTop: 3 },
  headerBtn: { marginLeft: 16 },
  list: { padding: 14, paddingBottom: 100 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.textMain },
  cardSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  statusChip: {
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 8,
  },
  statusChipText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  itemName: { fontSize: 14, color: colors.textMain },
  itemPrice: { fontSize: 14, color: colors.textMain, fontWeight: '600' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    marginTop: 6,
  },
  totalLabel: { fontSize: 14, fontWeight: '700', color: colors.textMain },
  totalValue: { fontSize: 15, fontWeight: 'bold', color: colors.primary },
  address: { fontSize: 12, color: colors.textMuted, marginTop: 8 },
  hiddenNote: {
    fontSize: 11,
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginTop: 8,
  },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  callBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  callNote: { fontSize: 11, color: colors.textMuted, textAlign: 'center', marginTop: 6 },
  acceptBtn: {
    backgroundColor: '#16A34A',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.l,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.radiusLarge,
    padding: spacing.xl,
    width: '100%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.primaryDark,
    marginBottom: spacing.l,
    textAlign: 'center',
  },
  input: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 12,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.textMain,
  },
  saveButton: {
    backgroundColor: colors.primaryDark,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  saveButtonText: { color: colors.surface, fontWeight: 'bold', fontSize: 16 },
  cancelButton: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
});
