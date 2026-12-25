import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseDb, firebaseAuth } from '../services/firebase';

export interface CustomerProfile {
  fullName?: string;
  address?: string;
}

export const useCustomerProfileCache = () => {
  const [profile, setProfile] = useState<CustomerProfile>({});

  const loadProfile = async () => {
    try {
      const stored = await AsyncStorage.getItem('@customer_profile');
      if (stored) {
        setProfile(JSON.parse(stored));
      }
    } catch (e) {
      console.log('Error loading customer profile from cache', e);
    }
  };

  const updateProfile = async (updates: Partial<CustomerProfile>) => {
    try {
      const newProfile = { ...profile, ...updates };
      await AsyncStorage.setItem('@customer_profile', JSON.stringify(newProfile));
      setProfile(newProfile);

      // Address ko Firestore me bhi mirror karo taake admin app ka
      // UserDetails screen ("User Information > Address") ye dikha sake.
      if (typeof updates.address === 'string') {
        const uid = firebaseAuth.currentUser?.uid;
        if (uid) {
          await firebaseDb.collection('users').doc(uid).set(
            { address: updates.address },
            { merge: true },
          );
        }
      }
    } catch (e) {
      console.log('Error saving customer profile to cache', e);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  return { profile, updateProfile, refreshProfile: loadProfile };
};
