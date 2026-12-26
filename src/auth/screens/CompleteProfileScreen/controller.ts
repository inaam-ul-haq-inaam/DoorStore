import { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { firebaseDb } from '../../../services/firebase';
import firestore from '@react-native-firebase/firestore';

export const useCompleteProfileController = () => {
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { user, refreshProfile } = useAuth();

  const handleSaveProfile = async () => {
    if (!fullName.trim()) {
      setError('Full Name is required');
      return;
    }
    if (!user) return;

    setLoading(true);
    setError('');
    try {
      const userRef = firebaseDb.collection('users').doc(user.uid);
      const existing = await userRef.get();

      // Existing doc ka role nahi chhedte — firestore rule role change block
      // karta hai. Naye doc par hi role set hota hai.
      const profileData: Record<string, unknown> = {
        full_name: fullName.trim(),
      };
      // Phone auth me phoneNumber hota hai. Email/password auth me null hota
      // hai, is liye phone key omit karte hain (undefined Firestore reject karta hai).
      if (user.phoneNumber) {
        profileData.phone = user.phoneNumber;
      }
      if (!existing.exists()) {
        profileData.role = 'buyer';
        profileData.created_at = firestore.FieldValue.serverTimestamp();
      }

      await userRef.set(profileData, { merge: true });

      await refreshProfile();
    } catch (e: any) {
      setError(e.message || 'Failed to save profile');
    } finally {
      setLoading(false);
    }
  };

  return {
    fullName,
    setFullName,
    loading,
    error,
    handleSaveProfile,
  };
};
