/**
 * Order split — ek order ko Sabzi / Fruit / Gosht sections me todta hai.
 *
 * Order Manager sirf wahi section dekhta hai jo order me maujood hai.
 * Phase 1: sirf hisaab (logic). Screen Phase 3 me banegi.
 */
import { CATEGORY_GROUPS, STATUS_LABELS } from '@/constants/catalog';

export interface SplitItem {
  id?: string;
  name?: string;
  category?: string;
  price?: number;
  quantity?: number;
}

export interface CategorySection {
  id: string;
  label: string;
  items: SplitItem[];
  subtotal: number;
}

/** Product ki category se group nikalo. Bahar ki category par null. */
export function groupForCategory(category?: string): string | null {
  const value = String(category ?? '').trim().toLowerCase();
  if (!value) return null;
  const group = CATEGORY_GROUPS.find((g) => g.matches.some((m) => value.includes(m)));
  return group ? group.id : null;
}

/** Items ko category groups me baanto. Sirf bhare hue groups wapas aate hain. */
export function splitOrderItems(items?: SplitItem[] | null): CategorySection[] {
  const buckets: Record<string, CategorySection> = {};
  (items ?? []).forEach((item) => {
    const id = groupForCategory(item.category);
    if (!id) return;
    if (!buckets[id]) {
      const def = CATEGORY_GROUPS.find((g) => g.id === id);
      buckets[id] = { id, label: def?.label ?? id, items: [], subtotal: 0 };
    }
    const section = buckets[id];
    section.items.push(item);
    section.subtotal += Number(item.price ?? 0) * Number(item.quantity ?? 0);
  });
  return CATEGORY_GROUPS.map((g) => buckets[g.id]).filter(Boolean);
}

/** Order me maujood groups ki list, jaise ['vegetables', 'meat']. */
export function orderCategories(items?: SplitItem[] | null): string[] {
  return splitOrderItems(items).map((s) => s.id);
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

/** Purane status ko Order Manager flow ke status par lao. */
export function normalizeStatus(status?: string): string {
  if (!status) return 'incoming';
  const map: Record<string, string> = {
    pending: 'accepted',
    on_delivery: 'picked',
    completed: 'delivered',
  };
  return map[status] ?? status;
}

/** Har status ka label, purane aur naye dono. */
export function statusLabel(status?: string): string {
  if (!status) return '';
  return STATUS_LABELS[status] ?? status.charAt(0).toUpperCase() + status.slice(1);
}
