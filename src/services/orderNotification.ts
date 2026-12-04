/**
 * "New order" push notifications for staff (admin/shopkeeper) devices —
 * triggered from the buyer side through the DoorStore notification backend
 * (`doorstore-backend/`, deployed on Vercel).
 *
 * Flow:
 * 1. Buyer places an order (CheckoutScreen) → yahan fire-and-forget call hoti hai,
 *    order ke `store_id` ke saath.
 * 2. Staff device tokens per-store mirror docs me hote hain (Firestore rules
 *    buyers ko doosre users ke docs padhne se rokte hain, is liye
 *    `notifications.ts` readable mirror maintain karta hai):
 *      - `settings/staff_tokens_{storeId}` → usi store ke staff devices
 *      - `settings/admin_fcm_tokens`       → sirf store-less staff (owner/super
 *                                            admin), har city ka order
 * 3. Ye helper sirf order ke store ka doc (+ owner doc) padhta hai aur har
 *    token ke liye backend par POST karta hai. Is liye Peshawar ka order
 *    Lahore admin ke phone par nahi jata. Backend firebase-admin se FCM bhejta
 *    hai — token tap par app `AdminApp > OrderDetail` kholti hai (data.orderId).
 *
 * API URL root `.env` ke `ORDER_NOTIFY_API_URL` se aata hai (local dev:
 * http://localhost:3000/api/send-notification — deploy ke baad Vercel URL
 * par swap karo). `@env` values bundle time par inline hote hain, is liye
 * change ke baad Metro ko `--reset-cache` ke saath restart karo.
 */

import firestore from '@react-native-firebase/firestore';
import { ORDER_NOTIFY_API_URL, NOTIFICATION_SECRET } from '@env';

export const ORDER_NOTIFICATION_TITLE = 'New Order Received!';
export const ORDER_NOTIFICATION_BODY = 'A buyer just placed a new order.';

/** Legacy all-store doc — sirf store-less staff (owner/super admin) ke tokens. */
const LEGACY_STAFF_TOKEN_DOC_PATH = 'settings/admin_fcm_tokens';
const STORE_TOKEN_DOC_PREFIX = 'settings/staff_tokens_';

const REQUEST_TIMEOUT_MS = 8000;

const withTimeout = <T>(task: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    task,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Notification request timed out.')), ms),
    ),
  ]);

const normalizeStoreId = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() && /^[a-zA-Z0-9_-]+$/.test(value.trim())
    ? value.trim()
    : null;

/** Ek device token ke liye backend call. Reject hone par upar warn hota hai. */
async function postForToken(token: string, orderId: string): Promise<void> {
  const headers: Record<string, string> = {'Content-Type': 'application/json'};
  if (NOTIFICATION_SECRET) {
    headers['x-notification-secret'] = NOTIFICATION_SECRET;
  }

  const response = await withTimeout(
    fetch(ORDER_NOTIFY_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fcmToken: token,
        title: ORDER_NOTIFICATION_TITLE,
        body: ORDER_NOTIFICATION_BODY,
        // Data payload — tap par app order screen kholti hai (client handler).
        data: { orderId: String(orderId), type: 'new_order' },
      }),
    }),
    REQUEST_TIMEOUT_MS,
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Backend responded ${response.status}: ${detail.slice(0, 200)}`);
  }
}

async function readTokens(path: string): Promise<string[]> {
  try {
    const snapshot = await firestore().doc(path).get();
    const stored = snapshot.data()?.fcm_tokens;
    return Array.isArray(stored)
      ? stored.filter((t): t is string => typeof t === 'string' && t.length > 0)
      : [];
  } catch (error) {
    console.warn(`[order-notify] could not read ${path}:`, (error as Error)?.message || error);
    return [];
  }
}

/**
 * OrderFirestore me save hone ke baad call karo (`storeId` = order ka store).
 * YE FUNCTION KABHI THROW NAHI KARTA aur await karne ki zaroorat nahi —
 * notification fail hona order flow ko kabhi block ya break nahi karna chahiye.
 *
 * `storeId` na do (legacy order) to sirf owner/all-store tokens par jata hai.
 */
export function notifyStaffOfNewOrder(orderId: string, storeId?: string | null): void {
  (async () => {
    if (!ORDER_NOTIFY_API_URL) {
      console.warn('[order-notify] ORDER_NOTIFY_API_URL is not set in .env, skipping notification');
      return;
    }

    try {
      const id = normalizeStoreId(storeId);
      const paths = id
        ? [`${STORE_TOKEN_DOC_PREFIX}${id}`, LEGACY_STAFF_TOKEN_DOC_PATH]
        : [LEGACY_STAFF_TOKEN_DOC_PATH];

      const tokenLists = await Promise.all(paths.map(readTokens));
      const tokens = Array.from(new Set(tokenLists.flat()));

      if (tokens.length === 0) {
        console.log('[order-notify] no staff tokens registered for this store, skipping notification');
        return;
      }

      const results = await Promise.allSettled(
        tokens.map((token) => postForToken(token, orderId)),
      );

      const sent = results.filter((r) => r.status === 'fulfilled').length;
      console.log(
        `[order-notify] order ${orderId} (store: ${id || 'all'}): ${sent}/${results.length} notification(s) sent`,
      );

      results.forEach((result) => {
        if (result.status === 'rejected') {
          console.warn('[order-notify] send failed:', (result.reason as Error)?.message || result.reason);
        }
      });
    } catch (error) {
      console.warn('[order-notify] failed:', (error as Error)?.message || error);
    }
  })();
}
