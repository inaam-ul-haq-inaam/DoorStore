import { useState, useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { AdminDrawerNavigationProp } from '../../../navigation/types';
import { firebaseDb } from '../../../services/firebase';
import { useAdminStore } from '../../../hooks/useAdminStore';

export interface ChatPreview {
  /** Chat doc id — `{storeId}_{customerUid}`. */
  chatId: string;
  customerId: string;
  /** Chat kis store ki hai (legacy docs me field se). */
  storeId: string | null;
  customerName: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadByAdmin: boolean;
}

/**
 * Chat doc id se store aur customer nikalo.
 * Naya format: `{storeId}_{uid}`; purana (legacy) doc id sirf `uid` tha.
 */
const parseChatDoc = (
  docId: string,
  data: Record<string, any>,
): Pick<ChatPreview, 'chatId' | 'customerId' | 'storeId'> => {
  const separator = docId.indexOf('_');
  if (separator > 0) {
    return {
      chatId: docId,
      storeId: docId.slice(0, separator),
      customerId: docId.slice(separator + 1),
    };
  }
  return {
    chatId: docId,
    storeId: typeof data.store_id === 'string' && data.store_id.trim() ? data.store_id.trim() : null,
    customerId: docId,
  };
};

export const useInboxController = () => {
  const navigation = useNavigation<AdminDrawerNavigationProp>();
  // Har store ki apni inbox — doosri city ke buyers ki chats yahan nahi aatin.
  const { storeId } = useAdminStore();
  const [chats, setChats] = useState<ChatPreview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const query = storeId
      ? firebaseDb.collection('chats').where('store_id', '==', storeId)
      : firebaseDb.collection('chats');

    const unsubscribe = query
      .orderBy('lastMessageAt', 'desc')
      .onSnapshot(snapshot => {
        const fetched: ChatPreview[] = snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            ...parseChatDoc(doc.id, data),
            customerName: data.customerName || 'Customer',
            lastMessage: data.lastMessage || '',
            lastMessageAt: data.lastMessageAt || '',
            unreadByAdmin: data.unreadByAdmin === true,
          };
        });
        setChats(fetched);
        setLoading(false);
      }, error => {
        console.error('Inbox error:', error);
        setLoading(false);
      });

    return () => unsubscribe();
  }, [storeId]);

  const openChat = (chat: ChatPreview) => {
    navigation.navigate('AdminChat', {
      customerId: chat.customerId,
      customerName: chat.customerName,
      ...(chat.storeId ? { storeId: chat.storeId } : {}),
    });
  };

  const handleGoBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  return { chats, loading, openChat, handleGoBack };
};
