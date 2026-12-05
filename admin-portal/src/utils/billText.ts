/**
 * Bill → plain-text receipt for Bluetooth thermal printers via RawBT.
 *
 * Chromebook/PC ke Chrome print dialog mein RawBT kabhi nahi aata (Chrome OS
 * limitation), is liye portal bill ko 32-column plain text file (.txt) mein
 * download karata hai. Client Files app → right-click → "Open with → RawBT"
 * se file seedha thermal printer par print karta hai — bilkul app ke bill
 * jaisa content (logo nahi, kyunki text file hai).
 */

interface BillItem {
  name?: string;
  price?: number;
  quantity?: number;
  unit?: string;
  unit_quantity?: number | string;
}

interface BillOrder {
  id: string;
  store_name?: string;
  store_city?: string;
  store_phone?: string | null;
  customer_name?: string;
  customer_phone?: string;
  delivery_address?: string;
  delivery_fee?: unknown;
  total_amount?: number;
  distance_km?: unknown;
  created_at?: unknown;
  items?: BillItem[];
}

/** 58mm thermal printer ka standard width. */
const WIDTH = 32;
const DIVIDER = '-'.repeat(WIDTH);

function asDate(value: unknown): Date {
  const v: any = value;
  if (v && typeof v?.toDate === 'function') return v.toDate();
  const d = new Date(v ?? Date.now());
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function money(value: unknown): string {
  const num = Number(value);
  return (Number.isFinite(num) ? num : 0).toFixed(2);
}

/** Text ko WIDTH (ya given) columns mein wrap karta hai. */
function wrap(text: string, width: number, indentFirst = 0): string[] {
  const available = Math.max(1, width - indentFirst);
  const words = String(text ?? '')
    .split(/\s+/)
    .filter(Boolean)
    // Ek shabd width se lamba ho to usay tod do — warna 58mm printer par line
    // overflow ho jati thi (jaise lamba product name).
    .flatMap((word) => {
      if (word.length <= available) return [word];
      const chunks: string[] = [];
      for (let i = 0; i < word.length; i += available) {
        chunks.push(word.slice(i, i + available));
      }
      return chunks;
    });
  const lines: string[] = [];
  let current = '';
  const spaceLeft = (line: string) => width - indentFirst - line.length;
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (spaceLeft(current) - (current ? 1 : 0) >= w.length) {
      current = candidate;
    } else {
      if (current) lines.push(' '.repeat(indentFirst) + current);
      current = w;
    }
  }
  if (current) lines.push(' '.repeat(indentFirst) + current);
  return lines.length ? lines : [' '.repeat(indentFirst)];
}

/** Label left, value right — total WIDTH mein fit. */
function row(label: string, value: string): string {
  const cleanLabel = String(label ?? '');
  const cleanValue = String(value ?? '');
  const gap = Math.max(1, WIDTH - cleanLabel.length - cleanValue.length);
  return cleanLabel + ' '.repeat(gap) + cleanValue;
}

function center(text: string): string {
  const t = String(text ?? '');
  const pad = Math.max(0, Math.floor((WIDTH - t.length) / 2));
  return ' '.repeat(pad) + t;
}

