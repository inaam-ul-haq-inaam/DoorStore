import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AdminDrawerNavigationProp } from '../../../navigation/types';
import { firebaseDb, firebaseAuth } from '../../../services/firebase';
import { getActiveStores, Store } from '../../../services/stores';
import { useAuth } from '../../../context/AuthContext';

export interface UserItem {
  id: string;
  full_name?: string;
  phone?: string;
  email?: string;
  role?: string;
  /** Staff ka store slug (`lahore`, `peshawar`). Na ho = saare stores. */
  store_id?: string;
  created_at?: any;
}

export interface CityOption {
  id: string;
  label: string;
}

export type AssignableRole = 'admin' | 'manager' | 'shopkeeper' | 'rider' | 'buyer';

export const ROLE_OPTIONS: {
  value: AssignableRole;
  label: string;
  desc: string;
  needsCity: boolean;
}[] = [
  {
    value: 'admin',
    label: 'Admin',
    desc: 'Admin panel — orders, riders, shopkeepers aur settings.',
    needsCity: true,
  },
  {
    value: 'manager',
    label: 'Order Manager',
    desc: 'Alag Order Manager panel — city ke orders handle karta hai.',
    needsCity: true,
  },
  {
    value: 'shopkeeper',
    label: 'Shopkeeper (Seller)',
    desc: 'Seller app — shop orders aur wallet.',
    needsCity: true,
  },
  {
    value: 'rider',
    label: 'Rider',
    desc: 'Delivery rider account.',
    needsCity: false,
  },
  {
    value: 'buyer',
    label: 'Customer (Remove Access)',
    desc: 'Regular customer — staff access khatam.',
    needsCity: false,
  },
];

export const ROLE_NAMES: Record<string, string> = {
  admin: 'Admin',
  manager: 'Order Manager',
  shopkeeper: 'Shopkeeper',
  rider: 'Rider',
  buyer: 'Customer',
};

/**
 * City picker ka state.
 * - `make-admin` / `make-manager` / `make-shopkeeper`: role assign karne se
 *   pehle city chunni hoti hai.
 * - `change-city`: maujooda staff ki city badalni hai (role wahi rehta hai).
 */
export interface CityPickerState {
  userId: string;
  name: string;
  mode: 'make-admin' | 'make-manager' | 'make-shopkeeper' | 'change-city';
  currentStoreId?: string;
}

const titleCase = (value: string): string =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : value;

/**
 * Shopkeeper ka seller doc sync karta hai.
 * Role shopkeeper dete waqt doc ban jata hai (taake usay orders forward ho
 * saken); role hatate waqt doc inactive ho jata hai.
 */
const syncSellerDoc = async (
  user: UserItem,
  storeId: string | null,
  active: boolean,
): Promise<void> => {
  const now = new Date().toISOString();
  const snap = await firebaseDb
    .collection('sellers')
    .where('user_id', '==', user.id)
    .get();
  const existing = snap.docs[0];
  if (existing) {
    await firebaseDb.collection('sellers').doc(existing.id).update({
      active,
      store_id: storeId,
      updated_at: now,
    });
    return;
  }
  if (!active) return;
  const name = user.full_name || user.phone || 'Shopkeeper';
  await firebaseDb.collection('sellers').add({
    name,
    phone: user.phone || '',
    shop_name: name,
    area: '',
    category: 'vegetables',
    address: '',
    location: null,
    user_id: user.id,
    store_id: storeId,
    active: true,
    created_at: now,
    updated_at: now,
  });
};

