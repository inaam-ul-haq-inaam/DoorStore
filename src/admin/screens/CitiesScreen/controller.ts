import { useState, useEffect } from 'react';
import { Alert, PermissionsAndroid, Platform } from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import {
  getAllStores,
  saveStore,
  Store,
} from '../../../services/stores';

export interface CityForm {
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

const slugify = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const useCitiesController = () => {
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CityForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [fetchingLocation, setFetchingLocation] = useState(false);

  const load = async () => {
    try {
      const fetched = await getAllStores();
      setStores(fetched);
    } catch (error) {
      console.error('Cities load error:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm());
    setModalVisible(true);
  };

  const openEdit = (store: Store) => {
    setEditingId(store.id);
    setForm({
      id: store.id,
      name: store.name,
      city: store.city,
      address: store.address || '',
      latitude: String(store.latitude),
      longitude: String(store.longitude),
      phone: store.phone || '',
      is_open: store.is_open !== false,
      active: store.active !== false,
    });
    setModalVisible(true);
  };

  const closeModal = () => {
    if (!saving && !fetchingLocation) setModalVisible(false);
  };

  const updateForm = (patch: Partial<CityForm>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const requestLocationPermission = async (): Promise<boolean> => {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'City Location Permission',
          message: 'We need your location to auto-fill the city address and coordinates.',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        }
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
    return true;
  };

  const handleUseCurrentLocation = async () => {
    try {
      const hasPermission = await requestLocationPermission();
      if (!hasPermission) {
        Alert.alert('Permission Denied', 'Location permission is required.');
        return;
      }
      setFetchingLocation(true);
      Geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          let address = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
          let detectedCityName = '';
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
              { headers: { 'Accept-Language': 'en', 'User-Agent': 'DoorStoreApp/1.0' } }
            );
            const data: any = await res.json();
            if (data?.display_name) {
              address = data.display_name.split(',').slice(0, 4).join(', ');
            }
            detectedCityName =
              data?.address?.city ||
              data?.address?.town ||
              data?.address?.village ||
              data?.address?.state_district ||
              '';
          } catch {
            // Keep coordinate fallback.
          }

          // Warning: GPS location city doesn't match entered city name.
          // This usually means admin is adding a city from a different location.
          const enteredCity = form.city.trim().toLowerCase();
          const detectedCity = detectedCityName.toLowerCase();
          if (enteredCity && detectedCity && enteredCity !== detectedCity) {
            Alert.alert(
              'Location City Mismatch',
              `GPS location is in "${detectedCityName}", but you entered "${form.city.trim()}".\n\nStore coordinates will be set to GPS location. If you're adding a different city, use "Geocode City" to look up correct coordinates, or enter them manually.`,
              [{ text: 'OK', style: 'cancel' }],
            );
          }

          updateForm({
            address,
            latitude: String(latitude),
            longitude: String(longitude),
            ...(detectedCityName && !form.city.trim() ? { city: detectedCityName } : {}),
          });
          setFetchingLocation(false);
        },
        (error) => {
          setFetchingLocation(false);
          Alert.alert('Error', 'Could not get location. Please enter manually.');
          console.log('GPS error:', error);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
      );
    } catch {
      setFetchingLocation(false);
      Alert.alert('Error', 'Location permission failed.');
    }
  };

  /**
   * Look up city coordinates by name using Nominatim geocoding.
   * Use this when adding a city that's in a different location than admin's GPS.
   */
  const handleGeocodeCity = async () => {
    const city = form.city.trim();
    if (!city) {
      Alert.alert('Validation', 'City name is required to geocode.');
      return;
    }
    setFetchingLocation(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?city=${encodeURIComponent(city)}&format=json&limit=1`,
        { headers: { 'Accept-Language': 'en', 'User-Agent': 'DoorStoreApp/1.0' } },
      );
      if (!res.ok) throw new Error('Geocoding failed');
      const data = (await res.json()) as any[];
      if (!data || data.length === 0) {
        Alert.alert('Not Found', `Could not find coordinates for "${city}". Try entering them manually.`);
        setFetchingLocation(false);
        return;
      }
      const { lat, lon, display_name } = data[0];
      const address = display_name.split(',').slice(0, 4).join(', ');
      updateForm({
        address,
        latitude: String(lat),
        longitude: String(lon),
      });
      Alert.alert('Geocoded', `Coordinates found for "${city}": ${lat}, ${lon}`);
    } catch {
      Alert.alert('Error', 'Could not geocode city. Check internet and try again.');
    } finally {
      setFetchingLocation(false);
    }
  };

  const handleSave = async () => {
    const city = form.city.trim();
    if (!city) {
      Alert.alert('Validation', 'City name is required.');
      return;
    }

    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      Alert.alert('Validation', 'Use current location or enter valid latitude and longitude.');
      return;
    }

    const storeId = editingId || slugify(city);
    if (!storeId) {
      Alert.alert('Validation', 'City id could not be generated.');
      return;
    }

    setSaving(true);
    try {
      const patch: Record<string, any> = {
        name: form.name.trim() || city,
        city,
        ...(form.address.trim() ? { address: form.address.trim() } : {}),
        latitude: lat,
        longitude: lng,
        ...(form.phone.trim() ? { phone: form.phone.trim(), whatsapp: form.phone.trim() } : {}),
        is_open: form.is_open,
        active: form.active,
      };

      // New cities get sensible defaults for routing/delivery; edits preserve
      // any existing radius/fees already stored on the doc.
      if (!editingId) {
        patch.radius_km = 15;
        patch.delivery = { base_fee: 100, per_km_fee: 40 };
      }

      await saveStore(storeId, patch);

      await load();
      setModalVisible(false);
      Alert.alert('Saved', `${city} city saved.`);
    } catch (error: any) {
      console.error('City save error:', error);
      Alert.alert('Error', error?.message || 'Could not save city.');
    } finally {
      setSaving(false);
    }
  };

  return {
    stores,
    loading,
    modalVisible,
    editingId,
    form,
    saving,
    fetchingLocation,
    openAdd,
    openEdit,
    closeModal,
    updateForm,
    handleUseCurrentLocation,
    handleGeocodeCity,
    handleSave,
  };
};