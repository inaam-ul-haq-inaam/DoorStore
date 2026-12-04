import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { firebaseDb, firebaseAuth } from '../../../services/firebase';
import { readDeliveryConfig, writeDeliveryConfig } from '../../../services/deliveryConfig';
import { getStore, updateStore } from '../../../services/stores';
import { useAdminStore } from '../../../hooks/useAdminStore';

export const useDeliverySettingsController = () => {
  const navigation = useNavigation();
  // Fees usi store ke doc par jati hain jiska admin logged in hai — Lahore ka
  // admin Peshawar ki delivery fee nahi badal sakta.
  const { storeId } = useAdminStore();
  const [baseFee, setBaseFee] = useState('0');
  const [perKmFee, setPerKmFee] = useState('0');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        if (storeId) {
          const store = await getStore(storeId, { forceRefresh: true });
          if (store) {
            setBaseFee(String(store.delivery.base_fee ?? 0));
            setPerKmFee(String(store.delivery.per_km_fee ?? 0));
            return;
          }
        }

        // Fallback: store_id na ho ya store doc missing (legacy single shop).
        const config = await readDeliveryConfig();
        if (config.settings) {
          setBaseFee(config.settings.base_fee.toString());
          setPerKmFee(config.settings.per_km_fee.toString());
          return;
        }

        const user = firebaseAuth.currentUser;
        if (!user) return;

        const doc = await firebaseDb.collection('users').doc(user.uid).get();
        if (doc.exists()) {
          const data = doc.data();
          if (data?.delivery_settings) {
            setBaseFee(data.delivery_settings.base_fee?.toString() || '0');
            setPerKmFee(data.delivery_settings.per_km_fee?.toString() || '0');
          }
        }
      } catch (error) {
        console.error('Error fetching delivery settings', error);
      } finally {
        setFetching(false);
      }
    };
    fetchSettings();
  }, [storeId]);

  const handleSave = async () => {
    if (isNaN(Number(baseFee)) || isNaN(Number(perKmFee))) {
      Alert.alert('Validation Error', 'Please enter valid numbers for the fees.');
      return;
    }

    setLoading(true);
    try {
      const deliverySettings = {
        base_fee: Number(baseFee),
        per_km_fee: Number(perKmFee),
      };

      if (storeId) {
        // Store doc customer app ki fee calculation ka source hai.
        const store = await getStore(storeId, { forceRefresh: true });
        await updateStore(storeId, {
          delivery: { ...(store?.delivery ?? { base_fee: 0, per_km_fee: 0 }), ...deliverySettings },
        });
      } else {
        const user = firebaseAuth.currentUser;
        if (user) {
          await firebaseDb.collection('users').doc(user.uid).set({
            delivery_settings: deliverySettings,
          }, { merge: true });
        }

        // Legacy shared doc (sirf tab chalta hai jab koi store assign nahi).
        await writeDeliveryConfig({ delivery_settings: deliverySettings });
      }

      Alert.alert('Success', 'Delivery settings saved successfully!');
      if (navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (error) {
      console.error('Error saving delivery settings', error);
      Alert.alert('Error', 'Failed to save settings.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  return {
    baseFee,
    setBaseFee,
    perKmFee,
    setPerKmFee,
    loading,
    fetching,
    handleSave,
    handleGoBack
  };
};
