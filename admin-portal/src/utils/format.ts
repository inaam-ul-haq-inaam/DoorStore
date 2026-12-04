/**
 * Display helpers — mirrors the mobile app's src/utils/itemQuantity.ts.
 */

interface OrderItemLike {
  quantity?: number;
  unit?: string;
  unit_quantity?: number | string;
}

function trimNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return String(Math.round(value * 100) / 100);
}

export function formatOrderItemQuantity(item: OrderItemLike): string {
  const qty = Number(item?.quantity ?? 1) || 0;
  const base = Number(item?.unit_quantity ?? 1) || 1;
  const unit = String(item?.unit || '').trim();
  const unitLower = unit.toLowerCase();

  if (unitLower === 'grams' || unitLower === 'gram') {
    const grams = qty * base;
    if (grams >= 1000) return `${trimNumber(grams / 1000)} Kg`;
    return `${trimNumber(grams)} Gram`;
  }
  if (unitLower === 'kg') {
    return `${trimNumber(qty * base)} Kg`;
  }
  if (unitLower === 'ml') {
    const ml = qty * base;
    if (ml >= 1000) return `${trimNumber(ml / 1000)} Liter`;
    return `${trimNumber(ml)} ml`;
  }
  if (unitLower === 'liter' || unitLower === 'litre') {
    return `${trimNumber(qty * base)} Liter`;
  }
  if (!unit) return `x${trimNumber(qty)}`;
  return `${trimNumber(qty)} ${unit}`;
}

/** Rs. amount formatter. */
export function rs(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return 'Rs. 0';
  return `Rs. ${num.toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
}

export function fmtDate(value: any): string {
  if (!value) return '-';
  const d = typeof value?.toDate === 'function' ? value.toDate() : new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
