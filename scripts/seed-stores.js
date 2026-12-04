#!/usr/bin/env node
/**
 * stores/{storeId} create/seed — multi-city branches.
 *
 * Lahore doc ki location + delivery values live Firestore se uthata hai
 * (`settings/delivery`, `settings/store_status`, `shop_info/contact`), taake
 * placeholder values live routing/fee ko galat na karein. Peshawar doc
 * placeholder values ke sath banta hai (client se confirm karke update karna).
 *
 * Usage:
 *   node scripts/seed-stores.js            # missing docs create, existing skip
 *   node scripts/seed-stores.js --force    # existing docs overwrite
 *   node scripts/seed-stores.js --only=lahore
 *
 * Idempotent hai — dobara chalane par kuch duplicate nahi hota.
 */

const path = require('path');

const ROOT = path.join(__dirname, '..');
const admin = require(path.join(ROOT, 'doorstore-backend', 'node_modules', 'firebase-admin'));
const serviceAccount = require(path.join(ROOT, 'doorstore-backend', 'serviceAccountKey.json'));

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const ONLY = (args.find((a) => a.startsWith('--only=')) || '').split('=')[1] || null;

const num = (value, fallback) => {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : fallback;
};

const pickLocation = (raw) => {
  if (!raw) return null;
  const latitude = num(raw.latitude ?? raw.lat, null);
  const longitude = num(raw.longitude ?? raw.lng ?? raw.lon, null);
  if (latitude === null || longitude === null) return null;
  return {
    latitude,
    longitude,
    address: typeof raw.address === 'string' && raw.address.trim() ? raw.address.trim() : undefined,
  };
};

const openingHours = {
  mon: '09:00-23:00',
  tue: '09:00-23:00',
  wed: '09:00-23:00',
  thu: '09:00-23:00',
  fri: '09:00-23:00',
  sat: '09:00-23:00',
  sun: '09:00-23:00',
};

async function buildLahoreDoc() {
  const [deliverySnap, statusSnap, contactSnap, staffSnap] = await Promise.all([
    db.doc('settings/delivery').get(),
    db.doc('settings/store_status').get(),
    db.doc('shop_info/contact').get(),
    db.collection('users').where('role', 'in', ['admin', 'shopkeeper']).limit(1).get(),
  ]);

  const delivery = deliverySnap.exists ? deliverySnap.data() : {};
  const settings = delivery.delivery_settings || {};

  let location = pickLocation(delivery.shop_location);
  if (!location && !staffSnap.empty) {
    location = pickLocation(staffSnap.docs[0].data().shop_location);
  }

  const contact = contactSnap.exists ? contactSnap.data() : {};
  const phone =
    (typeof contact.whatsapp === 'string' && contact.whatsapp) ||
    (typeof contact.phone === 'string' && contact.phone) ||
    (typeof contact.number === 'string' && contact.number) ||
    '03025769675';

  const baseFee = num(settings.base_fee, null);
  const perKmFee = num(settings.per_km_fee, null);

  if (!location) {
    console.warn('⚠️  settings/delivery me shop_location nahi mila — Lahore placeholder location use ho rahi hai');
  }
  if (baseFee === null || perKmFee === null) {
    console.warn('⚠️  delivery_settings me base_fee / per_km_fee nahi mila — 100 / 40 placeholder use ho rahi hai');
  }

  return {
    name: 'DoorStore Lahore',
    city: 'Lahore',
    address: location?.address || 'Chung, Lahore',
    latitude: location?.latitude ?? 31.5204,
    longitude: location?.longitude ?? 74.3587,
    phone,
    whatsapp: phone,
    is_open: statusSnap.exists ? statusSnap.data().is_open !== false : true,
    active: true,
    radius_km: 15,
    delivery: {
      base_fee: baseFee ?? 100,
      per_km_fee: perKmFee ?? 40,
    },
    opening_hours: openingHours,
    updated_at: new Date().toISOString(),
  };
}

const peshawarDoc = () => ({
  name: 'DoorStore Peshawar',
  city: 'Peshawar',
  address: 'University Road, Peshawar',
  latitude: 34.0151,
  longitude: 71.5249,
  phone: '03000000000',
  whatsapp: '03000000000',
  is_open: true,
  active: true,
  radius_km: 12,
  delivery: {
    base_fee: 100,
    per_km_fee: 40,
  },
  opening_hours: openingHours,
  updated_at: new Date().toISOString(),
});

async function upsert(storeId, data) {
  if (ONLY && ONLY !== storeId) return;
  const ref = db.collection('stores').doc(storeId);
  const existing = await ref.get();

  if (existing.exists && !FORCE) {
    const current = existing.data();
    console.log(`• stores/${storeId}: already exists — skipped (use --force to overwrite)`);
    console.log(
      `  lat/lng: ${current.latitude}, ${current.longitude} | fee: ${current.delivery?.base_fee} + ${current.delivery?.per_km_fee}/km | active: ${current.active} | open: ${current.is_open}`,
    );
    return;
  }

  await ref.set(data);
  console.log(`✓ stores/${storeId}: ${existing.exists ? 'overwritten' : 'created'}`);
  console.log(
    `  ${data.name} | ${data.address} | lat/lng: ${data.latitude}, ${data.longitude} | fee: ${data.delivery.base_fee} + ${data.delivery.per_km_fee}/km | radius: ${data.radius_km}km`,
  );
}

(async () => {
  console.log(`Project: ${serviceAccount.project_id}\n`);
  const lahore = await buildLahoreDoc();
  await upsert('lahore', lahore);
  await upsert('peshawar', peshawarDoc());
  console.log('\nDone.');
  process.exit(0);
})().catch((error) => {
  console.error('Seed failed:', error.message);
  process.exit(1);
});
