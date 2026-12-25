/**
 * SellerContext — shopkeeper (seller) app ka shared data + actions.
 *
 * Seller app Home / Orders / Wallet / Profile tabs sab yahi context use karte
 * hain. Data wahi Firestore docs se aata hai jo Order Manager (admin) forward
 * karta hai: `sellers/{sellerId}` aur `orders/*.order_sections` jahan
 * `seller_id` / `seller_uid` match kare.
 *
 * Customer ka naam / phone / address seller ko kabhi nahi dikhaya jata.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import { Alert, Linking } from 'react-native';
import { firebaseAuth, firebaseDb } from '../services/firebase';
import { useAdminStore } from '../hooks/useAdminStore';
import { notifyBuyerOfStatusChange } from '../services/buyerNotification';
import type { Seller } from '../services/sellers';

export interface SectionView {
  id: string;
  label: string;
  items: any[];
  subtotal: number;
  status: string;
  seller_id?: string | null;
  seller_uid?: string | null;
  forwarded_at?: string | null;
  accepted_at?: string | null;
  ready_at?: string | null;
  [key: string]: any;
}

export interface MySection {
  order: any;
  section: SectionView;
  /** Order ke saare sections ready hain? (Send to Order Manager ke liye) */
  allSectionsReady: boolean;
  /** Order Manager ko pehle hi send ho chuka hai? */
  sentToManager: boolean;
}

export interface SellerStats {
  todayIncome: number;
  yesterdayIncome: number;
  incomePercent: number;
  todayOrders: number;
  yesterdayOrders: number;
  ordersDiff: number;
}

interface SellerContextType {
  uid: string;
  seller: Seller | null;
  loading: boolean;
  sellerReady: boolean;
  online: boolean;
  managerPhone: string | null;
  mySections: MySection[];
  newSections: MySection[];
  earnedSections: MySection[];
  stats: SellerStats;
  weekIncome: number;
  totalIncome: number;
  busyKey: string | null;
  callOrderManager: () => void;
  toggleOnline: (next: boolean) => void;
  acceptSection: (item: MySection) => void;
  rejectSection: (item: MySection) => void;
  markReady: (item: MySection) => void;
  sendToManager: (item: MySection) => void;
  changePassword: (newPassword: string) => Promise<void>;
  logout: () => void;
}

const SellerContext = createContext<SellerContextType | null>(null);

