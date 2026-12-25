/**
 * Order Manager flow — shared status + category-split helpers.
 *
 * Phase 1 (foundation): sirf status, labels aur order split ka hissa.
 * Koi UI is file se nahi badalti.
 *
 * Flow: customer order -> Order Manager -> per-category seller -> Ready ->
 * Rider assign -> Delivered. Customer ka order seller ko direct nahi jata.
 */

/** Purane status jo mobile app pehle se likh rahi hai. */
export type LegacyOrderStatus = 'incoming' | 'pending' | 'on_delivery' | 'completed' | 'cancelled';

/** Naye status jo Order Manager flow me aate hain. */
export type OrderFlowStatus =
  | 'rejected'
  | 'forwarded'
  | 'accepted'
  | 'ready'
  | 'rider_assigned'
  | 'picked';

export type OrderStatus = LegacyOrderStatus | OrderFlowStatus;

/** Har status ka customer/admin ke liye label. */
export const ORDER_STATUS_LABELS: Record<string, string> = {
  incoming: 'New',
  pending: 'Accepted',
  rejected: 'Rejected',
  forwarded: 'Forwarded to Seller',
  accepted: 'Accepted',
  ready: 'Ready',
  rider_assigned: 'Rider Assigned',
  picked: 'On the Way',
  on_delivery: 'On the Way',
  completed: 'Delivered',
  cancelled: 'Cancelled',
};

export function orderStatusLabel(status?: string): string {
  if (!status) return '';
  return ORDER_STATUS_LABELS[status] || status.charAt(0).toUpperCase() + status.slice(1);
}

/** Customer app ke tabs ke liye order ka stage. */
export function orderStage(status?: string): 'active' | 'delivered' | 'cancelled' {
  if (status === 'completed') return 'delivered';
  if (status === 'cancelled') return 'cancelled';
  return 'active';
}

/** Order cancel sirf tab tak ho sakta hai jab woh manager ke paas ho. */
export const CANCELLABLE_STATUSES: string[] = ['incoming', 'pending'];

export function canCancelOrder(status?: string): boolean {
  return !!status && CANCELLABLE_STATUSES.indexOf(status) !== -1;
}

// ---------------------------------------------------------------------------
// Category groups — Order Manager sirf in 3 me order todta hai.
// ---------------------------------------------------------------------------

export type CategoryGroupId = 'vegetables' | 'fruits' | 'meat';

export interface CategoryGroupDef {
  id: CategoryGroupId;
  label: string;
  /** Product category ke naam jo is group me aate hain (lowercase). */
  matches: string[];
}

export const CATEGORY_GROUPS: CategoryGroupDef[] = [
  { id: 'vegetables', label: 'Sabzi', matches: ['vegetables', 'vegetable', 'sabzi', 'sabz'] },
  { id: 'fruits', label: 'Fruit', matches: ['fruits', 'fruit', 'phal'] },
  { id: 'meat', label: 'Gosht', matches: ['meat', 'gosht', 'chicken', 'mutton', 'beef'] },
];

/** Product ki category se group nikalo. Bahar ki category par null. */
export function groupForCategory(category?: string): CategoryGroupId | null {
  const value = String(category ?? '').trim().toLowerCase();
  if (!value) return null;
  for (const group of CATEGORY_GROUPS) {
    for (const match of group.matches) {
      if (value.indexOf(match) !== -1) return group.id;
    }
  }
  return null;
}

export function groupLabel(id: CategoryGroupId): string {
  const found = CATEGORY_GROUPS.filter((g) => g.id === id)[0];
  return found ? found.label : id;
}

export interface OrderSection {
  id: CategoryGroupId;
  label: string;
  items: any[];
  subtotal: number;
  status: 'new' | 'forwarded' | 'ready';
  seller_id?: string | null;
  seller_name?: string | null;
  seller_phone?: string | null;
  forwarded_at?: string | null;
  ready_at?: string | null;
}

/**
 * Order ke items ko Sabzi / Fruit / Gosht me baanto.
 * Sirf wahi sections wapas aate hain jinki items maujood hain.
 */
export function buildOrderSections(items: any[] | undefined | null): OrderSection[] {
  const buckets: Record<string, OrderSection> = {};
  (items || []).forEach((item) => {
    const group = groupForCategory(item && item.category);
    if (!group) return;
    if (!buckets[group]) {
      buckets[group] = {
        id: group,
        label: groupLabel(group),
        items: [],
        subtotal: 0,
        status: 'new',
        seller_id: null,
        seller_name: null,
        seller_phone: null,
      };
    }
    const section = buckets[group];
    section.items.push(item);
    section.subtotal += Number(item && item.price ? item.price : 0) * Number(item && item.quantity ? item.quantity : 0);
  });
  // CATEGORY_GROUPS ke order me wapas karo, taake har dafa same tarteeb rahe.
  return CATEGORY_GROUPS.map((g) => buckets[g.id]).filter(Boolean);
}

/** Order me maujood groups ki list. */
export function orderCategories(items: any[] | undefined | null): CategoryGroupId[] {
  return buildOrderSections(items).map((s) => s.id);
}

/** Sab sections ready hain? Tabhi "ORDER READY - ASSIGN RIDER". */
export function allSectionsReady(sections: OrderSection[] | undefined | null): boolean {
  if (!sections || !sections.length) return false;
  return sections.every((s) => s.status === 'ready');
}
