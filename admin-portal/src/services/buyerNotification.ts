/**
 * Buyer status-update notifications — web portal version of the mobile
 * app's src/services/buyerNotification.ts.
 *
 * Jab admin/shopkeeper order ka status badalta hai (accept / on delivery /
 * completed / cancel), buyer ke Firestore device tokens utha kar Vercel
 * backend par POST hota hai — backend hi title/body decide karta hai
 * (single source of truth), exactly like the app.
 */

import { db } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';

const BUYER_NOTIFY_API_URL = 'https://doorstore-backend.vercel.app/api/notify-buyer';

// Optional shared-secret guard (backend NOTIFICATION_SECRET). Agar server par
// secret set hai to ye env var bhi set karo (admin-portal/.env).
const NOTIFICATION_SECRET = import.meta.env.VITE_NOTIFICATION_SECRET as string | undefined;

const REQUEST_TIMEOUT_MS = 8000;

const withTimeout = <T>(task: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    task,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Notification request timed out.')), ms)
    ),
  ]);

async function postForToken(token: string, orderId: string, status: string): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (NOTIFICATION_SECRET) {
    headers['x-notification-secret'] = NOTIFICATION_SECRET;
  }

  const response = await withTimeout(
    fetch(BUYER_NOTIFY_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fcmToken: token,
        orderId: String(orderId),
        status: String(status),
      }),
    }),
    REQUEST_TIMEOUT_MS
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Backend responded ${response.status}: ${detail.slice(0, 200)}`);
  }
}

const extractTokens = (data: unknown): string[] => {
  const stored = (data as { fcm_tokens?: unknown } | undefined)?.fcm_tokens;
  return Array.isArray(stored)
    ? stored.filter((t): t is string => typeof t === 'string' && t.length > 0)
    : [];
};

/**
 * Status update ke FORAN BAAD call karo. Ye kabhi throw nahi karta aur
 * await karne ki zaroorat nahi — notification fail hona order flow kabhi
 * block nahi karta (same contract as the app).
 */
export function notifyBuyerOfStatusChange(
  orderId: string,
  status: string,
  customerId?: string
): void {
  (async () => {
    try {
      let buyerUid = customerId || '';

      if (!buyerUid) {
        const orderSnap = await getDoc(doc(db, 'orders', orderId));
        buyerUid = String((orderSnap.data() as any)?.customer_id || '');
      }
      if (!buyerUid) {
        console.log(`[buyer-notify] order ${orderId}: no customer_id, skipping`);
        return;
      }

      const userSnap = await getDoc(doc(db, 'users', buyerUid));
      const tokens = extractTokens(userSnap.data());
      if (tokens.length === 0) {
        console.log(`[buyer-notify] order ${orderId}: buyer has no device tokens, skipping`);
        return;
      }

      const results = await Promise.allSettled(
        tokens.map((token) => postForToken(token, orderId, status))
      );
      const sent = results.filter((r) => r.status === 'fulfilled').length;
      console.log(`[buyer-notify] order ${orderId}: ${sent}/${results.length} sent`);
      results.forEach((r) => {
        if (r.status === 'rejected') {
          console.warn('[buyer-notify] send failed:', (r.reason as Error)?.message);
        }
      });
    } catch (error) {
      console.warn('[buyer-notify] failed:', (error as Error)?.message);
    }
  })();
}
