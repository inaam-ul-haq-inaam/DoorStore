import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/firebase';

/**
 * Portal ka store scope — mobile app ke `useAdminStore` ka web version.
 *
 * `users/{uid}.store_id` store slug rakhta hai (`lahore`, `peshawar`). Portal
 * ke saare queries usi store tak limited hone chahiye, warna Lahore admin
 * Peshawar ke orders/chats/reviews dekh (aur badal) sakta hai.
 *
 * `store_id` na ho to owner/super admin — usay har store ka data dikhta hai.
 */
export const useStoreScope = () => {
  const [storeId, setStoreId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setReady(true);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        const raw = snap.exists() ? (snap.data() as any)?.store_id : null;
        setStoreId(typeof raw === 'string' && raw.trim() ? raw.trim() : null);
        setReady(true);
      },
      (e) => {
        console.warn('store scope snapshot error', e);
        setReady(true);
      },
    );
    return unsub;
  }, []);

  return { storeId, isSuperAdmin: !storeId, ready };
};

export default useStoreScope;
