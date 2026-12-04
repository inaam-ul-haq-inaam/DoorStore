#!/usr/bin/env node
/**
 * Multi-city backfill — purane single-store data ko `store_id` se tag karta hai.
 *
 * Step 5 ke baad admin app ke queries `where('store_id', '==', <admin ka store>)`
 * chalate hain. Step 3 se pehle ka data (orders, chats) aur purane staff
 * accounts par ye field nahi hai, is liye wo store-scoped lists me nahi aayenge.
 * Ye script sirf MISSING fields bharta hai — koi existing value overwrite
 * nahi hoti.
 *
 *   - users (role: admin/shopkeeper) bina store_id  → store_id
 *   - orders bina store_id                          → store_id + store_name/store_city/store_phone
 *   - chats bina store_id                           → store_id
 *
 * Usage:
 *   node scripts/backfill-multicity.js                       # dry run: sirf report
 *   node scripts/backfill-multicity.js --apply               # lahore (default) par apply
 *   node scripts/backfill-multicity.js --apply --store=peshawar
 *   node scripts/backfill-multicity.js --apply --skip-users  # sirf orders/chats
 *   node scripts/backfill-multicity.js --apply --skip-orders --skip-chats
 */

const path = require('path');

const ROOT = path.join(__dirname, '..');
const admin = require(path.join(ROOT, 'doorstore-backend', 'node_modules', 'firebase-admin'));
const serviceAccount = require(path.join(ROOT, 'doorstore-backend', 'serviceAccountKey.json'));

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const STORE_ID = ((args.find((a) => a.startsWith('--store=')) || '').split('=')[1] || 'lahore').trim();
const SKIP_USERS = args.includes('--skip-users');
const SKIP_ORDERS = args.includes('--skip-orders');
const SKIP_CHATS = args.includes('--skip-chats');

const STAFF_ROLES = ['admin', 'shopkeeper'];
const hasStoreId = (data) => typeof data?.store_id === 'string' && data.store_id.trim().length > 0;

async function commitInBatches(updates) {
  for (let i = 0; i < updates.length; i += 400) {
    const chunk = updates.slice(i, i + 400);
    const batch = db.batch();
    chunk.forEach(({ ref, data }) => batch.set(ref, data, { merge: true }));
    await batch.commit();
  }
}

async function main() {
  const storeSnap = await db.doc(`stores/${STORE_ID}`).get();
  if (!storeSnap.exists) {
    console.error(`stores/${STORE_ID} mojood nahi — pehle scripts/seed-stores.js chalao.`);
    process.exit(1);
  }
  const store = storeSnap.data();
  const storeStamp = {
    store_id: STORE_ID,
    store_name: store.name,
    store_city: store.city,
    store_phone: store.phone || store.whatsapp || null,
  };

  console.log(`Store: ${STORE_ID} (${store.name}, ${store.city})`);
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (koi write nahi)\n');

  const updates = [];

  if (!SKIP_USERS) {
    const staffSnap = await db.collection('users').where('role', 'in', STAFF_ROLES).get();
    const pending = staffSnap.docs.filter((doc) => !hasStoreId(doc.data()));
    console.log(`Users: ${staffSnap.size} staff, ${pending.length} bina store_id`);
    pending.forEach((doc) => {
      const data = doc.data();
      console.log(`  - ${data.email || '(no email)'}  uid=${doc.id}  role=${data.role}`);
      updates.push({ ref: doc.ref, data: { store_id: STORE_ID } });
    });
  }

  if (!SKIP_ORDERS) {
    const ordersSnap = await db.collection('orders').get();
    const pending = ordersSnap.docs.filter((doc) => !hasStoreId(doc.data()));
    console.log(`Orders: ${ordersSnap.size} total, ${pending.length} bina store_id`);
    pending.forEach((doc) => updates.push({ ref: doc.ref, data: storeStamp }));
  }

  if (!SKIP_CHATS) {
    const chatsSnap = await db.collection('chats').get();
    const pending = chatsSnap.docs.filter((doc) => !hasStoreId(doc.data()));
    console.log(`Chats: ${chatsSnap.size} total, ${pending.length} bina store_id`);
    pending.forEach((doc) => updates.push({ ref: doc.ref, data: { store_id: STORE_ID } }));
  }

  if (!APPLY) {
    console.log(`\nDry run: ${updates.length} documents update honge. Apply ke liye --apply lagao.`);
    return;
  }

  await commitInBatches(updates);
  console.log(`\nDone: ${updates.length} documents update ho gaye.`);
}

main().catch((error) => {
  console.error('Backfill failed:', error?.message || error);
  process.exit(1);
});
