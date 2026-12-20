/**
 * Reset the Trips Management system.
 *
 * Usage:
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=secret node scripts/reset-trips.mjs
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=secret node scripts/reset-trips.mjs --dry-run
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=secret node scripts/reset-trips.mjs --with-all-expenses-bills
 *
 * What it does:
 *   1. Signs in with Firebase Auth (admin account required by rules).
 *   2. Verifies the signed-in user is an active admin via users/{uid}.
 *   3. Backs up `trips`, and the trip-linked `expenses`/`bills`, to
 *      scripts/backup/trips-reset-<timestamp>.json.
 *   4. Deletes every document in `trips`.
 *   5. Deletes only expenses/bills whose `tripId` refers to a deleted trip.
 *      Standalone expenses/bills (no tripId) are preserved by default.
 *      Pass --with-all-expenses-bills to delete every expense/bill too.
 *   6. Verifies the `trips` collection is empty.
 *
 * The trip ID generator (nextTripId) scans the collection, so after deletion
 * the first new trip will automatically receive TRP-<year>-001. No code change
 * is required for numbering.
 */
import { initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { getFirestore, collection, getDocs, deleteDoc, doc, getDoc } from 'firebase/firestore'
import { confirmDestructive } from './lib/confirm.mjs'
import fs from 'node:fs'
import path from 'node:path'

const env = (k) => process.env[k]

function loadEnv() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([^#=]+)=(.*)$/)
      const key = m?.[1].trim()
      // Never load Admin credentials from disk; pass them inline per run.
      if (m && !['ADMIN_EMAIL', 'ADMIN_PASSWORD'].includes(key) && !process.env[key]) {
        process.env[key] = m[2].trim()
      }
    }
  }
}
loadEnv()

const email = env('ADMIN_EMAIL')
const password = env('ADMIN_PASSWORD')
if (!email || !password) {
  console.error('Pass ADMIN_EMAIL and ADMIN_PASSWORD inline in the environment for this run (never store them in .env.local).')
  process.exit(1)
}
if (!env('VITE_FIREBASE_PROJECT_ID')) {
  console.error('Firebase env vars missing (.env.local).')
  process.exit(1)
}

const firebaseConfig = {
  apiKey: env('VITE_FIREBASE_API_KEY'),
  authDomain: env('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: env('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: env('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: env('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: env('VITE_FIREBASE_APP_ID'),
  measurementId: env('VITE_FIREBASE_MEASUREMENT_ID'),
}

const args = process.argv.slice(2)
const DRY_RUN = args.includes('--dry-run')
const WITH_ALL = args.includes('--with-all-expenses-bills')

const app = initializeApp(firebaseConfig)
const auth = getAuth(app)
const db = getFirestore(app)

async function fetchAll(name) {
  const snap = await getDocs(collection(db, name))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

async function main() {
  console.log('Project:', env('VITE_FIREBASE_PROJECT_ID'))
  console.log('Mode:', DRY_RUN ? 'DRY RUN (no deletes)' : 'DELETE', WITH_ALL ? '+ all expenses/bills' : '(trip-linked only)')
  console.log('Signing in as', email)
  await signInWithEmailAndPassword(auth, email, password)
  console.log('Signed in.')

  const userSnap = await getDoc(doc(db, 'users', auth.currentUser.uid))
  const role = userSnap.exists() ? userSnap.data()?.role : null
  const active = userSnap.exists() ? userSnap.data()?.active !== false : false
  console.log('Role:', role, 'active:', active)
  if (role !== 'admin' || !active) {
    console.error('Aborting — only active admin accounts may reset trips.')
    process.exit(1)
  }

  const trips = await fetchAll('trips')
  const expenses = await fetchAll('expenses')
  const bills = await fetchAll('bills')
  const tripIds = new Set(trips.map((t) => t.id))

  const linkedExpenses = expenses.filter((e) => tripIds.has(e.tripId))
  const linkedBills = bills.filter((b) => tripIds.has(b.tripId))
  const expensesToDelete = WITH_ALL ? expenses : linkedExpenses
  const billsToDelete = WITH_ALL ? bills : linkedBills

  console.log('Found:', { trips: trips.length, expenses: expenses.length, bills: bills.length })
  console.log('Will delete:', { trips: trips.length, expenses: expensesToDelete.length, bills: billsToDelete.length })

  if (DRY_RUN) {
    console.log('Dry run complete — no changes made.')
    process.exit(0)
  }

  const confirmed = await confirmDestructive(
    args,
    `About to permanently delete ${trips.length} trips, ${expensesToDelete.length} expenses and ${billsToDelete.length} bills.`,
  )
  if (!confirmed) {
    console.log('Cancelled — nothing was deleted.')
    process.exit(0)
  }

  const backup = {
    createdAt: new Date().toISOString(),
    trips,
    expenses: expensesToDelete,
    bills: billsToDelete,
    counts: { trips: trips.length, expenses: expensesToDelete.length, bills: billsToDelete.length },
  }
  const backupDir = path.resolve(process.cwd(), 'scripts', 'backup')
  fs.mkdirSync(backupDir, { recursive: true })
  const backupFile = path.join(backupDir, `trips-reset-${Date.now()}.json`)
  fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2))
  console.log('Backup written:', backupFile)

  let deletedTrips = 0, deletedExpenses = 0, deletedBills = 0
  for (const t of trips) { await deleteDoc(doc(db, 'trips', t.id)); deletedTrips++ }
  for (const e of expensesToDelete) { await deleteDoc(doc(db, 'expenses', e.id)); deletedExpenses++ }
  for (const b of billsToDelete) { await deleteDoc(doc(db, 'bills', b.id)); deletedBills++ }

  const verify = await getDocs(collection(db, 'trips'))
  console.log('Deleted:', { trips: deletedTrips, expenses: deletedExpenses, bills: deletedBills })
  console.log('Verification — trips remaining:', verify.size)
  if (verify.size !== 0) {
    console.error('WARNING: trips collection is not empty after reset.')
    process.exit(1)
  }
  console.log('Reset complete. Next trip will be TRP-' + new Date().getFullYear() + '-001.')
  process.exit(0)
}

main().catch((err) => { console.error('FAILED:', err); process.exit(1) })
