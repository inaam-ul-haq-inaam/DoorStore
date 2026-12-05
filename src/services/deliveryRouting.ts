import { ORS_API_KEY } from '@env';
import { getActiveStoresStrict, getNearestStore, Store, StoreMatch } from './stores';
import { readDeliveryConfig } from './deliveryConfig';
import { calculateDistance } from '../utils/distanceUtils';

/**
 * Delivery routing — address (lat/lng) se store + delivery fee resolve karta
 * hai. Buyer app ke cart aur checkout dono yahan se guzarte hain, taake fee
 * hamesha usi store ki config se aaye jis par order jayega.
 *
 * Rules:
 * - `stores` collection me koi active store nahi (ya abhi configure nahi hui)
 *   → purana single-shop `settings/delivery` fallback (`store: null`).
 * - Active stores hain magar address kisi store ke `radius_km` se bahar →
 *   `out_of_area` (order block).
 * - `stores` read fail (offline / rules) → `error`, legacy fallback NAHI —
 *   warna Peshawar ka order ghalti se Lahore store par chala jata.
 */

// Key `.env` se aati hai (repo public hai — source me kabhi na rakho).
// Key na ho to network call skip kar ke straight-line distance use hoti hai.
const ORS_TIMEOUT_MS = 8000;

const withTimeout = <T>(task: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    task,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Slow or weak internet connection.')), ms),
    ),
  ]);

/**
 * Driving distance (km) from → to. ORS fail/timeout ho to straight-line
 * (haversine) fallback — pehle cart/checkout me yahi logic duplicate thi.
 */
export const getDrivingDistanceKm = async (
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
): Promise<number> => {
  const straightLine = calculateDistance(fromLat, fromLng, toLat, toLng);

  if (!ORS_API_KEY) return straightLine;

  try {
    const response = await withTimeout(
      fetch(
        `https://api.openrouteservice.org/v2/directions/driving-car?api_key=${ORS_API_KEY}&start=${fromLng},${fromLat}&end=${toLng},${toLat}`,
      ),
      ORS_TIMEOUT_MS,
    );

    if (!response.ok) return straightLine;

    const data: any = await response.json();
    const meters = data?.features?.[0]?.properties?.summary?.distance;
    const km = typeof meters === 'number' ? meters / 1000 : 0;
    return km > 0 ? km : straightLine;
  } catch {
    return straightLine;
  }
};

export interface ResolvedDelivery {
  status: 'ok';
  /** null = legacy single-shop fallback (koi store configured nahi) */
  store: Store | null;
  distanceKm: number;
  deliveryFee: number;
  shopAddress?: string;
}

export interface OutOfAreaDelivery {
  status: 'out_of_area';
  /** Nearest active store (message dikhane ke liye), radius se bahar */
  nearest: StoreMatch | null;
}

export interface FailedDelivery {
  status: 'error';
  message: string;
}

export type DeliveryResolution = ResolvedDelivery | OutOfAreaDelivery | FailedDelivery;

const feeFor = (baseFee: number, perKmFee: number, distanceKm: number): number =>
  Math.round(baseFee + distanceKm * perKmFee);

/**
 * Address ke liye delivery resolve karo: kaunsa store, kitni doori, kitni fee.
 */
export const resolveDelivery = async (
  latitude: number,
  longitude: number,
): Promise<DeliveryResolution> => {
  let stores: Store[];

  try {
    stores = await getActiveStoresStrict();
  } catch (error) {
    console.warn('[delivery] stores read failed:', (error as Error)?.message || error);
    return {
      status: 'error',
      message:
        'Could not load delivery settings. Please check your internet connection and try again.',
    };
  }

  // Legacy: abhi tak koi store doc nahi — purana single-shop config.
  if (stores.length === 0) {
    const config = await readDeliveryConfig();
    if (!config.shopLocation) {
      return {
        status: 'error',
        message: 'Delivery settings are not configured yet. Please contact the shop.',
      };
    }

    const distanceKm = await getDrivingDistanceKm(
      config.shopLocation.latitude,
      config.shopLocation.longitude,
      latitude,
      longitude,
    );

    return {
      status: 'ok',
      store: null,
      distanceKm,
      deliveryFee: feeFor(
        Number(config.settings?.base_fee) || 0,
        Number(config.settings?.per_km_fee) || 0,
        distanceKm,
      ),
      shopAddress: config.shopLocation.address,
    };
  }

  const match = await getNearestStore(latitude, longitude, { onlyIfDeliverable: true });

  if (!match) {
    const nearest = await getNearestStore(latitude, longitude);
    return { status: 'out_of_area', nearest };
  }

  const distanceKm = await getDrivingDistanceKm(
    match.store.latitude,
    match.store.longitude,
    latitude,
    longitude,
  );

  return {
    status: 'ok',
    store: match.store,
    distanceKm,
    deliveryFee: feeFor(match.store.delivery.base_fee, match.store.delivery.per_km_fee, distanceKm),
    shopAddress: match.store.address,
  };
};
