import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import { AdminDrawerParamList, AdminDrawerNavigationProp } from '../../../navigation/types';
import { useChat, Message } from '../../../hooks/useChat';
import { useAdminStore } from '../../../hooks/useAdminStore';

export type { Message };

type AdminChatRouteProp = RouteProp<AdminDrawerParamList, 'AdminChat'>;

export const useAdminChatController = () => {
  const navigation = useNavigation<AdminDrawerNavigationProp>();
  const route = useRoute<AdminChatRouteProp>();
  const { customerId, customerName, storeId: routeStoreId } = route.params;
  const { storeId: adminStoreId } = useAdminStore();

  // Per-store thread (Step 7): `{storeId}_{customerUid}`. Inbox row ka store
  // pehle, warna logged-in admin ka apna store. Store hi na ho (legacy
  // single-store setup) to purana doc id.
  const storeId = routeStoreId || adminStoreId || null;
  const chatId = storeId ? `${storeId}_${customerId}` : customerId;

  const {
    messages,
    loading,
    inputText,
    setInputText,
    handleSend,
    flatListRef,
  } = useChat({
    chatId,
    currentUserId: 'admin',
    currentUserName: 'Shop',
    isAdmin: true,
    onOpenPayload: { unreadByAdmin: false },
    onSendParentPayload: {
      unreadByAdmin: false,
      ...(storeId ? { store_id: storeId } : {}),
    },
  });

  const handleGoBack = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  return {
    messages,
    loading,
    inputText,
    setInputText,
    handleSend,
    handleGoBack,
    customerName,
    chatId,
    flatListRef,
  };
};
