import React, { useEffect, useMemo, useState } from 'react';
import { db, auth } from '@/firebase';
import { collection, onSnapshot, doc, setDoc, query, where } from 'firebase/firestore';
import {
  Grid,
  Paper,
  Typography,
  Box,
  Switch,
  FormControlLabel,
  Rating,
  Button,
  Chip,
  Alert,
  CircularProgress,
} from '@mui/material';
import {
  ShoppingCart,
  ShoppingBag,
  LocalShipping,
  CheckCircle,
  Storefront,
  Chat,
} from '@mui/icons-material';
import { rs } from '@/utils/format';
import { STATUS_LABELS } from '@/constants/catalog';
import { useStoreScope } from '@/hooks/useStoreScope';

interface Props {
  onGoTo: (tab: string) => void;
}

interface OrderDoc {
  id: string;
  status?: string;
  total_amount?: unknown;
  is_rated?: boolean;
  rating?: unknown;
}

/**
 * Overview — same info as the mobile app's DashboardScreen:
 * 4 status counters, shop rating, unread chats, store open/closed toggle.
 */
const OverviewSection: React.FC<Props> = ({ onGoTo }) => {
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [storeOpen, setStoreOpen] = useState<boolean | null>(null);
  const [unreadChats, setUnreadChats] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  // Store-scoped staff ke stats/chats/status sirf apne store ke.
  const { storeId, ready: scopeReady } = useStoreScope();

  useEffect(() => {
    if (!scopeReady) return undefined;
    const ordersQuery = storeId
      ? query(collection(db, 'orders'), where('store_id', '==', storeId))
      : collection(db, 'orders');
    const chatsQuery = storeId
      ? query(collection(db, 'chats'), where('store_id', '==', storeId))
      : collection(db, 'chats');
    // Store status ab `stores/{storeId}.is_open` par — wahi doc jo buyer app
    // padhta hai (pehle yahan legacy settings/store_status likha jata tha,
    // is liye portal ka toggle buyer par koi asar nahi karta tha).
    const storeRef = storeId
      ? doc(db, 'stores', storeId)
      : doc(db, 'settings', 'store_status');

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setLoading(false);
      },
      (e) => {
        console.warn('orders snapshot error', e);
        setLoading(false);
      }
    );

    const unsubStore = onSnapshot(
      storeRef,
      (snap) => {
        setStoreOpen(snap.exists() ? !!(snap.data() as any).is_open : true);
      },
      (e) => console.warn('store status snapshot error', e)
    );

    const unsubChats = onSnapshot(
      chatsQuery,
      (snap) => {
        let unread = 0;
        snap.forEach((d) => {
          if ((d.data() as any).unreadByAdmin) unread += 1;
        });
        setUnreadChats(unread);
      },
      () => undefined
    );

    return () => {
      unsubOrders();
      unsubStore();
      unsubChats();
    };
  }, [storeId, scopeReady]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      incoming: 0,
      pending: 0,
      on_delivery: 0,
      completed: 0,
      cancelled: 0,
    };
    let revenue = 0;
    let ratingSum = 0;
    let reviewCount = 0;
    orders.forEach((o) => {
      const status = o.status ?? '';
      const bucket =
        status === 'accepted' || status === 'rider_assigned' || status === 'picked'
          ? 'on_delivery'
          : status === 'forwarded' || status === 'ready'
            ? 'pending'
            : status;
      if (c[bucket] !== undefined) c[bucket] += 1;
      // Revenue = only COMPLETED orders (test/pending/cancelled excluded).
      if (o.status === 'completed' && typeof o.total_amount === 'number') {
        revenue += o.total_amount;
      }
      if (o.is_rated && typeof o.rating === 'number') {
        ratingSum += o.rating;
        reviewCount += 1;
      }
    });
    return {
      counts: c,
      revenue,
      shopRating: reviewCount > 0 ? ratingSum / reviewCount : 0,
      reviewCount,
    };
  }, [orders]);

  const toggleStore = async () => {
    if (storeOpen === null) return;
    setToggling(true);
    try {
      const storeRef = storeId
        ? doc(db, 'stores', storeId)
        : doc(db, 'settings', 'store_status');
      await setDoc(storeRef, { is_open: !storeOpen }, { merge: true });
      setStoreOpen(!storeOpen);
    } catch (e) {
      console.warn('store toggle failed', e);
    } finally {
      setToggling(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  const statCards = [
    { key: 'incoming', label: 'Incoming', icon: <ShoppingCart />, color: '#ed6c02' },
    { key: 'pending', label: 'Accepted', icon: <ShoppingBag />, color: '#0288d1' },
    { key: 'on_delivery', label: 'On Delivery', icon: <LocalShipping />, color: '#9c27b0' },
    { key: 'completed', label: 'Completed', icon: <CheckCircle />, color: '#2e7d32' },
  ];

  return (
    <Box>
      {counts.counts.incoming > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {counts.counts.incoming} new order(s) waiting — open the Orders tab to accept.
        </Alert>
      )}

      <Grid container spacing={2}>
        {statCards.map((s) => (
          <Grid item xs={6} md={3} key={s.key}>
            <Paper
              elevation={2}
              onClick={() => onGoTo('orders')}
              sx={{ p: 2, cursor: 'pointer', '&:hover': { boxShadow: 6 } }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: s.color }}>
                {s.icon}
                <Typography variant="body2" color="text.secondary">
                  {s.label}
                </Typography>
              </Box>
              <Typography variant="h4" sx={{ mt: 1 }}>
                {counts.counts[s.key]}
              </Typography>
            </Paper>
          </Grid>
        ))}

        <Grid item xs={6} md={3}>
          <Paper elevation={2} sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Total Revenue
            </Typography>
            <Typography variant="h6" sx={{ mt: 1 }}>
              {rs(counts.revenue)}
            </Typography>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: 2, height: '100%' }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Shop Rating
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Rating value={counts.shopRating} precision={0.1} readOnly />
              <Typography variant="h6">{counts.shopRating.toFixed(1)} / 5.0</Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">
              Based on {counts.reviewCount} review(s)
            </Typography>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: 2, height: '100%' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Storefront />
                <Typography>Store is {storeOpen ? 'OPEN' : 'CLOSED'}</Typography>
              </Box>
              <FormControlLabel
                control={
                  <Switch
                    checked={!!storeOpen}
                    onChange={toggleStore}
                    disabled={toggling || storeOpen === null}
                  />
                }
                label=""
              />
            </Box>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<Chat />}
              onClick={() => onGoTo('messages')}
              sx={{ mt: 1 }}
            >
              Messages
              {unreadChats > 0 && (
                <Chip
                  size="small"
                  color="error"
                  label={unreadChats}
                  sx={{ ml: 1 }}
                />
              )}
            </Button>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default OverviewSection;
