/**
 * ManagerContext — Order Manager panel ka shared data + actions.
 *
 * Order Manager admin se alag role (`manager`) hai. Usay apni city
 * (`store_id`) ke orders dikhte hain. Panel ke 5 tabs (Live Order, Riders,
 * Shops, Zone, Set Price) yahi context use karte hain.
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
import { Alert } from 'react-native';
import { firebaseAuth, firebaseDb } from '../services/firebase';
import { useAdminStore } from '../hooks/useAdminStore';
import { useAuth } from '../context/AuthContext';
import { notifyBuyerOfStatusChange } from '../services/buyerNotification';
import type { Seller } from '../services/sellers';
import { acceptOrder as acceptOrderTx } from '../services/orderActions';

export type OrderBucket = 'new' | 'accepted' | 'onTheWay' | 'delivered';

export const BUCKET_STATUSES: Record<OrderBucket, string[]> = {
  new: ['incoming'],
  accepted: ['pending', 'forwarded', 'ready'],
  onTheWay: ['accepted', 'rider_assigned', 'picked', 'on_delivery'],
  delivered: ['completed', 'delivered'],
};

export interface ManagerOrder {
  id: string;
  customer_name?: string;
  customer_phone?: string;
  customer_id?: string;
  delivery_address?: string;
  total_amount?: number;
  delivery_fee?: number | 'Pending';
  status?: string;
  items?: any[];
  order_sections?: any[];
  created_at?: string;
  rider_name?: string | null;
  rider_phone?: string | null;
  store_id?: string;
  [key: string]: any;
}

export interface ProductTableRow {
  id: string;
  name: string;
  category: string;
  image_url: string;
  unit: string;
  unit_quantity: string;
  buy: number;
  sale: number;
  profit: number;
}

export interface RiderRow {
  id: string;
  name: string;
  phone: string;
  area: string;
  active: boolean;
  online: boolean;
  deliveries: number;
}

export interface ZoneRow {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  is_open: boolean;
  active: boolean;
  radius_km: number;
  base_fee: number;
  per_km_fee: number;
}

interface ManagerContextType {
  uid: string;
  managerName: string;
  managerPhone: string;
  storeId: string | null;
  loading: boolean;
  orders: ManagerOrder[];
  products: ProductTableRow[];
  sellers: Seller[];
  zones: ZoneRow[];
  riders: RiderRow[];
  counts: { new: number; accepted: number; onTheWay: number; delivered: number };
  stats: { totalSale: number; totalPurchase: number; totalProfit: number };
  busyOrderId: string | null;
  acceptOrder: (order: ManagerOrder) => void;
  rejectOrder: (order: ManagerOrder) => void;
  setProductPrice: (productId: string, buyPrice: number, salePrice: number) => Promise<void>;
  logout: () => void;
}

const ManagerContext = createContext<ManagerContextType | null>(null);

const toDate = (value: any): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const ManagerProvider = ({ children }: { children: ReactNode }) => {
  const uid = firebaseAuth.currentUser?.uid || '';
  const { userProfile } = useAuth();
  const { storeId: profileStoreId } = useAdminStore();

  const [orders, setOrders] = useState<ManagerOrder[]>([]);
  const [ordersReady, setOrdersReady] = useState(false);
  const [rawProducts, setRawProducts] = useState<any[]>([]);
  const [rawSellers, setRawSellers] = useState<Seller[]>([]);
  const [rawStores, setRawStores] = useState<any[]>([]);
  const [rawRiders, setRawRiders] = useState<any[]>([]);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const storeId = profileStoreId;

  // Orders: apni city ke (store_id na ho to saare).
  useEffect(() => {
    let queryRef: any = firebaseDb.collection('orders');
    if (storeId) {
      queryRef = queryRef.where('store_id', '==', storeId);
    }
    const unsub = queryRef.onSnapshot(
      (snap: any) => {
        const list: ManagerOrder[] = (snap?.docs || []).map((d: any) => ({
          id: d.id,
          ...(d.data() || {}),
        }));
        list.sort((a, b) => {
          const ta = toDate(a.created_at)?.getTime() || 0;
          const tb = toDate(b.created_at)?.getTime() || 0;
          return tb - ta;
        });
        setOrders(list);
        setOrdersReady(true);
      },
      (error: any) => {
        console.error('Manager orders error:', error);
        setOrdersReady(true);
      },
    );
    return () => unsub();
  }, [storeId]);

  useEffect(() => {
    const unsub = firebaseDb.collection('products').onSnapshot(
      (snap: any) => {
        setRawProducts(
          (snap?.docs || []).map((d: any) => ({ id: d.id, ...(d.data() || {}) })),
        );
      },
      (error: any) => console.error('Manager products error:', error),
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = firebaseDb.collection('sellers').onSnapshot(
      (snap: any) => {
        setRawSellers(
          (snap?.docs || []).map((d: any) => ({ id: d.id, ...(d.data() || {}) })),
        );
      },
      (error: any) => console.error('Manager sellers error:', error),
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = firebaseDb.collection('stores').onSnapshot(
      (snap: any) => {
        setRawStores(
          (snap?.docs || []).map((d: any) => ({ id: d.id, ...(d.data() || {}) })),
        );
      },
      (error: any) => console.error('Manager stores error:', error),
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = firebaseDb.collection('riders').onSnapshot(
      (snap: any) => {
        setRawRiders(
          (snap?.docs || []).map((d: any) => ({ id: d.id, ...(d.data() || {}) })),
        );
      },
      (error: any) => console.warn('Manager riders error:', error),
    );
    return () => unsub();
  }, []);

  const products = useMemo<ProductTableRow[]>(
    () =>
      rawProducts
        .map((p) => {
          const buy = Number(p.buy_price ?? p.cost_price ?? 0) || 0;
          const sale = Number(p.price_pkr ?? 0) || 0;
          return {
            id: p.id,
            name: p.name || 'Unnamed',
            category: p.category || '',
            image_url: p.image_url || '',
            unit: p.unit || '',
            unit_quantity: String(p.unit_quantity ?? '1'),
            buy,
            sale,
            profit: sale - buy,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    [rawProducts],
  );

  const sellers = useMemo<Seller[]>(() => {
    const scoped = rawSellers.filter((s) => {
      if (!storeId) return true;
      return !s.store_id || s.store_id === storeId;
    });
    return scoped.sort((a, b) =>
      String(a.shop_name || a.name).localeCompare(String(b.shop_name || b.name)),
    );
  }, [rawSellers, storeId]);

  const zones = useMemo<ZoneRow[]>(
    () =>
      rawStores
        .map((s) => ({
          id: s.id,
          name: s.name || s.id,
          city: s.city || s.id,
          address: s.address || '',
          phone: s.phone || s.whatsapp || '',
          is_open: s.is_open !== false,
          active: s.active !== false,
          radius_km: Number(s.radius_km ?? 0) || 0,
          base_fee: Number(s.delivery?.base_fee ?? 0) || 0,
          per_km_fee: Number(s.delivery?.per_km_fee ?? 0) || 0,
        }))
        .sort((a, b) => a.city.localeCompare(b.city)),
    [rawStores],
  );

  const counts = useMemo(() => {
    let fresh = 0;
    let accepted = 0;
    let onTheWay = 0;
    let delivered = 0;
    orders.forEach((o) => {
      const status = o.status || '';
      if (BUCKET_STATUSES.new.includes(status)) fresh += 1;
      else if (BUCKET_STATUSES.accepted.includes(status)) accepted += 1;
      else if (BUCKET_STATUSES.onTheWay.includes(status)) onTheWay += 1;
      else if (BUCKET_STATUSES.delivered.includes(status)) delivered += 1;
    });
    return { new: fresh, accepted, onTheWay, delivered };
  }, [orders]);

  // Is mahine ke delivered orders se Total Sale / Purchase / Profit.
  const stats = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const byId = new Map<string, any>();
    const byName = new Map<string, any>();
    rawProducts.forEach((p) => {
      byId.set(p.id, p);
      const key = String(p.name || '').trim().toLowerCase();
      if (key) byName.set(key, p);
    });

    let totalSale = 0;
    let totalPurchase = 0;
    orders.forEach((o) => {
      if (!BUCKET_STATUSES.delivered.includes(o.status || '')) return;
      const d = toDate(o.created_at);
      if (!d || d.getTime() < monthStart) return;
      (o.items || []).forEach((it: any) => {
        const qty = Number(it?.quantity) || 0;
        const unitSale = Number(it?.price) || 0;
        const prod =
          byId.get(it?.product_id || it?.id) ||
          byName.get(String(it?.name || '').trim().toLowerCase());
        const unitBuy = prod ? Number(prod.buy_price ?? prod.cost_price ?? 0) || 0 : 0;
        totalSale += unitSale * qty;
        totalPurchase += unitBuy * qty;
      });
    });
    return {
      totalSale,
      totalPurchase,
      totalProfit: totalSale - totalPurchase,
    };
  }, [orders, rawProducts]);

  const riders = useMemo<RiderRow[]>(() => {
    const map = new Map<string, RiderRow>();
    rawRiders.forEach((r) => {
      const name = r.name || r.full_name || 'Rider';
      const phone = r.phone || '';
      const key = phone || name;
      map.set(key, {
        id: r.id || key,
        name,
        phone,
        area: r.area || '',
        active: r.active !== false,
        online: r.online === true,
        deliveries: 0,
      });
    });
    orders.forEach((o) => {
      if (!o.rider_name && !o.rider_phone) return;
      const name = o.rider_name || 'Rider';
      const phone = o.rider_phone || '';
      const key = phone || name;
      const existing = map.get(key);
      if (existing) {
        existing.deliveries += 1;
        existing.online = true;
      } else {
        map.set(key, {
          id: key,
          name,
          phone,
          area: '',
          active: true,
          online: true,
          deliveries: 1,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.deliveries - a.deliveries);
  }, [rawRiders, orders]);

  const acceptOrder = useCallback(async (order: ManagerOrder) => {
    if (!order?.id) return;
    setBusyOrderId(order.id);
    try {
      await acceptOrderTx(order.id, 'manager');
      notifyBuyerOfStatusChange(order.id, 'pending', order.customer_id);
    } catch (e: any) {
      Alert.alert('Accept Order', e?.message || 'Could not accept the order.');
    } finally {
      setBusyOrderId(null);
    }
  }, [uid]);

  const rejectOrder = useCallback((order: ManagerOrder) => {
    if (!order?.id) return;
    Alert.alert(
      'Reject Order?',
      'This order will be cancelled and the customer will be notified.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            setBusyOrderId(order.id);
            try {
              const now = new Date().toISOString();
              await firebaseDb.collection('orders').doc(order.id).update({
                status: 'rejected',
                rejected_at: now,
                updated_at: now,
              });
              notifyBuyerOfStatusChange(order.id, 'rejected', order.customer_id);
            } catch (e: any) {
              Alert.alert('Error', e?.message || 'Could not reject the order.');
            } finally {
              setBusyOrderId(null);
            }
          },
        },
      ],
    );
  }, []);

  const setProductPrice = useCallback(
    async (productId: string, buyPrice: number, salePrice: number) => {
      await firebaseDb.collection('products').doc(productId).update({
        buy_price: buyPrice,
        price_pkr: salePrice,
        updated_at: new Date().toISOString(),
      });
    },
    [],
  );

  const logout = useCallback(() => {
    Alert.alert('Logout', 'Do you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => firebaseAuth.signOut() },
    ]);
  }, []);

  const value = useMemo<ManagerContextType>(
    () => ({
      uid,
      managerName: userProfile?.full_name || 'Order Manager',
      managerPhone: userProfile?.phone || '',
      storeId,
      loading: !ordersReady,
      orders,
      products,
      sellers,
      zones,
      riders,
      counts,
      stats,
      busyOrderId,
      acceptOrder,
      rejectOrder,
      setProductPrice,
      logout,
    }),
    [
      uid,
      userProfile?.full_name,
      userProfile?.phone,
      storeId,
      ordersReady,
      orders,
      products,
      sellers,
      zones,
      riders,
      counts,
      stats,
      busyOrderId,
      acceptOrder,
      rejectOrder,
      setProductPrice,
      logout,
    ],
  );

  return <ManagerContext.Provider value={value}>{children}</ManagerContext.Provider>;
};

export const useManager = (): ManagerContextType => {
  const ctx = useContext(ManagerContext);
  if (!ctx) throw new Error('useManager must be used inside ManagerProvider');
  return ctx;
};
