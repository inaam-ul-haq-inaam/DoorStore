import React, { useEffect, useMemo, useState } from 'react';
import { db } from '@/firebase';
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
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
import { ORDER_STATUSES, STATUS_LABELS } from '@/constants/catalog';
import { formatOrderItemQuantity, rs, fmtDate } from '@/utils/format';
import { notifyBuyerOfStatusChange } from '@/services/buyerNotification';
import { printOrderBill } from '@/utils/printBill';
import { downloadBillTxt } from '@/utils/billText';
import { printViaSerial, isWebSerialSupported } from '@/services/escposPrint';
import { useStoreScope } from '@/hooks/useStoreScope';

interface OrderItem {
  name?: string;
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
  delivery_fee?: unknown;
  total_amount?: number;
  distance_km?: unknown;
  created_at?: unknown;
  items?: OrderItem[];
  customer_id?: string;
}

const feeAsNumber = (fee: unknown): number => {
  if (typeof fee === 'number' && Number.isFinite(fee)) return fee;
  return 0; // 'Pending' or missing treated as 0, same as the app
};

/** Which single status advance each current status allows. */
const NEXT_ACTION: Record<string, { label: string; next: string } | null> = {
  incoming: { label: 'Accept Order', next: 'pending' },
  pending: { label: 'Mark On Delivery', next: 'on_delivery' },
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
  const [tab, setTab] = useState<string>('incoming');
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<OrderDoc | null>(null);
  const [feeOpen, setFeeOpen] = useState(false);
  const [feeInput, setFeeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  // Store-scoped admin sirf apni city ke orders dekhta hai (mobile app jaisa).
  const { storeId, ready: scopeReady } = useStoreScope();

  useEffect(() => {
    if (!scopeReady) return undefined;
    setLoading(true);
    const filters = [where('status', '==', tab)];
    if (storeId) filters.push(where('store_id', '==', storeId));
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
  }, [tab, refreshKey, storeId, scopeReady]);

  const detailItems = useMemo(() => detail?.items ?? [], [detail]);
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
      await updateDoc(doc(db, 'orders', order.id), { status });
      if (detail?.id === order.id) setDetail({ ...order, status });
      // Buyer ko push notification — same as the mobile app.
      notifyBuyerOfStatusChange(order.id, status, order.customer_id);
    } catch (e) {
      console.warn('status update failed', e);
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

  const removeItem = async (order: OrderDoc, index: number) => {
    const items = order.items ?? [];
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
      await updateDoc(doc(db, 'orders', order.id), {
        items: remaining,
        total_amount: newTotal,
        totalAmount: newTotal, // legacy field kept in sync like the app does
      });
      if (detail?.id === order.id) setDetail({ ...order, items: remaining, total_amount: newTotal });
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
          'Printer connect nahi ho saka. RawBT app band karo aur printer Bluetooth paired ho, phir dobara try karo.'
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

      <Paper sx={{ mb: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          {ORDER_STATUSES.map((s) => (
            <Tab key={s} value={s} label={STATUS_LABELS[s]} />
          ))}
        </Tabs>
      </Paper>

      {loading ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : orders.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
          No {STATUS_LABELS[tab]?.toLowerCase()} orders right now.
        </Typography>
      ) : (
        <Grid container spacing={2}>
          {orders.map((o) => (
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
                      label={STATUS_LABELS[o.status ?? ''] ?? o.status}
                      color={
                        o.status === 'incoming'
                          ? 'warning'
                          : o.status === 'completed'
                          ? 'success'
                          : o.status === 'cancelled'
                          ? 'error'
                          : 'info'
                      }
                    />
                  </Box>
                  <Typography variant="body2">
                    <strong>{o.customer_name ?? 'Customer'}</strong> — {rs(o.total_amount)}
                  </Typography>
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
                label={STATUS_LABELS[detail.status ?? ''] ?? detail.status}
                color={
                  detail.status === 'incoming'
                    ? 'warning'
                    : detail.status === 'completed'
                    ? 'success'
                    : detail.status === 'cancelled'
                    ? 'error'
                    : 'info'
                }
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
              </Grid>

              <Typography variant="subtitle2" gutterBottom>
                Items
              </Typography>
              {detailItems.map((it, idx) => (
                <Box
                  key={idx}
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
                    <Typography variant="body2">{rs(Number(it.price ?? 0) * Number(it.quantity ?? 0))}</Typography>
                    {['incoming', 'pending'].includes(detail.status ?? '') && (
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => removeItem(detail, idx)}
                        disabled={busy}
                      >
                        <Delete fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                </Box>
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
