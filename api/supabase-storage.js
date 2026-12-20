import { createClient } from '@supabase/supabase-js'
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

/**
 * Server-only Supabase Storage proxy.
 *
 * Firebase remains the only Admin login system. This endpoint:
 * 1. Verifies the caller's Firebase ID token with Firebase Admin.
 * 2. Reads users/{uid} and requires an active admin/staff profile.
 * 3. Performs the requested Storage operation with SUPABASE_SECRET_KEY,
 *    which exists only in the server/Vercel environment.
 *
 * Tester accounts are read-only and are rejected before any Storage call.
 * The browser never receives or needs a Supabase Auth session or secret key.
 */

const ALLOWED_BUCKETS = new Set(['photos', 'gallery', 'happyclient'])
const ALLOWED_PREFIXES = [
  'packages/',
  'destinations/',
  'reviews/',
  'route-destinations/',
  'uploads/',
  'qa-',
]
/** JSON body cap: base64 inflates ~33%, so a 10 MB image needs ~13.5 MB. */
const MAX_BODY_BYTES = 15 * 1024 * 1024

/** Allowed image MIME types and the file extensions each may use. */
const MIME_EXTENSIONS = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'image/heic': ['heic'],
  'image/heif': ['heif'],
}

/** Returns an error string when the declared type/extension is not allowed. */
function validateImageType(contentType, storagePath) {
  if (contentType === 'image/svg+xml' || String(storagePath).toLowerCase().endsWith('.svg')) {
    return 'SVG uploads are not allowed.'
  }
  const extension = String(storagePath).split('.').pop()?.toLowerCase() ?? ''
  const allowedExtensions = MIME_EXTENSIONS[contentType]
  if (!allowedExtensions) {
    return 'Unsupported image type. Use JPEG, PNG, WEBP, HEIC or HEIF.'
  }
  if (!allowedExtensions.includes(extension)) {
    return `The file extension ".${extension}" does not match the declared type ${contentType}.`
  }
  return null
}

function json(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function cleanStoragePath(value) {
  if (typeof value !== 'string') return null
  const clean = value.replace(/^\/+/, '')
  if (!clean || clean.includes('\\') || clean.includes('\0')) return null
  const parts = clean.split('/')
  if (parts.some((part) => !part || part === '.' || part === '..')) return null
  if (!ALLOWED_PREFIXES.some((prefix) => clean.startsWith(prefix))) return null
  return clean
}

/**
 * Accept the private key with escaped or real newlines, with or without its
 * PEM header/footer, and return a valid PEM block. Only for use in memory.
 */
function normalizePrivateKey(raw) {
  if (!raw) return raw
  const unescaped = String(raw).replace(/\\n/g, '\n')
  if (unescaped.includes('-----BEGIN PRIVATE KEY-----')) return unescaped
  const body = unescaped.replace(/\s+/g, '')
  if (!body) return unescaped
  const chunks = body.match(/.{1,64}/g)?.join('\n') ?? body
  return `-----BEGIN PRIVATE KEY-----\n${chunks}\n-----END PRIVATE KEY-----\n`
}

function getFirebaseAdmin() {
  const existing = getApps()[0]
  if (existing) return existing

  const projectId = process.env.FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY)

  if (!projectId || !clientEmail || !privateKey) {
    const error = new Error('Firebase Admin server configuration is missing.')
    error.code = 'server-config-missing'
    throw error
  }

  return initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
  })
}

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const secretKey =
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY

  if (!url || !secretKey) {
    const error = new Error('Supabase server configuration is missing.')
    error.code = 'server-config-missing'
    throw error
  }

  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function readJsonBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) {
      const error = new Error('The upload request is too large.')
      error.code = 'body-too-large'
      throw error
    }
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : {}
}

