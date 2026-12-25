/**
 * Rider dispatch — assign screen ka data aur First Accept Wins broadcast.
 *
 * Order doc par `rider_broadcast` object save hota hai. Rider list ko order
 * broadcast dikhta hai. Jo rider pehle Accept kare, usi ko order milta hai —
 * Firestore transaction se, taake do riders ek saath accept na kar saken.
 */
import { db } from '@/firebase';
import { doc, runTransaction } from 'firebase/firestore';

export type PaymentType = 'cod' | 'advance';
export type BroadcastStatus = 'open' | 'assigned' | 'closed';

export interface BroadcastRider {
  id: string;
  name: string;
  phone: string;
}

export interface RiderBroadcast {
  status: BroadcastStatus;
  pickup: string;
  delivery: string;
  distance_km: number;
  payment_type: PaymentType;
  order_cost: number;
  delivery_charges: number;
  total_collect: number;
  created_at: string;
  rider?: BroadcastRider | null;
  assigned_at?: string | null;
}

export interface BroadcastInput {
  pickup: string;
  delivery: string;
  distance_km: number;
  payment_type: PaymentType;
  order_cost: number;
  delivery_charges: number;
}

export const round2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * Rider ko kitna jama karna hai.
 * COD: order ka cost + delivery charges. Advance: sirf delivery charges.
 */
export function totalCollect(
  paymentType: PaymentType,
  orderCost: number,
  deliveryCharges: number
): number {
  const cost = Number(orderCost) || 0;
  const charges = Number(deliveryCharges) || 0;
  return round2(paymentType === 'cod' ? cost + charges : charges);
}

/** Naya broadcast object banao (status open). */
export function buildBroadcast(input: BroadcastInput): RiderBroadcast {
  return {
    status: 'open',
    pickup: input.pickup.trim(),
    delivery: input.delivery.trim(),
    distance_km: Number(input.distance_km) || 0,
    payment_type: input.payment_type,
    order_cost: round2(Number(input.order_cost) || 0),
    delivery_charges: round2(Number(input.delivery_charges) || 0),
    total_collect: totalCollect(input.payment_type, input.order_cost, input.delivery_charges),
    created_at: new Date().toISOString(),
    rider: null,
    assigned_at: null,
  };
}

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  cod: 'COD (Cash on Delivery)',
  advance: 'Advance Paid',
};

/**
 * First Accept Wins. Transaction ke andar broadcast dobara padha jata hai.
 * Agar kisi aur ne pehle accept kar liya, ye function throw karta hai.
 */
export async function acceptBroadcast(
  orderId: string,
  rider: BroadcastRider
): Promise<void> {
  const ref = doc(db, 'orders', orderId);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error('Order not found.');
    const data = snap.data() as { rider_broadcast?: RiderBroadcast };
    const broadcast = data.rider_broadcast;
    if (!broadcast) throw new Error('This order is not broadcast.');
    if (broadcast.status !== 'open') throw new Error('This order already has a rider.');

    transaction.update(ref, {
      rider_broadcast: {
        ...broadcast,
        status: 'assigned',
        rider,
        assigned_at: new Date().toISOString(),
      },
      rider_id: rider.id,
      rider_name: rider.name,
      rider_phone: rider.phone,
      rider_assigned_at: new Date().toISOString(),
      status: 'accepted',
    });
  });
}
