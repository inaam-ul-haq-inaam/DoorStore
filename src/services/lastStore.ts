import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Buyer ne aakhri dafa jis store se order/address resolve kiya, us ka id.
 *
 * Chat ab per-store threads hain (`chats/{storeId}_{uid}`), is liye buyer ko
 * apna store pata hona chahiye. Sab se reliable source latest order ka
 * `store_id` hai; order se pehle (support chat) Home/Checkout ke resolve kiye
 * hue store ka id yahan cache hota hai.
 */

const KEY = '@last_store_id';

export const saveLastStoreId = async (storeId: string): Promise<void> => {
  const id = String(storeId || '').trim();
  if (!id) return;
  try {
    await AsyncStorage.setItem(KEY, id);
  } catch (error) {
    console.warn('[last-store] save failed:', (error as Error)?.message || error);
  }
};

export const getLastStoreId = async (): Promise<string | null> => {
  try {
    const stored = await AsyncStorage.getItem(KEY);
    return stored && stored.trim() ? stored.trim() : null;
  } catch {
    return null;
  }
};
