import React, { useEffect, useMemo, useState } from 'react';
import { db, auth } from '@/firebase';
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  runTransaction,
  query,
  where,
} from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  Tabs,
  Tab,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  CircularProgress,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  Alert,
} from '@mui/material';
import PhoneIphone from '@mui/icons-material/PhoneIphone';
import Home from '@mui/icons-material/Home';
import Delete from '@mui/icons-material/Delete';
import Refresh from '@mui/icons-material/Refresh';
import Call from '@mui/icons-material/Call';
import Send from '@mui/icons-material/Send';
import { CATEGORY_GROUPS, ORDER_TABS, statusesForTab } from '@/constants/catalog';
import { orderCategories, splitOrderItems, statusLabel } from '@/utils/orderSplit';
import {
  SECTION_STATUS_LABELS,
  sectionStatusColor,
  sectionsForOrder,
  type SectionView,
} from '@/utils/orderSections';
import type { Seller } from '@/services/sellers';
import AssignRiderDialog from './AssignRiderDialog';
import type { RiderBroadcast } from '@/utils/riderDispatch';
import { formatOrderItemQuantity, rs, fmtDate } from '@/utils/format';
import { notifyBuyerOfStatusChange } from '@/services/buyerNotification';
import { printOrderBill } from '@/utils/printBill';
import { downloadBillTxt } from '@/utils/billText';
import { printViaSerial, isWebSerialSupported } from '@/services/escposPrint';
import { useStoreScope } from '@/hooks/useStoreScope';

interface OrderItem {
  id?: string;
  name?: string;
  category?: string;
  price?: number;
  quantity?: number;
  unit?: string;
  unit_quantity?: number | string;
}

interface OrderDoc {
  id: string;
  status?: string;
  customer_name?: string;
  customer_phone?: string;
  delivery_address?: string;
  delivery_area?: string;
  delivery_fee?: unknown;
  total_amount?: number;
  distance_km?: unknown;
  created_at?: unknown;
  items?: OrderItem[];
  customer_id?: string;
  // Order Manager flow (Phase 1) — app inhe order doc me likhti hai.
  payment_type?: 'cod' | 'advance';
  order_categories?: string[];
  order_sections?: SectionView[];
  // Rider dispatch (Phase 4)
  rider_broadcast?: RiderBroadcast | null;
  rider_name?: string | null;
  rider_phone?: string | null;
}

/** Order card par dikhne wali categories (Sabzi / Fruit / Gosht). */
const categoryLabels = (order: OrderDoc): string[] => {
  const ids =
    order.order_categories && order.order_categories.length
      ? order.order_categories
      : orderCategories(order.items ?? []);
  const labels = ids.map((id) => CATEGORY_GROUPS.find((g) => g.id === id)?.label ?? id);
  return labels.filter((label, i) => labels.indexOf(label) === i);
};

/** Status chip ka rang. */
const statusChipColor = (
  status?: string
): 'warning' | 'success' | 'error' | 'info' => {
  if (status === 'incoming') return 'warning';
  if (status === 'completed' || status === 'delivered') return 'success';
  if (status === 'cancelled' || status === 'rejected') return 'error';
  return 'info';
};

const feeAsNumber = (fee: unknown): number => {
  if (typeof fee === 'number' && Number.isFinite(fee)) return fee;
  return 0; // 'Pending' or missing treated as 0, same as the app
};

/** Section ke liye shopkeepers — admin kisi bhi active shopkeeper ko choose kar sakta hai.
 *  Order: pehle matching category + area, phir matching category, phir baqi. */
const sellersForSection = (sellers: Seller[], sectionId: string, area?: string): Seller[] => {
  const areaNorm = String(area ?? '').trim().toLowerCase();
  const score = (s: Seller): number => {
    const cat = s.category === sectionId ? 2 : 0;
    const loc =
      areaNorm && String(s.area ?? '').trim().toLowerCase() === areaNorm ? 1 : 0;
    return cat + loc;
  };
  return sellers
    .filter((s) => s.active !== false)
    .slice()
    .sort((a, b) => score(b) - score(a));
};