async function authorize(req) {
  const header = req.headers.authorization || ''
  const [scheme, token] = header.split(' ')
  if (scheme !== 'Bearer' || !token) {
    const error = new Error('A Firebase Admin session token is required.')
    error.code = 'missing-token'
    error.status = 401
    throw error
  }

  const app = getFirebaseAdmin()
  const decoded = await getAuth(app).verifyIdToken(token)
  const profile = await getFirestore(app).doc(`users/${decoded.uid}`).get()

  if (!profile.exists) {
    const error = new Error('No active Admin or Staff profile exists for this Firebase account.')
    error.code = 'missing-profile'
    error.status = 403
    throw error
  }

  const data = profile.data() || {}
  if (data.active !== true || !['admin', 'staff'].includes(data.role)) {
    const error = new Error('Only active Admin or Staff accounts can perform image operations.')
    error.code = 'forbidden-role'
    error.status = 403
    throw error
  }

  return { uid: decoded.uid, role: data.role }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return json(res, 405, { error: 'Method not allowed.' })
  }

  try {
    await authorize(req)
    const body = await readJsonBody(req)
    const action = body.action
    const bucket = body.bucket

    if (!ALLOWED_BUCKETS.has(bucket)) {
      return json(res, 400, { error: 'Unsupported storage bucket.' })
    }

    const supabase = getSupabaseAdmin()

    if (action === 'list') {
      const prefix = body.prefix || ''
      if (typeof prefix !== 'string' || prefix.includes('\\') || prefix.includes('\0')) {
        return json(res, 400, { error: 'Invalid storage prefix.' })
      }
      const { data, error } = await supabase.storage.from(bucket).list(prefix || undefined, {
        limit: 100,
        sortBy: { column: 'created_at', order: 'desc' },
      })
      if (error) throw error
      const items = (data || [])
        .filter((item) => item.name)
        .map((item) => {
          const path = prefix ? `${prefix}/${item.name}` : item.name
          const { data: publicData } = supabase.storage.from(bucket).getPublicUrl(path)
          return { name: item.name, storagePath: `${bucket}/${path}`, url: publicData.publicUrl }
        })
      return json(res, 200, { items })
    }

    const path = cleanStoragePath(body.path)

    if (action === 'upload') {
      if (!path) return json(res, 400, { error: 'Invalid storage path.' })
      const typeError = validateImageType(body.contentType, path)
      if (typeError) return json(res, 400, { error: typeError })
      if (typeof body.dataBase64 !== 'string') {
        return json(res, 400, { error: 'Missing image data.' })
      }
      const bytes = Buffer.from(body.dataBase64, 'base64')
      if (!bytes.length || bytes.length > 10 * 1024 * 1024) {
        return json(res, 400, { error: 'Image must be between 1 byte and 10 MB.' })
      }
      const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
        contentType: body.contentType,
        upsert: false,
      })
      if (error) throw error
      const { data } = supabase.storage.from(bucket).getPublicUrl(path)
      return json(res, 200, {
        url: data.publicUrl,
        storagePath: `${bucket}/${path}`,
        fileName: path.split('/').pop(),
        bucket,
      })
    }

    if (action === 'delete') {
      if (!path) return json(res, 400, { error: 'Invalid storage path.' })
      const { error } = await supabase.storage.from(bucket).remove([path])
      if (error) throw error
      return json(res, 200, { deleted: true })
    }

    return json(res, 400, { error: 'Unsupported storage action.' })
  } catch (error) {
    if (error.code === 'server-config-missing') {
      console.error('[supabase-storage] Server configuration is missing.')
      return json(res, 500, {
        error:
          'Image storage is not configured on the server. Add the Firebase Admin and Supabase server environment variables, then redeploy.',
      })
    }
    if (error.status) {
      return json(res, error.status, { error: error.message })
    }
    if (error.code === 'body-too-large') {
      return json(res, 413, { error: error.message })
    }
    // Firebase Admin token verification errors generally carry an auth/* code.
    if (String(error.code || '').startsWith('auth/')) {
      return json(res, 401, {
        error: 'Your Firebase session is invalid or expired. Sign out and sign in again.',
      })
    }
    console.error('[supabase-storage] Storage operation failed:', error.message || error)
    return json(res, 500, { error: error.message || 'Image storage operation failed.' })
  }
}
