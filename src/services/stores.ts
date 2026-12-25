import { firebaseDb } from './firebase';
import { calculateDistance } from '../utils/distanceUtils';

/**
 * Multi-city stores (branches).
 *
 * Firestore: `stores/{storeId}` — storeId city slug hai, e.g. `lahore`,
 * `peshawar`. Ek hi doc us store ki location, delivery fee, open/close
 * status aur radius rakhta hai. Products shared rehte hain (katalog global),
 * is liye yahan koi product/inventory data nahi hai.
 *
 * Doc shape:
 * {
 *   name: "DoorStore Lahore",
 *   city: "Lahore",
 *   address: "Chung, Lahore",
 *   latitude: 31.5204,
 *   longitude: 74.3587,
 *   phone: "03025769675",
 *   whatsapp: "03025769675",
 *   is_open: true,
 *   active: true,
 *   radius_km: 15,
 *   delivery: { base_fee: 100, per_km_fee: 40 },
 *   opening_hours: { mon: "09:00-23:00" },
 *   updated_at: "2026-12-04T00:00:00.000Z"
 * }
 *
 * `active: false` store buyer app me nahi dikhta (naya city launch hone se
 * pehle ya city band hone par). `settings` collection abhi bhi fallback ke
 * tor par kaam karta hai — purane code paths (`deliveryConfig.ts`) tab tak
 * chalti rahengi jab tak Step 3-4 migrate nahi hote.
 */

export interface StoreDeliverySettings {
  base_fee: number;
  per_km_fee: number;
  /** Minimum order value (0/undefined = koi minimum nahi) */
  min_order?: number;
  /** Is amount se upar delivery free (undefined = offer nahi) */
  free_delivery_above?: number;
}

export interface StoreDoc {
  name: string;
  city: string;
  address?: string;
  latitude: number;
  longitude: number;
  phone?: string;
  whatsapp?: string;
  is_open: boolean;
  active: boolean;
  /** Service area radius (km). Address is radius ke andar ho to deliverable. */
  radius_km: number;
  delivery: StoreDeliverySettings;
  /** Optional: { mon: "09:00-23:00", ... } — abhi koi enforcement nahi */
  opening_hours?: Record<string, string>;
  updated_at?: string;
}

export interface Store extends StoreDoc {
  id: string;
}

export interface StoreMatch {
  store: Store;
  distanceKm: number;
}

export interface StoreConfig {
  store: Store;
  shopLocation: { latitude: number; longitude: number; address?: string };
  settings: StoreDeliverySettings;
  isOpen: boolean;
}

export interface GetStoresOptions {
  /** Cache ignore karke Firestore se fresh padho */
  forceRefresh?: boolean;
  timeoutMs?: number;
}

export interface NearestStoreOptions {
  /**
   * true → sirf wahi store return karo jis ke `radius_km` ke andar address ho.
   * false (default) → nearest active store, chahe radius se bahar ho
   * (UI me "nearest store X km away" dikhane ke liye).
   */
  onlyIfDeliverable?: boolean;
  timeoutMs?: number;
}

const COLLECTION = 'stores';
const DEFAULT_TIMEOUT_MS = 8000;
/**
 * Firestore reads kam karne ke liye chhota cache. 5 min bahut lamba tha: admin
 * fee/status badalta tha aur buyer ko purani value milti rehti thi. 60s rakha
 * hai — writes clearStoresCache() se foran invalidate hote hain.
 */
const CACHE_TTL_MS = 60 * 1000;

let activeStoresCache: { stores: Store[]; fetchedAt: number } | null = null;
const storeCache = new Map<string, { store: Store; fetchedAt: number }>();

const withTimeout = <T>(task: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    task,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Timeout reading stores from Firestore')), ms),
    ),
  ]);

const toNumber = (value: unknown): number | null => {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
};

const normalizeDelivery = (raw: any): StoreDeliverySettings => {
  const baseFee = toNumber(raw?.base_fee);
  const perKmFee = toNumber(raw?.per_km_fee);
  const minOrder = toNumber(raw?.min_order);
  const freeAbove = toNumber(raw?.free_delivery_above);

  return {
    base_fee: baseFee ?? 0,
    per_km_fee: perKmFee ?? 0,
    ...(minOrder !== null ? { min_order: minOrder } : {}),
    ...(freeAbove !== null ? { free_delivery_above: freeAbove } : {}),
  };
};

