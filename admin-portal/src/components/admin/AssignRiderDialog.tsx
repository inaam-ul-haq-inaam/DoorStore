/**
 * AssignRiderDialog — Assign Rider screen (portal).
 *
 * Pickup, delivery, auto KM, payment type, manager ka order cost, delivery
 * charges (rider ki payment) aur auto total collect. Broadcast bhejne par
 * order doc par `rider_broadcast` (status open) save hota hai.
 *
 * Demo riders list se Accept karke First Accept Wins yahan test ho sakta hai.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { db } from '@/firebase';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import Call from '@mui/icons-material/Call';
import Send from '@mui/icons-material/Send';
import { DEMO_RIDERS } from '@/data/demoOrders';
import {
  acceptBroadcast,
  buildBroadcast,
  PAYMENT_TYPE_LABELS,
  totalCollect,
  type PaymentType,
  type RiderBroadcast,
} from '@/utils/riderDispatch';
import { rs } from '@/utils/format';
import { pickupFromSections } from '@/utils/orderSections';

export interface AssignRiderOrder {
  id: string;
  delivery_address?: string;
  delivery_area?: string;
  distance_km?: unknown;
  delivery_fee?: unknown;
  items?: { price?: number; quantity?: number }[];
  order_sections?: any[];
  rider_broadcast?: RiderBroadcast | null;
  rider_name?: string | null;
  rider_phone?: string | null;
}

interface Props {
  open: boolean;
  order: AssignRiderOrder | null;
  onClose: () => void;
  onSaved?: (broadcast: RiderBroadcast) => void;
}

const AssignRiderDialog: React.FC<Props> = ({ open, order, onClose, onSaved }) => {
  const [pickup, setPickup] = useState('');
  const [delivery, setDelivery] = useState('');
  const [distance, setDistance] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>('cod');
  const [orderCost, setOrderCost] = useState('');
  const [deliveryCharges, setDeliveryCharges] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [broadcast, setBroadcast] = useState<RiderBroadcast | null>(null);

  // Live broadcast — dusra rider accept kare to yahan bhi dikhega.
  useEffect(() => {
    if (!open || !order) return undefined;
    const unsub = onSnapshot(doc(db, 'orders', order.id), (snap) => {
      const data = snap.data() as { rider_broadcast?: RiderBroadcast } | undefined;
      setBroadcast(data?.rider_broadcast ?? null);
    });
    return unsub;
  }, [open, order]);

  // Form ko order se bharo: distance auto, cost items se, charges delivery fee se.
  useEffect(() => {
    if (!open || !order) return;
    const items = order.items ?? [];
    const itemsSubtotal = items.reduce(
      (sum, it) => sum + Number(it.price ?? 0) * Number(it.quantity ?? 0),
      0
    );
    const saved = order.rider_broadcast;
    setPickup(saved?.pickup || pickupFromSections(order) || '');
    setDelivery(order.delivery_address ?? '');
    const km = Number(order.distance_km);
    setDistance(Number.isFinite(km) && km > 0 ? String(km) : '');
    setPaymentType(saved?.payment_type ?? 'cod');
    setOrderCost(String(saved?.order_cost ?? Math.round(itemsSubtotal)));
    setDeliveryCharges(
      saved?.delivery_charges != null
        ? String(saved.delivery_charges)
        : typeof order.delivery_fee === 'number'
        ? String(order.delivery_fee)
        : ''
    );
    setError(null);
  }, [open, order]);

  const collect = useMemo(
    () => totalCollect(paymentType, Number(orderCost), Number(deliveryCharges)),
    [paymentType, orderCost, deliveryCharges]
  );

  const handleSend = async () => {
    if (!order) return;
    if (!delivery.trim()) {
      setError('Enter the delivery address.');
      return;
    }
    if (!pickup.trim()) {
      setError('Enter the pickup address (shop address).');
      return;
    }
    const charges = Number(deliveryCharges);
    if (deliveryCharges === '' || Number.isNaN(charges) || charges < 0) {
      setError('Enter valid delivery charges.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = buildBroadcast({
        pickup,
        delivery,
        distance_km: Number(distance) || 0,
        payment_type: paymentType,
        order_cost: Number(orderCost) || 0,
        delivery_charges: charges,
      });
      await updateDoc(doc(db, 'orders', order.id), { rider_broadcast: data });
      setBroadcast(data);
      onSaved?.(data);
    } catch (e: any) {
      setError(String(e?.message ?? 'Broadcast was not saved.'));
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptAsRider = async (riderId: string, name: string, phone: string) => {
    if (!order) return;
    setBusy(true);
    setError(null);
    try {
      await acceptBroadcast(order.id, { id: riderId, name, phone });
    } catch (e: any) {
      setError(String(e?.message ?? 'Accept failed.'));
    } finally {
      setBusy(false);
    }
  };

  const live = broadcast ?? order?.rider_broadcast ?? null;
  const isOpen = live?.status === 'open';

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Assign Rider</DialogTitle>
      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField
            label="Pickup location"
            size="small"
            fullWidth
            value={pickup}
            disabled={isOpen}
            onChange={(e) => setPickup(e.target.value)}
            helperText="Shop address where the rider will pick up the items"
          />
          <TextField
            label="Delivery location"
            size="small"
            fullWidth
            multiline
            minRows={2}
            value={delivery}
            disabled={isOpen}
            onChange={(e) => setDelivery(e.target.value)}
          />
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField
              label="Distance (KM)"
              size="small"
              type="number"
              sx={{ flex: 1, minWidth: 140 }}
              value={distance}
              disabled={isOpen}
              onChange={(e) => setDistance(e.target.value)}
              helperText="From the order (you can change it)"
            />
            <TextField
              label="Order cost (Rs.)"
              size="small"
              type="number"
              sx={{ flex: 1, minWidth: 140 }}
              value={orderCost}
              disabled={isOpen}
              onChange={(e) => setOrderCost(e.target.value)}
              helperText="Entered by the manager"
            />
          </Box>

          <Box>
            <Typography variant="caption" color="text.secondary">
              Payment type
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={paymentType}
              disabled={isOpen}
              onChange={(_, v: PaymentType | null) => v && setPaymentType(v)}
              sx={{ display: 'flex', mt: 0.5 }}
            >
              <ToggleButton value="cod">COD</ToggleButton>
              <ToggleButton value="advance">Advance</ToggleButton>
            </ToggleButtonGroup>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              {PAYMENT_TYPE_LABELS[paymentType]}
            </Typography>
          </Box>

          <TextField
            label="Delivery charges (rider payment) Rs."
            size="small"
            type="number"
            value={deliveryCharges}
            disabled={isOpen}
            onChange={(e) => setDeliveryCharges(e.target.value)}
            helperText="One field — the rider gets this amount"
          />

          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              p: 1.5,
              borderRadius: 1,
              bgcolor: 'action.hover',
            }}
          >
            <Typography variant="subtitle2">Total collect (auto)</Typography>
            <Typography variant="h6">{rs(collect)}</Typography>
          </Box>
          {paymentType === 'advance' && (
            <Alert severity="info">
              Advance paid order: the rider collects delivery charges only.
            </Alert>
          )}

          {!isOpen && (
            <Button
              variant="contained"
              startIcon={<Send />}
              disabled={busy}
              onClick={handleSend}
            >
              {live ? 'Resend Broadcast' : 'Send to Riders (Broadcast)'}
            </Button>
          )}
        </Box>

        {live && (
          <>
            <Divider sx={{ my: 2 }} />
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <Typography variant="subtitle2">Broadcast</Typography>
              <Chip
                size="small"
                label={live.status === 'open' ? 'Waiting for rider' : 'Rider assigned'}
                color={live.status === 'open' ? 'warning' : 'success'}
              />
            </Box>
            <Typography variant="body2" color="text.secondary">
              {live.distance_km} KM • {PAYMENT_TYPE_LABELS[live.payment_type]} • Collect{' '}
              {rs(live.total_collect)}
            </Typography>

            {isOpen && (
              <>
                <Alert severity="info" sx={{ my: 1 }}>
                  First Accept Wins: the first rider who accepts gets the order.
                </Alert>
                <Typography variant="caption" color="text.secondary">
                  Demo riders (no riders collection in Firestore)
                </Typography>
                {DEMO_RIDERS.map((r) => (
                  <Button
                    key={r.id}
                    fullWidth
                    variant="outlined"
                    disabled={busy}
                    sx={{ justifyContent: 'space-between', textTransform: 'none', mt: 1 }}
                    onClick={() => handleAcceptAsRider(r.id, r.name, r.phone)}
                  >
                    <span>
                      {r.name} — {r.area}
                    </span>
                    <span>Accept</span>
                  </Button>
                ))}
              </>
            )}

            {live.status === 'assigned' && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1, flexWrap: 'wrap' }}>
                <Typography variant="body2">
                  Rider: <strong>{live.rider?.name ?? order?.rider_name ?? '-'}</strong>
                </Typography>
                {(live.rider?.phone || order?.rider_phone) && (
                  <Button
                    size="small"
                    startIcon={<Call fontSize="small" />}
                    href={`tel:${live.rider?.phone ?? order?.rider_phone}`}
                  >
                    Call Rider
                  </Button>
                )}
              </Box>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AssignRiderDialog;
