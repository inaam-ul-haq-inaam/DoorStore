/**
 * ShopkeeperPanel — shopkeeper ka apna panel (portal).
 *
 * Shopkeeper login kare to usay sirf woh sections dikhte hain jo usay
 * forward kiye gaye hain (order_sections me seller_id / seller_uid match).
 * Wahan se section Accept aur Mark Ready kar sakta hai. Jab saare sections
 * ready ho jayen to order status `ready` ho jata hai.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { auth, db } from '@/firebase';
import { collection, doc, getDoc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { updatePassword } from 'firebase/auth';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import Call from '@mui/icons-material/Call';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Lock from '@mui/icons-material/Lock';
import {
  SECTION_STATUS_LABELS,
  sectionStatusColor,
  sectionsForOrder,
  type SectionView,
} from '@/utils/orderSections';
import { formatOrderItemQuantity, fmtDate, rs } from '@/utils/format';
import { useStoreScope } from '@/hooks/useStoreScope';
import type { Seller } from '@/services/sellers';

interface OrderDoc {
  id: string;
  status?: string;
  customer_name?: string;
  customer_phone?: string;
  delivery_address?: string;
  delivery_area?: string;
  items?: any[];
  order_sections?: any[];
  created_at?: unknown;
}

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

interface MySection {
  order: OrderDoc;
  section: SectionView;
}

const ShopkeeperPanel: React.FC = () => {
  const uid = auth.currentUser?.uid ?? '';
  const { storeId, ready: scopeReady } = useStoreScope();
  const [seller, setSeller] = useState<Seller | null>(null);
  const [sellerReady, setSellerReady] = useState(false);
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [managerPhone, setManagerPhone] = useState<string | null>(null);

  // Order Manager = store ka phone, fallback legacy shop_info/contact.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      let phone: string | null = null;
      if (storeId) {
        try {
          const snap = await getDoc(doc(db, 'stores', storeId));
          const data: any = snap.exists() ? snap.data() : null;
          phone = data?.phone || data?.whatsapp || null;
        } catch {
          // legacy fallback niche
        }
      }
      if (!phone) {
        try {
          const snap = await getDoc(doc(db, 'shop_info', 'contact'));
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

  // Apna seller doc (user_id == uid)
  useEffect(() => {
    if (!uid) {
      setSellerReady(true);
      return undefined;
    }
    const unsub = onSnapshot(
      query(collection(db, 'sellers'), where('user_id', '==', uid)),
      (snap) => {
        const first = snap.docs[0];
        setSeller(first ? ({ id: first.id, ...(first.data() as any) } as Seller) : null);
        setSellerReady(true);
      },
      (e) => {
        console.warn('seller snapshot error', e);
        setSellerReady(true);
      }
    );
    return unsub;
  }, [uid]);

  // Active orders (apne store ke) — live
  useEffect(() => {
    if (!scopeReady) return undefined;
    const filters = [where('status', 'in', ACTIVE_STATUSES)];
    if (storeId) filters.push(where('store_id', '==', storeId));
    const unsub = onSnapshot(
      query(collection(db, 'orders'), ...filters),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as OrderDoc[];
        list.sort((a, b) => {
          const ta = (a.created_at as any)?.toDate?.() ?? new Date(0);
          const tb = (b.created_at as any)?.toDate?.() ?? new Date(0);
          return tb.getTime() - ta.getTime();
        });
        setOrders(list);
        setLoading(false);
      },
      (e) => {
        console.warn('shopkeeper orders snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, [storeId, scopeReady]);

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
    setBusyId(`${item.order.id}-${item.section.id}`);
    try {
      const sections = sectionsForOrder(item.order).map((s) =>
        s.id === item.section.id
          ? {
              ...s,
              status,
              ready_at: status === 'ready' ? new Date().toISOString() : s.ready_at ?? null,
            }
          : s
      );
      const patch: Record<string, unknown> = { order_sections: sections };
      if (
        status === 'ready' &&
        sections.length > 0 &&
        sections.every((s) => s.status === 'ready') &&
        ['forwarded', 'pending'].includes(item.order.status ?? '')
      ) {
        patch.status = 'ready';
      }
      await updateDoc(doc(db, 'orders', item.order.id), patch);
    } catch (e: any) {
      alert(String(e?.message ?? 'Update failed.'));
    } finally {
      setBusyId(null);
    }
  };

  const changePassword = async () => {
    setPwMsg(null);
    if (newPw.length < 6) {
      setPwMsg({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (!auth.currentUser) return;
    setPwBusy(true);
    try {
      await updatePassword(auth.currentUser, newPw);
      setPwMsg({ type: 'success', text: 'Password changed.' });
      setNewPw('');
    } catch (e: any) {
      const code = e?.code ?? '';
      setPwMsg({
        type: 'error',
        text:
          code === 'auth/requires-recent-login'
            ? 'Log out and log in again, then try to change the password.'
            : String(e?.message ?? 'Password was not changed.'),
      });
    } finally {
      setPwBusy(false);
    }
  };

  const displayName = seller ? `${seller.shop_name} — ${seller.area}` : 'Shopkeeper';

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h6">My Orders — {displayName}</Typography>
          <Typography variant="caption" color="text.secondary">
            Only sections forwarded to you are shown here.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<Lock />} onClick={() => { setPwMsg(null); setPwOpen(true); }}>
          Change Password
        </Button>
      </Box>

      {!sellerReady || loading ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : !seller && mySections.length === 0 ? (
        <Alert severity="warning">
          Your shopkeeper record was not found. Ask the admin to register you again.
        </Alert>
      ) : mySections.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
          No section has been forwarded to you yet.
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {mySections.map(({ order, section }) => {
            const key = `${order.id}-${section.id}`;
            return (
              <Paper key={key} variant="outlined" sx={{ p: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                  <Box>
                    <Typography variant="subtitle1">
                      {section.label} — Order #{order.id.slice(0, 8).toUpperCase()}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {order.delivery_area ? `Area: ${order.delivery_area}` : 'New order section'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {fmtDate(order.created_at)}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    label={SECTION_STATUS_LABELS[section.status] ?? section.status}
                    color={sectionStatusColor(section.status)}
                  />
                </Box>

                <Divider sx={{ my: 1 }} />
                {section.items.map((it, idx) => (
                  <Box
                    key={`${key}-item-${idx}`}
                    sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}
                  >
                    <Typography variant="body2">
                      {it.name ?? 'Item'} — {formatOrderItemQuantity(it)}
                    </Typography>
                    <Typography variant="body2">
                      {rs(Number(it.price ?? 0) * Number(it.quantity ?? 0))}
                    </Typography>
                  </Box>
                ))}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
                  <Typography variant="subtitle2">Section total</Typography>
                  <Typography variant="subtitle2">{rs(section.subtotal)}</Typography>
                </Box>

                <Alert severity="warning" sx={{ mt: 1 }}>
                  Customer details hidden — only Order Manager can see them.
                </Alert>

                <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                  {section.status === 'forwarded' && (
                    <Button
                      variant="contained"
                      color="success"
                      size="small"
                      disabled={busyId === key}
                      onClick={() => setSectionStatus({ order, section }, 'accepted')}
                    >
                      Accept Section
                    </Button>
                  )}
                  {section.status !== 'ready' && (
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<CheckCircle fontSize="small" />}
                      disabled={busyId === key}
                      onClick={() => setSectionStatus({ order, section }, 'ready')}
                    >
                      Mark Ready
                    </Button>
                  )}
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<Call fontSize="small" />}
                    href={managerPhone ? `tel:${managerPhone}` : undefined}
                    onClick={() => {
                      if (!managerPhone) {
                        alert('Order Manager ka number set nahi hai. Admin se store phone add karwayein.');
                      }
                    }}
                  >
                    Call to Order Manager
                  </Button>
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                  Call goes to Order Manager, NOT to Customer.
                </Typography>
              </Paper>
            );
          })}
        </Box>
      )}

      <Dialog open={pwOpen} onClose={() => !pwBusy && setPwOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Change Password</DialogTitle>
        <DialogContent>
          {pwMsg && (
            <Alert severity={pwMsg.type} sx={{ mb: 1 }}>
              {pwMsg.text}
            </Alert>
          )}
          <TextField
            autoFocus
            fullWidth
            margin="normal"
            label="New password"
            type="password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            helperText="At least 6 characters"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPwOpen(false)} disabled={pwBusy}>
            Close
          </Button>
          <Button variant="contained" onClick={changePassword} disabled={pwBusy}>
            {pwBusy ? 'Saving…' : 'Save Password'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ShopkeeperPanel;
