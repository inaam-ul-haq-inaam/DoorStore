import React, { useEffect, useState } from 'react';
import { db } from '@/firebase';
import { collection, onSnapshot, doc, setDoc } from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  Button,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  TableContainer,
  CircularProgress,
  Switch,
  FormControlLabel,
  Chip,
  IconButton,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Edit from '@mui/icons-material/Edit';
import LocationOn from '@mui/icons-material/LocationOn';
import MyLocation from '@mui/icons-material/MyLocation';

interface StoreDoc {
  id: string;
  name?: string;
  city?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  phone?: string;
  radius_km?: number;
  is_open?: boolean;
  active?: boolean;
  delivery?: { base_fee?: number; per_km_fee?: number };
}

interface CityForm {
  id: string;
  name: string;
  city: string;
  address: string;
  latitude: string;
  longitude: string;
  phone: string;
  is_open: boolean;
  active: boolean;
}

const emptyForm = (): CityForm => ({
  id: '',
  name: '',
  city: '',
  address: '',
  latitude: '',
  longitude: '',
  phone: '',
  is_open: true,
  active: true,
});

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const CitiesSection: React.FC = () => {
  const [stores, setStores] = useState<StoreDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CityForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'stores'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as any) }))
        .sort((a, b) =>
          String(a.city || a.name || a.id).localeCompare(String(b.city || b.name || b.id))
        );
      setStores(list);
      setLoading(false);
    });
    return unsub;
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
    setError(null);
    setDialogOpen(true);
  };

  const openEdit = (store: StoreDoc) => {
    setEditingId(store.id);
    setForm({
      id: store.id,
      name: store.name || '',
      city: store.city || '',
      address: store.address || '',
      latitude: String(store.latitude ?? ''),
      longitude: String(store.longitude ?? ''),
      phone: store.phone || '',
      is_open: store.is_open !== false,
      active: store.active !== false,
    });
    setError(null);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (!saving && !locating) setDialogOpen(false);
  };

  const updateForm = (patch: Partial<CityForm>) => setForm((prev) => ({ ...prev, ...patch }));

  const useCurrentLocation = () => {
    const geo = (navigator as any)?.geolocation;
    if (!geo) {
      setError('Geolocation is not available in this browser.');
      return;
    }
    setLocating(true);
    setError(null);
    geo.getCurrentPosition(
      async (pos: any) => {
        const { latitude, longitude } = pos.coords;
        let address = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
        let detectedCityName = '';
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          const json: any = await res.json();
          if (json?.display_name) address = json.display_name;
          detectedCityName =
            json?.address?.city ||
            json?.address?.town ||
            json?.address?.village ||
            json?.address?.state_district ||
            '';
        } catch {
          // Keep coordinate fallback.
        }

        // Warning: GPS location city doesn't match entered city name.
        const enteredCity = form.city.trim().toLowerCase();
        const detectedCity = detectedCityName.toLowerCase();
        if (enteredCity && detectedCity && enteredCity !== detectedCity) {
          setError(
            `GPS location is in "${detectedCityName}", but you entered "${form.city.trim()}". Store coordinates will be set to GPS location. Use "Geocode City Name" to look up correct coordinates, or enter them manually.`
          );
        }

        updateForm({
          address,
          latitude: String(latitude),
          longitude: String(longitude),
          ...(detectedCityName && !form.city.trim() ? { city: detectedCityName } : {}),
        });
        setLocating(false);
      },
      (err: any) => {
        console.warn('geolocation failed', err);
        setError('Could not get GPS location. Check browser permissions.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  /**
   * Look up city coordinates by name using Nominatim geocoding.
   * Use this when adding a city that's in a different location than admin's GPS.
   */
  const geocodeCity = async () => {
    const city = form.city.trim();
    if (!city) {
      setError('City name is required to geocode.');
      return;
    }
    setLocating(true);
    setError(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?city=${encodeURIComponent(city)}&format=json&limit=1`
      );
      if (!res.ok) throw new Error('Geocoding failed');
      const data = (await res.json()) as any[];
      if (!data || data.length === 0) {
        setError(`Could not find coordinates for "${city}". Try entering them manually.`);
        setLocating(false);
        return;
      }
      const { lat, lon, display_name } = data[0];
      const address = display_name.split(',').slice(0, 4).join(', ');
      updateForm({
        address,
        latitude: String(lat),
        longitude: String(lon),
      });
      setError(null);
    } catch {
      setError('Could not geocode city. Check internet and try again.');
    } finally {
      setLocating(false);
    }
  };

  const handleSave = async () => {
    const city = form.city.trim();
    if (!city) {
      setError('City name is required.');
      return;
    }
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError('Use current location or enter valid latitude and longitude.');
      return;
    }
    const storeId = editingId || slugify(city);
    if (!storeId) {
      setError('City id could not be generated.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, any> = {
        name: form.name.trim() || city,
        city,
        ...(form.address.trim() ? { address: form.address.trim() } : {}),
        latitude: lat,
        longitude: lng,
        ...(form.phone.trim() ? { phone: form.phone.trim(), whatsapp: form.phone.trim() } : {}),
        is_open: form.is_open,
        active: form.active,
        updated_at: new Date().toISOString(),
      };

      // New cities get sensible defaults for routing/delivery; edits preserve
      // any existing radius/fees already stored on the doc.
      if (!editingId) {
        payload.radius_km = 15;
        payload.delivery = { base_fee: 100, per_km_fee: 40 };
      }

      await setDoc(doc(db, 'stores', storeId), payload, { merge: true });
      setDialogOpen(false);
    } catch (e: any) {
      console.warn('city save failed', e);
      setError(e?.message || 'Could not save city.');
    } finally {
      setSaving(false);
    }
  };

  const autoId = editingId || (form.city.trim() ? slugify(form.city) : '');

  if (loading) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Typography variant="h6">Cities ({stores.length})</Typography>
        <Button variant="contained" startIcon={<Add />} onClick={openAdd}>
          Add City
        </Button>
      </Box>

      <TableContainer component={Paper} elevation={2}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>City</TableCell>
              <TableCell>ID</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Location</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {stores.map((s) => (
              <TableRow key={s.id} hover>
                <TableCell>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <LocationOn fontSize="small" />
                    {s.city || s.name || s.id}
                  </Box>
                </TableCell>
                <TableCell>{s.id}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={s.active ? 'Active' : 'Inactive'}
                    color={s.active ? 'success' : 'default'}
                  />
                  {' '}
                  <Chip
                    size="small"
                    label={s.is_open ? 'Open' : 'Closed'}
                    color={s.is_open ? 'info' : 'error'}
                  />
                </TableCell>
                <TableCell>
                  {typeof s.latitude === 'number' ? s.latitude.toFixed(4) : '-'},
                  {typeof s.longitude === 'number' ? s.longitude.toFixed(4) : '-'}
                </TableCell>
                <TableCell align="right">
                  <IconButton size="small" onClick={() => openEdit(s)} title="Edit city">
                    <Edit fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={closeDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit City' : 'Add City'}</DialogTitle>
        <DialogContent dividers>
          {error && (
            <Box sx={{ mb: 2 }}>
              <Typography color="error">{error}</Typography>
            </Box>
          )}
          <Box sx={{ mb: 2 }}>
            <Typography variant="caption" color="text.secondary">
              City ID (auto): {autoId || '—'}
            </Typography>
          </Box>
          <TextField
            label="City Name"
            fullWidth
            margin="normal"
            value={form.city}
            onChange={(e) => updateForm({ city: e.target.value })}
          />
          <TextField
            label="Store Name"
            fullWidth
            margin="normal"
            value={form.name}
            onChange={(e) => updateForm({ name: e.target.value })}
          />
          <TextField
            label="Address"
            fullWidth
            margin="normal"
            value={form.address}
            onChange={(e) => updateForm({ address: e.target.value })}
          />
          <Button
            variant="outlined"
            startIcon={<MyLocation />}
            onClick={useCurrentLocation}
            disabled={locating}
            sx={{ mt: 1 }}
          >
            {locating ? 'Getting location…' : 'Use Current Location'}
          </Button>
          <Button
            variant="outlined"
            startIcon={<LocationOn />}
            onClick={geocodeCity}
            disabled={locating}
            sx={{ mt: 1, backgroundColor: '#FFF8E1', borderColor: '#FFC107', color: '#FF8F00' }}
          >
            {locating ? 'Looking up…' : 'Geocode City Name'}
          </Button>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              label="Latitude"
              type="number"
              fullWidth
              margin="normal"
              value={form.latitude}
              onChange={(e) => updateForm({ latitude: e.target.value })}
            />
            <TextField
              label="Longitude"
              type="number"
              fullWidth
              margin="normal"
              value={form.longitude}
              onChange={(e) => updateForm({ longitude: e.target.value })}
            />
          </Box>
          <TextField
            label="Phone"
            fullWidth
            margin="normal"
            value={form.phone}
            onChange={(e) => updateForm({ phone: e.target.value })}
          />
          <Box sx={{ display: 'flex', gap: 2, mt: 1 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={form.is_open}
                  onChange={(e) => updateForm({ is_open: e.target.checked })}
                />
              }
              label="Store Open"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={form.active}
                  onChange={(e) => updateForm({ active: e.target.checked })}
                />
              }
              label="Active (visible to buyers)"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog} disabled={saving || locating}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving || locating}>
            {saving ? 'Saving…' : 'Save City'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CitiesSection;