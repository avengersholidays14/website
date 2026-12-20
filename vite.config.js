import { createClient } from '@supabase/supabase-js'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

/**
 * Local development bridge for /api/supabase-storage.
 *
 * Plain `vite` does not execute Vercel functions under api/. This middleware
 * mirrors the production endpoint only while running the Vite dev/preview
 * server: it verifies the Firebase ID token, checks the active Admin/Staff
 * Firestore profile, then performs the Storage operation with the
 * server-only Supabase secret key from the local environment. It is never
 * part of the browser bundle and is inactive in production builds.
 */
/** Same normalization as the Vercel endpoint: escaped newlines and an
 *  optional missing PEM header/footer are accepted. Never logged. */
function normalizePrivateKey(raw) {
  if (!raw) return raw
  const unescaped = String(raw).replace(/\\n/g, '\n')
  if (unescaped.includes('-----BEGIN PRIVATE KEY-----')) return unescaped
  const body = unescaped.replace(/\s+/g, '')
  if (!body) return unescaped
  const chunks = body.match(/.{1,64}/g)?.join('\n') ?? body
  return `-----BEGIN PRIVATE KEY-----\n${chunks}\n-----END PRIVATE KEY-----\n`
}

function supabaseStorageDevBridge(env) {
  const allowedBuckets = new Set(['photos', 'gallery', 'happyclient'])
  const allowedPrefixes = [
    'packages/',
    'destinations/',
    'reviews/',
    'route-destinations/',
    'uploads/',
    'qa-',
  ]

  const mimeExtensions = {
    'image/jpeg': ['jpg', 'jpeg'],
    'image/png': ['png'],
    'image/webp': ['webp'],
    'image/heic': ['heic'],
    'image/heif': ['heif'],
  }
  function validateImageType(contentType, storagePath) {
    if (contentType === 'image/svg+xml' || String(storagePath).toLowerCase().endsWith('.svg')) {
      return 'SVG uploads are not allowed.'
    }
    const extension = String(storagePath).split('.').pop()?.toLowerCase() ?? ''
    const allowedExtensions = mimeExtensions[contentType]
    if (!allowedExtensions) return 'Unsupported image type. Use JPEG, PNG, WEBP, HEIC or HEIF.'
    if (!allowedExtensions.includes(extension)) {
      return `The file extension ".${extension}" does not match the declared type ${contentType}.`
    }
    return null
  }

  function cleanPath(value) {
    if (typeof value !== 'string') return null
    const clean = value.replace(/^\/+/, '')
    if (!clean || clean.includes('\\') || clean.includes('\0')) return null
    const parts = clean.split('/')
    if (parts.some((part) => !part || part === '.' || part === '..')) return null
    return allowedPrefixes.some((prefix) => clean.startsWith(prefix)) ? clean : null
  }

  function sendJson(res, status, body) {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(body))
  }

  return {
    name: 'avengers-supabase-storage-dev-bridge',
    configureServer(server) {
      server.middlewares.use('/api/supabase-storage', async (req, res, next) => {
        if (req.method !== 'POST') {
          return sendJson(res, 405, { error: 'Method not allowed.' })
        }

        try {
          const projectId = env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID
          const clientEmail = env.FIREBASE_CLIENT_EMAIL
          const privateKey = normalizePrivateKey(env.FIREBASE_PRIVATE_KEY)
          const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
          const supabaseSecret =
            env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY

          if (!projectId || !clientEmail || !privateKey || !supabaseUrl || !supabaseSecret) {
            return sendJson(res, 500, {
              error:
                'Local Supabase storage bridge is not configured. Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY and SUPABASE_SECRET_KEY to .env.local (server-only; never VITE_-prefixed).',
            })
          }

          const schemeAndToken = String(req.headers.authorization || '').split(' ')
          if (schemeAndToken[0] !== 'Bearer' || !schemeAndToken[1]) {
            return sendJson(res, 401, { error: 'A Firebase Admin session token is required.' })
          }

          const [
            { initializeApp: initializeAdminApp, cert, getApps },
            { getAuth },
            { getFirestore },
          ] = await Promise.all([
            import('firebase-admin/app'),
            import('firebase-admin/auth'),
            import('firebase-admin/firestore'),
          ])
          const adminApp =
            getApps()[0] ||
            initializeAdminApp({
              credential: cert({ projectId, clientEmail, privateKey }),
            })
          const decoded = await getAuth(adminApp).verifyIdToken(schemeAndToken[1])
          const profile = await getFirestore(adminApp).doc(`users/${decoded.uid}`).get()
          const profileData = profile.exists ? profile.data() : null
          if (!profileData || profileData.active !== true || !['admin', 'staff'].includes(profileData.role)) {
            return sendJson(res, 403, {
              error: 'Only active Admin or Staff accounts can perform image operations.',
            })
          }

          const chunks = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            // Base64 inflates ~33%; the decoded image itself is capped at 10 MB.
            if (size > 15 * 1024 * 1024) {
              return sendJson(res, 413, { error: 'The upload request is too large.' })
            }
            chunks.push(chunk)
          }
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
          const bucket = body.bucket
          if (!allowedBuckets.has(bucket)) {
            return sendJson(res, 400, { error: 'Unsupported storage bucket.' })
          }

          const supabaseAdmin = createClient(supabaseUrl, supabaseSecret, {
            auth: { persistSession: false, autoRefreshToken: false },
          })

          if (body.action === 'list') {
            const prefix = body.prefix || ''
            if (typeof prefix !== 'string' || prefix.includes('\\') || prefix.includes('\0')) {
              return sendJson(res, 400, { error: 'Invalid storage prefix.' })
            }
            const { data, error } = await supabaseAdmin.storage.from(bucket).list(prefix || undefined, {
              limit: 100,
              sortBy: { column: 'created_at', order: 'desc' },
            })
            if (error) throw error
            const items = (data || [])
              .filter((item) => item.name)
              .map((item) => {
                const path = prefix ? `${prefix}/${item.name}` : item.name
                const { data: publicData } = supabaseAdmin.storage.from(bucket).getPublicUrl(path)
                return {
                  name: item.name,
                  storagePath: `${bucket}/${path}`,
                  url: publicData.publicUrl,
                }
              })
            return sendJson(res, 200, { items })
          }

          const path = cleanPath(body.path)
          if (!path) return sendJson(res, 400, { error: 'Invalid storage path.' })

          if (body.action === 'upload') {
            const typeError = validateImageType(body.contentType, path)
            if (typeError) return sendJson(res, 400, { error: typeError })
            if (typeof body.dataBase64 !== 'string') {
              return sendJson(res, 400, { error: 'Missing image data.' })
            }
            const bytes = Buffer.from(body.dataBase64, 'base64')
            if (!bytes.length || bytes.length > 10 * 1024 * 1024) {
              return sendJson(res, 400, { error: 'Image must be between 1 byte and 10 MB.' })
            }
            const { error } = await supabaseAdmin.storage.from(bucket).upload(path, bytes, {
              contentType: body.contentType,
              upsert: false,
            })
            if (error) throw error
            const { data } = supabaseAdmin.storage.from(bucket).getPublicUrl(path)
            return sendJson(res, 200, {
              url: data.publicUrl,
              storagePath: `${bucket}/${path}`,
              fileName: path.split('/').pop(),
              bucket,
            })
          }

          if (body.action === 'delete') {
            const { error } = await supabaseAdmin.storage.from(bucket).remove([path])
            if (error) throw error
            return sendJson(res, 200, { deleted: true })
          }

          return sendJson(res, 400, { error: 'Unsupported storage action.' })
        } catch (error) {
          if (String(error?.code || '').startsWith('auth/')) {
            return sendJson(res, 401, {
              error: 'Your Firebase session is invalid or expired. Sign out and sign in again.',
            })
          }
          console.error('[supabase-storage-dev] Storage operation failed:', error.message || error)
          return sendJson(res, 500, { error: error.message || 'Image storage operation failed.' })
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss(), supabaseStorageDevBridge(env)],
  }
})
