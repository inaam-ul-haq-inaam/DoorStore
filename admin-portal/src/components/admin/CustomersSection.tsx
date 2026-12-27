import React, { useEffect, useMemo, useState } from 'react';
import { db, auth } from '@/firebase';
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  addDoc,
  getDocs,
  query,
  orderBy,
  where,
} from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  Avatar,
  Button,
  Chip,
  IconButton,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  Tabs,
  Tab,
  Alert,
  TextField,
} from '@mui/material';
import Shield from '@mui/icons-material/Shield';
import LocationOn from '@mui/icons-material/LocationOn';
import Key from '@mui/icons-material/Key';
import { rs, fmtDate } from '@/utils/format';
import { passwordIssue, resetRiderPassword } from '@/services/sellers';

interface UserDoc {
  id: string;
  full_name?: string;
  phone?: string;
  email?: string;
  role?: string;
  store_id?: string | null;
  created_at?: unknown;
  address?: string;
}

const ROLE_LABELS: Record<string, string> = {
  buyer: 'Customer',
  admin: 'Admin',
  shopkeeper: 'Shopkeeper',
  manager: 'Order Manager',
  rider: 'Rider',
};

const ROLE_TABS: { key: string; label: string; role: string | null }[] = [
  { key: 'all', label: 'All', role: null },
  { key: 'admin', label: 'Admins', role: 'admin' },
  { key: 'buyer', label: 'Customers', role: 'buyer' },
  { key: 'shopkeeper', label: 'Shopkeepers', role: 'shopkeeper' },
  { key: 'manager', label: 'Order Managers', role: 'manager' },
  { key: 'rider', label: 'Riders', role: 'rider' },
];

type AssignableRole = 'admin' | 'manager' | 'shopkeeper' | 'rider' | 'buyer';

const ROLE_OPTIONS: { value: AssignableRole; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Order Manager' },
  { value: 'shopkeeper', label: 'Shopkeeper (Seller)' },
  { value: 'rider', label: 'Rider' },
  { value: 'buyer', label: 'Customer (Remove Access)' },
];

const hasCity = (role?: string | null) =>
  role === 'admin' || role === 'shopkeeper' || role === 'manager';

/**
 * CustomersSection — mirrors the mobile app's UsersListScreen:
 * live users list with role tabs. Admin kisi bhi user ko Admin, Order
 * Manager, Shopkeeper ya Rider bana sakta hai, ya role hata kar Customer
 * bana sakta hai. City-based roles ke liye city select ki jati hai.
 */
