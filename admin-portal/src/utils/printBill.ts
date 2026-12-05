/**
 * Print Bill — web version of the mobile app's handlePrintBill
 * (src/admin/screens/OrdersScreen/controller.ts). Generates the exact
 * same 80mm thermal receipt HTML and opens it in a new window for
 * printing (browser print dialog — thermal printer selectable).
 */

import { doorStoreLogoBase64 } from '@/assets/logoBase64';
import { formatOrderItemQuantity } from '@/utils/format';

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

const LEGACY_STORE_TITLE = 'CHUNG LAHORE';
const LEGACY_STORE_PHONE = '03025769675';

/**
 * Bill header order par stamped store fields se (Step 3 ke baad har order par
 * `store_name` / `store_city` / `store_phone` hote hain). Purane orders par
 * legacy single-shop header. Pehle ye hamesha "CHUNG LAHORE" hardcoded tha,
 * is liye Peshawar ka bill bhi Lahore print karta tha.
 */
function storeHeader(order: BillOrder): { title: string; phone: string } {
  const city = String(order.store_city ?? '').trim();
  const name = String(order.store_name ?? '').trim();
  const phone = String(order.store_phone ?? '').trim();
  return {
    title: (city || name || LEGACY_STORE_TITLE).toUpperCase(),
    phone: phone || LEGACY_STORE_PHONE,
  };
}

