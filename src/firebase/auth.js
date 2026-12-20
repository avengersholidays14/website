import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import { auth } from './config'
import { fetchDocById } from './firestore'

/**
 * Admin/staff/tester authentication — PHASE 2C.
 *
 * Firebase Email/Password ONLY. There is no public registration anywhere in
 * the app: authorised accounts are created manually in Firebase Console →
 * Authentication → Users, and each one needs a matching Firestore
 * `users/{uid}` document:
 *
 *   { name: "Admin 1", email: "admin1@…", role: "admin" | "staff" | "tester", active: true }
 *
 * `tester` is a deliberately read-only role: it may open the admin portal and
 * read approved modules, but every Firestore write is denied by rules and
 * every write control is hidden by the UI. Staff must never be reused as a
 * tester — staff can write operational records.
 *
 * A successful Firebase sign-in WITHOUT a valid users/{uid} document (missing,
 * active:false, or role outside admin|staff|tester) is signed out immediately
 * — the login screen reports it as an unauthorised account.
 */

const VALID_ROLES = ['admin', 'staff', 'tester']

/**
 * Message for codes that mean "this app is not talking to the Firebase project
 * where this account lives" (or its web config/auth-domain is wrong). Firebase
 * does NOT return a distinct code for wrong password vs wrong project on
 * `auth/invalid-credential`, but these codes are only emitted for config
 * problems, not bad credentials.
 */
const WRONG_PROJECT_MSG =
  'This app is not connected to the Firebase project where this account was created. ' +
  'Check VITE_FIREBASE_PROJECT_ID / VITE_FIREBASE_AUTH_DOMAIN / VITE_FIREBASE_API_KEY.'

/** Map raw Firebase Auth codes to clear, non-technical messages. */
export function friendlyAuthError(error) {
  const code = error?.code ?? ''
  const messages = {
    // Invalid email/password (also covers an unknown user in modern SDKs and,
    // indistinguishably, an account created in a different Firebase project).
    'auth/invalid-credential':
      'Invalid credentials. Please check your email and password — or, if this account was created in a different Firebase project, check VITE_FIREBASE_PROJECT_ID.',
    'auth/invalid-login-credentials': 'Invalid credentials. Please check your email and password.',
    'auth/wrong-password': 'Invalid credentials. Please check your email and password.',
    'auth/user-not-found': 'Invalid credentials. Please check your email and password.',
    'auth/invalid-email': 'That email address does not look right.',
    // Disabled account
    'auth/user-disabled': 'This account has been disabled. Contact an administrator.',
    // Email/Password provider not enabled in Firebase Console
    'auth/operation-not-allowed':
      'Email/Password sign-in is disabled for this Firebase project. Enable it in Firebase Console → Authentication → Sign-in method.',
    // Wrong Firebase project / bad web config
    'auth/invalid-api-key': WRONG_PROJECT_MSG,
    'auth/app-not-authorized': WRONG_PROJECT_MSG,
    'auth/project-not-found': WRONG_PROJECT_MSG,
    'auth/configuration-not-found': WRONG_PROJECT_MSG,
    'auth/auth-domain-config-required': WRONG_PROJECT_MSG,
    // Network
    'auth/network-request-failed':
      'No internet connection — check your network and try again.',
    'auth/too-many-requests':
      'Too many attempts. Please wait a few minutes before trying again.',
    'auth/popup-blocked': 'The browser blocked the request. Allow pop-ups and retry.',
  }
  return Object.assign(new Error(messages[code] ?? 'Sign-in failed. Please try again.'), {
    cause: error,
    code: code || 'unknown',
  })
}

/** Build a distinguishable authorization error (Firebase sign-in already succeeded). */
function authorizationError(message, code) {
  return Object.assign(new Error(message), { code })
}

/** Trim + lowercase an email for comparison. Never logged. */
function normEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

/**
 * Shared post-authentication profile checks. Returns a rejection descriptor
 * `{ message, code }` or null when the profile is authorised.
 * Never logs email/password/tokens.
 */
