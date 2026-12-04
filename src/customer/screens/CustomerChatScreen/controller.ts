import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { CustomerStackNavigationProp } from '../../../navigation/types';
import { firebaseAuth, firebaseDb } from '../../../services/firebase';
import { useAuth } from '../../../context/AuthContext';
import { useChat, Message } from '../../../hooks/useChat';
import { getActiveStores } from '../../../services/stores';
import { getLastStoreId } from '../../../services/lastStore';

export type { Message };

/** Chat doc id — multi-city: `{storeId}_{customerUid}`. */
export const buildChatId = (storeId: string | null, uid: string): string =>
  storeId ? `${storeId}_${uid}` : uid;

export const useCustomerChatController = () => {
  const navigation = useNavigation<CustomerStackNavigationProp>();
  const { userProfile } = useAuth();
  const user = firebaseAuth.currentUser;
  const uid = user?.uid ?? '';

  const currentUserName = userProfile?.full_name || 'Customer';

  // Chat kis store ki inbox me jayegi (per-store thread — Step 7).
  // Order: latest order ka store → last resolved store → pehla active store.
  const [chatStoreId, setChatStoreId] = useState<string | null>(null);
  const [storeResolved, setStoreResolved] = useState(false);

  useEffect(() => {
    if (!uid) {
      setStoreResolved(true);
      return;
    }
    let cancelled = false;

    const finish = (storeId: string | null) => {
      if (cancelled) return;
      setChatStoreId(storeId);
      setStoreResolved(true);
    };

    (async () => {
      try {
        const snapshot = await firebaseDb
          .collection('orders')
          .where('customer_id', '==', uid)
          .limit(20)
          .get();

        const withStore = snapshot.docs.find(doc => {
          const value = doc.data().store_id;
          return typeof value === 'string' && value.trim().length > 0;
        });
        if (withStore) {
          finish(String(withStore.data().store_id).trim());
          return;
        }
      } catch (error) {
        console.warn('Chat store (orders) resolve failed:', error);
      }

      const lastStore = await getLastStoreId();
      if (lastStore) {
        finish(lastStore);
        return;
      }

      const stores = await getActiveStores();
      finish(stores[0]?.id ?? null);
    })();

    return () => {
      cancelled = true;
    };
  }, [uid]);

  const chatId = storeResolved ? buildChatId(chatStoreId, uid) : '';

  const {
    messages,
    loading,
    inputText,
    setInputText,
    handleSend,
    flatListRef,
  } = useChat({
    chatId,
    currentUserId: uid,
    currentUserName,
    isAdmin: false,
    onSendParentPayload: {
      customerId: uid,
      customerName: currentUserName,
      unreadByAdmin: true,
      ...(chatStoreId ? { store_id: chatStoreId } : {}),
    },
  });

  const handleGoBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  return {
    messages,
    loading: storeResolved ? loading : true,
    inputText,
    setInputText,
    handleSend,
    handleGoBack,
    chatId,
    currentUserId: uid,
    flatListRef,
  };
};
