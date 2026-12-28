import { useState } from 'react';
import { firebaseDb } from '../../../services/firebase';
import firestore from '@react-native-firebase/firestore';

// Ek phone number ek ghante me sirf 3 baar request bhej sakta hai.
// Firestore rule bhi yahi limit check karta hai.
const MAX_REQUESTS_PER_HOUR = 3;
const HOUR_MS = 60 * 60 * 1000;

export const useForgotPasswordController = () => {
  const [phonePart1, setPhonePart1] = useState('');
  const [phonePart2, setPhonePart2] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState('');

  const handlePart1Change = (text: string) => {
    setPhonePart1(text.replace(/[^0-9]/g, '').slice(0, 3));
    setError('');
  };

  const handlePart2Change = (text: string) => {
    setPhonePart2(text.replace(/[^0-9]/g, '').slice(0, 7));
    setError('');
  };

  const isFormValid = phonePart1.length === 3 && phonePart2.length === 7;

  const handleSend = async () => {
    if (!isFormValid) {
      setError('Please enter a valid 10-digit phone number');
      return;
    }
    setLoading(true);
    setError('');
    try {
      // Doc id = phone digits (923020548644) — ek phone ke liye ek hi doc.
      // Admin portal ye request dekhta hai aur naya password WhatsApp par bhejta hai.
      const digits = `92${phonePart1}${phonePart2}`;
      const ref = firebaseDb.collection('password_reset_requests').doc(digits);
      const snap = await ref.get();

      if (!snap.exists()) {
        await ref.set({
          phone: `+${digits}`,
          status: 'pending',
          attempts: 1,
          window_start: firestore.FieldValue.serverTimestamp(),
          created_at: firestore.FieldValue.serverTimestamp(),
        });
        setNotice('Request sent. Admin will send you a new password on WhatsApp soon.');
        setSent(true);
        return;
      }

      const data = snap.data() as any;
      if (data?.status === 'pending') {
        setNotice('Your request is already sent. Admin will send you a new password on WhatsApp soon.');
        setSent(true);
        return;
      }

      const windowStart = data?.window_start?.toDate
        ? data.window_start.toDate().getTime()
        : 0;
      const attempts = Number(data?.attempts ?? 0);
      const windowActive = Date.now() < windowStart + HOUR_MS;

      if (windowActive && attempts >= MAX_REQUESTS_PER_HOUR) {
        setError('Too many requests from this number. Please try again in an hour.');
        return;
      }

      await ref.update({
        status: 'pending',
        attempts: windowActive ? attempts + 1 : 1,
        window_start: windowActive ? data.window_start : firestore.FieldValue.serverTimestamp(),
        created_at: firestore.FieldValue.serverTimestamp(),
      });
      setNotice('Request sent. Admin will send you a new password on WhatsApp soon.');
      setSent(true);
    } catch (e: any) {
      console.log('RESET REQUEST ERROR:', e?.code, e?.message);
      setError('Request could not be sent. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return {
    phonePart1,
    handlePart1Change,
    phonePart2,
    handlePart2Change,
    loading,
    error,
    sent,
    notice,
    isFormValid,
    handleSend,
  };
};
