/**
 * Supabase Storage helpers.
 *
 * Public retrieval uses the configured Supabase client. Upload, delete, and
 * authenticated listing go through /api/supabase-storage, which verifies the
 * Firebase ID token and the active Admin/Staff Firestore profile on the
 * server before using the server-only Supabase secret key. Therefore the
 * browser does not need a second Supabase Auth session, and Firebase remains
 * the only Admin login system.
 */
import { supabase } from './client'
import { getFirebaseIdToken } from '../firebase/auth'

export const SUPABASE_FOLDERS = {
  happyclient: 'happyclient',
  gallery: 'gallery',
  packages: 'photos',
  destinations: 'photos',
  reviews: 'photos',
  'route-destinations': 'photos',
}

/** Path prefix inside the bucket for folders that share a bucket. */
export const SUPABASE_PATH_PREFIX = {
  packages: 'packages',
  destinations: 'destinations',
  reviews: 'reviews',
  'route-destinations': 'route-destinations',
}

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

function randomSuffix() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function isHeic(file) {
  const t = (file?.type || '').toLowerCase()
  const name = (file?.name || '').toLowerCase()
  return t.includes('heic') || t.includes('heif') || name.endsWith('.heic') || name.endsWith('.heif')
}

/** Convert a File to a WebP Blob via canvas when the browser can decode it. */
async function toWebpBlob(file) {
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    if (isHeic(file)) {
      throw new Error('HEIC/HEIF images could not be decoded by this browser. Please convert to JPG/PNG/WEBP first.')
    }
    throw new Error('Could not read this image. Please choose a JPG, PNG or WEBP file.')
  }
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close?.()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.92))
  if (!blob) throw new Error('Image conversion failed. Please try another file.')
  return { blob, ext: 'webp' }
}

export function validateSupabaseImageFile(file) {
  if (!file) return
  const t = (file.type || '').toLowerCase()
  const name = (file.name || '').toLowerCase()
  const ok =
    ALLOWED.includes(t) ||
    name.endsWith('.heic') ||
    name.endsWith('.heif') ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png') ||
    name.endsWith('.webp')
  if (!ok) throw new Error('Unsupported file type. Please choose a JPG, PNG, WEBP or HEIC image.')
  if (file.size > MAX_BYTES) throw new Error('That image is too large. Maximum size is 10 MB.')
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the converted image.'))
    reader.onload = () => {
      const result = String(reader.result || '')
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result)
    }
    reader.readAsDataURL(blob)
  })
}

async function storageApiRequest(payload) {
  const token = await getFirebaseIdToken()
  if (!token) {
    throw new Error('Your Firebase Admin session is not available. Sign in again, then retry.')
  }

  const response = await fetch('/api/supabase-storage', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const status = response.status
    const message = body.error || 'Supabase image operation failed.'
    if (status === 401) {
      throw new Error(`${message} Sign out and sign in again, then retry.`)
    }
    if (status === 403) {
      throw new Error(`${message} Only active Admin or Staff accounts can manage images.`)
    }
    if (status === 404) {
      throw new Error('Image storage endpoint was not found. Locally, restart Vite so the dev bridge loads; in production, verify the /api/supabase-storage deployment and bucket configuration.')
    }
    throw new Error(message)
  }
  return body
}

export async function uploadSupabaseImage({ file, bucket, entityId = null, pathPrefix = null, onProgress }) {
  validateSupabaseImageFile(file)
  onProgress?.(10)
  const { blob, ext } = await toWebpBlob(file)
  onProgress?.(40)

  const cleanBucket = String(bucket).replace(/^\/+|\/+$/g, '')
  const cleanEntity = entityId ? String(entityId).replace(/[^a-zA-Z0-9._-]/g, '-') : 'uploads'
  const fileName = `${randomSuffix()}.${ext}`
  const objectPath = pathPrefix ? `${pathPrefix}/${cleanEntity}/${fileName}` : `${cleanEntity}/${fileName}`

  const dataBase64 = await blobToBase64(blob)
  onProgress?.(65)
  const result = await storageApiRequest({
    action: 'upload',
    bucket: cleanBucket,
    path: objectPath,
    contentType: `image/${ext}`,
    dataBase64,
  })
  onProgress?.(100)
  return {
    url: result.url,
    storagePath: result.storagePath,
    fileName: result.fileName || fileName,
    bucket: result.bucket || cleanBucket,
  }
}

export async function deleteSupabaseImage(bucket, storagePath) {
  if (!bucket || !storagePath) return false
  let objectPath = storagePath
  if (storagePath.startsWith(`${bucket}/`)) {
    objectPath = storagePath.slice(bucket.length + 1)
  }
  await storageApiRequest({ action: 'delete', bucket, path: objectPath })
  return true
}

export async function listSupabaseImages(bucket, prefix = '') {
  try {
    const result = await storageApiRequest({ action: 'list', bucket, prefix })
    return Array.isArray(result.items) ? result.items : []
  } catch {
    return []
  }
}

/** Public URL helper retained for existing callers; no session is required. */
export function getSupabasePublicUrl(bucket, objectPath) {
  if (!supabase) return ''
  return supabase.storage.from(bucket).getPublicUrl(objectPath).data.publicUrl
}

/**
 * Parse a Supabase public object URL back into { bucket, path }.
 * Returns null for external/legacy URLs so callers can skip them safely.
 */
export function parseSupabasePublicUrl(value) {
  const match = /\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/.exec(
    String(value ?? '').split('?')[0],
  )
  if (!match) return null
  try {
    return { bucket: decodeURIComponent(match[1]), path: decodeURIComponent(match[2]) }
  } catch {
    return null
  }
}
