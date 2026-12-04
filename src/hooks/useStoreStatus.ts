import { useState, useEffect } from 'react';
import { firebaseDb } from '../services/firebase';

/**
 * Store open/close status.
 *
 * - `storeId` diya ho to `stores/{storeId}.is_open` live (multi-city: Lahore
 *   band ho to Peshawar ka order block na ho).
 * - `storeId` na ho (store abhi resolve nahi hua) to legacy
 *   `settings/store_status` — single-store behaviour.
 */
export const useStoreStatus = (
  initialState: boolean = true,
  storeId?: string | null,
) => {
  const [isStoreOpen, setIsStoreOpen] = useState(initialState);

  useEffect(() => {
    if (storeId) {
      return firebaseDb
        .collection('stores')
        .doc(storeId)
        .onSnapshot((doc) => {
          const value = doc.data()?.is_open;
          if (doc.exists() && typeof value === 'boolean') {
            setIsStoreOpen(value);
          }
        });
    }

    return firebaseDb
      .collection('settings')
      .doc('store_status')
      .onSnapshot((doc) => {
        if (doc.exists()) {
          setIsStoreOpen(doc.data()?.is_open ?? true);
        }
      });
  }, [storeId]);

  return { isStoreOpen, setIsStoreOpen };
};
