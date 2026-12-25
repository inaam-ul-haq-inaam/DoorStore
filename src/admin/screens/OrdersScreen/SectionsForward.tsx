/**
 * SectionsForward — order detail me categories (Sabzi / Fruit / Gosht) aur
 * har section ko shopkeeper ko forward karne ka block (app admin).
 *
 * Sellers `sellers` collection se aate hain (Shopkeepers screen me registered).
 * Forward karne par order_sections me seller_id / seller_uid / pickup details
 * save hote hain, taake shopkeeper panel me section dikhe.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../../../theme/colors';
import { firebaseDb } from '../../../services/firebase';
import type { Seller } from '../../../services/sellers';

interface SectionView {
  id: string;
  label: string;
  items: any[];
  subtotal: number;
  status: string;
  seller_id?: string | null;
  seller_uid?: string | null;
  seller_name?: string | null;
  seller_phone?: string | null;
  seller_shop?: string | null;
  seller_area?: string | null;
  seller_address?: string | null;
  seller_location?: { lat: number; lng: number } | null;
  forwarded_at?: string | null;
  ready_at?: string | null;
  [key: string]: any;
}

const STATUS_LABELS: Record<string, string> = {
  new: 'Not forwarded',
  forwarded: 'Forwarded',
  accepted: 'Accepted',
  ready: 'Ready',
};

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

interface Props {
  order: any;
  /** Order Manager apni city ke sellers pass karta hai; admin khud fetch karta hai. */
  sellers?: Seller[];
}

export const SectionsForward = ({ order, sellers: sellersProp }: Props) => {
  const [sections, setSections] = useState<SectionView[]>(() => sectionsForOrder(order));
  const [fetchedSellers, setFetchedSellers] = useState<Seller[]>([]);
  const sellers = sellersProp ?? fetchedSellers;
  const [pickTarget, setPickTarget] = useState<SectionView | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSections(sectionsForOrder(order));
  }, [order]);

  useEffect(() => {
    if (sellersProp !== undefined) return undefined;
    const unsub = firebaseDb
      .collection('sellers')
      .onSnapshot(
        (snap: any) => {
          const list: Seller[] = (snap?.docs || []).map((d: any) => ({
            id: d.id,
            ...(d.data() || {}),
          }));
          setFetchedSellers(list);
        },
        (error: any) => console.error('sellers snapshot error:', error),
      );
    return () => unsub();
  }, [sellersProp]);

  const sellersForSection = useMemo(() => {
    const areaNorm = String(order?.delivery_area || '').trim().toLowerCase();
    return (sectionId: string): Seller[] => {
      const score = (s: Seller): number => {
        const cat = s.category === sectionId ? 2 : 0;
        const loc =
          areaNorm && String(s.area || '').trim().toLowerCase() === areaNorm ? 1 : 0;
        return cat + loc;
      };
      return sellers
        .filter((s) => s.active !== false)
        .slice()
        .sort((a, b) => score(b) - score(a));
    };
  }, [sellers, order]);

  const markReady = async (section: SectionView) => {
    setBusy(true);
    try {
      const next = sections.map((s) =>
        s.id === section.id
          ? { ...s, status: 'ready', ready_at: new Date().toISOString() }
          : s,
      );
      const allReady = next.length > 0 && next.every((s) => s.status === 'ready');
      const patch: any = { order_sections: next };
      if (allReady && ['incoming', 'pending', 'forwarded'].includes(order?.status || '')) {
        patch.status = 'ready';
      }
      await firebaseDb.collection('orders').doc(order.id).update(patch);
      setSections(next);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not mark ready.');
    } finally {
      setBusy(false);
    }
  };

  const forwardTo = async (section: SectionView, seller: Seller) => {
    setBusy(true);
    try {
      const next = sections.map((s) =>
        s.id === section.id
          ? {
              ...s,
              status: 'forwarded',
              seller_id: seller.id,
              seller_uid: seller.user_id || null,
              seller_name: `${seller.name} — ${seller.shop_name}`,
              seller_phone: seller.phone,
              seller_shop: seller.shop_name,
              seller_area: seller.area,
              seller_address: seller.address || null,
              seller_location: seller.location || null,
              forwarded_at: new Date().toISOString(),
              ready_at: null,
            }
          : s,
      );
      const allForwarded = next.length > 0 && next.every((s) => s.status !== 'new');
      const patch: any = {
        order_sections: next,
        order_categories: next.map((s) => s.id),
      };
      if (
        allForwarded &&
        ['incoming', 'pending'].includes(order?.status || '')
      ) {
        patch.status = 'forwarded';
      }
      await firebaseDb.collection('orders').doc(order.id).update(patch);
      setSections(next);
      setPickTarget(null);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Forward failed.');
    } finally {
      setBusy(false);
    }
  };

  if (sections.length === 0) return null;

  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionLabel}>Categories (Shopkeepers)</Text>
      {sections.map((sec) => (
        <View key={sec.id} style={styles.secRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.secTitle}>
              {sec.label} — Rs. {Number(sec.subtotal).toFixed(0)}
            </Text>
            <Text style={styles.secSub}>
              {STATUS_LABELS[sec.status] || sec.status}
              {sec.seller_name ? ` · ${sec.seller_name}` : ''}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {sec.status !== 'ready' && (
              <TouchableOpacity
                style={[styles.forwardBtn, { backgroundColor: '#E8F5E9' }]}
                onPress={() => markReady(sec)}
                disabled={busy}
              >
                <Text style={[styles.forwardBtnText, { color: '#2E7D32' }]}>
                  Mark Ready
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.forwardBtn}
              onPress={() => setPickTarget(sec)}
              disabled={busy}
            >
              <Text style={styles.forwardBtnText}>
                {sec.status === 'new' ? 'Forward' : 'Change'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      <Modal
        visible={!!pickTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setPickTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Forward {pickTarget?.label} section
            </Text>
            <Text style={styles.modalSub}>Each section goes to a different shopkeeper.</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {pickTarget && sellersForSection(pickTarget.id).length === 0 && (
                <Text style={styles.emptyText}>
                  No active shopkeeper is registered. Add one in the Shopkeepers screen first.
                </Text>
              )}
              {pickTarget &&
                sellersForSection(pickTarget.id).map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={styles.sellerRow}
                    disabled={busy}
                    onPress={() => forwardTo(pickTarget, s)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sellerName}>
                        {s.name} — {s.shop_name}
                      </Text>
                      <Text style={styles.sellerArea}>{s.area}</Text>
                    </View>
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.primaryDark} />
                    ) : (
                      <Icon name="send-outline" size={18} color={colors.primaryDark} />
                    )}
                  </TouchableOpacity>
                ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setPickTarget(null)}
              disabled={busy}
            >
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    elevation: 1,
  },
  sectionLabel: {
    fontSize: 14,
    color: colors.textMuted,
    marginBottom: 8,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  secRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 10,
  },
  secTitle: { fontSize: 15, fontWeight: '600', color: colors.textMain },
  secSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  forwardBtn: {
    backgroundColor: '#EBF4F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginLeft: 8,
  },
  forwardBtnText: { color: colors.primaryDark, fontWeight: '700', fontSize: 13 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 20,
    width: '100%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.primaryDark,
    textAlign: 'center',
  },
  modalSub: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 10,
  },
  emptyText: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 14,
  },
  sellerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  sellerName: { fontSize: 15, fontWeight: '600', color: colors.textMain },
  sellerArea: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  cancelButton: { paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  cancelText: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
});
