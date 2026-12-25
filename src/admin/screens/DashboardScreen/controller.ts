import { useNavigation } from '@react-navigation/native';
import { AdminDrawerNavigationProp } from '../../../navigation/types';
import { firebaseDb, firebaseAuth } from '../../../services/firebase';
import { useStoreStatus } from '../../../hooks/useStoreStatus';
import { useShopLocationCache } from '../../../hooks/useShopLocationCache';
import { getStore, updateStore } from '../../../services/stores';
import { useAdminStore } from '../../../hooks/useAdminStore';
import { Alert } from 'react-native';
import { useState, useEffect } from 'react';

export const useAdminDashboardController = () => {
  const navigation = useNavigation<AdminDrawerNavigationProp>();
  // Store-scoped admin: stats, chats aur status sirf apne store ke.
  const { storeId } = useAdminStore();
  const { isStoreOpen, setIsStoreOpen } = useStoreStatus(true, storeId);
  const { shopLocation, updateLocation } = useShopLocationCache();
  const [storeAddress, setStoreAddress] = useState<string | null>(null);
  const [stats, setStats] = useState({
    incoming: 0,
    pending: 0,
    on_delivery: 0,
    completed: 0,
  });
  const [unreadChats, setUnreadChats] = useState(0);
  const [shopRating, setShopRating] = useState<string>('0.0');
  const [totalReviews, setTotalReviews] = useState(0);

  useEffect(() => {
    // `store_id` na ho (owner/super admin) to poori collection — legacy behaviour.
    const ordersQuery = storeId
      ? firebaseDb.collection('orders').where('store_id', '==', storeId)
      : firebaseDb.collection('orders');

    const unsubscribeOrders = ordersQuery.onSnapshot(snapshot => {
      let incoming = 0;
      let pending = 0;
      let onDelivery = 0;
      let completed = 0;

      let totalRatingValue = 0;
      let ratedOrdersCount = 0;

      snapshot.forEach(doc => {
        const data = doc.data();
        if (data.status === 'incoming') incoming++;
        if (data.status === 'pending') pending++;
        if (data.status === 'accepted') onDelivery++;
        if (data.status === 'on_delivery') onDelivery++;
        if (data.status === 'completed') completed++;
        if (data.status === 'forwarded' || data.status === 'ready') pending++;
        if (data.status === 'rider_assigned' || data.status === 'picked') onDelivery++;

        if (data.is_rated && typeof data.rating === 'number') {
          totalRatingValue += data.rating;
          ratedOrdersCount++;
        }
      });

      setStats({ incoming, pending, on_delivery: onDelivery, completed });

      if (ratedOrdersCount > 0) {
        setShopRating((totalRatingValue / ratedOrdersCount).toFixed(1));
      } else {
        setShopRating('0.0');
      }
      setTotalReviews(ratedOrdersCount);
    });

    const chatsQuery = storeId
      ? firebaseDb.collection('chats').where('store_id', '==', storeId)
      : firebaseDb.collection('chats');

    const unsubscribeChats = chatsQuery.onSnapshot(snapshot => {
      let count = 0;
      snapshot.forEach(doc => {
        if (doc.data().unreadByAdmin) count++;
      });
      setUnreadChats(count);
    });

    return () => {
      unsubscribeOrders();
      unsubscribeChats();
    };
  }, [storeId]);

  // Dashboards par store ka apna address (store doc hi source of truth hai).
  useEffect(() => {
    if (!storeId) {
      setStoreAddress(null);
      return;
    }

    let cancelled = false;
    getStore(storeId, { forceRefresh: true })
      .then(store => {
        if (!cancelled && store) setStoreAddress(store.address || store.city);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [storeId]);

  const [isLocationModalVisible, setLocationModalVisible] = useState(false);
  const shopAddress = storeAddress || shopLocation?.address || 'Set Location';

  const handleToggleStore = async (value: boolean) => {
    setIsStoreOpen(value);
    try {
      if (storeId) {
        // Multi-city: sirf apne store ka status badalta hai.
        await updateStore(storeId, { is_open: value });
      } else {
        // Legacy single-store doc (Step 9 ke store picker tak).
        await firebaseDb.collection('settings').doc('store_status').set({ is_open: value }, { merge: true });
      }
    } catch (error) {
      console.error("Error toggling store status", error);
    }
  };

  const handleStatPress = (status: string) => {
    navigation.navigate('OrdersList', { status });
  };

  const handleAddProduct = () => {
    navigation.navigate('AddProduct');
  };

  const handleManageInventory = () => {
    navigation.navigate('Inventory');
  };

  const handleCategories = () => {
    navigation.navigate('Categories');
  };

  const handleSetLocation = () => {
    setLocationModalVisible(true);
  };

  const handleLocationSaved = async (newAddress: string) => {
    await updateLocation({ address: newAddress });
    setStoreAddress(newAddress);
    setLocationModalVisible(false);
  };

  const handleLogout = () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Log Out', 
          style: 'destructive',
          onPress: async () => {
            try {
              await firebaseAuth.signOut();
            } catch (e) {
              console.error('Logout error', e);
            }
          }
        }
      ]
    );
  };

  const handleMessages = () => {
    navigation.navigate('Inbox');
  };

  const handleDeliverySettings = () => {
    navigation.navigate('DeliverySettings');
  };

  const handleReviews = () => {
    navigation.navigate('AdminReviews');
  };

  const handleUsers = () => {
    navigation.navigate('UsersList');
  };

  return { 
    stats, 
    isStoreOpen, 
    isLocationModalVisible,
    setLocationModalVisible,
    shopAddress,
    unreadChats,
    handleToggleStore, 
    handleStatPress, 
    handleAddProduct, 
    handleManageInventory,
    handleCategories,
    handleMessages,
    handleDeliverySettings,
    handleSetLocation,
    handleLocationSaved,
    handleLogout,
    shopRating,
    totalReviews,
    handleReviews,
    handleUsers
  };
};