export function buildBillText(order: BillOrder): string {
  const lines: string[] = [];

  // Header — order par stamped store se (legacy orders par purana shop)
  const storeCity = String(order.store_city ?? '').trim();
  const storeName = String(order.store_name ?? '').trim();
  const storePhone = String(order.store_phone ?? '').trim();
  const title = (storeCity || storeName || 'CHUNG LAHORE').toUpperCase();
  const phone = storePhone || '03025769675';

  lines.push(center('DOOR STORE'));
  lines.push(center('Your fresh food partner'));
  lines.push(center(title));
  lines.push(center(`WhatsApp: ${phone}`));
  lines.push(DIVIDER);

  // Order details
  const date = asDate(order.created_at);
  const dateStr = date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  lines.push(`Order ID: #${order.id.slice(0, 8).toUpperCase()}`);
  lines.push(`Date: ${dateStr}`);
  lines.push(DIVIDER);

  // Customer details
  wrap(`Customer: ${order.customer_name ?? '-'}`, WIDTH).forEach((l) => lines.push(l));
  wrap(`Phone: ${String(order.customer_phone ?? '-')}`, WIDTH).forEach((l) => lines.push(l));
  wrap(`Address: ${order.delivery_address ?? '-'}`, WIDTH).forEach((l) => lines.push(l));
  lines.push(DIVIDER);

  // Items — name + qty x price lines, like the app's bill
  let subtotal = 0;
  (order.items ?? []).forEach((item) => {
    const name = item?.name ?? 'Item';
    const qty = Number(item?.quantity ?? 0) || 0;
    const price = Number(item?.price ?? 0);
    const lineTotal = price * qty;
    subtotal += lineTotal;
    wrap(name, WIDTH).forEach((l) => lines.push(l));
    // Pack count x unit price — total weight alag line par, taake
    // "1 Kg x 100.00 = 400.00" jaisa ghalat math na lage.
    const qtyLabel = formatQty(item);
    if (qtyLabel && !qtyLabel.startsWith(String(qty))) {
      lines.push(`  (${qtyLabel})`);
    }
    lines.push(row(`  ${qty} x ${money(price)}`, money(lineTotal)));
  });
  lines.push(DIVIDER);

  // Totals — same rules as the app's bill
  const isPending = order.delivery_fee === 'Pending';
  const fee = typeof order.delivery_fee === 'number' ? order.delivery_fee : 0;
  const shownSubtotal = isPending ? Number(order.total_amount ?? 0) : subtotal;
  lines.push(row('Subtotal:', money(shownSubtotal)));
  if (isPending) {
    lines.push(row('Delivery Fee:', 'Pending'));
  } else if (fee === 0) {
    lines.push(row('Delivery Fee:', 'FREE'));
  } else if (fee > 0) {
    lines.push(row('Delivery Fee:', money(fee)));
  }
  if (order.distance_km != null && Number.isFinite(Number(order.distance_km))) {
    lines.push(row('Distance:', `${Number(order.distance_km).toFixed(2)} KM`));
  }
  lines.push(DIVIDER);
  // Grand total emphasized
  const totalStr = money(order.total_amount ?? 0);
  lines.push(row('TOTAL:', `Rs. ${totalStr}`));
  lines.push(DIVIDER);

  // Footer
  lines.push(center('Thank you for your order!'));
  lines.push(center('We appreciate you choosing'));
  lines.push(center('DOOR STORE'));
  lines.push('');

  // Pure ASCII-safe output (thermal fonts Urdu handle nahi karte)
  return lines.map((l) => l.replace(/[^\x20-\x7E]/g, '?')).join('\r\n');
}

function formatQty(item: BillItem): string {
  const qty = Number(item?.quantity ?? 1) || 0;
  const base = Number(item?.unit_quantity ?? 1) || 1;
  const unit = String(item?.unit || '').trim().toLowerCase();
  const trim = (n: number) => String(Math.round(n * 100) / 100);
  if (unit === 'grams' || unit === 'gram') {
    const g = qty * base;
    return g >= 1000 ? `${trim(g / 1000)} Kg` : `${trim(g)} Gram`;
  }
  if (unit === 'kg') return `${trim(qty * base)} Kg`;
  if (unit === 'ml') {
    const ml = qty * base;
    return ml >= 1000 ? `${trim(ml / 1000)} Liter` : `${trim(ml)} ml`;
  }
  if (unit === 'liter' || unit === 'litre') return `${trim(qty * base)} Liter`;
  if (!unit) return `x${trim(qty)}`;
  return `${trim(qty)} ${item?.unit}`;
}

/** Bill .txt download karta hai — Chromebook: Files → Open with → RawBT */
export function downloadBillTxt(order: BillOrder): void {
  const text = buildBillText(order);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bill-${order.id.slice(0, 8).toUpperCase()}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
