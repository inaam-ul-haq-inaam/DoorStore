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
import { useAuth } from '../context/AuthContext';
import {
  acceptRiderBroadcast,
  RiderBroadcast,
} from '../services/riderDispatch';

export interface RiderDelivery {
  id: string;
  status?: string;
  rider_broadcast?: RiderBroadcast | null;
  rider_id?: string | null;
  rider_name?: string | null;
  customer_name?: string;
  delivery_address?: string;
  total_amount?: number;
  [key: string]: any;
}

interface RiderContextType {
  uid: string;
  riderName: string;
  riderPhone: string;
  loading: boolean;
  available: RiderDelivery[];
  mine: RiderDelivery[];
  busyOrderId: string | null;
  acceptDelivery: (order: RiderDelivery) => void;
  logout: () => void;
}

const RiderContext = createContext<RiderContextType | null>(null);

const toDate = (value: any): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const RiderProvider = ({ children }: { children: ReactNode }) => {
  const uid = firebaseAuth.currentUser?.uid || '';
  const { userProfile } = useAuth();
  const [orders, setOrders] = useState<RiderDelivery[]>([]);
  const [ready, setReady] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = firebaseDb.collection('orders').onSnapshot(
      (snap: any) => {
        const list: RiderDelivery[] = (snap?.docs || []).map((d: any) => ({
          id: d.id,
          ...(d.data() || {}),
        }));
        list.sort((a, b) => {
          const ta = toDate(a.created_at)?.getTime() || 0;
          const tb = toDate(b.created_at)?.getTime() || 0;
          return tb - ta;
        });
        setOrders(list);
        setReady(true);
      },
      (error: any) => {
        console.error('Rider orders error:', error);
        setReady(true);
      },
    );
    return () => unsub();
  }, []);

  const available = useMemo<RiderDelivery[]>(
    () =>
      orders.filter(
        (o) =>
          o.rider_broadcast &&
          o.rider_broadcast.status === 'open' &&
          o.rider_id !== uid,
      ),
    [orders, uid],
  );

  const mine = useMemo<RiderDelivery[]>(
    () => orders.filter((o) => o.rider_id === uid),
    [orders, uid],
  );

  const acceptDelivery = useCallback(
    (order: RiderDelivery) => {
      if (!order?.id) return;
      Alert.alert(
        'Accept Delivery?',
        'You will be assigned to this order.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Accept',
            onPress: async () => {
              setBusyOrderId(order.id);
              try {
                await acceptRiderBroadcast(order.id, {
                  id: uid,
                  name: userProfile?.full_name || 'Rider',
                  phone: userProfile?.phone || '',
                });
              } catch (e: any) {
                Alert.alert('Error', e?.message || 'Could not accept delivery.');
              } finally {
                setBusyOrderId(null);
              }
            },
          },
        ],
      );
    },
    [uid, userProfile?.full_name, userProfile?.phone],
  );

  const logout = useCallback(() => {
    Alert.alert('Logout', 'Do you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => firebaseAuth.signOut() },
    ]);
  }, []);

  const value = useMemo<RiderContextType>(
    () => ({
      uid,
      riderName: userProfile?.full_name || 'Rider',
      riderPhone: userProfile?.phone || '',
      loading: !ready,
      available,
      mine,
      busyOrderId,
      acceptDelivery,
      logout,
    }),
    [uid, userProfile?.full_name, userProfile?.phone, ready, available, mine, busyOrderId, acceptDelivery, logout],
  );

  return <RiderContext.Provider value={value}>{children}</RiderContext.Provider>;
};

export const useRider = (): RiderContextType => {
  const ctx = useContext(RiderContext);
  if (!ctx) throw new Error('useRider must be used inside RiderProvider');
  return ctx;
};