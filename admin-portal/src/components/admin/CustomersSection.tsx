import React, { useEffect, useMemo, useState } from 'react';
import { db, auth } from '@/firebase';
import { collection, onSnapshot, doc, updateDoc, query, orderBy, where, getDocs } from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  Avatar,
  Chip,
  IconButton,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  Grid,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
} from '@mui/material';
import Shield from '@mui/icons-material/Shield';
import { rs, fmtDate } from '@/utils/format';

interface UserDoc {
  id: string;
  full_name?: string;
  phone?: string;
  email?: string;
  role?: string;
  created_at?: unknown;
  address?: string;
}

const ROLE_LABELS: Record<string, string> = {
  buyer: 'Customer',
  admin: 'Admin',
  shopkeeper: 'Shopkeeper',
};

/**
 * CustomersSection — mirrors the mobile app's UsersListScreen:
 * live users list, role badges, admin can toggle a buyer's role
 * (admin ⇄ buyer). Also shows per-user order count + total spent.
 */
const CustomersSection: React.FC<{ userRole: string | null }> = ({ userRole }) => {
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<UserDoc | null>(null);
  const [detailStats, setDetailStats] = useState<{ orders: number; spent: number } | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'users'), orderBy('created_at', 'desc')),
      (snap) => {
        setUsers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setLoading(false);
      },
      (e) => {
        console.warn('users snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const openDetail = async (u: UserDoc) => {
    setDetail(u);
    setDetailStats(null);
    try {
      const snap = await getDocs(query(collection(db, 'orders'), where('customer_id', '==', u.id)));
      let spent = 0;
      snap.forEach((d) => {
        const t = (d.data() as any).total_amount;
        if (typeof t === 'number') spent += t;
      });
      setDetailStats({ orders: snap.size, spent });
    } catch (e) {
      console.warn('user stats failed', e);
      setDetailStats({ orders: 0, spent: 0 });
    }
  };

  const toggleRole = async (u: UserDoc) => {
    const next = u.role === 'admin' ? 'buyer' : 'admin';
    if (!window.confirm(`Set role of "${u.full_name ?? u.id}" to ${next}?`)) return;
    try {
      await updateDoc(doc(db, 'users', u.id), { role: next, updated_at: new Date().toISOString() });
      if (detail?.id === u.id) setDetail({ ...u, role: next });
    } catch (e) {
      console.warn('role change failed', e);
      alert('Role change failed — Firestore rules may only allow admins.');
    }
  };

  const canPromote = (u: UserDoc) =>
    userRole === 'admin' && u.role !== 'shopkeeper' && u.id !== auth.currentUser?.uid;

  const sorted = useMemo(() => users, [users]);

  if (loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Customers ({sorted.length})
      </Typography>

      <TableContainer component={Paper} elevation={2}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Phone / Email</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Joined</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sorted.map((u) => (
              <TableRow
                key={u.id}
                hover
                sx={{ cursor: 'pointer' }}
                onClick={() => openDetail(u)}
              >
                <TableCell>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Avatar sx={{ width: 30, height: 30, fontSize: 13 }}>
                      {(u.full_name ?? '?').charAt(0).toUpperCase()}
                    </Avatar>
                    {u.full_name ?? 'Unnamed'}
                  </Box>
                </TableCell>
                <TableCell>{u.phone ?? u.email ?? '-'}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={ROLE_LABELS[u.role ?? 'buyer'] ?? u.role}
                    color={
                      u.role === 'admin'
                        ? 'primary'
                        : u.role === 'shopkeeper'
                        ? 'secondary'
                        : 'default'
                    }
                  />
                </TableCell>
                <TableCell>{fmtDate(u.created_at)}</TableCell>
                <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                  {canPromote(u) && (
                    <IconButton
                      size="small"
                      color={u.role === 'admin' ? 'primary' : 'default'}
                      onClick={() => toggleRole(u)}
                      title="Toggle admin role"
                    >
                      <Shield fontSize="small" />
                    </IconButton>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* User detail dialog */}
      <Dialog open={!!detail} onClose={() => setDetail(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{detail?.full_name ?? 'User'}</DialogTitle>
        <DialogContent dividers>
          {detail && (
            <Grid container spacing={1}>
              <Grid item xs={12}>
                <Typography variant="body2">Phone: {detail.phone ?? detail.email ?? '-'}</Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="body2">Role: {ROLE_LABELS[detail.role ?? 'buyer']}</Typography>
              </Grid>
              {detail.address && (
                <Grid item xs={12}>
                  <Typography variant="body2">Address: {detail.address}</Typography>
                </Grid>
              )}
              <Grid item xs={12}>
                <Typography variant="body2">Joined: {fmtDate(detail.created_at)}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Paper sx={{ p: 1.5, textAlign: 'center', mt: 1 }}>
                  <Typography variant="h6">{detailStats?.orders ?? '…'}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Orders
                  </Typography>
                </Paper>
              </Grid>
              <Grid item xs={6}>
                <Paper sx={{ p: 1.5, textAlign: 'center', mt: 1 }}>
                  <Typography variant="h6">{rs(detailStats?.spent ?? 0)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    Total Spent
                  </Typography>
                </Paper>
              </Grid>
            </Grid>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
};

export default CustomersSection;
