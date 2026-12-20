/**
 * Reset the Expenses Management module.
 *
 * Usage:
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=secret node scripts/reset-expenses.mjs
 *
 * What it does:
 *   1. Signs in with Firebase Auth (admin/staff account required by rules).
 *   2. Backs up the `expenses` collection to scripts/backup/expenses-reset-<timestamp>.json.
 *   3. Deletes every document in `expenses`.
 *
 * The expense ID generator (nextExpenseId) scans the collection, so after
 * deletion the first new expense will automatically receive EXP-<year>-0001.
 * No code change is required for numbering.
 *
 * Note: trips and bills are NOT touched by this script.
 */
import { initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { getFirestore, collection, getDocs, deleteDoc, doc } from 'firebase/firestore'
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

const firebaseConfig = {
  apiKey: env('VITE_FIREBASE_API_KEY'),
  authDomain: env('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: env('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: env('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: env('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: env('VITE_FIREBASE_APP_ID'),
  measurementId: env('VITE_FIREBASE_MEASUREMENT_ID'),
}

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

const app = initializeApp(firebaseConfig)
const auth = getAuth(app)
const db = getFirestore(app)

async function main() {
  console.log('Signing in as', email)
  await signInWithEmailAndPassword(auth, email, password)
  console.log('Signed in.')

  const snap = await getDocs(collection(db, 'expenses'))
  const expenses = snap.docs.map((d) => ({ id: d.id, ...d.data() }))

  const backupDir = path.resolve(process.cwd(), 'scripts', 'backup')
  fs.mkdirSync(backupDir, { recursive: true })
  const backupFile = path.join(backupDir, `expenses-reset-${Date.now()}.json`)
  fs.writeFileSync(backupFile, JSON.stringify({ createdAt: new Date().toISOString(), expenses, count: expenses.length }, null, 2))
  console.log('Backup written:', backupFile, '(', expenses.length, 'records )')

  const confirmed = await confirmDestructive(
    process.argv.slice(2),
    `About to permanently delete ${expenses.length} expense records.`,
  )
  if (!confirmed) {
    console.log('Cancelled — nothing was deleted.')
    process.exit(0)
  }

  console.log(`Deleting ${expenses.length} expense records...`)
  let deleted = 0
  for (const e of expenses) { await deleteDoc(doc(db, 'expenses', e.id)); deleted++ }
  console.log('Deleted:', deleted)

  console.log('First new expense id will be: EXP-' + new Date().getFullYear() + '-0001')
  process.exit(0)
}

main().catch((err) => { console.error('FAILED:', err); process.exit(1) })