const CustomersSection: React.FC<{ userRole: string | null }> = ({ userRole }) => {
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<UserDoc | null>(null);
  const [detailStats, setDetailStats] = useState<{ orders: number; spent: number } | null>(null);
  const [stores, setStores] = useState<any[]>([]);
  const [roleTab, setRoleTab] = useState<string>('all');

  // Role change dialog
  const [roleUser, setRoleUser] = useState<UserDoc | null>(null);
  const [selectedRole, setSelectedRole] = useState<AssignableRole>('buyer');
  const [roleCity, setRoleCity] = useState<string>('');
  const [savingRole, setSavingRole] = useState(false);

  // Change city dialog
  const [cityUser, setCityUser] = useState<UserDoc | null>(null);
  const [cityValue, setCityValue] = useState<string>('');
  const [savingCity, setSavingCity] = useState(false);

  // Reset rider password dialog
  const [resetUser, setResetUser] = useState<UserDoc | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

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

  const cityLabel = (storeId?: string | null) => {
    if (!storeId) return 'All cities';
    const match = stores.find((s) => s.id === storeId);
    return match ? match.city || match.name || storeId : storeId;
  };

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

  const openRoleDialog = (u: UserDoc) => {
    setRoleUser(u);
    setSelectedRole(((u.role as AssignableRole) || 'buyer') as AssignableRole);
    setRoleCity(u.store_id || stores[0]?.id || '');
  };

  const closeRoleDialog = () => {
    if (!savingRole) setRoleUser(null);
  };

  /** Shopkeeper ka seller doc banata / activate karta hai; role hataane par inactive. */
  const syncSellerDoc = async (u: UserDoc, storeId: string | null, active: boolean) => {
    const now = new Date().toISOString();
    const found = await getDocs(query(collection(db, 'sellers'), where('user_id', '==', u.id)));
    const existing = found.docs[0];
    if (existing) {
      await updateDoc(doc(db, 'sellers', existing.id), {
        active,
        store_id: storeId,
        updated_at: now,
      });
      return;
    }
    if (!active) return;
    const name = u.full_name || u.phone || 'Shopkeeper';
    await addDoc(collection(db, 'sellers'), {
      name,
      phone: u.phone || '',
      shop_name: name,
      area: '',
      category: 'vegetables',
      address: '',
      location: null,
      user_id: u.id,
      store_id: storeId,
      active: true,
      created_at: now,
      updated_at: now,
    });
  };

  const confirmRole = async () => {
    if (!roleUser) return;
    const currentRole = roleUser.role || 'buyer';
    const nextRole = selectedRole;

    if (nextRole === currentRole) {
      setRoleUser(null);
      return;
    }
    if (roleUser.id === auth.currentUser?.uid && currentRole === 'admin') {
      alert('You cannot change your own admin access.');
      return;
    }
    if (hasCity(nextRole) && !roleCity) {
      alert('Select a city for this role.');
      return;
    }

    const label = ROLE_LABELS[nextRole] || nextRole;
    if (
      nextRole === 'buyer' &&
      !window.confirm(
        `Remove ${ROLE_LABELS[currentRole] || 'staff'} access from ${roleUser.full_name ?? roleUser.id}?`
      )
    ) {
      return;
    }

    setSavingRole(true);
    try {
      const updated_at = new Date().toISOString();
      const store_id = hasCity(nextRole) ? roleCity : null;
      await updateDoc(doc(db, 'users', roleUser.id), {
        role: nextRole,
        store_id,
        updated_at,
      });

      if (nextRole === 'shopkeeper') {
        await syncSellerDoc({ ...roleUser, store_id }, store_id, true);
      } else if (currentRole === 'shopkeeper') {
        await syncSellerDoc(roleUser, store_id, false);
      }

      const updated: UserDoc = { ...roleUser, role: nextRole, store_id };
      if (detail?.id === roleUser.id) setDetail(updated);
      setRoleUser(null);
    } catch (e) {
      console.warn('role update failed', e);
      alert('Role update failed — Firestore rules may only allow admins.');
    } finally {
      setSavingRole(false);
    }
  };

  const openCityDialog = (u: UserDoc) => {
    setCityUser(u);
    setCityValue(u.store_id || stores[0]?.id || '');
  };

  const confirmCity = async () => {
    if (!cityUser || !cityValue) return;
    setSavingCity(true);
    try {
      const updated_at = new Date().toISOString();
      await updateDoc(doc(db, 'users', cityUser.id), {
        store_id: cityValue,
        updated_at,
      });
      if (cityUser.role === 'shopkeeper') {
        await syncSellerDoc({ ...cityUser, store_id: cityValue }, cityValue, true);
      }
      if (detail?.id === cityUser.id) setDetail({ ...cityUser, store_id: cityValue });
      setCityUser(null);
    } catch (e) {
      console.warn('city update failed', e);
      alert('City update failed — Firestore rules may only allow admins.');
    } finally {
      setSavingCity(false);
    }
  };

  const openResetDialog = (u: UserDoc) => {
    setResetUser(u);
    setResetPw('');
    setResetError(null);
  };

  const closeResetDialog = () => {
    if (!resetBusy) setResetUser(null);
  };

  const saveReset = async () => {
    if (!resetUser) return;
    const issue = passwordIssue(resetPw);
    if (issue) {
      setResetError(issue);
      return;
    }
    setResetBusy(true);
    setResetError(null);
    try {
      await resetRiderPassword(resetUser.id, resetPw);
      alert(
        `Password reset for ${resetUser.full_name ?? resetUser.phone ?? 'rider'}. Give the new password to the rider.`
      );
      setResetUser(null);
    } catch (e: any) {
      setResetError(String(e?.message ?? 'Password could not be changed. Try again.'));
    } finally {
      setResetBusy(false);
    }
  };

  const canManage = (u: UserDoc) =>
    userRole === 'admin' && u.id !== auth.currentUser?.uid;

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { all: users.length };
    ROLE_TABS.forEach((t) => {
      if (t.role) counts[t.key] = users.filter((u) => (u.role || 'buyer') === t.role).length;
    });
    return counts;
  }, [users]);

  const sorted = useMemo(() => {
    if (roleTab === 'all') return users;
    const target = ROLE_TABS.find((t) => t.key === roleTab)?.role;
    return users.filter((u) => (u.role || 'buyer') === target);
  }, [users, roleTab]);

  if (loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h6">
          Customers ({sorted.length})
        </Typography>
      </Box>

      <Paper sx={{ mb: 2 }}>
        <Tabs
          value={roleTab}
          onChange={(_, v) => setRoleTab(String(v))}
          variant="scrollable"
          scrollButtons="auto"
        >
          {ROLE_TABS.map((t) => (
            <Tab
              key={t.key}
              value={t.key}
              label={`${t.label} (${roleCounts[t.key] ?? 0})`}
            />
          ))}
        </Tabs>
      </Paper>

      <TableContainer component={Paper} elevation={2}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Phone / Email</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>City</TableCell>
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
                        : u.role === 'manager'
                        ? 'success'
                        : u.role === 'rider'
                        ? 'info'
                        : 'default'
                    }
                  />
                </TableCell>
                <TableCell>
                  {hasCity(u.role) ? (
                    <Chip size="small" label={cityLabel(u.store_id)} color="info" />
                  ) : (
                    <Typography variant="caption" color="text.secondary">
                      —
                    </Typography>
                  )}
                </TableCell>
                <TableCell>{fmtDate(u.created_at)}</TableCell>
                <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                  {canManage(u) && (
                    <>
                      <IconButton
                        size="small"
                        color="primary"
                        onClick={() => openRoleDialog(u)}
                        title="Change role (Admin / Order Manager / Shopkeeper / Rider)"
                      >
                        <Shield fontSize="small" />
                      </IconButton>
                      {hasCity(u.role) && (
                        <IconButton
                          size="small"
                          color="default"
                          onClick={() => openCityDialog(u)}
                          title="Change city"
                        >
                          <LocationOn fontSize="small" />
                        </IconButton>
                      )}
                      {u.role === 'rider' && (
                        <IconButton
                          size="small"
                          color="default"
                          onClick={() => openResetDialog(u)}
                          title="Reset password"
                        >
                          <Key fontSize="small" />
                        </IconButton>
                      )}
                    </>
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
              {hasCity(detail.role) && (
                <Grid item xs={12}>
                  <Typography variant="body2">City: {cityLabel(detail.store_id)}</Typography>
                </Grid>
              )}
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

      {/* Role change dialog */}
      <Dialog open={!!roleUser} onClose={closeRoleDialog} maxWidth="xs" fullWidth>
        <DialogTitle>Change Role</DialogTitle>
        <DialogContent dividers>
          {roleUser && (
            <Typography variant="body2" sx={{ mb: 2 }}>
              {roleUser.full_name ?? roleUser.id} — current: {ROLE_LABELS[roleUser.role ?? 'buyer']}
            </Typography>
          )}
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel id="role-select-label">Role</InputLabel>
            <Select
              labelId="role-select-label"
              label="Role"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as AssignableRole)}
            >
              {ROLE_OPTIONS.map((r) => (
                <MenuItem key={r.value} value={r.value}>
                  {r.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {hasCity(selectedRole) && (
            <FormControl fullWidth>
              <InputLabel id="role-city-label">City</InputLabel>
              <Select
                labelId="role-city-label"
                label="City"
                value={roleCity}
                onChange={(e) => setRoleCity(String(e.target.value))}
              >
                {stores.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.city || s.name || s.id}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
          {selectedRole === 'buyer' && (
            <Typography variant="caption" color="text.secondary">
              This removes staff access. The user becomes a regular customer.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeRoleDialog} disabled={savingRole}>
            Cancel
          </Button>
          <Button variant="contained" onClick={confirmRole} disabled={savingRole}>
            {savingRole ? 'Saving…' : 'Save Role'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Change city dialog */}
      <Dialog open={!!cityUser} onClose={() => !savingCity && setCityUser(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Change City</DialogTitle>
        <DialogContent dividers>
          {cityUser && (
            <Typography variant="body2" sx={{ mb: 2 }}>
              {cityUser.full_name ?? cityUser.id}
            </Typography>
          )}
          <FormControl fullWidth>
            <InputLabel id="city-select-label">City</InputLabel>
            <Select
              labelId="city-select-label"
              label="City"
              value={cityValue}
              onChange={(e) => setCityValue(String(e.target.value))}
            >
              {stores.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.city || s.name || s.id}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCityUser(null)} disabled={savingCity}>
            Cancel
          </Button>
          <Button variant="contained" onClick={confirmCity} disabled={savingCity || !cityValue}>
            {savingCity ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reset rider password dialog */}
      <Dialog open={!!resetUser} onClose={closeResetDialog} maxWidth="xs" fullWidth>
        <DialogTitle>Reset Rider Password</DialogTitle>
        <DialogContent dividers>
          {resetError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {resetError}
            </Alert>
          )}
          {resetUser && (
            <Typography variant="body2" sx={{ mb: 1.5 }}>
              {resetUser.full_name ?? 'Rider'} ({resetUser.phone ?? resetUser.email ?? '-'})
            </Typography>
          )}
          <TextField
            autoFocus
            fullWidth
            margin="normal"
            label="New password"
            type="text"
            value={resetPw}
            onChange={(e) => setResetPw(e.target.value)}
            helperText="At least 6 characters. Give this password to the rider."
          />
          <Alert severity="info" sx={{ mt: 1 }}>
            The rider logs in with the same phone number and this new password.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeResetDialog} disabled={resetBusy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={saveReset} disabled={resetBusy}>
            {resetBusy ? 'Saving…' : 'Reset Password'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CustomersSection;
