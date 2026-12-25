import React, { useEffect, useState } from 'react';
import { db, auth } from '@/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  CircularProgress,
  Grid,
  Alert,
} from '@mui/material';
import LocationOn from '@mui/icons-material/LocationOn';
import Save from '@mui/icons-material/Save';
import { useStoreScope } from '@/hooks/useStoreScope';

interface DeliverySettings {
  base_fee: number | string;
  per_km_fee: number | string;
}

interface ShopLocation {
  latitude?: number;
  longitude?: number;
  address?: string;
}

/**
 * DeliverySection — mirrors the mobile app's DeliverySettingsScreen +
 * ShopLocationModal: base/per-km delivery fees and the shop location.
 *
 * Fees are written BOTH to settings/delivery (shared doc customers read)
 * and users/{uid}.delivery_settings (legacy), exactly like the app.
 * Shop location uses the browser's GPS + Nominatim reverse geocoding
 * (same service the app uses) and saves to both places.
 */
const DeliverySection: React.FC = () => {
  const [fees, setFees] = useState<DeliverySettings>({ base_fee: '', per_km_fee: '' });
  const [location, setLocation] = useState<ShopLocation | null>(null);
  const [addressInput, setAddressInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Fees/location ab usi store doc par jaati hain jise buyer app padhta hai.
  const { storeId, isSuperAdmin, ready: scopeReady } = useStoreScope();

  useEffect(() => {
    if (!scopeReady) return undefined;
    const load = async () => {
      const uid = auth.currentUser?.uid;
      try {
        // Multi-city: pehle apne store ka doc (buyer app isi se fee nikalta hai).
        if (storeId) {
          const storeSnap = await getDoc(doc(db, 'stores', storeId));
          if (storeSnap.exists()) {
            const s = storeSnap.data() as any;
            setFees({
              base_fee: s?.delivery?.base_fee ?? '',
              per_km_fee: s?.delivery?.per_km_fee ?? '',
            });
            const lat = Number(s?.latitude);
            const lng = Number(s?.longitude);
            const loc: ShopLocation | null =
              Number.isFinite(lat) && Number.isFinite(lng)
                ? { latitude: lat, longitude: lng, address: s?.address ?? '' }
                : null;
            setLocation(loc);
            setAddressInput(s?.address ?? '');
            return;
          }
        }

        const shared = await getDoc(doc(db, 'settings', 'delivery'));
        const sharedData = shared.exists() ? (shared.data() as any) : null;
        let cfg: DeliverySettings | null = sharedData?.delivery_settings ?? null;
        let loc: ShopLocation | null = sharedData?.shop_location ?? null;

        // Legacy fallback from users/{uid}, same as the app.
        if (uid) {
          const userDoc = await getDoc(doc(db, 'users', uid));
          const u = userDoc.exists() ? (userDoc.data() as any) : null;
          if (!cfg) cfg = u?.delivery_settings ?? null;
          if (!loc) loc = u?.shop_location ?? null;
        }

        setFees({
          base_fee: cfg?.base_fee ?? '',
          per_km_fee: cfg?.per_km_fee ?? '',
        });
        setLocation(loc);
        setAddressInput(loc?.address ?? '');
      } catch (e) {
        console.warn('delivery settings load failed', e);
      } finally {
        setLoading(false);
      }
    };
    load();
    return undefined;
  }, [storeId, scopeReady]);

  const saveFees = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const base_fee = fees.base_fee === '' ? 0 : Number(fees.base_fee);
    const per_km_fee = fees.per_km_fee === '' ? 0 : Number(fees.per_km_fee);
    if (Number.isNaN(base_fee) || Number.isNaN(per_km_fee)) {
      alert('Fees must be numbers.');
      return;
    }
    setSaving(true);
    try {
      // Primary write: usi store doc par jo buyer app padhta hai. Nested
      // `delivery` object replace hota hai, is liye min_order / free_delivery
      // jaise fields pehle padh kar preserve kiye jate hain.
      if (storeId) {
        const storeRef = doc(db, 'stores', storeId);
        const storeSnap = await getDoc(storeRef);
        const existingDelivery = (storeSnap.data() as any)?.delivery ?? {};
        await setDoc(
          storeRef,
          {
            delivery: { ...existingDelivery, base_fee, per_km_fee },
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        );
      }
      // Legacy mirror (purane clients / single-shop fallback ke liye).
      await setDoc(
        doc(db, 'settings', 'delivery'),
        {
          delivery_settings: { base_fee, per_km_fee },
          updated_at: new Date().toISOString(),
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'users', uid),
        { delivery_settings: { base_fee, per_km_fee } },
        { merge: true }
      );
      setFees({ base_fee, per_km_fee });
      setMessage('Delivery fees saved.');
    } catch (e) {
      console.warn('save fees failed', e);
      setMessage('Failed to save fees.');
    } finally {
      setSaving(false);
    }
  };

  const useGps = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not available in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let address = '';
        try {
          // Same reverse-geocoding service the app uses.
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          const json = await res.json();
          address = json.display_name ?? '';
        } catch {
          address = '';
        }
        setLocation({ latitude, longitude, address });
        setAddressInput(address);
        setLocating(false);
      },
      (err) => {
        console.warn('geolocation failed', err);
        alert('Could not get GPS location. Check browser permissions.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const saveLocation = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid || !location) return;
    const loc = { ...location, address: addressInput };
    setSaving(true);
    try {
      if (storeId) {
        await setDoc(
          doc(db, 'stores', storeId),
          {
            latitude: loc.latitude,
            longitude: loc.longitude,
            address: loc.address,
            updated_at: new Date().toISOString(),
          },
          { merge: true }
        );
      }
      // Legacy mirror.
      await setDoc(
        doc(db, 'settings', 'delivery'),
        { shop_location: loc, updated_at: new Date().toISOString() },
        { merge: true }
      );
      await setDoc(
        doc(db, 'users', uid),
        {
          shop_location: {
            latitude: loc.latitude,
            longitude: loc.longitude,
            address: loc.address,
          },
        },
        { merge: true }
      );
      setMessage('Shop location saved.');
    } catch (e) {
      console.warn('save location failed', e);
      setMessage('Failed to save location.');
    } finally {
      setSaving(false);
    }
  };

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
        Delivery & Shop Settings{storeId ? ` — ${storeId}` : ''}
      </Typography>
      {isSuperAdmin && (
        <Alert severity="info" sx={{ mb: 2 }}>
          No store is assigned to this account — these settings go to the legacy (shared)
          document. In multi-city mode, each admin must have a `store_id`.
        </Alert>
      )}
      {message && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMessage(null)}>
          {message}
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: 2 }}>
            <Typography variant="subtitle1" gutterBottom>
              Delivery Fees
            </Typography>
            <TextField
              label="Base fee (Rs.)"
              type="number"
              fullWidth
              margin="normal"
              value={fees.base_fee}
              onChange={(e) => setFees({ ...fees, base_fee: e.target.value })}
              helperText="0 = no base fee"
            />
            <TextField
              label="Per KM fee (Rs.)"
              type="number"
              fullWidth
              margin="normal"
              value={fees.per_km_fee}
              onChange={(e) => setFees({ ...fees, per_km_fee: e.target.value })}
              helperText="0 = free per-km charge; both 0 = free delivery"
            />
            <Button
              variant="contained"
              startIcon={<Save />}
              onClick={saveFees}
              disabled={saving}
              sx={{ mt: 1 }}
            >
              {saving ? 'Saving…' : 'Save Fees'}
            </Button>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper elevation={2} sx={{ p: 2 }}>
            <Typography variant="subtitle1" gutterBottom>
              Shop Location
            </Typography>
            {location && (
              <Typography variant="caption" color="text.secondary" display="block">
                {location.latitude?.toFixed(5)}, {location.longitude?.toFixed(5)}
              </Typography>
            )}
            <Button
              variant="outlined"
              startIcon={<LocationOn />}
              onClick={useGps}
              disabled={locating}
              sx={{ mt: 1 }}
            >
              {locating ? 'Getting GPS…' : 'Use GPS'}
            </Button>
            <TextField
              label="Shop address"
              fullWidth
              margin="normal"
              multiline
              minRows={2}
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
            />
            <Button
              variant="contained"
              startIcon={<Save />}
              onClick={saveLocation}
              disabled={saving || !location}
              sx={{ mt: 1 }}
            >
              {saving ? 'Saving…' : 'Save Location'}
            </Button>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default DeliverySection;