/**
 * Firestore doc → Store. Coordinates ke bagair store routing ke qabil nahi,
 * is liye aise doc ko null kar dete hain (console me adhoora doc chhod dene
 * par app crash na ho).
 */
const normalizeStore = (id: string, raw: any): Store | null => {
  if (!raw) return null;

  const latitude = toNumber(raw.latitude ?? raw.lat);
  const longitude = toNumber(raw.longitude ?? raw.lng ?? raw.lon);
  if (latitude === null || longitude === null) {
    console.warn(`[stores] "${id}" me valid latitude/longitude nahi — skip`);
    return null;
  }

  const radiusKm = toNumber(raw.radius_km ?? raw.radius);

  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : id,
    city: typeof raw.city === 'string' && raw.city.trim() ? raw.city.trim() : id,
    ...(typeof raw.address === 'string' && raw.address.trim() ? { address: raw.address.trim() } : {}),
    latitude,
    longitude,
    ...(typeof raw.phone === 'string' ? { phone: raw.phone } : {}),
    ...(typeof raw.whatsapp === 'string' ? { whatsapp: raw.whatsapp } : {}),
    is_open: raw.is_open !== false,
    active: raw.active !== false,
    radius_km: radiusKm !== null && radiusKm > 0 ? radiusKm : 15,
    delivery: normalizeDelivery(raw.delivery),
    ...(raw.opening_hours && typeof raw.opening_hours === 'object'
      ? { opening_hours: raw.opening_hours as Record<string, string> }
      : {}),
    ...(typeof raw.updated_at === 'string' ? { updated_at: raw.updated_at } : {}),
  };
};

const isFresh = (fetchedAt: number): boolean => Date.now() - fetchedAt < CACHE_TTL_MS;

/**
 * Sirf `active: true` stores, city ke naam se sorted.
 * Network/rules error par last known cache wapas karta hai (crash nahi).
 */
const fetchActiveStores = async (timeoutMs: number): Promise<Store[]> => {
  const snapshot = await withTimeout(
    firebaseDb.collection(COLLECTION).where('active', '==', true).get(),
    timeoutMs,
  );

  const stores = snapshot.docs
    .map((doc) => normalizeStore(doc.id, doc.data()))
    .filter((store): store is Store => store !== null)
    .sort((a, b) => a.city.localeCompare(b.city));

  activeStoresCache = { stores, fetchedAt: Date.now() };
  stores.forEach((store) => storeCache.set(store.id, { store, fetchedAt: Date.now() }));

  return stores;
};

export const getActiveStores = async (options: GetStoresOptions = {}): Promise<Store[]> => {
  const { forceRefresh = false, timeoutMs = DEFAULT_TIMEOUT_MS } = options;

  if (!forceRefresh && activeStoresCache && isFresh(activeStoresCache.fetchedAt)) {
    return activeStoresCache.stores;
  }

  try {
    return await fetchActiveStores(timeoutMs);
  } catch (error) {
    console.warn('[stores] active stores read failed:', (error as Error)?.message || error);
    return activeStoresCache?.stores ?? [];
  }
};

/**
 * `getActiveStores` jaisa hi, magar read fail hone par error throw karta hai.
 * Delivery routing ko farq chahiye: "koi store configured nahi" (legacy
 * fallback theek hai) vs "read fail hui" (fallback khatarnak hai — offline
 * buyer ka order galti se purane single shop par stamp ho jayega).
 */
export const getActiveStoresStrict = async (
  options: GetStoresOptions = {},
): Promise<Store[]> => {
  const { forceRefresh = false, timeoutMs = DEFAULT_TIMEOUT_MS } = options;

  if (!forceRefresh && activeStoresCache && isFresh(activeStoresCache.fetchedAt)) {
    return activeStoresCache.stores;
  }

  return fetchActiveStores(timeoutMs);
};

