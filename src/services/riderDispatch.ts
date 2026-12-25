/**
 * Rider dispatch — assign screen ka data aur First Accept Wins broadcast.
 *
 * Order doc par `rider_broadcast` object save hota hai. Rider list ko order
 * broadcast dikhta hai. Jo rider pehle Accept kare, usi ko order milta hai —
 * Firestore transaction se, taake do riders ek saath accept na kar saken.
 */
import { firebaseDb } from './firebase';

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

export function totalCollect(
  paymentType: PaymentType,
  orderCost: number,
  deliveryCharges: number
): number {
  const cost = Number(orderCost) || 0;
  const charges = Number(deliveryCharges) || 0;
  return round2(paymentType === 'cod' ? cost + charges : charges);
}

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

/** Demo riders — Firestore me abhi riders collection nahi hai. */
export const DEMO_RIDERS: BroadcastRider[] = [
  { id: 'rid-1', name: 'Shahid', phone: '0301-1111111' },
  { id: 'rid-2', name: 'Waqas', phone: '0301-2222222' },
];

/** Broadcast bhejo — order rider list par open ho jata hai. */
export async function sendRiderBroadcast(
  orderId: string,
  input: BroadcastInput
): Promise<RiderBroadcast> {
  const data = buildBroadcast(input);
  await firebaseDb.collection('orders').doc(orderId).update({ rider_broadcast: data });
  return data;
}

/**
 * First Accept Wins. Transaction ke andar broadcast dobara padha jata hai.
 * Agar kisi aur ne pehle accept kar liya, ye function throw karta hai.
 */
export async function acceptRiderBroadcast(
  orderId: string,
  rider: BroadcastRider
): Promise<void> {
  const ref = firebaseDb.collection('orders').doc(orderId);
  await firebaseDb.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists) throw new Error('Order not found.');
    const data = snap.data() || {};
    const broadcast: RiderBroadcast | undefined = data.rider_broadcast;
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