function formatCurrency(value: number | string | undefined): string {
  const numericValue = typeof value === 'number' ? value : Number(value ?? 0);
  return `Rs. ${Number.isFinite(numericValue) ? numericValue.toFixed(2) : '0.00'}`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function asDate(value: unknown): Date {
  const v: any = value;
  if (v && typeof v?.toDate === 'function') return v.toDate();
  const d = new Date(v ?? Date.now());
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export function buildBillHtml(order: BillOrder): string {
  const itemsMarkup = (order.items || [])
    .map((item) => {
      const qty = Number(item?.quantity ?? 0) || 0;
      const unitPrice = Number(item?.price ?? 0);
      const price = unitPrice * qty;
      const quantityLabel = formatOrderItemQuantity(item);
      // "1 Kg" (total weight) ko unit price ke sath "1 Kg x 100 = 400" likhna
      // ghalat math lagta tha — ab pack count x unit price hai aur total
      // weight alag note ke tor par.
      const equivalent =
        quantityLabel && !quantityLabel.startsWith(String(qty))
          ? ` <span class="itemWeight">(${quantityLabel})</span>`
          : '';
      const itemName = escapeHtml(item?.name ?? 'Item');
      return `
        <div class="item Row">
          <div class="itemName">${itemName}${equivalent}</div>
          <div class="itemQty">${qty} × ${formatCurrency(unitPrice)}</div>
          <div class="itemPrice">${formatCurrency(price)}</div>
        </div>`;
    })
    .join('');

  const deliveryFee = typeof order.delivery_fee === 'number' ? order.delivery_fee : 0;
  const isPending = order.delivery_fee === 'Pending';
  const isFree = typeof order.delivery_fee === 'number' && deliveryFee === 0;
  const totalAmount = Number(order.total_amount ?? 0);
  const subtotal = isPending ? totalAmount : Math.max(0, totalAmount - deliveryFee);
  const date = asDate(order.created_at);
  const dateStr = date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const logoData = `data:image/png;base64,${doorStoreLogoBase64}`;
  const header = storeHeader(order);

  return `
    <html>
      <head>
        <title>Order Bill</title>
        <style>
          @page { margin: 0; size: 80mm auto; }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            background: #f2f2f2;
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            color: #111;
            display: flex;
            justify-content: center;
            padding: 14px 0;
          }
          .receipt {
            width: 100%;
            max-width: 320px;
            background: #fff;
            border: 1px solid rgba(0,0,0,0.12);
            padding: 14px 12px 18px 12px;
          }
          .topBlock {
            text-align: center;
            margin-bottom: 6px;
          }
          .logo {
            width: 76px;
            height: 76px;
            object-fit: contain;
            border-radius: 10px;
            margin: 0 auto 4px;
            display: block;
          }
          h1 {
            margin: 0;
            font-size: 30px;
            line-height: 0.94;
            letter-spacing: 0.5px;
            font-weight: 900;
            text-transform: uppercase;
            color: #111;
          }
          .tagline {
            font-size: 15px;
            font-weight: 700;
            color: #111;
            margin-top: 2px;
            margin-bottom: 4px;
          }
          .storeTitle {
            font-size: 26px;
            font-weight: 900;
            color: #111;
            margin-top: 2px;
            letter-spacing: 0.5px;
          }
          .whatsApp {
            font-size: 15px;
            font-weight: 700;
            margin-top: 4px;
            color: #111;
          }
          .divider {
            border-top: 2px dashed rgba(0,0,0,0.8);
            margin: 10px 0 8px;
          }
          .sectionTitle {
            font-size: 16px;
            font-weight: 900;
            text-transform: uppercase;
            margin: 8px 0 4px;
            letter-spacing: 0.5px;
          }
          .row {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 8px;
            margin: 3px 0;
            font-size: 14px;
            line-height: 1.35;
          }
          .label {
            font-weight: 700;
            color: #111;
            min-width: 92px;
          }
          .value {
            flex: 1;
            text-align: right;
            color: #111;
            font-weight: 700;
            word-break: break-word;
          }
          .itemsWrap { margin-top: 6px; }
          .item {
            display: grid;
            grid-template-columns: 1fr auto auto;
            gap: 8px;
            align-items: start;
            margin: 4px 0;
            font-size: 14px;
          }
          .itemName {
            font-size: 13px;
            font-weight: 700;
            line-height: 1.3;
            color: #111;
          }
          .itemWeight {
            font-size: 11px;
            font-weight: 600;
            color: #444;
          }
          .itemQty {
            min-width: 26px;
            text-align: right;
            font-size: 13px;
            font-weight: 700;
            color: #111;
          }
          .itemPrice {
            min-width: 78px;
            text-align: right;
            font-size: 13px;
            font-weight: 700;
            color: #111;
          }
          .totals { margin-top: 8px; }
          .totalLine {
            display: flex;
            justify-content: space-between;
            font-size: 15px;
            margin: 4px 0;
            line-height: 1.35;
          }
          .totalLine strong { font-weight: 900; }
          .grandTotal {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 8px;
            padding-top: 6px;
            border-top: 2px solid rgba(0,0,0,0.8);
            font-weight: 900;
          }
          .grandTotal .label { font-size: 18px; min-width: 0; }
          .grandTotal .value { font-size: 30px; letter-spacing: 0.2px; }
          .footerText {
            text-align: center;
            font-size: 15px;
            font-weight: 700;
            margin-top: 12px;
            line-height: 1.4;
          }
          .miniNote {
            font-size: 11px;
            color: #111;
            text-align: center;
            margin-top: 8px;
            line-height: 1.5;
          }
          @media print {
            body { background: #fff; padding: 0; }
            .receipt { border: none; max-width: none; }
          }
        </style>
      </head>
      <body>
        <div class="receipt">
          <div class="topBlock">
            <img class="logo" src="${logoData}" alt="Door Store Logo" />
            <h1>Door Store</h1>
            <div class="tagline">Your fresh food partner</div>
            <div class="storeTitle">${escapeHtml(header.title)}</div>
            <div class="whatsApp">WhatsApp: ${escapeHtml(header.phone)}</div>
          </div>

          <div class="divider"></div>

          <div class="sectionTitle">Order Details</div>
          <div class="row"><span class="label">Order ID:</span><span class="value">#${escapeHtml(order.id.slice(0, 8).toUpperCase())}</span></div>
          <div class="row"><span class="label">Date:</span><span class="value">${escapeHtml(dateStr)}</span></div>

          <div class="divider"></div>

          <div class="sectionTitle">Customer Details</div>
          <div class="row"><span class="label">Customer:</span><span class="value">${escapeHtml(order.customer_name)}</span></div>
          <div class="row"><span class="label">Phone:</span><span class="value">${escapeHtml(String(order.customer_phone ?? '').replace(/[^\d+]/g, ''))}</span></div>
          <div class="row"><span class="label">Address:</span><span class="value">${escapeHtml(order.delivery_address)}</span></div>

          <div class="divider"></div>

          <div class="sectionTitle">Items</div>
          <div class="itemsWrap">${itemsMarkup}</div>

          <div class="divider"></div>

          <div class="totals">
            <div class="totalLine"><span>Subtotal:</span><strong>${formatCurrency(subtotal)}</strong></div>
            ${
              isPending
                ? '<div class="totalLine"><span>Delivery Fee:</span><strong>Pending</strong></div>'
                : isFree
                ? '<div class="totalLine"><span>Delivery Fee:</span><strong>FREE</strong></div>'
                : deliveryFee > 0
                ? `<div class="totalLine"><span>Delivery Fee:</span><strong>${formatCurrency(deliveryFee)}</strong></div>`
                : ''
            }
            ${order.distance_km ? `<div class="totalLine"><span>Distance:</span><strong>${Number(order.distance_km).toFixed(2)} KM</strong></div>` : ''}
            <div class="grandTotal"><span class="label">TOTAL:</span><span class="value">${formatCurrency(totalAmount)}</span></div>
          </div>

          <div class="divider"></div>

          <div class="footerText">Thank you for your order!</div>
          <div class="miniNote">We appreciate you choosing DOOR STORE<br />— your fresh food partner.</div>
        </div>
      </body>
    </html>
  `;
}

/** Bill khol kar browser ka print dialog dikhata hai (thermal printer select karo). */
export function printOrderBill(order: BillOrder): void {
  const html = buildBillHtml(order);
  const win = window.open('', '_blank', 'width=380,height=680');
  if (!win) {
    alert('Print window blocked — please allow pop-ups for this site.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  // Fonts/logo load hone do, phir print dialog khud khul jaye.
  win.onload = () => {
    try {
      win.focus();
      win.print();
    } catch {
      /* user can still Ctrl+P manually */
    }
  };
  // Fallback for browsers that don't fire onload after document.write.
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } catch {
      /* noop */
    }
  }, 800);
}
