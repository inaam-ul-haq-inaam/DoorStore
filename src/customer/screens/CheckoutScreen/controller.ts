import { useState, useEffect, useCallback } from 'react';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { CustomerStackParamList, CustomerStackNavigationProp } from '../../../navigation/types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseDb, firebaseAuth } from '../../../services/firebase';
import { useCart } from '../../../context/CartContext';
import { useCustomerProfileCache } from '../../../hooks/useCustomerProfileCache';
import { useAuth } from '../../../context/AuthContext';
import { normalizePhone } from '../../../utils/phoneUtils';
import { notifyStaffOfNewOrder } from '../../../services/orderNotification';
import { resolveDelivery } from '../../../services/deliveryRouting';
import { saveLastStoreId } from '../../../services/lastStore';
import { buildOrderSections, orderCategories } from '../../../constants/orderFlow';
import { getStore, Store } from '../../../services/stores';
import { GEOAPIFY_API_KEY } from '@env';
import { Alert, PermissionsAndroid, Platform } from 'react-native';
import Geolocation from 'react-native-geolocation-service';

export const useCheckoutController = () => {
  const navigation = useNavigation<CustomerStackNavigationProp>();
  const route = useRoute<RouteProp<CustomerStackParamList, 'Checkout'>>();
  const { cartItems, total: subTotal, clearCart } = useCart();

  // Delivery fee & distance — initially from route params (GPS-based),
  // but updated when user picks a location from autocomplete.
  const [deliveryFee, setDeliveryFee] = useState(route.params?.deliveryFee || 0);
  const [distance, setDistance] = useState(route.params?.distance || 0);
  const [deliveryFeePending, setDeliveryFeePending] = useState(route.params?.deliveryFeePending ?? false);
  const [recalculating, setRecalculating] = useState(false);
  const [calculationError, setCalculationError] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState<string | null>(null);

  // Order kis store par jayega — Cart se aaya storeId (cached), ya address
  // select karne par resolve hota hai. `null` sirf legacy mode me allowed hai.
  const [store, setStore] = useState<Store | null>(null);
  const [legacyMode, setLegacyMode] = useState(false);

  const [fullName, setFullName] = useState('');
  const [address, setAddress] = useState('');
  const [deliveryLat, setDeliveryLat] = useState<number | null>(route.params?.latitude ?? null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(route.params?.longitude ?? null);
  const [lastSelectedLocation, setLastSelectedLocation] = useState<{ lat: number; lng: number; address: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBillModalVisible, setBillModalVisible] = useState(false);
  const [fetchingGps, setFetchingGps] = useState(false);
  const [isMapModalVisible, setMapModalVisible] = useState(false);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);

  const grandTotal = subTotal + deliveryFee;

  const { profile } = useCustomerProfileCache();
  const { userProfile } = useAuth();

  // Buyer ka selected city — order routing ko is city tak lock karne ke liye.
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem('@selected_city_id')
      .then((id) => {
        if (!cancelled) setSelectedCityId(id);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Buyer ka selected city — order routing ko is city tak lock karne ke liye.
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem('@selected_city_id')
      .then((id) => {
        if (!cancelled) setSelectedCityId(id);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (profile.fullName) setFullName(profile.fullName);
    if (profile.address) {
      setAddress(profile.address);
      // If we don't have GPS coords from cart, profile address must be confirmed via autocomplete
      if (!route.params?.latitude || !route.params?.longitude) {
        setDeliveryLat(null);
        setDeliveryLng(null);
      }
    }
  }, [profile, route.params?.latitude, route.params?.longitude]);

  // Cart ne store resolve kar liya tha — cached doc se stamping ke liye utha lo.
  useEffect(() => {
    const storeId = route.params?.storeId;
    if (storeId) {
      let cancelled = false;
      getStore(storeId).then((resolved) => {
        if (cancelled || !resolved) return;
        setStore(resolved);
        void saveLastStoreId(resolved.id);
      });
      return () => {
        cancelled = true;
      };
    }

    // Cart se store nahi aya — buyer ka selected city store use karo, taake
    // city selection ka effect order routing par bhi pade.
    let cancelled = false;
    AsyncStorage.getItem('@selected_city_id')
      .then((cityId) => {
        if (cancelled || !cityId) return;
        return getStore(cityId);
      })
      .then((resolved) => {
        if (cancelled || !resolved) return;
        setStore(resolved);
        void saveLastStoreId(resolved.id);
        // Delivery coords missing hon to selected city store ka location prefill.
        setDeliveryLat((prev) => (prev === null ? resolved.latitude : prev));
        setDeliveryLng((prev) => (prev === null ? resolved.longitude : prev));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params?.storeId]);

  /**
   * Address select hone par: nearest deliverable store dhundo, us store ki
   * config se fee calculate karo, aur store na mile to order block karo.
   */
  const handleLocationSelect = useCallback(async (lat: number, lng: number, formattedAddress: string) => {
    setAddress(formattedAddress);
    setDeliveryLat(lat);
    setDeliveryLng(lng);
    setLastSelectedLocation({ lat, lng, address: formattedAddress });
    setRecalculating(true);
    setCalculationError(null);
    setServiceError(null);

    try {
      const resolution = await resolveDelivery(lat, lng);

      if (resolution.status === 'ok') {
        // Selected city lock: address dusre city ka store resolve kare to order
        // block karo, warna selected city admin ko order nahi jayega.
        if (
          selectedCityId &&
          resolution.store &&
          resolution.store.id !== selectedCityId
        ) {
          setStore(null);
          setLegacyMode(false);
          setDeliveryFee(0);
          setDeliveryFeePending(false);
          const msg = `Aap ka selected city "${selectedCityId}" hai, magar ye address "${resolution.store.city}" store ka hai. City change karo ya selected city ka address choose karo.`;
          setServiceError(msg);
          Alert.alert('City Mismatch', msg);
          setRecalculating(false);
          return;
        }

        setDistance(resolution.distanceKm);
        setDeliveryFee(resolution.deliveryFee);
        setDeliveryFeePending(false);
        setStore(resolution.store);
        if (resolution.store) void saveLastStoreId(resolution.store.id);
        setLegacyMode(resolution.store === null);
        setCalculationError(null);
        setServiceError(null);
        return;
      }

      if (resolution.status === 'out_of_area') {
        const nearest = resolution.nearest;
        setStore(null);
        setLegacyMode(false);
        setDeliveryFee(0);
        setDeliveryFeePending(false);
        setDistance(nearest?.distanceKm ?? 0);

        const message = nearest
          ? `Aap ka address ${nearest.store.city} store se ${nearest.distanceKm.toFixed(
              1,
            )} km door hai, magar hamari delivery limit ${nearest.store.radius_km} km hai. Is address par order nahi ho sakta.`
          : 'Is address par hum abhi deliver nahi karte.';

        setServiceError(message);
        Alert.alert('Delivery Not Available', message);
        return;
      }

      // status === 'error'
      setStore(null);
      setLegacyMode(false);
      setDeliveryFee(0);
      setDeliveryFeePending(false);
      setServiceError(null);
      setCalculationError(resolution.message);
      Alert.alert('Please Check Your Internet', resolution.message);
    } catch (error: any) {
      console.error('Error recalculating delivery fee:', error);
      setStore(null);
      setLegacyMode(false);
      setDeliveryFee(0);
      setCalculationError(
        'Slow internet: Could not calculate delivery charges. Please check your internet connection and re-select your address.',
      );
      Alert.alert(
        'Please Check Your Internet',
        'Could not calculate delivery charges due to slow or weak internet. Please check your internet connection and tap on your address to try again.',
      );
    } finally {
      setRecalculating(false);
    }
  }, [selectedCityId]);

  const handleAddressTextChange = (text: string) => {
    setAddress(text);
    // Unset coords if user manually types — they must select from autocomplete suggestions
    setDeliveryLat(null);
    setDeliveryLng(null);
    setCalculationError(null);
    setServiceError(null);
    setStore(null);
    setLegacyMode(false);
  };

  const retryRecalculate = () => {
    if (lastSelectedLocation) {
      handleLocationSelect(lastSelectedLocation.lat, lastSelectedLocation.lng, lastSelectedLocation.address);
    } else if (deliveryLat && deliveryLng) {
      handleLocationSelect(deliveryLat, deliveryLng, address);
    } else {
      Alert.alert('Select Address', 'Please select your address from the search suggestions or use GPS.');
    }
  };

  /**
   * Auto-detect location via device GPS
   */
  const handleUseCurrentLocation = async () => {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'Location Permission',
          message: 'DoorStore needs access to your location to set accurate delivery address and charges.',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        },
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('Permission Denied', 'Location permission is required to detect your location automatically.');
        return;
      }
    }

    setFetchingGps(true);
    Geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `https://api.geoapify.com/v1/geocode/reverse?lat=${latitude}&lon=${longitude}&apiKey=${GEOAPIFY_API_KEY}&format=json`,
          );
          let detectedAddress = 'Current Location, Pakistan';
          if (res.ok) {
            const data: any = await res.json();
            const first = data.results && data.results[0];
            if (first) {
              const parts = [
                first.street || first.road || first.name,
                first.suburb || first.neighbourhood || first.district,
                first.city || first.county || first.state,
              ].filter(Boolean);

              if (parts.length > 0) {
                detectedAddress = parts.join(', ');
              } else if (first.formatted) {
                detectedAddress = first.formatted;
              }
            }
          }
          await handleLocationSelect(latitude, longitude, detectedAddress);
        } catch {
          await handleLocationSelect(latitude, longitude, 'Current Location, Pakistan');
        } finally {
          setFetchingGps(false);
        }
      },
      (err) => {
        console.warn('GPS error:', err);
        setFetchingGps(false);
        Alert.alert('GPS Error', 'Could not detect your location. Please ensure Location/GPS is turned ON in your device settings.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  };

  /**
   * Confirms location adjusted on the Leaflet map modal
   */
  const handleMapLocationConfirm = async (lat: number, lng: number, formattedAddress: string) => {
    await handleLocationSelect(lat, lng, formattedAddress);
  };

  const handlePlaceOrderClick = () => {
    if (!fullName.trim() || !address.trim()) {
      Alert.alert('Incomplete Details', 'Please enter your Name and Address.');
      return;
    }

    // Must have coordinates verified from autocomplete / GPS
    if (!deliveryLat || !deliveryLng) {
      Alert.alert(
        'Address Selection Required',
        'Please search and select your complete delivery address from the suggestions so that accurate delivery charges can be applied.',
      );
      return;
    }

    if (recalculating) {
      Alert.alert('Please Wait', 'Delivery charges are being calculated...');
      return;
    }

    // Address kisi active store ke service area se bahar — order block.
    if (serviceError) {
      Alert.alert('Delivery Not Available', serviceError);
      return;
    }

    if (calculationError) {
      Alert.alert(
        'Please Check Your Internet',
        'Delivery charges could not be calculated due to slow or weak internet. Please check your internet connection and tap on your address to recalculate.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Retry', onPress: retryRecalculate },
        ],
      );
      return;
    }

    // Store resolve nahi hua (aur legacy mode bhi nahi) — order par store_id
    // stamp nahi ho sakta, is liye address dobara select karwao.
    if (!store && !legacyMode) {
      Alert.alert('Address Selection Required', 'Please select your delivery address again so we can route your order to the right store.');
      return;
    }

    // Fee confirm nahi hui (pending) to order na jaye — warna order
    // `delivery_fee: 0` ke saath chala jata hai jabke buyer ko "shop will
    // confirm" dikhaya gaya tha.
    if (deliveryFeePending) {
      Alert.alert(
        'Delivery Charges Pending',
        'Delivery charges are not confirmed yet. Please select your delivery address again so we can confirm them.',
      );
      return;
    }

    if (cartItems.length === 0) {
      Alert.alert('Empty Cart', 'Your cart is empty.');
      return;
    }

    const user = firebaseAuth.currentUser;
    if (!user) {
      Alert.alert('Auth Error', 'You must be logged in to place an order.');
      return;
    }

    setBillModalVisible(true);
  };

  const confirmOrder = async () => {
    const user = firebaseAuth.currentUser;
    if (!user) return;

    // Defence in depth — modal khula reh gaya ho to bhi undeliverable order na jaye.
    if (serviceError) {
      setBillModalVisible(false);
      Alert.alert('Delivery Not Available', serviceError);
      return;
    }

    if (!store && !legacyMode) {
      setBillModalVisible(false);
      Alert.alert('Address Selection Required', 'Please select your delivery address again so we can route your order to the right store.');
      return;
    }

    if (deliveryFeePending) {
      setBillModalVisible(false);
      Alert.alert(
        'Delivery Charges Pending',
        'Delivery charges are not confirmed yet. Please select your delivery address again so we can confirm them.',
      );
      return;
    }

    setIsSubmitting(true);

    try {
      // Selected city lock: agar store missing ho to selected city store load karo.
      let effectiveStore = store;
      if (selectedCityId && !effectiveStore) {
        try {
          effectiveStore = await getStore(selectedCityId);
          if (effectiveStore) {
            setStore(effectiveStore);
            void saveLastStoreId(effectiveStore.id);
          }
        } catch {
          effectiveStore = null;
        }
      }

      // Selected city set hai magar store resolve nahi hua — order block.
      if (selectedCityId && !effectiveStore && !legacyMode) {
        setBillModalVisible(false);
        setIsSubmitting(false);
        Alert.alert('Address Selection Required', 'Please select your delivery address again so we can route your order to the right store.');
        return;
      }

      // Selected city ke against mismatch ho to order block.
      if (selectedCityId && effectiveStore && effectiveStore.id !== selectedCityId) {
        setBillModalVisible(false);
        setIsSubmitting(false);
        Alert.alert('City Mismatch', 'Selected city aur delivery address ka store match nahi kar raha. City change karo ya selected city ka address choose karo.');
        return;
      }

      // Profile cache ko merge karke update karo (dusre keys na udayein) aur
      // address Firestore `users/{uid}.address` mein bhi bhejo — admin app ka
      // UserDetails screen wahi parhta hai.
      try {
        const stored = await AsyncStorage.getItem('@customer_profile');
        const cached = stored ? JSON.parse(stored) : {};
        cached.fullName = fullName.trim();
        cached.address = address.trim();
        await AsyncStorage.setItem('@customer_profile', JSON.stringify(cached));
      } catch (e) {
        console.log('Error saving customer profile', e);
      }
      try {
        await firebaseDb.collection('users').doc(user.uid).set(
          { address: address.trim() },
          { merge: true },
        );
      } catch (e) {
        console.log('Error saving address to user profile', e);
      }

      const orderData = {
        customer_id: user.uid,
        customer_name: fullName.trim(),
        customer_phone: normalizePhone(userProfile?.phone || user.phoneNumber) || 'Unknown',
        delivery_address: address.trim(),
        delivery_lat: deliveryLat,
        delivery_lng: deliveryLng,
        items: cartItems,
        total_amount: grandTotal,
        totalAmount: grandTotal,
        delivery_fee: deliveryFee,
        distance_km: distance,
        status: 'incoming',
        created_at: new Date().toISOString(),
        payment_method: 'COD',
        // Order Manager flow (Phase 1): order pehle manager ke paas jata hai,
        // seller ko direct nahi. Sections batate hain kaunsa hissa kis
        // category (Sabzi / Fruit / Gosht) ka hai.
        payment_type: 'cod' as const,
        order_categories: orderCategories(cartItems),
        order_sections: buildOrderSections(cartItems),
        is_rated: false,
        // Order routing: kis store/city ka order hai (Step 5+ admin scoping
        // aur Step 6 per-store notifications isi par depend karte hain).
        ...(effectiveStore
          ? {
              store_id: effectiveStore.id,
              store_name: effectiveStore.name,
              store_city: effectiveStore.city,
              store_phone: effectiveStore.phone || effectiveStore.whatsapp || null,
            }
          : {}),
      };

      const newOrderRef = firebaseDb.collection('orders').doc();

      const firestorePromise = newOrderRef.set(orderData);
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Timeout connecting to server. Please check your internet.')), 10000);
      });

      // 10s timeout sirf user ko feedback deta hai — Firestore write cancel
      // nahi hoti. Timeout par doc check karo: agar order likha ja chuka hai
      // to usay success maano, warna retry duplicate order bana deta tha.
      let orderSaved = false;
      try {
        await Promise.race([firestorePromise, timeoutPromise]);
        orderSaved = true;
      } catch (error) {
        const snap = await newOrderRef.get().catch(() => null);
        if (snap?.exists) {
          orderSaved = true;
        } else {
          throw error;
        }
      }
      if (!orderSaved) {
        throw new Error('Order could not be saved. Please try again.');
      }

      // Order save ho chuka — sirf USI store ke staff (admin/shopkeeper)
      // devices ko push bhejo (DoorStore backend via Vercel). Fire-and-forget:
      // notification network delay order success screen ko block nahi karega.
      notifyStaffOfNewOrder(newOrderRef.id, effectiveStore?.id);

      clearCart();
      setBillModalVisible(false);
      setIsSubmitting(false);
      navigation.navigate('OrderSuccess', { orderId: newOrderRef.id });
    } catch (error: any) {
      console.error('Order placement error:', error);
      Alert.alert('Error', error.message || 'Failed to place order. Please check your internet and try again.');
      setIsSubmitting(false);
      setBillModalVisible(false);
    }
  };

  const handleGoBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  return {
    fullName,
    setFullName,
    phone: '',
    setPhone: () => {},
    address,
    setAddress,
    handleAddressTextChange,
    city: '',
    setCity: () => {},
    paymentMethod: 'COD',
    setPaymentMethod: () => {},
    isSubmitting,
    isBillModalVisible,
    setBillModalVisible,
    subTotal,
    deliveryFee,
    deliveryFeePending,
    recalculating,
    calculationError,
    serviceError,
    store,
    storeName: store?.name ?? '',
    retryRecalculate,
    deliveryLat,
    deliveryLng,
    grandTotal,
    cartItems,
    handlePlaceOrderClick,
    handleLocationSelect,
    confirmOrder,
    handleGoBack,
    fetchingGps,
    handleUseCurrentLocation,
    isMapModalVisible,
    setMapModalVisible,
    handleMapLocationConfirm,
  };
};
