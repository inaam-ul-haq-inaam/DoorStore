/**
 * SellersScreen controller — Shopkeepers (dukandar) registration (app admin).
 *
 * Har shopkeeper ke 5 zaroori fields: naam, WhatsApp number, dukan ka naam,
 * area, map pin location (+ category aur login password). Seller doc
 * `sellers` collection me jata hai; login `users/{uid}` role `shopkeeper` se.
 */
import { useState, useEffect } from 'react';
import { Alert, PermissionsAndroid, Platform } from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import { firebaseDb } from '../../../services/firebase';
import { useAdminStore } from '../../../hooks/useAdminStore';
import {
  createSellerLogin,
  isValidPhone,
  normalizePhone,
  passwordIssue,
  type Seller,
  type SellerCategory,
} from '../../../services/sellers';

export interface SellerForm {
  name: string;
  phone: string;
  shop_name: string;
  area: string;
  category: SellerCategory;
  address: string;
  latitude: string;
  longitude: string;
  password: string;
}

const emptyForm = (): SellerForm => ({
  name: '',
  phone: '',
  shop_name: '',
  area: '',
  category: 'vegetables',
  address: '',
  latitude: '',
  longitude: '',
  password: '',
});

export const CATEGORY_OPTIONS: { id: SellerCategory; label: string }[] = [
  { id: 'vegetables', label: 'Sabzi' },
  { id: 'fruits', label: 'Fruit' },
  { id: 'meat', label: 'Gosht' },
];

export const useSellersController = () => {
  const { storeId } = useAdminStore();
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Seller | null>(null);
  const [form, setForm] = useState<SellerForm>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [fetchingLocation, setFetchingLocation] = useState(false);

  useEffect(() => {
    const unsub = firebaseDb
      .collection('sellers')
      .onSnapshot(
        (snap: any) => {
          const list: Seller[] = (snap?.docs || []).map((d: any) => ({
            id: d.id,
            ...(d.data() || {}),
          }));
          list.sort((a, b) =>
            String(a.shop_name || a.name).localeCompare(String(b.shop_name || b.name)),
          );
          setSellers(list);
          setLoading(false);
        },
        (error: any) => {
          console.error('Sellers list error:', error);
          setLoading(false);
        },
      );
    return () => unsub();
  }, []);

  const visibleSellers = sellers.filter((s) => {
    if (storeId) return !s.store_id || s.store_id === storeId;
    return true;
  });

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm());
    setModalVisible(true);
  };

  const openEdit = (seller: Seller) => {
    setEditing(seller);
    setForm({
      name: seller.name || '',
      phone: seller.phone || '',
      shop_name: seller.shop_name || '',
      area: seller.area || '',
      category: (seller.category as SellerCategory) || 'vegetables',
      address: seller.address || '',
      latitude: seller.location?.lat != null ? String(seller.location.lat) : '',
      longitude: seller.location?.lng != null ? String(seller.location.lng) : '',
      password: '',
    });
    setModalVisible(true);
  };

  const closeModal = () => {
    if (!saving) setModalVisible(false);
  };

  const updateForm = (patch: Partial<SellerForm>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const requestLocationPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'Location Permission',
        message: 'Location permission is needed to get the shopkeeper location.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      },
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  };

  const handleUseCurrentLocation = async () => {
    try {
      const ok = await requestLocationPermission();
      if (!ok) {
        Alert.alert('Permission needed', 'GPS location is not available without location permission.');
        return;
      }
      setFetchingLocation(true);
      Geolocation.getCurrentPosition(
        (pos) => {
          updateForm({
            latitude: pos.coords.latitude.toFixed(6),
            longitude: pos.coords.longitude.toFixed(6),
          });
          setFetchingLocation(false);
        },
        (error) => {
          setFetchingLocation(false);
          Alert.alert('Location error', error.message || 'Location not found.');
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
      );
    } catch (e: any) {
      setFetchingLocation(false);
      Alert.alert('Location error', e?.message || 'Location not found.');
    }
  };

  const handleSave = async () => {
    const name = form.name.trim();
    const shop_name = form.shop_name.trim();
    const area = form.area.trim();
    if (!name) return Alert.alert('Missing', 'Enter a name.');
    if (!isValidPhone(form.phone)) {
      return Alert.alert('Missing', 'Enter a valid WhatsApp number (for example 0300-1234567).');
    }
    if (!shop_name) return Alert.alert('Missing', 'Enter the shop name.');
    if (!area) return Alert.alert('Missing', 'Enter the area name.');
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (
      !form.latitude.trim() ||
      !form.longitude.trim() ||
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return Alert.alert('Location', 'Map location (Lat, Lng) is required. Tap the GPS button.');
    }
    if (!editing) {
      const issue = passwordIssue(form.password);
      if (issue) return Alert.alert('Password', issue);
    }

    const phone = normalizePhone(form.phone);
    setSaving(true);
    try {
      let userId = editing?.user_id || null;
      if (!editing) {
        userId = await createSellerLogin(phone, form.password);
        await firebaseDb.collection('users').doc(userId).set({
          full_name: name,
          phone,
          role: 'shopkeeper',
          store_id: storeId || null,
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
        store_id: editing?.store_id || storeId || null,
        active: editing ? editing.active !== false : true,
        updated_at: new Date().toISOString(),
      };
      if (editing) {
        await firebaseDb.collection('sellers').doc(editing.id).update(payload);
      } else {
        await firebaseDb.collection('sellers').add({
          ...payload,
          user_id: userId,
          created_at: new Date().toISOString(),
        });
      }
      setModalVisible(false);
      Alert.alert('Saved', `${shop_name} shopkeeper registered.`);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (seller: Seller) => {
    try {
      await firebaseDb.collection('sellers').doc(seller.id).update({
        active: seller.active === false,
        updated_at: new Date().toISOString(),
      });
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Update failed.');
    }
  };

  return {
    sellers: visibleSellers,
    loading,
    modalVisible,
    editing,
    form,
    saving,
    fetchingLocation,
    openAdd,
    openEdit,
    closeModal,
    updateForm,
    handleUseCurrentLocation,
    handleSave,
    handleToggleActive,
  };
};