/** Ek store ka doc. Nahi mila / inactive hai to null. */
export const getStore = async (
  storeId: string,
  options: { forceRefresh?: boolean; timeoutMs?: number } = {},
): Promise<Store | null> => {
  const id = String(storeId || '').trim();
  if (!id) return null;

  const { forceRefresh = false, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const cached = storeCache.get(id);
  if (!forceRefresh && cached && isFresh(cached.fetchedAt)) return cached.store;

  try {
    const doc = await withTimeout(firebaseDb.collection(COLLECTION).doc(id).get(), timeoutMs);
    if (!doc.exists()) return null;

    const store = normalizeStore(doc.id, doc.data());
    if (!store) return null;

    storeCache.set(id, { store, fetchedAt: Date.now() });
    return store;
  } catch (error) {
    console.warn(`[stores] "${id}" read failed:`, (error as Error)?.message || error);
    return cached?.store ?? null;
  }
};

const isValidCoordinate = (latitude: number, longitude: number): boolean =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  Math.abs(latitude) <= 90 &&
  Math.abs(longitude) <= 180 &&
  !(latitude === 0 && longitude === 0);

/**
 * Delivery address ke liye store dhoondo (haversine, km).
 *
 * - Default: nearest active store, chahe radius se bahar ho.
 * - `onlyIfDeliverable: true`: sirf tab return karo jab address us store ke
 *   `radius_km` ke andar ho — warna null ("hum yahan deliver nahi karte").
 */
export const getNearestStore = async (
  latitude: number,
  longitude: number,
  options: NearestStoreOptions = {},
): Promise<StoreMatch | null> => {
  const { onlyIfDeliverable = false, timeoutMs = DEFAULT_TIMEOUT_MS } = options;

  if (!isValidCoordinate(latitude, longitude)) {
    console.warn('[stores] invalid coordinates, nearest store skip');
    return null;
  }

  const stores = await getActiveStores({ timeoutMs });
  if (stores.length === 0) return null;

  let best: StoreMatch | null = null;

  stores.forEach((store) => {
    const distanceKm = calculateDistance(latitude, longitude, store.latitude, store.longitude);
    if (onlyIfDeliverable && distanceKm > store.radius_km) return;
    if (!best || distanceKm < best.distanceKm) best = { store, distanceKm };
  });

  return best;
};

/**
 * Ek store ki delivery config — Step 3 me `readDeliveryConfig()` ki jagah
 * ye use hoga. Store nahi mila to null (caller purane `settings/delivery`
 * fallback par ja sakta hai).
 */
export const readStoreConfig = async (
  storeId: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<StoreConfig | null> => {
  const store = await getStore(storeId, { timeoutMs });
  if (!store) return null;

  return {
    store,
    shopLocation: {
      latitude: store.latitude,
      longitude: store.longitude,
      ...(store.address ? { address: store.address } : {}),
    },
    settings: store.delivery,
    isOpen: store.is_open,
  };
};

/**
 * Admin ke liye: saare stores (active + inactive) — city management screen.
 * Buyer app `getActiveStores()` use karta hai (sirf active).
 */
export const getAllStores = async (
  options: { timeoutMs?: number } = {},
): Promise<Store[]> => {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const snapshot = await withTimeout(
    firebaseDb.collection(COLLECTION).get(),
    timeoutMs,
  );

  const stores = snapshot.docs
    .map((doc) => normalizeStore(doc.id, doc.data()))
    .filter((store): store is Store => store !== null)
    .sort((a, b) => a.city.localeCompare(b.city));

  return stores;
};

/**
 * Admin: city/store create ya update. `storeId` slug hota hai (`lahore`,
 * `peshawar`). Merge write — partial update ke liye bhi use ho sakta hai.
 * Cache invalidate karta hai taake buyer/admin ko foran nayi value mile.
 */
export const saveStore = async (
  storeId: string,
  patch: Partial<StoreDoc> & Record<string, any>,
): Promise<void> => {
  const id = String(storeId || '').trim();
  if (!id) throw new Error('storeId required');

  await firebaseDb
    .collection(COLLECTION)
    .doc(id)
    .set({ ...patch, updated_at: new Date().toISOString() }, { merge: true });

  clearStoresCache();
};

/** Cache clear — store settings save karne ke baad call karo. */
export const clearStoresCache = (): void => {
  activeStoresCache = null;
  storeCache.clear();
};

/**
 * Ek store doc partial update (admin status/fee/location writes).
 * Cache clear karta hai taake usi session me nayi values padhi jayein.
 */
export const updateStore = async (
  storeId: string,
  patch: {
    is_open?: boolean;
    address?: string;
    latitude?: number;
    longitude?: number;
    delivery?: StoreDeliverySettings;
    phone?: string;
    whatsapp?: string;
  },
): Promise<void> => {
  const id = String(storeId || '').trim();
  if (!id) throw new Error('storeId required');

  await firebaseDb
    .collection(COLLECTION)
    .doc(id)
    .set({ ...patch, updated_at: new Date().toISOString() }, { merge: true });

  clearStoresCache();
};
