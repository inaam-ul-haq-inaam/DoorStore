/**
 * SellersSection — Shopkeepers (dukandaron) ki registration (admin, portal).
 *
 * Har shopkeeper ke 5 zaroori fields: naam, WhatsApp number, dukan ka naam,
 * area, map pin location (+ category aur login password). Seller doc
 * `sellers` collection me jata hai; login `users/{uid}` role `shopkeeper` se.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { db } from '@/firebase';
import { addDoc, collection, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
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
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import MyLocation from '@mui/icons-material/MyLocation';
import Map from '@mui/icons-material/Map';
import { CATEGORY_GROUPS } from '@/constants/catalog';
import { useStoreScope } from '@/hooks/useStoreScope';
import {
  createSellerLogin,
  isValidPhone,
  normalizePhone,
  passwordIssue,
  resetShopkeeperPassword,
  whatsAppLink,
  type Seller,
  type SellerCategory,
} from '@/services/sellers';

interface SellerForm {
  id?: string;
  name: string;
  phone: string;
  shop_name: string;
  area: string;
  category: SellerCategory;
  address: string;
  lat: string;
  lng: string;
  password: string;
  user_id?: string | null;
  active?: boolean;
  store_id?: string | null;
}

const emptyForm = (): SellerForm => ({
  name: '',
  phone: '',
  shop_name: '',
  area: '',
  category: 'vegetables',
  address: '',
  lat: '',
  lng: '',
  password: '',
});

const categoryLabel = (id: string): string =>
  CATEGORY_GROUPS.find((g) => g.id === id)?.label ?? id;

const SellersSection: React.FC = () => {
  const { storeId, ready: scopeReady, isSuperAdmin } = useStoreScope();
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryTab, setCategoryTab] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<SellerForm>(emptyForm());
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<Seller | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'sellers'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Seller[];
        setSellers(list);
        setLoading(false);
      },
      (e) => {
        console.warn('sellers snapshot error', e);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const visible = useMemo(() => {
    const scoped = sellers.filter((s) => {
      if (!isSuperAdmin && storeId) return !s.store_id || s.store_id === storeId;
      return true;
    });
    return scoped
      .filter((s) => categoryTab === 'all' || s.category === categoryTab)
      .sort((a, b) => String(a.shop_name || a.name).localeCompare(String(b.shop_name || b.name)));
  }, [sellers, categoryTab, isSuperAdmin, storeId]);

  const openAdd = () => {
    setForm(emptyForm());
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (s: Seller) => {
    setForm({
      id: s.id,
      name: s.name ?? '',
      phone: s.phone ?? '',
      shop_name: s.shop_name ?? '',
      area: s.area ?? '',
      category: (s.category as SellerCategory) ?? 'vegetables',
      address: s.address ?? '',
      lat: s.location?.lat != null ? String(s.location.lat) : '',
      lng: s.location?.lng != null ? String(s.location.lng) : '',
      password: '',
      user_id: s.user_id ?? null,
      active: s.active !== false,
      store_id: s.store_id ?? null,
    });
    setError(null);
    setFormOpen(true);
  };

  const update = (patch: Partial<SellerForm>) => setForm((f) => ({ ...f, ...patch }));

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('This browser does not support location. Enter Lat/Lng manually.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        update({
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        });
        setLocating(false);
      },
      (err) => {
        setError(`Location not found: ${err.message}`);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const save = async () => {
    setError(null);
    const name = form.name.trim();
    const shop_name = form.shop_name.trim();
    const area = form.area.trim();
    if (!name) return setError('Enter a name.');
    if (!isValidPhone(form.phone)) return setError('Enter a valid WhatsApp number (for example 0300-1234567).');
    if (!shop_name) return setError('Enter the shop name.');
    if (!area) return setError('Enter the area name.');
    const lat = Number(form.lat);
    const lng = Number(form.lng);
    if (form.lat.trim() === '' || form.lng.trim() === '' || Number.isNaN(lat) || Number.isNaN(lng)) {
      return setError('Map location (Lat, Lng) is required. Tap "Use my location" or enter the numbers.');
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return setError('Lat/Lng is not valid.');
    }
    const phone = normalizePhone(form.phone);
    if (!form.id) {
      const issue = passwordIssue(form.password);
      if (issue) return setError(issue);
    }

    setBusy(true);
    try {
      let userId = form.user_id ?? null;
      if (!form.id) {
        userId = await createSellerLogin(phone, form.password);
        await setDoc(doc(db, 'users', userId), {
          full_name: name,
          phone,
          role: 'shopkeeper',
          store_id: form.store_id ?? storeId ?? null,
          created_at: new Date().toISOString(),
        });
      }
      const payload = {
        name,
        phone,
        shop_name,
        area,
        category: form.category,
        address: form.address.trim(),
        location: { lat, lng },
        store_id: form.store_id ?? storeId ?? null,
        active: form.active !== false,
        updated_at: new Date().toISOString(),
      };
      if (form.id) {
        await updateDoc(doc(db, 'sellers', form.id), payload);
      } else {
        await addDoc(collection(db, 'sellers'), {
          ...payload,
          user_id: userId,
          created_at: new Date().toISOString(),
        });
      }
      setFormOpen(false);
    } catch (e: any) {
      setError(String(e?.message ?? 'Save failed.'));
    } finally {
      setBusy(false);
    }
  };

  const openReset = (s: Seller) => {
    setResetTarget(s);
    setResetPw('');
    setResetError(null);
  };

  const saveReset = async () => {
    if (!resetTarget?.user_id) return;
    const issue = passwordIssue(resetPw);
    if (issue) {
      setResetError(issue);
      return;
    }
    setResetBusy(true);
    setResetError(null);
    try {
      await resetShopkeeperPassword(resetTarget.user_id, resetPw);
      setNotice(
        `Password reset for ${resetTarget.shop_name} (${resetTarget.phone}). Give the new password to the shopkeeper.`
      );
      setResetTarget(null);
    } catch (e: any) {
      setResetError(String(e?.message ?? 'Password could not be changed. Try again.'));
    } finally {
      setResetBusy(false);
    }
  };

  const toggleActive = async (s: Seller) => {
    try {
      await updateDoc(doc(db, 'sellers', s.id), {
        active: s.active === false,
        updated_at: new Date().toISOString(),
      });
    } catch (e: any) {
      alert(String(e?.message ?? 'Update failed.'));
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
        <Box>
          <Typography variant="h6">Shopkeepers</Typography>
          <Typography variant="caption" color="text.secondary">
            Register shopkeepers: name, WhatsApp number, shop, area and map location.
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<Add />} onClick={openAdd}>
          Add Shopkeeper
        </Button>
      </Box>

      {notice && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      <Paper sx={{ mb: 2 }}>
        <Tabs
          value={categoryTab}
          onChange={(_, v) => setCategoryTab(v)}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab value="all" label="All" />
          {CATEGORY_GROUPS.map((g) => (
            <Tab key={g.id} value={g.id} label={g.label} />
          ))}
        </Tabs>
      </Paper>

      {!scopeReady || loading ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : visible.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
          No shopkeeper is registered yet. Tap "Add Shopkeeper".
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {visible.map((s) => (
            <Paper key={s.id} variant="outlined" sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                <Box>
                  <Typography variant="subtitle1">{s.shop_name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {s.name} • {s.area}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Chip size="small" variant="outlined" label={categoryLabel(s.category)} />
                  <Chip
                    size="small"
                    label={s.active === false ? 'Inactive' : s.user_id ? 'Login ready' : 'No login'}
                    color={s.active === false ? 'default' : s.user_id ? 'success' : 'warning'}
                    variant={s.active === false || s.user_id ? 'filled' : 'outlined'}
                  />
                </Box>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mt: 1 }}>
                <Button size="small" href={whatsAppLink(s.phone)} target="_blank" rel="noreferrer">
                  WhatsApp: {s.phone}
                </Button>
                {s.location && (
                  <Button
                    size="small"
                    startIcon={<Map fontSize="small" />}
                    href={`https://maps.google.com/?q=${s.location.lat},${s.location.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {s.location.lat.toFixed(4)}, {s.location.lng.toFixed(4)}
                  </Button>
                )}
                {s.address && (
                  <Typography variant="caption" color="text.secondary">
                    {s.address}
                  </Typography>
                )}
              </Box>
              <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
                <Button size="small" variant="outlined" onClick={() => openEdit(s)}>
                  Edit
                </Button>
                {s.user_id && (
                  <Button size="small" variant="outlined" onClick={() => openReset(s)}>
                    Reset Password
                  </Button>
                )}
                <Button
                  size="small"
                  variant="outlined"
                  color={s.active === false ? 'success' : 'warning'}
                  onClick={() => toggleActive(s)}
                >
                  {s.active === false ? 'Activate' : 'Deactivate'}
                </Button>
              </Box>
            </Paper>
          ))}
        </Box>
      )}

      <Dialog
        open={!!resetTarget}
        onClose={() => !resetBusy && setResetTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Reset Shopkeeper Password</DialogTitle>
        <DialogContent dividers>
          {resetError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {resetError}
            </Alert>
          )}
          {resetTarget && (
            <Typography variant="body2" sx={{ mb: 1.5 }}>
              {resetTarget.shop_name} — {resetTarget.name} ({resetTarget.phone})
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
            helperText="At least 6 characters. Give this password to the shopkeeper."
          />
          <Alert severity="info" sx={{ mt: 1 }}>
            The shopkeeper logs in with the same WhatsApp number and this new password.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetTarget(null)} disabled={resetBusy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={saveReset} disabled={resetBusy}>
            {resetBusy ? 'Saving…' : 'Reset Password'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={formOpen} onClose={() => !busy && setFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{form.id ? 'Edit Shopkeeper' : 'Add Shopkeeper'}</DialogTitle>
        <DialogContent dividers>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 0.5 }}>
            <TextField
              label="Name"
              size="small"
              required
              value={form.name}
              onChange={(e) => update({ name: e.target.value })}
            />
            <TextField
              label="WhatsApp number"
              size="small"
              required
              placeholder="0300-1234567"
              value={form.phone}
              disabled={!!form.id && !!form.user_id}
              onChange={(e) => update({ phone: e.target.value })}
              helperText={
                form.id && form.user_id
                  ? 'The login uses this number. To change it, add a new shopkeeper.'
                  : 'The shopkeeper will log in with this number.'
              }
            />
            <TextField
              label="Shop name"
              size="small"
              required
              value={form.shop_name}
              onChange={(e) => update({ shop_name: e.target.value })}
            />
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <TextField
                label="Area"
                size="small"
                required
                sx={{ flex: 1, minWidth: 150 }}
                value={form.area}
                onChange={(e) => update({ area: e.target.value })}
              />
              <FormControl size="small" sx={{ flex: 1, minWidth: 150 }}>
                <InputLabel id="seller-category-label">Category</InputLabel>
                <Select
                  labelId="seller-category-label"
                  label="Category"
                  value={form.category}
                  onChange={(e) => update({ category: e.target.value as SellerCategory })}
                >
                  {CATEGORY_GROUPS.map((g) => (
                    <MenuItem key={g.id} value={g.id}>
                      {g.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
            <TextField
              label="Shop address (optional)"
              size="small"
              value={form.address}
              onChange={(e) => update({ address: e.target.value })}
            />
            <Box>
              <Typography variant="caption" color="text.secondary">
                Map pin location (the rider picks up items here)
              </Typography>
              <Box sx={{ display: 'flex', gap: 2, mt: 0.5, flexWrap: 'wrap' }}>
                <TextField
                  label="Latitude"
                  size="small"
                  required
                  sx={{ flex: 1, minWidth: 130 }}
                  value={form.lat}
                  onChange={(e) => update({ lat: e.target.value })}
                />
                <TextField
                  label="Longitude"
                  size="small"
                  required
                  sx={{ flex: 1, minWidth: 130 }}
                  value={form.lng}
                  onChange={(e) => update({ lng: e.target.value })}
                />
              </Box>
              <Button
                size="small"
                sx={{ mt: 1 }}
                startIcon={<MyLocation fontSize="small" />}
                disabled={locating}
                onClick={useMyLocation}
              >
                {locating ? 'Getting location…' : 'Use my location'}
              </Button>
              {form.lat && form.lng && (
                <Button
                  size="small"
                  sx={{ mt: 1, ml: 1 }}
                  startIcon={<Map fontSize="small" />}
                  href={`https://maps.google.com/?q=${form.lat},${form.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View on map
                </Button>
              )}
            </Box>
            {!form.id && (
              <TextField
                label="Login password"
                size="small"
                required
                type="text"
                value={form.password}
                onChange={(e) => update({ password: e.target.value })}
                helperText="The shopkeeper logs in to the portal or app with this number and password (at least 6 characters)."
              />
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save Shopkeeper'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default SellersSection;
