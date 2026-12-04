import { Store } from './stores';

/**
 * Receipt / bill par dikhne wali store details.
 *
 * Multi-city me har order apne store ka naam/phone dikhana chahiye. Naye orders
 * par ye values checkout ke waqt stamp hoti hain (`store_name`, `store_city`,
 * `store_phone`), is liye display ke liye koi network read nahi chahiye.
 */

export interface StoreDisplay {
  /** Receipt header line, e.g. "LAHORE" / "PESHAWAR" */
  title: string;
  /** WhatsApp / contact number — null ho to line hide kar do */
  phone: string | null;
}

/**
 * Step 3 se pehle ke orders par store fields nahi hain — wo sab single store
 * (Chung, Lahore) ke hain, is liye un ke liye ye fallback.
 */
const LEGACY_STORE_DISPLAY: StoreDisplay = {
  title: 'CHUNG LAHORE',
  phone: '03025769675',
};

const clean = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/** Live store doc se display info (Home/phone/status ke liye). */
export const storeDisplayFromStore = (store: Store | null | undefined): StoreDisplay | null => {
  if (!store) return null;

  const title = clean(store.city) || clean(store.name);
  const phone = clean(store.phone) || clean(store.whatsapp) || null;
  if (!title && !phone) return null;

  return { title: title.toUpperCase(), phone };
};

/**
 * Order doc par stamped store fields se display info.
 * Store fields na hon (legacy order) to purana single-store header.
 */
export const storeDisplayFromOrder = (order: any): StoreDisplay => {
  const title = clean(order?.store_city) || clean(order?.store_name);
  const phone = clean(order?.store_phone) || null;

  if (!title && !phone) return LEGACY_STORE_DISPLAY;

  return {
    title: title ? title.toUpperCase() : LEGACY_STORE_DISPLAY.title,
    phone,
  };
};
