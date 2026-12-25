/**
 * Order sections helpers — Phase 5 (Shopkeeper panel).
 *
 * Ek order ke Sabzi / Fruit / Gosht sections ka view: saved `order_sections`
 * se, ya purane order par items se banaya hua. Shopkeeper panel aur forward
 * dialog dono yahi use karte hain.
 */
import { splitOrderItems } from './orderSplit';

export type SectionStatus = 'new' | 'forwarded' | 'accepted' | 'ready';

export interface SectionItem {
  id?: string;
  name?: string;
  category?: string;
  price?: number;
  quantity?: number;
  unit?: string;
  unit_quantity?: number | string;
}

export interface SectionView {
  id: string;
  label: string;
  items: SectionItem[];
  subtotal: number;
  status: SectionStatus;
  seller_id?: string | null;
  seller_uid?: string | null;
  seller_name?: string | null;
  seller_phone?: string | null;
  seller_shop?: string | null;
  seller_area?: string | null;
  seller_address?: string | null;
  seller_location?: { lat: number; lng: number } | null;
  forwarded_at?: string | null;
  ready_at?: string | null;
}

export interface OrderWithSections {
  items?: SectionItem[];
  order_sections?: any[];
}

export const SECTION_STATUS_LABELS: Record<string, string> = {
  new: 'Not forwarded',
  forwarded: 'Forwarded',
  accepted: 'Accepted',
  ready: 'Ready',
};

export function sectionStatusColor(
  status?: string
): 'default' | 'info' | 'warning' | 'success' {
  if (status === 'ready') return 'success';
  if (status === 'accepted') return 'warning';
  if (status === 'forwarded') return 'info';
  return 'default';
}

/** Order me maujood categories ke sections. Purane order par items se banao. */
export function sectionsForOrder(order: OrderWithSections): SectionView[] {
  const saved = order.order_sections ?? [];
  if (saved.length) {
    return saved
      .filter((s) => (s.items ?? []).length > 0)
      .map((s) => ({
        id: s.id,
        label: s.label,
        items: s.items ?? [],
        subtotal: Number(s.subtotal ?? 0),
        status: (s.status ?? 'new') as SectionStatus,
        seller_id: s.seller_id ?? null,
        seller_uid: s.seller_uid ?? null,
        seller_name: s.seller_name ?? null,
        seller_phone: s.seller_phone ?? null,
        seller_shop: s.seller_shop ?? null,
        seller_area: s.seller_area ?? null,
        seller_address: s.seller_address ?? null,
        seller_location: s.seller_location ?? null,
        forwarded_at: s.forwarded_at ?? null,
        ready_at: s.ready_at ?? null,
      }));
  }
  return splitOrderItems(order.items ?? []).map((s) => ({
    id: s.id,
    label: s.label,
    items: s.items as SectionItem[],
    subtotal: s.subtotal,
    status: 'new' as const,
  }));
}

/** Sections me jo shopkeepers hain un se pickup address banao (pehla seller). */
export function pickupFromSections(order: OrderWithSections & { delivery_address?: string }): string {
  const sellers = sectionsForOrder(order)
    .filter((s) => s.status !== 'new' && (s.seller_shop || s.seller_name))
    .map((s) => {
      const shop = s.seller_shop || s.seller_name || '';
      const extra = [s.seller_area, s.seller_address].filter(Boolean).join(', ');
      return [shop, extra].filter(Boolean).join(', ');
    })
    .filter((value, i, arr) => value && arr.indexOf(value) === i);
  return sellers[0] ?? '';
}