export const sectionsForOrder = (order: any): SectionView[] => {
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

export const toDate = (value: any): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

const startOfDay = (d: Date) => {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

const isSameDay = (a: Date | null, b: Date) =>
  !!a && startOfDay(a).getTime() === startOfDay(b).getTime();

export const SellerProvider = ({ children }: { children: ReactNode }) => {
  const uid = firebaseAuth.currentUser?.uid || '';
  const { storeId: profileStoreId } = useAdminStore();

  const [seller, setSeller] = useState<Seller | null>(null);
  const [sellerReady, setSellerReady] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [ordersReady, setOrdersReady] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [managerPhone, setManagerPhone] = useState<string | null>(null);
  const [onlineOverride, setOnlineOverride] = useState<boolean | null>(null);

  const scopeStoreId =
    (seller && typeof seller.store_id === 'string' && seller.store_id.trim()) ||
    profileStoreId ||
    null;

  // Seller doc (shop name, area, online status)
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

  // Order Manager phone = store ka phone, fallback legacy shop_info/contact.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      let phone: string | null = null;
      if (scopeStoreId) {
        try {
          const snap = await firebaseDb.collection('stores').doc(scopeStoreId).get();
          const data: any = snap.exists() ? snap.data() : null;
          phone = data?.phone || data?.whatsapp || null;
        } catch {
          // legacy fallback niche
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
  }, [scopeStoreId]);

  // Store ke orders (completed bhi, taake wallet/income stats ban sakein).
  useEffect(() => {
    if (!sellerReady) return undefined;
    let queryRef: any = firebaseDb.collection('orders');
    if (scopeStoreId) {
      queryRef = queryRef.where('store_id', '==', scopeStoreId);
    }
    const unsub = queryRef.onSnapshot(
      (snap: any) => {
        const list = (snap?.docs || []).map((d: any) => ({ id: d.id, ...(d.data() || {}) }));
        list.sort((a: any, b: any) => {
          const ta = toDate(a.created_at)?.getTime() || 0;
          const tb = toDate(b.created_at)?.getTime() || 0;
          return tb - ta;
        });
        setOrders(list);
        setOrdersReady(true);
      },
      (error: any) => {
        console.error('Seller orders error:', error);
        setOrdersReady(true);
      },
    );
    return () => unsub();
  }, [sellerReady, scopeStoreId]);

  const mySections = useMemo<MySection[]>(() => {
    if (!uid) return [];
    const result: MySection[] = [];
    orders.forEach((o) => {
      const sections = sectionsForOrder(o);
      const allReady =
        sections.length > 0 &&
        sections.every((s) => s.status === 'ready' || s.status === 'completed');
      sections.forEach((s) => {
        const mine =
          (seller && s.seller_id === seller.id) ||
          (s.seller_uid && s.seller_uid === uid);
        if (!mine) return;
        result.push({
          order: o,
          section: s,
          allSectionsReady: allReady,
          sentToManager: !!o.sent_to_manager_at || ['ready', 'accepted', 'rider_assigned', 'picked', 'on_delivery', 'completed'].includes(o.status || ''),
        });
      });
    });
    // Action dene wale sections pehle.
    const rank: Record<string, number> = { forwarded: 0, accepted: 1, ready: 2, completed: 3 };
    result.sort((a, b) => {
      const ra = rank[a.section.status] ?? 1;
      const rb = rank[b.section.status] ?? 1;
      if (ra !== rb) return ra - rb;
      const ta = toDate(a.order.created_at)?.getTime() || 0;
      const tb = toDate(b.order.created_at)?.getTime() || 0;
      return tb - ta;
    });
    return result;
  }, [orders, seller, uid]);

  const newSections = useMemo(
    () => mySections.filter((m) => m.section.status === 'forwarded'),
    [mySections],
  );

  /** Earned = section ready ho chuka aur order cancel nahi hua. */
  const earnedSections = useMemo(
    () =>
      mySections.filter(
        (m) =>
          (m.section.status === 'ready' || m.section.status === 'completed') &&
          m.order.status !== 'cancelled' &&
          m.order.status !== 'rejected',
      ),
    [mySections],
  );

  const stats = useMemo<SellerStats>(() => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    let todayIncome = 0;
    let yesterdayIncome = 0;
    earnedSections.forEach((m) => {
      const d = toDate(m.section.ready_at) || toDate(m.order.created_at);
      if (isSameDay(d, now)) todayIncome += m.section.subtotal;
      else if (isSameDay(d, yesterday)) yesterdayIncome += m.section.subtotal;
    });

    let todayOrders = 0;
    let yesterdayOrders = 0;
    mySections.forEach((m) => {
      if (m.order.status === 'cancelled' || m.order.status === 'rejected') return;
      const d = toDate(m.section.forwarded_at) || toDate(m.order.created_at);
      if (isSameDay(d, now)) todayOrders += 1;
      else if (isSameDay(d, yesterday)) yesterdayOrders += 1;
    });

    const incomePercent =
      yesterdayIncome > 0
        ? Math.round(((todayIncome - yesterdayIncome) / yesterdayIncome) * 100)
        : todayIncome > 0
          ? 100
          : 0;

    return {
      todayIncome,
      yesterdayIncome,
      incomePercent,
      todayOrders,
      yesterdayOrders,
      ordersDiff: todayOrders - yesterdayOrders,
    };
  }, [earnedSections, mySections]);

  const weekIncome = useMemo(() => {
    const from = new Date();
    from.setDate(from.getDate() - 6);
    from.setHours(0, 0, 0, 0);
    return earnedSections.reduce((sum, m) => {
      const d = toDate(m.section.ready_at) || toDate(m.order.created_at);
      return d && d.getTime() >= from.getTime() ? sum + m.section.subtotal : sum;
    }, 0);
  }, [earnedSections]);

  const totalIncome = useMemo(
    () => earnedSections.reduce((sum, m) => sum + m.section.subtotal, 0),
    [earnedSections],
  );

  const online = onlineOverride !== null ? onlineOverride : seller?.online !== false;

  const callOrderManager = useCallback(() => {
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
  }, [managerPhone]);

  const toggleOnline = useCallback(
    (next: boolean) => {
      setOnlineOverride(next);
      if (!seller?.id) return;
      firebaseDb
        .collection('sellers')
        .doc(seller.id)
        .update({ online: next, updated_at: new Date().toISOString() })
        .catch((e: any) => {
          console.error('Online toggle failed:', e);
          setOnlineOverride(null);
          Alert.alert('Status', 'Online status save nahi ho saka.');
        });
    },
    [seller?.id],
  );

  const updateOrder = useCallback(
    async (item: MySection, patchForOrder: (sections: SectionView[]) => any, successKey: string, newStatus: 'accepted' | 'ready' | 'rejected') => {
      const key = `${item.order.id}-${item.section.id}`;
      setBusyKey(key);
      try {
        const patch = patchForOrder(sectionsForOrder(item.order));
        await firebaseDb.collection('orders').doc(item.order.id).update(patch);
        if (newStatus === 'ready' && patch.status === 'ready' && item.order.status !== 'ready') {
          notifyBuyerOfStatusChange(item.order.id, 'ready', item.order.customer_id);
        } else if (newStatus === 'accepted' && patch.status === 'pending' && item.order.status !== 'pending') {
          notifyBuyerOfStatusChange(item.order.id, 'pending', item.order.customer_id);
        }
        return successKey;
      } catch (e: any) {
        Alert.alert('Error', e?.message || 'Update failed.');
        return null;
      } finally {
        setBusyKey(null);
      }
    },
    [],
  );

  const acceptSection = useCallback(
    (item: MySection) => {
      void updateOrder(
        item,
        (sections) => {
          const next = sections.map((s) =>
            s.id === item.section.id
              ? { ...s, status: 'accepted', accepted_at: new Date().toISOString() }
              : s,
          );
          const patch: any = { order_sections: next };
          if (['forwarded', 'incoming'].includes(item.order.status || '')) {
            patch.status = 'pending';
          }
          return patch;
        },
        'accepted',
        'accepted',
      );
    },
    [updateOrder],
  );

  const markReady = useCallback(
    (item: MySection) => {
      void updateOrder(
        item,
        (sections) => {
          const next = sections.map((s) =>
            s.id === item.section.id
              ? { ...s, status: 'ready', ready_at: new Date().toISOString() }
              : s,
          );
          const allReady = next.length > 0 && next.every((s) => s.status === 'ready');
          const patch: any = { order_sections: next };
          if (
            allReady &&
            ['forwarded', 'pending', 'incoming', 'ready'].includes(item.order.status || '')
          ) {
            patch.status = 'ready';
          }
          return patch;
        },
        'ready',
        'ready',
      );
    },
    [updateOrder],
  );

  const rejectSection = useCallback(
    (item: MySection) => {
      const key = `${item.order.id}-${item.section.id}`;
      setBusyKey(key);
      try {
        const sections = sectionsForOrder(item.order).map((s) =>
          s.id === item.section.id
            ? {
                ...s,
                status: 'new',
                seller_id: null,
                seller_uid: null,
                seller_name: null,
                seller_phone: null,
                seller_shop: null,
                seller_area: null,
                seller_address: null,
                seller_location: null,
                forwarded_at: null,
                ready_at: null,
                rejected_at: new Date().toISOString(),
                rejected_by: seller ? `${seller.name} — ${seller.shop_name}` : 'Seller',
              }
            : s,
        );
        const patch: any = { order_sections: sections };
        if (item.order.status === 'forwarded') {
          patch.status = 'incoming';
        }
        firebaseDb
          .collection('orders')
          .doc(item.order.id)
          .update(patch)
          .then(() => {
            Alert.alert('Order Rejected', 'This order went back to the Order Manager.');
          })
          .catch((e: any) => {
            Alert.alert('Error', e?.message || 'Reject failed.');
          })
          .finally(() => setBusyKey(null));
      } catch (e: any) {
        setBusyKey(null);
        Alert.alert('Error', e?.message || 'Reject failed.');
      }
    },
    [seller],
  );

  const sendToManager = useCallback(
    (item: MySection) => {
      if (!item.allSectionsReady) {
        Alert.alert(
          'Send to Order Manager',
          'Mark all sections ready first, then send to Order Manager.',
        );
        return;
      }
      const alreadySent = item.sentToManager;
      void updateOrder(
        item,
        () => ({
          status: 'ready',
          sent_to_manager_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }),
        'sent',
        'ready',
      ).then((done) => {
        if (done) {
          Alert.alert(
            alreadySent ? 'Sent Again' : 'Sent',
            'Order sent to Order Manager.',
          );
        }
      });
    },
    [updateOrder],
  );

  const changePassword = useCallback(async (newPassword: string) => {
    if (newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const user = firebaseAuth.currentUser;
    if (!user) throw new Error('You are not logged in.');
    try {
      await user.updatePassword(newPassword);
    } catch (e: any) {
      const code = e?.code || '';
      if (code === 'auth/requires-recent-login') {
        throw new Error('Log out and log in again, then try to change the password.');
      }
      throw new Error(e?.message || 'Password was not changed.');
    }
  }, []);

  const logout = useCallback(() => {
    Alert.alert('Logout', 'Do you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => firebaseAuth.signOut() },
    ]);
  }, []);

  const value = useMemo<SellerContextType>(
    () => ({
      uid,
      seller,
      loading: !sellerReady || !ordersReady,
      sellerReady,
      online,
      managerPhone,
      mySections,
      newSections,
      earnedSections,
      stats,
      weekIncome,
      totalIncome,
      busyKey,
      callOrderManager,
      toggleOnline,
      acceptSection,
      rejectSection,
      markReady,
      sendToManager,
      changePassword,
      logout,
    }),
    [
      uid,
      seller,
      sellerReady,
      ordersReady,
      online,
      managerPhone,
      mySections,
      newSections,
      earnedSections,
      stats,
      weekIncome,
      totalIncome,
      busyKey,
      callOrderManager,
      toggleOnline,
      acceptSection,
      rejectSection,
      markReady,
      sendToManager,
      changePassword,
      logout,
    ],
  );

  return <SellerContext.Provider value={value}>{children}</SellerContext.Provider>;
};

export const useSeller = (): SellerContextType => {
  const ctx = useContext(SellerContext);
  if (!ctx) throw new Error('useSeller must be used inside SellerProvider');
  return ctx;
};