export const useUsersListController = () => {
  const navigation = useNavigation<AdminDrawerNavigationProp>();
  const { user, refreshProfile } = useAuth();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState<Store[]>([]);
  const [cityPicker, setCityPicker] = useState<CityPickerState | null>(null);
  const [savingCity, setSavingCity] = useState(false);
  const [rolePicker, setRolePicker] = useState<UserItem | null>(null);
  const [savingRole, setSavingRole] = useState(false);

  useEffect(() => {
    const unsubscribe = firebaseDb
      .collection('users')
      .orderBy('created_at', 'desc')
      .onSnapshot(
        (snapshot: any) => {
          const fetched: UserItem[] = snapshot.docs.map((doc: any) => ({
            id: doc.id,
            ...(doc.data() as Omit<UserItem, 'id'>),
          }));
          setUsers(fetched);
          setLoading(false);
        },
        (error: any) => {
          console.error('Users list error:', error);
          setLoading(false);
        },
      );

    return () => unsubscribe();
  }, []);

  // Role assign karne ke liye city options `stores` collection se.
  useEffect(() => {
    let cancelled = false;
    getActiveStores()
      .then((fetched) => {
        if (!cancelled) setStores(fetched);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const cityOptions: CityOption[] = stores.map((store) => ({
    id: store.id,
    label: store.city || store.name,
  }));

  /** `store_id` → dikhane wala city naam. */
  const cityLabel = (storeId?: string | null): string => {
    if (!storeId) return 'All cities';
    const match = stores.find((store) => store.id === storeId);
    return match ? match.city || match.name : titleCase(storeId);
  };

  const openUserDetails = (userId: string) => {
    navigation.navigate('UserDetails', { userId });
  };

  const closeCityPicker = () => {
    if (!savingCity) setCityPicker(null);
  };

  const openRolePicker = (item: UserItem) => setRolePicker(item);
  const closeRolePicker = () => {
    if (!savingRole) setRolePicker(null);
  };

  /**
   * Admin kisi ko bhi Admin / Order Manager / Shopkeeper / Rider bana sakta
   * hai, ya role hata kar Customer bana sakta hai.
   */
  const chooseRole = (item: UserItem, role: AssignableRole) => {
    const currentRole = item.role || 'buyer';
    const name = item.full_name || 'this user';
    if (role === currentRole) {
      setRolePicker(null);
      return;
    }

    // Apni khud ki admin access kabhi mat hataye — warna app lock ho jayegi.
    if (item.id === firebaseAuth.currentUser?.uid && currentRole === 'admin') {
      Alert.alert('Not Allowed', 'You cannot change your own admin access.');
      return;
    }

    const option = ROLE_OPTIONS.find((r) => r.value === role);
    if (option?.needsCity) {
      setRolePicker(null);
      setCityPicker({
        userId: item.id,
        name,
        mode:
          role === 'admin'
            ? 'make-admin'
            : role === 'manager'
              ? 'make-manager'
              : 'make-shopkeeper',
        currentStoreId: item.store_id,
      });
      return;
    }

    if (role === 'rider') {
      setRolePicker(null);
      setSavingRole(true);
      firebaseDb
        .collection('users')
        .doc(item.id)
        .update({ role: 'rider', store_id: null, updated_at: new Date().toISOString() })
        .then(async () => {
          if (currentRole === 'shopkeeper') await syncSellerDoc(item, null, false);
          Alert.alert('Done', `${name} is now a rider.`);
        })
        .catch((error: any) => {
          console.error('Role change error:', error);
          Alert.alert('Error', error?.message || 'Could not update this role.');
        })
        .finally(() => setSavingRole(false));
      return;
    }

    // role === 'buyer' → access hatao
    setRolePicker(null);
    Alert.alert(
      `Remove ${ROLE_NAMES[currentRole] || 'Staff'} Access?`,
      `${name} will become a regular customer and will lose staff access.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove Access',
          style: 'destructive',
          onPress: async () => {
            setSavingRole(true);
            try {
              await firebaseDb.collection('users').doc(item.id).update({
                role: 'buyer',
                store_id: null,
                updated_at: new Date().toISOString(),
              });
              if (currentRole === 'shopkeeper') {
                await syncSellerDoc(item, null, false);
              }
              Alert.alert('Done', `${name} is now a customer.`);
            } catch (error: any) {
              console.error('Role change error:', error);
              Alert.alert('Error', error?.message || 'Could not update this role.');
            } finally {
              setSavingRole(false);
            }
          },
        },
      ],
    );
  };

  /**
   * City chun kar role/store assign karta hai.
   * Rules ke mutabik role + store_id sirf admin change kar sakta hai.
   */
  const confirmCity = async (storeId: string) => {
    if (!cityPicker) return;
    setSavingCity(true);
    try {
      const updated_at = new Date().toISOString();
      const nextRole =
        cityPicker.mode === 'make-admin'
          ? 'admin'
          : cityPicker.mode === 'make-manager'
            ? 'manager'
            : cityPicker.mode === 'make-shopkeeper'
              ? 'shopkeeper'
              : null;
      const target = users.find((u) => u.id === cityPicker.userId);

      await firebaseDb
        .collection('users')
        .doc(cityPicker.userId)
        .update(
          nextRole
            ? { role: nextRole, store_id: storeId, updated_at }
            : { store_id: storeId, updated_at },
        );

      if (target) {
        if (nextRole === 'shopkeeper') {
          await syncSellerDoc({ ...target, store_id: storeId }, storeId, true);
        } else if (nextRole && target.role === 'shopkeeper') {
          // Shopkeeper se koi doosra role → seller doc inactive.
          await syncSellerDoc(target, storeId, false);
        } else if (!nextRole && target.role === 'shopkeeper') {
          await syncSellerDoc(target, storeId, true);
        }
      }

      const label = cityLabel(storeId);
      if (cityPicker.userId === user?.uid) {
        await refreshProfile();
      }
      if (nextRole) {
        const roleName = ROLE_NAMES[nextRole] || nextRole;
        Alert.alert(
          'Done',
          `${cityPicker.name} is now ${label} ${roleName}. They must restart the app to see ${label} orders.`,
        );
      } else {
        Alert.alert('Done', `${cityPicker.name}'s city is now ${label}.`);
      }
      setCityPicker(null);
    } catch (error: any) {
      console.error('City update error:', error);
      Alert.alert('Error', error?.message || 'Could not update the role or city.');
    } finally {
      setSavingCity(false);
    }
  };

  /** Maujooda admin/shopkeeper/manager ki city badalna (role wahi rehta hai). */
  const handleChangeCity = (userItem: UserItem) => {
    const currentRole = userItem.role || 'buyer';
    if (
      currentRole !== 'admin' &&
      currentRole !== 'shopkeeper' &&
      currentRole !== 'manager'
    ) {
      return;
    }

    setCityPicker({
      userId: userItem.id,
      name: userItem.full_name || 'this user',
      mode: 'change-city',
      currentStoreId: userItem.store_id,
    });
  };

  const handleGoBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  const handleOpenCities = () => {
    navigation.navigate('Cities');
  };

  return {
    users,
    loading,
    cityOptions,
    cityPicker,
    savingCity,
    cityLabel,
    confirmCity,
    closeCityPicker,
    rolePicker,
    savingRole,
    openRolePicker,
    closeRolePicker,
    chooseRole,
    openUserDetails,
    handleChangeCity,
    handleGoBack,
    handleOpenCities,
  };
};
