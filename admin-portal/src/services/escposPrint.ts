/**
 * Direct Bluetooth thermal printing via the Web Serial API (ESC/POS).
 *
 * Chromebook/PC ke Chrome print dialog mein RawBT nahi aata, is liye ye
 * service printer se SEEDHA serial (Bluetooth SPP) connection kholti hai
 * aur ESC/POS bytes bhej deti hai — bilkul app jaisa thermal bill,
 * koi download nahi, koi print dialog nahi.
 *
 * Requirements:
 *  - Chrome/Chromebook/Edge (Web Serial supported; Android Chrome pe nahi)
 *  - Printer system Bluetooth se PAIRED ho (RawBT wali pairing hi kaam karti hai)
 *  - Print karte waqt RawBT app band ho (SPP ek waqt pe ek connection)
 */

interface SerialItem {
  name?: string;
  price?: number;
  quantity?: number;
  unit?: string;
  unit_quantity?: number | string;
}

interface SerialOrder {
  id: string;
  customer_name?: string;
  customer_phone?: string;
  delivery_address?: string;
  delivery_fee?: unknown;
  total_amount?: number;
  distance_km?: unknown;
  created_at?: unknown;
  items?: SerialItem[];
}

const WIDTH = 32; // 58mm thermal standard
const BAUD_RATE = 9600;

let cachedPort: any = null;

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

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

function row(label: string, value: string): string {
  const gap = Math.max(1, WIDTH - label.length - value.length);
  return label + ' '.repeat(gap) + value;
}

function center(text: string): string {
  const pad = Math.max(0, Math.floor((WIDTH - text.length) / 2));
  return ' '.repeat(pad) + text;
}

function wrap(text: string, width: number): string[] {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= width) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function qtyLabel(item: SerialItem): string {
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

// ESC/POS command bytes
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;
const INIT = [ESC, 0x40]; // reset
const CENTER = [ESC, 0x61, 0x01];
const LEFT = [ESC, 0x61, 0x00];
const BOLD_ON = [ESC, 0x45, 0x01];
const BOLD_OFF = [ESC, 0x45, 0x00];
const SIZE_BIG = [ESC, 0x21, 0x30]; // double width + height
const SIZE_NORMAL = [ESC, 0x21, 0x00];
const FEED_4 = [ESC, 0x64, 0x04];
const CUT = [GS, 0x56, 0x00]; // full cut

function line(bytes: number[], text: string): void {
  // ASCII-only output (thermal fonts Urdu handle nahi karte)
  const safe = text.replace(/[^\x20-\x7E]/g, '?');
  for (let i = 0; i < safe.length; i++) bytes.push(safe.charCodeAt(i));
  bytes.push(LF);
}

export function buildEscPos(order: SerialOrder): Uint8Array {
  const bytes: number[] = [];
  bytes.push(...INIT);

  // Header — same content as the app's bill
  bytes.push(...CENTER, ...SIZE_BIG, ...BOLD_ON);
  line(bytes, 'DOOR STORE');
  bytes.push(...SIZE_NORMAL, ...BOLD_OFF);
  line(bytes, 'Your fresh food partner');
  line(bytes, 'CHUNG LAHORE');
  line(bytes, 'WhatsApp: 03025769675');

  bytes.push(...LEFT);
  line(bytes, '-'.repeat(WIDTH));

  const date = asDate(order.created_at);
  const dateStr = date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  line(bytes, `Order ID: #${order.id.slice(0, 8).toUpperCase()}`);
  line(bytes, `Date: ${dateStr}`);
  line(bytes, '-'.repeat(WIDTH));

  // Customer details
  wrap(`Customer: ${order.customer_name ?? '-'}`, WIDTH).forEach((l) => line(bytes, l));
  wrap(`Phone: ${String(order.customer_phone ?? '-')}`, WIDTH).forEach((l) => line(bytes, l));
  wrap(`Address: ${order.delivery_address ?? '-'}`, WIDTH).forEach((l) => line(bytes, l));
  line(bytes, '-'.repeat(WIDTH));

  // Items
  let subtotal = 0;
  (order.items ?? []).forEach((item) => {
    const name = item?.name ?? 'Item';
    const qty = Number(item?.quantity ?? 0) || 0;
    const price = Number(item?.price ?? 0);
    subtotal += price * qty;
    wrap(name, WIDTH).forEach((l) => {
      bytes.push(...BOLD_ON);
      line(bytes, l);
      bytes.push(...BOLD_OFF);
    });
    line(bytes, row(`  ${qtyLabel(item)} x ${money(price)}`, money(price * qty)));
  });
  line(bytes, '-'.repeat(WIDTH));

  // Totals — same rules as the app's bill
  const isPending = order.delivery_fee === 'Pending';
  const fee = typeof order.delivery_fee === 'number' ? order.delivery_fee : 0;
  const shownSubtotal = isPending ? Number(order.total_amount ?? 0) : subtotal;
  line(bytes, row('Subtotal:', money(shownSubtotal)));
  if (isPending) {
    line(bytes, row('Delivery Fee:', 'Pending'));
  } else if (fee === 0) {
    line(bytes, row('Delivery Fee:', 'FREE'));
  } else if (fee > 0) {
    line(bytes, row('Delivery Fee:', money(fee)));
  }
  if (order.distance_km != null && Number.isFinite(Number(order.distance_km))) {
    line(bytes, row('Distance:', `${Number(order.distance_km).toFixed(2)} KM`));
  }

  // Grand total — big + bold, like the app's bill
  bytes.push(...BOLD_ON, ...SIZE_BIG);
  line(bytes, `TOTAL: Rs.${money(order.total_amount ?? 0)}`);
  bytes.push(...SIZE_NORMAL, ...BOLD_OFF);
  line(bytes, '-'.repeat(WIDTH));

  bytes.push(...CENTER);
  line(bytes, 'Thank you for your order!');
  line(bytes, 'We appreciate you choosing');
  line(bytes, 'DOOR STORE');

  bytes.push(...FEED_4, ...CUT);
  return new Uint8Array(bytes);
}

async function getPort(): Promise<any> {
  if (cachedPort) {
    try {
      // Pehle se open port reuse karo.
      if (cachedPort.readable || cachedPort.writable) return cachedPort;
    } catch {
      cachedPort = null;
    }
    cachedPort = null;
  }
  // User gesture ke andar hi hona chahiye — browser port picker dikhata hai.
  cachedPort = await (navigator as any).serial.requestPort();
  await cachedPort.open({ baudRate: BAUD_RATE });
  return cachedPort;
}

/**
 * Bill seedha Bluetooth thermal printer par print karta hai.
 * Pehli dafa browser printer select karne ka popup dikhata hai, uske baad
 * wohi port reuse hota hai (koi picker nahi, direct print).
 */
export async function printViaSerial(order: SerialOrder): Promise<void> {
  if (!isWebSerialSupported()) {
    throw new Error(
      'Web Serial is not supported in this browser. Use Chrome/Chromebook.'
    );
  }

  const port = await getPort();

  // RawBT jaisi koi aur app SPP connection hold kar rahi ho to open fail hota hai.
  const writer = port.writable.getWriter();
  try {
    await writer.write(buildEscPos(order));
    await writer.write(new Uint8Array(0)); // flush nudge
    await new Promise((r) => setTimeout(r, 300));
  } catch (e) {
    cachedPort = null;
    throw e;
  } finally {
    writer.releaseLock();
  }
}
