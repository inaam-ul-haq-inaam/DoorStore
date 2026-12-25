/**
 * Shared order actions (mobile app).
 *
 * Accept transaction: admin aur Order Manager dono accept kar sakte hain.
 * Transaction check karta hai ke order abhi bhi `incoming` hai, phir usay
 * `pending` karta hai — taake ek hi order do dafa accept na ho.
 */
import { firebaseAuth, firebaseDb } from './firebase';

export type AcceptRole = 'admin' | 'manager';

export async function acceptOrder(orderId: string, role: AcceptRole): Promise<void> {
  const now = new Date().toISOString();
  await firebaseDb.runTransaction(async (tx: any) => {
    const ref = firebaseDb.collection('orders').doc(orderId);
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error('Order not found.');
    const current = (snap.data() || {}).status;
    if (current !== 'incoming') {
      throw new Error('This order was already accepted or cancelled.');
    }
    tx.update(ref, {
      status: 'pending',
      accepted_at: now,
      accepted_by: firebaseAuth.currentUser?.uid || null,
      accepted_by_role: role,
      updated_at: now,
    });
  });
}
