#!/usr/bin/env node
/**
 * Legacy chat threads ko per-store threads me migrate karta hai.
 *
 * Pehle chat doc id sirf customer ka uid tha (`chats/{uid}`), is liye ek buyer
 * ki Lahore aur Peshawar admin ek hi thread dekh sakte the. Naya format:
 *
 *   chats/{storeId}_{uid}   (e.g. `chats/lahore_AbC123`)
 *
 * Script har purane doc ko us ke `store_id` ke saath naye id par copy karta
 * hai (messages subcollection bhi), phir purana doc delete karta hai — warna
 * admin inbox me duplicate thread dikhega. Purana doc rakhna ho to --keep-old.
 *
 * Usage:
 *   node scripts/migrate-chats-store-threads.js             # dry run
 *   node scripts/migrate-chats-store-threads.js --apply
 *   node scripts/migrate-chats-store-threads.js --apply --keep-old
 */

const path = require('path');

const ROOT = path.join(__dirname, '..');
const admin = require(path.join(ROOT, 'doorstore-backend', 'node_modules', 'firebase-admin'));
const serviceAccount = require(path.join(ROOT, 'doorstore-backend', 'serviceAccountKey.json'));

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const KEEP_OLD = args.includes('--keep-old');
const BATCH_SIZE = 400;

const deleteCollection = async (ref) => {
  let snapshot = await ref.limit(BATCH_SIZE).get();
  while (!snapshot.empty) {
    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    snapshot = await ref.limit(BATCH_SIZE).get();
  }
};

async function main() {
  const chatsSnap = await db.collection('chats').get();

  const jobs = [];
  const skipped = [];

  chatsSnap.forEach((doc) => {
    // Naye format ke docs already migrated hain (store slug me '_' nahi hota,
    // uid me bhi nahi — is liye '_' ka hona hi naya format hai).
    if (doc.id.includes('_')) return;

    const data = doc.data();
    const storeId = typeof data.store_id === 'string' ? data.store_id.trim() : '';
    if (!storeId) {
      skipped.push(doc.id);
      return;
    }
    jobs.push({ oldId: doc.id, newId: `${storeId}_${doc.id}`, data });
  });

  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (koi write nahi)\n');
  console.log(`Chat docs: ${chatsSnap.size}`);
  console.log(`Migrate: ${jobs.length}`);
  jobs.forEach((job) => console.log(`  chats/${job.oldId} -> chats/${job.newId}`));
  if (skipped.length) {
    console.log(`\nSkipped (store_id missing): ${skipped.length}`);
    skipped.forEach((id) => console.log(`  chats/${id}`));
  }
  console.log(KEEP_OLD ? 'Purane docs rakhe jayenge (--keep-old).' : 'Purane docs delete honge.');

  if (!APPLY) {
    console.log('\nApply ke liye --apply lagao.');
    return;
  }

  for (const job of jobs) {
    const oldRef = db.collection('chats').doc(job.oldId);
    const newRef = db.collection('chats').doc(job.newId);

    await newRef.set({ ...job.data, store_id: job.data.store_id }, { merge: false });

    const messagesSnap = await oldRef.collection('messages').get();
    for (let i = 0; i < messagesSnap.docs.length; i += BATCH_SIZE) {
      const batch = db.batch();
      messagesSnap.docs.slice(i, i + BATCH_SIZE).forEach((message) => {
        batch.set(newRef.collection('messages').doc(message.id), message.data());
      });
      await batch.commit();
    }

    if (!KEEP_OLD) {
      await deleteCollection(oldRef.collection('messages'));
      await oldRef.delete();
    }

    console.log(`migrated chats/${job.oldId} -> chats/${job.newId} (${messagesSnap.size} message(s))`);
  }

  console.log(`\nDone: ${jobs.length} chat thread(s) migrated.`);
}

main().catch((error) => {
  console.error('Migration failed:', error?.message || error);
  process.exit(1);
});
