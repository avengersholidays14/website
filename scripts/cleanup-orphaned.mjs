#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth'
import { getFirestore, collection, getDocs, deleteDoc, doc, getDoc } from 'firebase/firestore'
import { confirmDestructive } from './lib/confirm.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
function loadEnvFile(p) {
  if (!existsSync(p)) return {}
  const v = {}
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const i = t.indexOf('=')
    if (i === -1) continue
    const k = t.slice(0, i).trim()
    let val = t.slice(i + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1)
    v[k] = val
  }
  return v
}
const FILE_VARS = loadEnvFile(resolve(ROOT, '.env.local'))
// Admin credentials must come inline from the environment, never from disk.
const ADMIN_ONLY = ['ADMIN_EMAIL', 'ADMIN_PASSWORD']
const env = (k) => (ADMIN_ONLY.includes(k) ? process.env[k] : (process.env[k] ?? FILE_VARS[k]))

const email = env('ADMIN_EMAIL')
const password = env('ADMIN_PASSWORD')
if (!email || !password) { console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD'); process.exit(1) }

const app = initializeApp({
  apiKey: env('VITE_FIREBASE_API_KEY'),
  authDomain: env('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: env('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: env('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: env('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: env('VITE_FIREBASE_APP_ID'),
})
const db = getFirestore(app)
const auth = getAuth(app)

async function main() {
  await signInWithEmailAndPassword(auth, email.trim(), password)
  const userSnap = await getDoc(doc(db, 'users', auth.currentUser.uid))
  if (userSnap.data()?.role !== 'admin' || userSnap.data()?.active === false) {
    console.error('Aborting — admin only'); process.exit(1)
  }

  const tripsSnap = await getDocs(collection(db, 'trips'))
  const tripIds = new Set(tripsSnap.docs.map((d) => d.id))

  const expSnap = await getDocs(collection(db, 'expenses'))
  const billSnap = await getDocs(collection(db, 'bills'))

  const orphanedExp = expSnap.docs.filter((d) => {
    const tid = d.data()?.tripId
    return tid && !tripIds.has(tid)
  })
  const orphanedBill = billSnap.docs.filter((d) => {
    const tid = d.data()?.tripId
    return tid && !tripIds.has(tid)
  })

  console.log('Orphaned expenses:', orphanedExp.length, 'orphaned bills:', orphanedBill.length)

  const confirmed = await confirmDestructive(
    process.argv.slice(2),
    `About to permanently delete ${orphanedExp.length} orphaned expenses and ${orphanedBill.length} orphaned bills.`,
  )
  if (!confirmed) {
    console.log('Cancelled — nothing was deleted.')
    process.exit(0)
  }

  let de = 0, db_ = 0
  for (const d of orphanedExp) { await deleteDoc(doc(db, 'expenses', d.id)); de++ }
  for (const d of orphanedBill) { await deleteDoc(doc(db, 'bills', d.id)); db_++ }
  console.log('Deleted orphaned expenses:', de, 'bills:', db_)

  const verifyExp = await getDocs(collection(db, 'expenses'))
  const verifyBill = await getDocs(collection(db, 'bills'))
  console.log('Remaining expenses:', verifyExp.size, 'bills:', verifyBill.size)
  process.exit(0)
}
main().catch((e) => { console.error('FAILED:', e?.code ?? e?.message ?? e); process.exit(1) })