function authorizationRejection(profile, authEmail) {
  if (!profile) {
    return {
      message: 'No user profile found for this account. An administrator must create a matching users/{uid} document (document ID = your Firebase UID).',
      code: 'authz/missing-profile',
    }
  }
  if (profile.active !== true) {
    return {
      message: 'This account is inactive. Contact an administrator to set active: true.',
      code: 'authz/inactive',
    }
  }
  if (!VALID_ROLES.includes(profile.role)) {
    return {
      message: `Your user profile has an invalid role. role must be exactly "admin", "staff" or "tester".`,
      code: 'authz/invalid-role',
    }
  }
  const profileEmail = normEmail(profile.email)
  const signInEmail = normEmail(authEmail)
  if (profileEmail && signInEmail && profileEmail !== signInEmail) {
    return {
      message: 'The email on your user profile does not match your sign-in email.',
      code: 'authz/email-mismatch',
    }
  }
  return null
}

/**
 * Sign in and authorise.
 * Returns the app profile `{ uid, email, name, role }` or throws a friendly
 * Error. Unauthorised accounts (no users doc / inactive / wrong role) are
 * rejected AND signed out so no half-authenticated state lingers.
 */
export async function signIn(email, password) {
  let user
  try {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password)
    user = credential.user
  } catch (error) {
    throw friendlyAuthError(error)
  }

  /** Sign out first, then surface a clear rejection to the login screen. */
  const reject = async (message, code = 'authz/rejected') => {
    await signOut(auth).catch(() => {})
    throw authorizationError(message, code)
  }

  // users/{uid} — document ID MUST equal the Firebase Authentication UID
  // (never the email address).
  let profile
  try {
    profile = await fetchDocById('users', user.uid)
  } catch (error) {
    const code = error?.code ?? ''
    if (code === 'permission-denied') {
      return reject(
        'Firestore denied reading your user profile (permission denied). Confirm firestore.rules allow reading users/{your UID} and that this account is in the same Firebase project.',
        'authz/permission-denied',
      )
    }
    if (['unavailable', 'deadline-exceeded', 'aborted', 'cancelled', 'unknown'].includes(code)) {
      return reject(
        'Could not reach Firestore to verify your account. Check your network connection and try again.',
        'authz/network',
      )
    }
    return reject(
      'Could not verify this account against the user registry. Try again shortly.',
      'authz/verify-failed',
    )
  }

  const rejection = authorizationRejection(profile, user.email)
  if (rejection) return reject(rejection.message, rejection.code)

  return {
    uid: user.uid,
    email: profile.email ?? user.email,
    name: profile.name ?? (user.email ?? '').split('@')[0],
    role: profile.role,
  }
}

/** Sign out of the admin portal. */
export async function signOutUser() {
  await signOut(auth)
}

/** Current Firebase ID token for server-verified API calls. */
export async function getFirebaseIdToken() {
  const user = auth.currentUser
  if (!user) return null
  return user.getIdToken()
}

/**
 * Verify a RESTORED Firebase session against users/{uid} (page refresh).
 * Returns the app profile, or signs out + returns null when unauthorisable.
 * Silent — used by AdminAuthProvider's onAuthStateChanged listener.
 */
export async function authorizeSession(firebaseUser) {
  try {
    const profile = await fetchDocById('users', firebaseUser.uid)
    if (authorizationRejection(profile, firebaseUser.email)) {
      await signOut(auth).catch(() => {})
      return null
    }
    return {
      uid: firebaseUser.uid,
      email: profile.email ?? firebaseUser.email,
      name: profile.name ?? (firebaseUser.email ?? '').split('@')[0],
      role: profile.role,
    }
  } catch {
    // Cannot verify (offline / rules) — never trust an unverified session.
    return null
  }
}

/**
 * Subscribe to Firebase session restores. The callback fires once with null
 * immediately when nobody is signed in, then on every sign-in/out. Returns
 * the unsubscribe function.
 */
export function observeAuth(callback) {
  return onAuthStateChanged(auth, callback)
}

/** Send a password-reset link to an authorised admin email. */
export async function sendResetEmail(email) {
  try {
    await sendPasswordResetEmail(auth, email.trim())
  } catch (error) {
    throw friendlyAuthError(error)
  }
}
