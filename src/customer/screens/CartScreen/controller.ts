import { useState, useEffect, useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import { CustomerStackNavigationProp } from '../../../navigation/types';
import { useCart } from '../../../context/CartContext';
import { PermissionsAndroid, Platform, Alert } from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import { resolveDelivery } from '../../../services/deliveryRouting';

const ERROR_TITLE_INTERNET = 'Slow Internet Connection';
const ERROR_TITLE_UNAVAILABLE = 'Delivery Not Available';

const requestLocationPermission = async () => {
  if (Platform.OS === 'android') {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'Location Permission',
        message: 'We need your location to calculate the delivery fee.',
        buttonNeutral: 'Ask Me Later',
        buttonNegative: 'Cancel',
        buttonPositive: 'OK',
      },
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  }
  return true;
};

export const useCartController = () => {
  const navigation = useNavigation<CustomerStackNavigationProp>();
  const {
    cartItems,
    subTotal,
    increaseQuantity: handleIncrease,
    decreaseQuantity: handleDecrease,
  } = useCart();

  const [calculatingFee, setCalculatingFee] = useState(true);
  const [dynamicDeliveryFee, setDynamicDeliveryFee] = useState(0);
  const [distance, setDistance] = useState(0);
  const [shopAddress, setShopAddress] = useState('');
  const [storeId, setStoreId] = useState<string | null>(null);
  const [storeName, setStoreName] = useState('');
  const [feeError, setFeeError] = useState<string | null>(null);
  const [feeErrorTitle, setFeeErrorTitle] = useState(ERROR_TITLE_INTERNET);
  const [canRetryFee, setCanRetryFee] = useState(true);
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  const calculateFee = useCallback(async (isMounted = true) => {
    setCalculatingFee(true);
    setFeeError(null);
    setFeeErrorTitle(ERROR_TITLE_INTERNET);
    setCanRetryFee(true);
    setStoreId(null);
    setStoreName('');

    try {
      const hasPermission = await requestLocationPermission();
      if (!hasPermission) {
        if (isMounted) {
          Alert.alert('Permission Required', 'Location permission is required to calculate accurate delivery charges.');
          setFeeError('Location permission denied. Cannot calculate distance.');
          setCanRetryFee(false);
          setDynamicDeliveryFee(0);
          setCalculatingFee(false);
        }
        return;
      }

      Geolocation.getCurrentPosition(
        async (position) => {
          if (!isMounted) return;
          const { latitude, longitude } = position.coords;
          setUserCoords({ latitude, longitude });

          try {
            const resolution = await resolveDelivery(latitude, longitude);
            if (!isMounted) return;

            if (resolution.status === 'ok') {
              setDistance(resolution.distanceKm);
              setDynamicDeliveryFee(resolution.deliveryFee);
              setShopAddress(resolution.shopAddress || '');
              setStoreId(resolution.store?.id ?? null);
              setStoreName(resolution.store?.name ?? '');
              setFeeError(null);
            } else if (resolution.status === 'out_of_area') {
              const nearest = resolution.nearest;
              setDynamicDeliveryFee(0);
              setDistance(nearest?.distanceKm ?? 0);
              setShopAddress(nearest?.store.address ?? '');
              setStoreName(nearest?.store.name ?? '');
              setFeeErrorTitle(ERROR_TITLE_UNAVAILABLE);
              setCanRetryFee(false);
              setFeeError(
                nearest
                  ? `Aap ka address ${nearest.store.city} store se ${nearest.distanceKm.toFixed(
                      1,
                    )} km door hai. Delivery limit ${nearest.store.radius_km} km hai — is address par order nahi ho sakta.`
                  : 'Is address par hum abhi deliver nahi karte.',
              );
            } else {
              setDynamicDeliveryFee(0);
              setFeeError(resolution.message);
            }
          } catch (error: any) {
            console.error('Error calculating dynamic delivery fee', error);
            if (isMounted) {
              setFeeError('Slow internet: Could not calculate delivery charges. Please check your internet connection.');
              setDynamicDeliveryFee(0);
            }
          } finally {
            if (isMounted) setCalculatingFee(false);
          }
        },
        (error) => {
          console.error('GPS error', error);
          if (isMounted) {
            setFeeError('Could not get your location. Please turn on GPS and check internet.');
            setCanRetryFee(true);
            setDynamicDeliveryFee(0);
            setCalculatingFee(false);
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
      );
    } catch (err: any) {
      console.error('resolveDelivery failed', err);
      if (isMounted) {
        setFeeError('Slow internet: Could not fetch delivery settings.');
        setDynamicDeliveryFee(0);
        setCalculatingFee(false);
      }
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    if (cartItems.length > 0) {
      calculateFee(isMounted);
    } else {
      setCalculatingFee(false);
      setDynamicDeliveryFee(0);
      setFeeError(null);
      setStoreId(null);
      setStoreName('');
    }

    return () => {
      isMounted = false;
    };
  }, [cartItems.length, calculateFee]);

  const retryFetchFee = () => {
    calculateFee(true);
  };

  const handleCheckout = () => {
    if (calculatingFee) {
      Alert.alert('Please Wait', 'Calculating delivery charges...');
      return;
    }

    if (feeError) {
      Alert.alert(
        feeErrorTitle,
        canRetryFee
          ? 'Delivery charges could not be calculated due to slow or weak internet. Please check your internet connection and tap Retry.'
          : feeError,
        canRetryFee
          ? [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Retry', onPress: retryFetchFee },
            ]
          : [{ text: 'OK' }],
      );
      return;
    }

    navigation.navigate('Checkout', {
      deliveryFee: dynamicDeliveryFee,
      distance,
      deliveryFeePending,
      latitude: userCoords?.latitude,
      longitude: userCoords?.longitude,
      storeId: storeId ?? undefined,
    });
  };

  const handleGoBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs', { screen: 'Home' });
    }
  };

  const grandTotal = subTotal + dynamicDeliveryFee;
  // Fee hamesha store ki config se resolve hoti hai, is liye `0` ka matlab ab
  // genuinely FREE delivery hai — pehle isay "Shop will confirm" samajh liya
  // jata tha aur order `delivery_fee: 0` ke saath chala jata tha. Agar future
  // me fee unknown ho to checkout is flag par order block karta hai.
  const deliveryFeePending = false;

  return {
    cartItems,
    subTotal,
    dynamicDeliveryFee,
    grandTotal,
    calculatingFee,
    deliveryFeePending,
    feeError,
    feeErrorTitle,
    canRetryFee,
    distance,
    shopAddress,
    storeId,
    storeName,
    handleIncrease,
    handleDecrease,
    handleCheckout,
    retryFetchFee,
    handleGoBack,
  };
};
