import { useAuth } from '../context/AuthContext';

/**
 * Admin app ka store scope.
 *
 * `users/{uid}.store_id` store slug rakhta hai (`lahore`, `peshawar`). Admin
 * app ke queries usi store tak limited hote hain, is liye Lahore ka admin
 * Peshawar ka order, status ya fee nahi chhoo sakta.
 *
 * `store_id` na ho to account owner/super admin maana jata hai — usay har
 * store ka data dikhta hai (store-specific writes Step 9 ke store picker se
 * honge).
 */
export const useAdminStore = () => {
  const { userProfile, loading } = useAuth();

  const rawStoreId = userProfile?.store_id;
  const storeId =
    typeof rawStoreId === 'string' && rawStoreId.trim()
      ? rawStoreId.trim()
      : null;

  return {
    storeId,
    /** true → multi-store owner; store-scoped filters lagu nahi hote */
    isSuperAdmin: !storeId,
    /** Profile load hone tak screens ko data fetch rokna chahiye */
    scopeReady: !loading,
  };
};
