import { useState, useEffect } from 'react';
import { useCart } from '../../../context/CartContext';
import { firebaseDb, firebaseAuth } from '../../../services/firebase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStoreStatus } from '../../../hooks/useStoreStatus';
import { Alert, PermissionsAndroid, Platform } from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import { subscribeToCategories, CategoryDef, DEFAULT_CATEGORIES, FALLBACK_IMAGES, isCategoryHidden } from '../../../services/categories';
import { getNearestStore, getActiveStores, getStore, Store } from '../../../services/stores';
import { GEOAPIFY_API_KEY } from '@env';
import { saveLastStoreId } from '../../../services/lastStore';

export interface Product {
  id: string;
  name: string;
  weight: string;
  price: number;
  image: string;
  stock_available?: number;
  unit?: string;
  unit_quantity?: string | number;
  description?: string;
  category?: string;
  subcategory?: string;
  rating?: number;
  rating_count?: number;
}

export const useHomeController = () => {
  const { addToCart } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  // Buyer ka store delivery address se resolve hota hai (multi-city). Resolve
  // hone tak legacy single-store status/phone chalta hai.
  const [activeStore, setActiveStore] = useState<Store | null>(null);
  const { isStoreOpen } = useStoreStatus(true, activeStore?.id ?? null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Dynamic categories: "All" chip + Firestore settings/categories se aayi
  // main categories (fallback: DEFAULT_CATEGORIES jab tak doc load na ho).
  const ALL_ID = 'cat_all';
  const [mainCategories, setMainCategories] = useState<CategoryDef[]>(DEFAULT_CATEGORIES);
  const [selectedCategoryId, setSelectedCategoryId] = useState(ALL_ID);
  const [selectedSubName, setSelectedSubName] = useState<string>('All');

  const categories: CategoryDef[] = [
    { id: ALL_ID, name: 'All', image_url: FALLBACK_IMAGES[ALL_ID] },
    ...mainCategories,
  ];

  const [searchQuery, setSearchQuery] = useState('');

  const [userLocation, setUserLocation] = useState('Islamabad, Pakistan');
  const [isLocationModalVisible, setLocationModalVisible] = useState(false);
  const [tempLocation, setTempLocation] = useState('');
  // Coordinates of the delivery location chosen from the autocomplete dropdown.
  const [deliveryCoords, setDeliveryCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [unratedOrder, setUnratedOrder] = useState<any>(null);
  const [isRatingModalVisible, setRatingModalVisible] = useState(false);
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [shopRating, setShopRating] = useState<number | null>(null);
  const [ratingLoading, setRatingLoading] = useState(false);

  // Phone: resolved store ka number pehle, warna legacy shop_info/contact.
  const [storePhoneNumber, setStorePhoneNumber] = useState<string | null>(null);
  const [legacyShopPhone, setLegacyShopPhone] = useState<string | null>(null);
  const shopPhoneNumber = storePhoneNumber || legacyShopPhone;

  const [fetchingGpsLocation, setFetchingGpsLocation] = useState(false);

  // Buyer ka selected city (admin ne add kiye hue stores). Login ke baad
  // picker show hota hai; selection AsyncStorage me save hoti hai.
  const [cityStores, setCityStores] = useState<Store[]>([]);
  const [isCityPickerVisible, setCityPickerVisible] = useState(false);
  const [savingCity, setSavingCity] = useState(false);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);

  useEffect(() => {
    // Dynamic categories — settings/categories live snapshot.
    const unsubscribeCategories = subscribeToCategories(
      cats => setMainCategories(cats.filter(c => !isCategoryHidden(c))),
      error => console.warn('categories snapshot error', error),
    );

    const loadLocation = async () => {
      try {
        const stored = await AsyncStorage.getItem('@customer_profile');
        if (stored) {
          const profile = JSON.parse(stored);
          if (profile.address) {
            setUserLocation(profile.address);
          }
        }
      } catch (e) {
        console.log('Error loading location', e);
      }
    };
    loadLocation();

    // Active cities (admin side se add hui) load karo. Saved selection ho to
    // us city ko active store banao; warna login ke baad picker dikhao.
    getActiveStores()
      .then(async (fetched) => {
        setCityStores(fetched);
        const savedCity = await AsyncStorage.getItem('@selected_city_id');
        if (savedCity) {
          const store = await getStore(savedCity);
          if (store && store.active !== false) {
            setSelectedCityId(store.id);
            setActiveStore(store);
            void saveLastStoreId(store.id);
            const phone = store.phone || store.whatsapp;
            if (phone) setStorePhoneNumber(phone);
            setDeliveryCoords({ lat: store.latitude, lng: store.longitude });
            setUserLocation(store.city);
            return;
          }
        }
        if (fetched.length > 0) setCityPickerVisible(true);
      })
      .catch((error) => console.warn('city stores load error', error));

    firebaseDb.collection('shop_info').doc('contact').get().then(doc => {
      if (doc.exists()) {
        const data = doc.data();
        if (data?.phone) setLegacyShopPhone(data.phone);
      }
    }).catch(() => {});

    const unsubscribeProducts = firebaseDb
      .collection('products')
      .where('stock_available', '>', 0)
      .onSnapshot(
        snapshot => {
          const fetchedProducts = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              name: data.name || 'Unknown',
              weight: data.unit ? `${data.unit_quantity || '1'} ${data.unit}` : '1 Unit', 
              price: data.price_pkr || 0,
              image: data.image_url || '',
              stock_available: data.stock_available || 0,
              unit: data.unit || 'Unit',
              unit_quantity: data.unit_quantity || '1',
              description: data.description || '',
              category: data.category || 'Vegetables',
              subcategory: data.subcategory || '',
              rating: typeof data.rating === 'number' ? data.rating : 0,
              rating_count: typeof data.rating_count === 'number' ? data.rating_count : 0,
              in_stock: data.in_stock !== false,
            };
          }).filter(product => product.in_stock);
          setProducts(fetchedProducts);
          setLoading(false);
        },
        error => {
          console.error("Error fetching products: ", error);
          setLoading(false);
        }
      );

    let unsubscribeOrders = () => {};
    const user = firebaseAuth.currentUser;
    if (user) {
      unsubscribeOrders = firebaseDb.collection('orders')
        .where('customer_id', '==', user.uid)
        .where('status', '==', 'completed')
        .where('is_rated', '==', false)
        .limit(1)
        .onSnapshot(
          snapshot => {
            if (!snapshot.empty) {
              const doc = snapshot.docs[0];
              const data = doc.data();
              if (!data.prompt_skipped) {
                setUnratedOrder({ id: doc.id, ...data });
                setRatingModalVisible(true);
              }
            }
          },
          error => console.warn('unrated orders snapshot error', error),
        );
    }

    let unsubscribeAllOrders = () => {};
    unsubscribeAllOrders = firebaseDb.collection('orders')
      .where('is_rated', '==', true)
      .onSnapshot(
        snapshot => {
          if (!snapshot.empty) {
            let total = 0;
            let count = 0;
            snapshot.forEach(doc => {
              const r = doc.data().rating;
              if (typeof r === 'number') {
                total += r;
                count++;
              }
            });
            if (count > 0) {
              setShopRating(Number((total / count).toFixed(1)));
            } else {
              setShopRating(null);
            }
          } else {
            setShopRating(null);
          }
        },
        error => console.warn('rated orders snapshot error', error),
      );

    return () => {
      unsubscribeCategories();
      unsubscribeProducts();
      unsubscribeOrders();
      unsubscribeAllOrders();
    };
  }, []);

  // Delivery address select hone par us area ka store resolve karo — phone,
  // open/close status sab us store ke doc se aate hain.
  useEffect(() => {
    if (!deliveryCoords) return;
    let cancelled = false;

    getNearestStore(deliveryCoords.lat, deliveryCoords.lng)
      .then((match) => {
        if (cancelled || !match) return;
        setActiveStore(match.store);
        // Chat threads per-store hain — buyer ka store yaad rakho.
        void saveLastStoreId(match.store.id);
        const phone = match.store.phone || match.store.whatsapp;
        if (phone) setStorePhoneNumber(phone);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [deliveryCoords]);

  /**
   * Delivery address ko do jagah save karo:
   * 1) AsyncStorage `@customer_profile` — buyer app (ProfileScreen) is se parhta hai.
   * 2) Firestore `users/{uid}.address` — admin app ka UserDetails screen isi se
   *    "User Information > Address" dikhata hai.
   */
  const persistAddress = async (address: string) => {
    try {
      const stored = await AsyncStorage.getItem('@customer_profile');
      const profile = stored ? JSON.parse(stored) : {};
      profile.address = address;
      await AsyncStorage.setItem('@customer_profile', JSON.stringify(profile));
    } catch (e) {
      console.log('Error saving location', e);
    }

    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return;
    try {
      await firebaseDb.collection('users').doc(uid).set({ address }, { merge: true });
    } catch (e) {
      console.log('Error saving address to user profile', e);
    }
  };

  const handleSaveLocation = async () => {
    if (tempLocation.trim()) {
      setUserLocation(tempLocation.trim());
      await persistAddress(tempLocation.trim());
    }
    setLocationModalVisible(false);
  };

  /**
   * Used by <LocationAutocomplete /> inside the "Set Your Delivery Address"
   * modal. Receives the selected latitude, longitude and formatted address,
   * updates the active delivery location and closes the modal automatically.
   */
  const handleLocationSelect = async (lat: number, lng: number, formattedAddress: string) => {
    const address = formattedAddress.trim();
    if (!address) return;

    setTempLocation(address);
    setUserLocation(address);
    setDeliveryCoords({ lat, lng });

    await persistAddress(address);

    setLocationModalVisible(false);
  };

  const handleSelectCity = async (storeId: string) => {
    const store =
      cityStores.find((s) => s.id === storeId) || (await getStore(storeId));
    if (!store) return;
    setSavingCity(true);
    try {
      setSelectedCityId(store.id);
      await AsyncStorage.setItem('@selected_city_id', store.id);
      setActiveStore(store);
      void saveLastStoreId(store.id);
      const phone = store.phone || store.whatsapp;
      if (phone) setStorePhoneNumber(phone);
      // Selected city ka store hi default delivery location ban jaye, taake
      // buyer ko purana (dusre city ka) address accidentally use na ho.
      setDeliveryCoords({ lat: store.latitude, lng: store.longitude });
      setUserLocation(store.city);
      // Purana address clear karo — buyer naya address select karega.
      await persistAddress('');
      setCityPickerVisible(false);
      // City select hote hi delivery address manga jaye: buyer type bhi kar
      // sakta hai aur GPS se current location bhi le sakta hai.
      setTempLocation('');
      setLocationModalVisible(true);
    } catch (error) {
      console.error('City select error:', error);
    } finally {
      setSavingCity(false);
    }
  };

  const openCityPicker = () => {
    if (cityStores.length === 0) {
      getActiveStores()
        .then(setCityStores)
        .catch(() => {});
    }
    setCityPickerVisible(true);
  };

  const handleAddToCart = (product: Product) => {
    addToCart(product);
  };

  const openProductDetails = (product: Product) => {
    setSelectedProduct(product);
  };

  const closeProductDetails = () => {
    setSelectedProduct(null);
  };

  const handleLogout = async () => {
    try {
      await firebaseAuth.signOut();
    } catch (error) {
      console.error('Error signing out', error);
    }
  };

  const activeCategory = categories.find(c => c.id === selectedCategoryId);
  const activeSubs: CategoryDef[] =
    activeCategory && activeCategory.name !== 'All'
      ? activeCategory.subcategories ?? []
      : [];

  // Main category change pe sub selection reset ho jaye.
  const selectCategory = (id: string) => {
    setSelectedCategoryId(id);
    setSelectedSubName('All');
  };

  const handleUseGpsLocation = async () => {
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert('Permission Denied', 'Location permission is required.');
          return;
        }
      }
      setFetchingGpsLocation(true);
      Geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            const res = await fetch(
              `https://api.geoapify.com/v1/geocode/reverse?lat=${latitude}&lon=${longitude}&apiKey=${GEOAPIFY_API_KEY}&format=json`,
              { headers: { 'Accept-Language': 'en' } },
            );
            const data: any = await res.json();
            const first = data?.results?.[0];
            const address =
              (first?.formatted as string | undefined) ||
              `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
            setTempLocation(address);
          } catch {
            setTempLocation(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
          } finally {
            setFetchingGpsLocation(false);
          }
        },
        (error) => {
          setFetchingGpsLocation(false);
          Alert.alert('Error', 'Could not get location. Please enter manually.');
          console.log('GPS error:', error);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
      );
    } catch {
      setFetchingGpsLocation(false);
      Alert.alert('Error', 'Location permission failed.');
    }
  };

  const handleSubmitRating = async () => {
    if (!unratedOrder || rating === 0) return;
    if (ratingLoading) return; 
    setRatingLoading(true);
    try {
      await firebaseDb.collection('orders').doc(unratedOrder.id).update({
        is_rated: true,
        rating: rating,
        review_text: reviewText,
      });

      if (unratedOrder.items && Array.isArray(unratedOrder.items)) {
        for (const item of unratedOrder.items) {
          if (item.id) {
            try {
              const prodRef = firebaseDb.collection('products').doc(item.id);
              const prodDoc = await prodRef.get();
              if (prodDoc.exists()) {
                const prodData = prodDoc.data();
                const currentCount = typeof prodData?.rating_count === 'number' ? prodData.rating_count : 0;
                const currentRating = typeof prodData?.rating === 'number' ? prodData.rating : 0;

                const newCount = currentCount + 1;
                const newTotal = (currentRating * currentCount) + rating;
                const newAvg = Number((newTotal / newCount).toFixed(1));

                await prodRef.update({
                  rating: newAvg,
                  rating_count: newCount
                });
              }
            } catch(e) {
              console.log('Failed to propagate rating to product', item.id, e);
            }
          }
        }
      }

      setRatingModalVisible(false);
      setUnratedOrder(null);
      setRating(0);
      setReviewText('');
      Alert.alert('Thank You! 🌟', 'Your rating has been submitted successfully.');
    } catch (error) {
      console.log('Error saving rating', error);
      Alert.alert('Error', 'Could not submit rating. Please try again.');
    } finally {
      setRatingLoading(false);
    }
  };

  const handleSkipRating = async () => {
    if (!unratedOrder) return;
    setRatingModalVisible(false);

    try {
      await firebaseDb.collection('orders').doc(unratedOrder.id).update({
        prompt_skipped: true
      });
    } catch {}
  };

  const filteredProducts = products
    .filter(p => activeCategory?.name === 'All' || p.category === activeCategory?.name)
    .filter(p => activeSubs.length === 0 || selectedSubName === 'All' || (p.subcategory ?? '') === selectedSubName)
    .filter(p => searchQuery.trim() === '' || p.name.toLowerCase().includes(searchQuery.toLowerCase()));

  return {
    categories,
    products: filteredProducts,
    loading,
    isStoreOpen,
    selectedProduct,
    userLocation,
    isLocationModalVisible,
    tempLocation,
    setTempLocation,
    setLocationModalVisible,
    deliveryCoords,
    handleSaveLocation,
    handleLocationSelect,
    handleAddToCart,
    openProductDetails,
    closeProductDetails,
    handleLogout,
    selectedCategoryId,
    setSelectedCategoryId,
    selectCategory,
    selectedSubName,
    setSelectedSubName,
    activeSubs,
    activeCategory,
    searchQuery,
    setSearchQuery,
    unratedOrder,
    isRatingModalVisible,
    setRatingModalVisible,
    rating,
    setRating,
    reviewText,
    setReviewText,
    handleSubmitRating,
    handleSkipRating,
    shopRating,
    ratingLoading,
    shopPhoneNumber,
    fetchingGpsLocation,
    handleUseGpsLocation,
    cityStores,
    isCityPickerVisible,
    savingCity,
    selectedCityId,
    handleSelectCity,
    openCityPicker,
    setCityPickerVisible,
  };
};