/** Which single status advance each current status allows. */
const NEXT_ACTION: Record<string, { label: string; next: string } | null> = {
  pending: { label: 'Mark On Delivery', next: 'on_delivery' },
  accepted: { label: 'Mark On Delivery', next: 'on_delivery' },
  ready: { label: 'Mark On Delivery', next: 'on_delivery' },
  on_delivery: { label: 'Mark as Completed', next: 'completed' },
  completed: null,
  cancelled: null,
};

/**
 * OrdersSection — mirrors the mobile app's OrdersList + OrderDetail:
 * live status-filtered lists, detail dialog with items, status advance,
 * cancel order, remove item (recomputes totals), delivery fee setting.
 */
const OrdersSection: React.FC = () => {
  const [tab, setTab] = useState<string>('new');
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<OrderDoc | null>(null);
  const [feeOpen, setFeeOpen] = useState(false);
  const [forwardTarget, setForwardTarget] = useState<SectionView | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [feeInput, setFeeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  // Store-scoped admin sirf apni city ke orders dekhta hai (mobile app jaisa).
  const { storeId, ready: scopeReady, isSuperAdmin } = useStoreScope();

  // Web portal: city filter — super admin sab cities dekh sakta hai,
  // store-scoped admin sirf apni city.
  const [stores, setStores] = useState<any[]>([]);
  const [selectedCity, setSelectedCity] = useState<string>('all');

  useEffect(() => {
    if (!scopeReady) return;
    setSelectedCity(storeId ?? 'all');
  }, [scopeReady, storeId]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'stores'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .sort((a, b) =>
          String(a.city || a.name || a.id).localeCompare(String(b.city || b.name || b.id))
        );
      setStores(list);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'sellers'),
      (snap) => {
        setSellers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Seller[]);
      },
      (e) => console.warn('sellers snapshot error', e)
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!scopeReady) return undefined;
    setLoading(true);
    // Tab ek group hai — New, In Progress, Ready, Delivered, Cancelled.
    const tabStatuses = statusesForTab(tab);
    if (!tabStatuses.length) {
      setOrders([]);
      setLoading(false);
      return undefined;
    }
    const statusFilter =
      tabStatuses.length === 1
        ? where('status', '==', tabStatuses[0])
        : where('status', 'in', tabStatuses);
    const filters = [statusFilter];
    const cityToFilter = isSuperAdmin ? selectedCity : storeId;
    if (cityToFilter && cityToFilter !== 'all') {
      filters.push(where('store_id', '==', cityToFilter));
    }
    const q = query(collection(db, 'orders'), ...filters);
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) })) as OrderDoc[];
        list.sort((a, b) => {
          const ta = (a.created_at as any)?.toDate?.() ?? new Date(0);
          const tb = (b.created_at as any)?.toDate?.() ?? new Date(0);
          return tb.getTime() - ta.getTime();
        });
        setOrders(list);
        setLoading(false);
      },
      (e) => {
        console.warn('orders snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, [tab, refreshKey, storeId, scopeReady, selectedCity, isSuperAdmin]);

  const filteredOrders = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const from = fromDate ? new Date(fromDate) : null;
    const to = toDate ? new Date(toDate) : null;
    if (to) to.setHours(23, 59, 59, 999);
    return orders.filter((o) => {
      if (q) {
        const haystack = [o.id, o.customer_name, o.customer_phone, o.delivery_address]
          .map((x) => String(x ?? '').toLowerCase())
          .join(' ');
        if (!haystack.includes(q)) return false;
      }
      const created = (o.created_at as any)?.toDate?.() ?? (o.created_at ? new Date(o.created_at as any) : null);
      if (from && created && created < from) return false;
      if (to && created && created > to) return false;
      return true;
    });
  }, [orders, searchText, fromDate, toDate]);

  const detailItems = useMemo(() => detail?.items ?? [], [detail]);
  const detailSections = useMemo(() => (detail ? sectionsForOrder(detail) : []), [detail]);
  const allSectionsReady =
    detailSections.length > 0 && detailSections.every((s) => s.status === 'ready');
  const subtotal = useMemo(
    () =>
      detailItems.reduce(
        (sum, it) => sum + Number(it.price ?? 0) * Number(it.quantity ?? 0),
        0
      ),
    [detailItems]
  );

  const setStatus = async (order: OrderDoc, status: string) => {
    setBusy(true);
    try {
      // Accept: admin aur Order Manager dono kar sakte hain. Transaction
      // check karta hai ke order abhi bhi naya hai, phir status `pending`.
      if (status === 'accepted') {
        const now = new Date().toISOString();
        await runTransaction(db, async (tx) => {
          const ref = doc(db, 'orders', order.id);
          const snap = await tx.get(ref);
          if (!snap.exists()) throw new Error('Order not found.');
          const current = (snap.data() as any)?.status;
          if (current !== 'incoming') {
            throw new Error('This order was already accepted or cancelled.');
          }
          tx.update(ref, {
            status: 'pending',
            accepted_at: now,
            accepted_by: auth.currentUser?.uid ?? null,
            accepted_by_role: 'admin',
            updated_at: now,
          });
        });
        if (detail?.id === order.id) setDetail({ ...order, status: 'pending' });
        notifyBuyerOfStatusChange(order.id, 'pending', order.customer_id);
      } else {
        await updateDoc(doc(db, 'orders', order.id), { status });
        if (detail?.id === order.id) setDetail({ ...order, status });
        // Buyer ko push notification — same as the mobile app.
        notifyBuyerOfStatusChange(order.id, status, order.customer_id);
      }
    } catch (e: any) {
      console.warn('status update failed', e);
      window.alert(e?.message || 'Could not update this order.');
    } finally {
      setBusy(false);
    }
  };

  const rejectOrder = async (order: OrderDoc) => {
    if (!window.confirm('Reject this order?')) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'orders', order.id), { status: 'rejected' });
      notifyBuyerOfStatusChange(order.id, 'rejected', order.customer_id);
      if (detail?.id === order.id) setDetail({ ...order, status: 'rejected' });
    } catch (e) {
      console.warn('reject failed', e);
    } finally {
      setBusy(false);
    }
  };

  /** Manager override: ek section ko khud READY mark karo (seller ka button wait nahi). */
  const markSectionReady = async (order: OrderDoc, section: SectionView) => {
    setBusy(true);
    try {
      const sections = sectionsForOrder(order).map((s) =>
        s.id === section.id
          ? { ...s, status: 'ready' as const, ready_at: new Date().toISOString() }
          : s
      );
      const allReady = sections.length > 0 && sections.every((s) => s.status === 'ready');
      const patch: Record<string, unknown> = { order_sections: sections };
      if (allReady && ['incoming', 'pending', 'forwarded'].includes(order.status ?? '')) {
        patch.status = 'ready';
      }
      await updateDoc(doc(db, 'orders', order.id), patch);
      if (detail?.id === order.id) setDetail({ ...order, ...(patch as Partial<OrderDoc>) });
    } catch (e) {
      console.warn('mark ready failed', e);
      alert('Could not mark this section ready.');
    } finally {
      setBusy(false);
    }
  };

  /** Ek section ko seller ko forward karo — sirf woh section. */
  const forwardSectionTo = async (
    order: OrderDoc,
    section: SectionView,
    seller: Seller
  ) => {
    setBusy(true);
    try {
      const sections = sectionsForOrder(order).map((s) =>
        s.id === section.id
          ? {
              ...s,
              status: 'forwarded' as const,
              seller_id: seller.id,
              seller_uid: seller.user_id ?? null,
              seller_name: `${seller.name} — ${seller.shop_name}`,
              seller_phone: seller.phone,
              seller_shop: seller.shop_name,
              seller_area: seller.area,
              seller_address: seller.address ?? null,
              seller_location: seller.location ?? null,
              forwarded_at: new Date().toISOString(),
              ready_at: null,
            }
          : s
      );
      const allForwarded = sections.every((s) => s.status !== 'new');
      const patch: Record<string, unknown> = {
        order_sections: sections,
        order_categories: sections.map((s) => s.id),
      };
      if (allForwarded && ['incoming', 'pending'].includes(order.status ?? '')) {
        patch.status = 'forwarded';
      }
      await updateDoc(doc(db, 'orders', order.id), patch);
      setDetail({ ...order, ...(patch as Partial<OrderDoc>) });
      setForwardTarget(null);
    } catch (e) {
      console.warn('forward failed', e);
    } finally {
      setBusy(false);
    }
  };

  const cancelOrder = async (order: OrderDoc) => {
    if (!window.confirm('Cancel this entire order?')) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'orders', order.id), { status: 'cancelled' });
      notifyBuyerOfStatusChange(order.id, 'cancelled', order.customer_id);
      setDetail(null);
    } catch (e) {
      console.warn('cancel failed', e);
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (order: OrderDoc, item: OrderItem) => {
    const items = order.items ?? [];
    let index = items.indexOf(item);
    if (index < 0) {
      // order_sections se aaya item — naam aur price se dhoondo.
      index = items.findIndex(
        (x) => x.name === item.name && Number(x.price ?? 0) === Number(item.price ?? 0)
      );
    }
    if (index < 0) return;
    if (items.length <= 1) {
      alert('Last item cannot be removed — cancel the order instead.');
      return;
    }
    if (!window.confirm(`Remove "${items[index].name}" from this order?`)) return;
    setBusy(true);
    try {
      const remaining = items.filter((_, i) => i !== index);
      const fee = feeAsNumber(order.delivery_fee);
      const newTotal = remaining.reduce(
        (sum, it) => sum + Number(it.price ?? 0) * Number(it.quantity ?? 0),
        0
      ) + fee;
      // Sections bhi remaining items se dobara banao — subtotal naya, khali section khatam.
      const previous = sectionsForOrder(order);
      const sections = splitOrderItems(remaining).map((s) => {
        const old = previous.find((p) => p.id === s.id);
        return {
          ...(old ?? {}),
          id: s.id,
          label: s.label,
          items: s.items as OrderItem[],
          subtotal: s.subtotal,
          status: old?.status ?? 'new',
          seller_name: old?.seller_name ?? null,
          seller_phone: old?.seller_phone ?? null,
        };
      });
      const patch = {
        items: remaining,
        total_amount: newTotal,
        totalAmount: newTotal, // legacy field kept in sync like the app does
        order_sections: sections,
        order_categories: sections.map((s) => s.id),
      };
      await updateDoc(doc(db, 'orders', order.id), patch);
      if (detail?.id === order.id) setDetail({ ...order, ...patch });
    } catch (e) {
      console.warn('remove item failed', e);
    } finally {
      setBusy(false);
    }
  };

  const handleBluetoothPrint = async (order: OrderDoc) => {
    setPrinting(true);
    try {
      await printViaSerial(order);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      if (msg.includes('No port selected')) {
        // user ne picker cancel kiya
      } else if (msg.toLowerCase().includes('open') || msg.toLowerCase().includes('busy')) {
        alert(
          'Printer did not connect. Close the RawBT app and make sure the printer is paired with Bluetooth, then try again.'
        );
      } else {
        alert(`Print failed: ${msg}`);
      }
    } finally {
      setPrinting(false);
    }
  };

  const openFeeDialog = (order: OrderDoc) => {    setDetail(order);
    // Prefill current numeric fee so the admin can lower it to 0 (free) too.
    setFeeInput(typeof order.delivery_fee === 'number' ? String(order.delivery_fee) : '');
    setFeeOpen(true);
  };

  const saveFee = async () => {
    if (!detail) return;
    const fee = feeInput.trim() === '' ? 0 : parseFloat(feeInput);
    if (Number.isNaN(fee) || fee < 0) {
      alert('Please enter a valid delivery fee (0 = free).');
      return;
    }
    setBusy(true);
    try {
      const itemsTotal = (detail.items ?? []).reduce(
        (sum, it) => sum + Number(it.price ?? 0) * Number(it.quantity ?? 0),
        0
      );
      await updateDoc(doc(db, 'orders', detail.id), {
        delivery_fee: fee,
        total_amount: itemsTotal + fee,
      });
      setDetail({ ...detail, delivery_fee: fee, total_amount: itemsTotal + fee });
      setFeeOpen(false);
    } catch (e) {
      console.warn('delivery fee failed', e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="h6">Orders</Typography>
        <IconButton onClick={() => setRefreshKey((k) => k + 1)} title="Reload">
          <Refresh />
        </IconButton>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel id="city-filter-label">City</InputLabel>
          <Select
            labelId="city-filter-label"
            label="City"
            value={selectedCity}
            disabled={!isSuperAdmin}
            onChange={(e) => setSelectedCity(String(e.target.value))}
          >
            <MenuItem value="all">All cities</MenuItem>
            {stores.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.city || s.name || s.id}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        {!isSuperAdmin && storeId && (
          <Typography variant="caption" color="text.secondary">
            Store-scoped view: {storeId}
          </Typography>
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <TextField
          size="small"
          label="Search (name/phone/address/id)"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          sx={{ minWidth: 260 }}
        />
        <TextField
          size="small"
          type="date"
          label="From"
          InputLabelProps={{ shrink: true }}
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
        />
        <TextField
          size="small"
          type="date"
          label="To"
          InputLabelProps={{ shrink: true }}
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
        />
      </Box>

      <Paper sx={{ mb: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          {ORDER_TABS.map((t) => (
            <Tab key={t.key} value={t.key} label={t.label} />
          ))}
        </Tabs>
      </Paper>

      {loading ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : filteredOrders.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
          No {ORDER_TABS.find((t) => t.key === tab)?.label.toLowerCase()} orders right now.
        </Typography>
      ) : (
        <Grid container spacing={2}>
          {filteredOrders.map((o) => (
            <Grid item xs={12} md={6} key={o.id}>
              <Card
                elevation={2}
                sx={{ cursor: 'pointer', '&:hover': { boxShadow: 6 } }}
                onClick={() => setDetail(o)}
              >
                <CardContent>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant="subtitle1">
                      Order #{o.id.slice(0, 8).toUpperCase()}
                    </Typography>
                    <Chip
                      size="small"
                      label={statusLabel(o.status)}
                      color={statusChipColor(o.status)}
                    />
                  </Box>
                  <Typography variant="body2">
                    <strong>{o.customer_name ?? 'Customer'}</strong> — {rs(o.total_amount)}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 1 }}>
                    {categoryLabels(o).map((label) => (
                      <Chip key={label} size="small" variant="outlined" label={label} />
                    ))}
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', gap: 2, mt: 0.5 }}>
                    <span>{o.customer_phone ?? '-'}</span>
                    <span>{fmtDate(o.created_at)}</span>
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {/* Order detail dialog */}
      <Dialog open={!!detail} onClose={() => setDetail(null)} maxWidth="sm" fullWidth>
        {detail && (
          <>
            <DialogTitle>
              Order #{detail.id.slice(0, 8).toUpperCase()}
              <Chip
                size="small"
                sx={{ ml: 1 }}
                label={statusLabel(detail.status)}
                color={statusChipColor(detail.status)}
              />
            </DialogTitle>
            <DialogContent dividers>
              <Grid container spacing={1} sx={{ mb: 2 }}>
                <Grid item xs={12}>
                  <Typography>
                    <strong>{detail.customer_name ?? 'Customer'}</strong>
                  </Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <PhoneIphone fontSize="small" /> {detail.customer_phone ?? '-'}
                  </Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="body2" sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5 }}>
                    <Home fontSize="small" /> {detail.delivery_address ?? '-'}
                  </Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary">
                    Placed: {fmtDate(detail.created_at)}
                    {detail.distance_km != null ? ` • ${Number(detail.distance_km).toFixed(2)} KM` : ''}
                  </Typography>
                </Grid>
                {(detail.rider_name || detail.rider_broadcast) && (
                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary">
                      {detail.rider_name
                        ? `Rider: ${detail.rider_name}${detail.rider_phone ? ` • ${detail.rider_phone}` : ''}`
                        : 'Rider broadcast: waiting for rider'}
                    </Typography>
                  </Grid>
                )}
              </Grid>

              <Typography variant="subtitle2" gutterBottom>
                Categories
              </Typography>
              {detailSections.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  No Sabzi / Fruit / Gosht items in this order.
                </Typography>
              )}
              {detailSections.map((sec) => (
                <Paper key={sec.id} variant="outlined" sx={{ p: 1.5, mb: 1.5 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Box>
                      <Typography variant="subtitle2">{sec.label}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {rs(sec.subtotal)}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Chip
                        size="small"
                        label={SECTION_STATUS_LABELS[sec.status] ?? sec.status}
                        color={sectionStatusColor(sec.status)}
                      />
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<Send fontSize="small" />}
                        disabled={busy}
                        onClick={() => setForwardTarget(sec)}
                      >
                        {sec.status === 'new' ? 'Forward' : 'Change Seller'}
                      </Button>
                      {sec.status !== 'ready' && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="success"
                          disabled={busy}
                          onClick={() => detail && markSectionReady(detail, sec)}
                        >
                          Mark as Ready
                        </Button>
                      )}
                      {sec.seller_phone && (
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<Call fontSize="small" />}
                          href={`tel:${sec.seller_phone}`}
                        >
                          Call Seller
                        </Button>
                      )}
                    </Box>
                  </Box>
                  {sec.seller_name && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      Seller: {sec.seller_name}
                    </Typography>
                  )}
                  {sec.items.map((it, idx) => (
                    <Box
                      key={`${sec.id}-${idx}`}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        py: 0.5,
                        borderBottom: '1px dashed #eee',
                      }}
                    >
                      <Typography variant="body2">
                        {it.name ?? 'Item'} — {formatOrderItemQuantity(it)}
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="body2">
                          {rs(Number(it.price ?? 0) * Number(it.quantity ?? 0))}
                        </Typography>
                        {['incoming', 'pending'].includes(detail.status ?? '') && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => removeItem(detail, it)}
                            disabled={busy}
                          >
                            <Delete fontSize="small" />
                          </IconButton>
                        )}
                      </Box>
                    </Box>
                  ))}
                </Paper>
              ))}

              <Box sx={{ mt: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2">Subtotal</Typography>
                  <Typography variant="body2">{rs(subtotal)}</Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2">
                    Delivery fee{' '}
                    {typeof detail.delivery_fee !== 'number' && (
                      <Chip size="small" color="warning" label="Pending" />
                    )}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="body2">
                      {typeof detail.delivery_fee === 'number'
                        ? detail.delivery_fee === 0
                          ? 'FREE'
                          : rs(detail.delivery_fee)
                        : '—'}
                    </Typography>
                    {detail.status !== 'completed' && detail.status !== 'cancelled' && (
                      <Button size="small" onClick={() => openFeeDialog(detail)}>
                        {typeof detail.delivery_fee === 'number' ? 'Edit fee' : 'Set'}
                      </Button>
                    )}
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
                  <Typography variant="subtitle1">
                    <strong>Total</strong>
                  </Typography>
                  <Typography variant="subtitle1">
                    <strong>{rs(detail.total_amount)}</strong>
                  </Typography>
                </Box>
              </Box>
            </DialogContent>
            <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
              {!['delivered', 'completed', 'cancelled', 'rejected'].includes(detail.status ?? '') && (
                <Button
                  variant="contained"
                  startIcon={<Send fontSize="small" />}
                  disabled={busy}
                  onClick={() => setAssignOpen(true)}
                >
                  {allSectionsReady ? 'Assign Rider' : 'Assign Rider Without Ready'}
                </Button>
              )}
              {detail.status === 'incoming' && (
                <Button
                  variant="contained"
                  color="success"
                  disabled={busy}
                  onClick={() => setStatus(detail, 'accepted')}
                >
                  Accept Order
                </Button>
              )}
              {!['delivered', 'completed', 'cancelled', 'rejected'].includes(detail.status ?? '') && (
                <Button variant="outlined" color="warning" disabled={busy} onClick={() => rejectOrder(detail)}>
                  Reject
                </Button>
              )}
              <Button
                variant="outlined"
                startIcon={<Call fontSize="small" />}
                href={detail.customer_phone ? `tel:${detail.customer_phone}` : undefined}
                disabled={!detail.customer_phone}
              >
                Call Customer
              </Button>
              {NEXT_ACTION[detail.status ?? ''] && (
                <Button
                  variant="contained"
                  color="primary"
                  disabled={busy}
                  onClick={() => setStatus(detail, NEXT_ACTION[detail.status ?? '']!.next)}
                >
                  {NEXT_ACTION[detail.status ?? '']!.label}
                </Button>
              )}
              {!['completed', 'cancelled'].includes(detail.status ?? '') && (
                <Button variant="outlined" color="error" disabled={busy} onClick={() => cancelOrder(detail)}>
                  Cancel Entire Order
                </Button>
              )}
              {isWebSerialSupported() && (
                <Button
                  variant="contained"
                  color="success"
                  disabled={printing}
                  onClick={() => handleBluetoothPrint(detail)}
                >
                  {printing ? 'Printing…' : 'Print (Bluetooth)'}
                </Button>
              )}
              <Button variant="outlined" onClick={() => printOrderBill(detail)}>
                Print Bill
              </Button>
              <Button variant="outlined" onClick={() => downloadBillTxt(detail)}>
                Download Bill (RawBT)
              </Button>
              <Button onClick={() => setDetail(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Assign rider screen */}
      <AssignRiderDialog
        open={assignOpen && !!detail}
        order={detail}
        onClose={() => setAssignOpen(false)}
        onSaved={(broadcast) => {
          setAssignOpen(false);
          if (detail) setDetail({ ...detail, rider_broadcast: broadcast });
        }}
      />

      {/* Forward to seller dialog */}
      <Dialog open={!!forwardTarget} onClose={() => setForwardTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          Forward {forwardTarget?.label} section
        </DialogTitle>
        <DialogContent dividers>
          <Alert severity="info" sx={{ mb: 1 }}>
            Each section goes to a different shopkeeper.
          </Alert>
          {forwardTarget &&
            sellersForSection(sellers, forwardTarget.id, detail?.delivery_area).length === 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                No active shopkeeper is registered. Add one in the Shopkeepers tab first.
              </Typography>
            )}
          {forwardTarget &&
            sellersForSection(sellers, forwardTarget.id, detail?.delivery_area).map((s) => (
              <Button
                key={s.id}
                fullWidth
                variant="outlined"
                disabled={busy}
                sx={{ justifyContent: 'space-between', textTransform: 'none', mb: 1 }}
                onClick={() => detail && forwardTarget && forwardSectionTo(detail, forwardTarget, s)}
              >
                <span>
                  {s.name} — {s.shop_name}
                </span>
                <span>{s.area}</span>
              </Button>
            ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setForwardTarget(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Delivery fee dialog */}
      <Dialog open={feeOpen} onClose={() => setFeeOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Edit Delivery Fee</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            label="Delivery fee (Rs.)"
            type="number"
            fullWidth
            margin="normal"
            value={feeInput}
            onChange={(e) => setFeeInput(e.target.value)}
            helperText="0 = FREE delivery for this buyer"
          />
          <Button
            size="small"
            onClick={() => setFeeInput('0')}
            sx={{ mt: 0.5 }}
          >
            Make it FREE (Rs. 0)
          </Button>
          <Alert severity="info" sx={{ mt: 1 }}>
            Total will be recalculated as items subtotal + this fee.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFeeOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={saveFee} disabled={busy}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default OrdersSection;
