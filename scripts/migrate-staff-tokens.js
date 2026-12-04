#!/usr/bin/env node
/**
 * Staff FCM token mirror ko per-store docs me migrate karta hai.
 *
 * Pehle sab staff tokens `settings/admin_fcm_tokens` me ikatthe the, is liye
 * Peshawar ka order Lahore admin ko bhi chala jata. Naya layout:
 *
 *   settings/staff_tokens_{storeId}  → us store ke staff devices
 *   settings/admin_fcm_tokens        → sirf store-less staff (owner/super admin)
 *
 * Source of truth `users/{uid}.fcm_tokens` + `users/{uid}.store_id` hai. Ye
 * script dono se exact mirror dobara banata hai (idempotent — jitni baar
 * chalao, same result).
 *
 * Usage:
 *   node scripts/migrate-staff-tokens.js           # dry run: sirf report
 *   node scripts/migrate-staff-tokens.js --apply
 */

const path = require('path');

const ROOT = path.join(__dirname, '..');
const admin = require(path.join(ROOT, 'doorstore-backend', 'node_modules', 'firebase-admin'));
const serviceAccount = require(path.join(ROOT, 'doorstore-backend', 'serviceAccountKey.json'));

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');

const STAFF_ROLES = ['admin', 'shopkeeper'];
const LEGACY_DOC_ID = 'admin_fcm_tokens';
const STORE_PREFIX = 'staff_tokens_';
const MAX_TOKENS = 20;

const docIdFor = (storeId) =>
  typeof storeId === 'string' && storeId.trim()
    ? `${STORE_PREFIX}${storeId.trim()}`
    : LEGACY_DOC_ID;

async function main() {
  const usersSnap = await db.collection('users').where('role', 'in', STAFF_ROLES).get();

  /** docId → tokens (order: pehle mile wale pehle, cap ke saath) */
  const target = new Map();

  usersSnap.forEach((doc) => {
    const data = doc.data();
    const tokens = Array.isArray(data.fcm_tokens)
      ? data.fcm_tokens.filter((t) => typeof t === 'string' && t.length > 0)
      : [];
    if (tokens.length === 0) return;

    const docId = docIdFor(data.store_id);
    const existing = target.get(docId) || [];
    const merged = [...existing];
    tokens.forEach((token) => {
      if (!merged.includes(token)) merged.push(token);
    });
    target.set(docId, merged.slice(0, MAX_TOKENS));
  });

  // Jitne mirror docs settings me hain unhe bhi include karo taake purani
  // (galat store ki) entries clear ho jayein.
  const settingsSnap = await db.collection('settings').get();
  settingsSnap.forEach((doc) => {
    if (doc.id === LEGACY_DOC_ID || doc.id.startsWith(STORE_PREFIX)) {
      if (!target.has(doc.id)) target.set(doc.id, []);
    }
  });

  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (koi write nahi)\n');
  console.log(`Staff users: ${usersSnap.size}`);
  Array.from(target.entries()).forEach(([docId, tokens]) => {
    console.log(`  settings/${docId}: ${tokens.length} token(s)`);
  });

  if (!APPLY) {
    console.log('\nApply ke liye --apply lagao.');
    return;
  }

  const batch = db.batch();
  target.forEach((tokens, docId) => {
    batch.set(
      db.collection('settings').doc(docId),
      {
        fcm_tokens: tokens,
        store_id: docId === LEGACY_DOC_ID ? null : docId.slice(STORE_PREFIX.length),
        fcm_tokens_updated_at: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
  await batch.commit();
  console.log(`\nDone: ${target.size} mirror doc(s) updated.`);
}

main().catch((error) => {
  console.error('Migration failed:', error?.message || error);
  process.exit(1);
});
