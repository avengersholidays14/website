import { useEffect } from 'react'

/**
 * Per-route SEO without a helmet dependency.
 *
 * index.html already carries default tags for crawlers that do not run JS.
 * This component UPDATES those existing head tags in place (title, meta,
 * canonical) instead of rendering duplicates, and restores nothing except the
 * title on unmount (the next Seo call overwrites the rest).
 *
 * React 19 could hoist rendered <title>/<meta>, but that appends a second
 * description/canonical next to the static one, which hurts SEO more than it
 * helps. Imperative updates keep exactly one of each tag.
 */

export const SITE_URL = 'https://avengersholidays.in'

const DEFAULT_TITLE = 'Avengers Holidays | South India Tour Packages & Group Trips'
const DEFAULT_DESCRIPTION =
  'Avengers Holidays runs group tours across South India from Coimbatore: hill stations, backwaters, wildlife and heritage circuits for every kind of group.'

function upsertMeta(attribute, name, content) {
  if (!content) return
  let element = document.head.querySelector(`meta[${attribute}="${name}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, name)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

function upsertLink(rel, href) {
  let element = document.head.querySelector(`link[rel="${rel}"]`)
  if (!element) {
    element = document.createElement('link')
    element.setAttribute('rel', rel)
    document.head.appendChild(element)
  }
  element.setAttribute('href', href)
}

export default function Seo({
  title,
  description = DEFAULT_DESCRIPTION,
  path = '/',
  image = '/og-image.jpg',
  noindex = false,
  jsonLd = null,
}) {
  const fullTitle = title ? `${title} | Avengers Holidays` : DEFAULT_TITLE
  const canonical = `${SITE_URL}${path}`
  const absoluteImage = image.startsWith('http') ? image : `${SITE_URL}${image}`
  const jsonLdString = jsonLd ? JSON.stringify(jsonLd) : ''

  useEffect(() => {
    const previousTitle = document.title
    document.title = fullTitle
    upsertMeta('name', 'description', description)
    upsertLink('canonical', canonical)

    upsertMeta('property', 'og:type', 'website')
    upsertMeta('property', 'og:site_name', 'Avengers Holidays')
    upsertMeta('property', 'og:title', fullTitle)
    upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:url', canonical)
    upsertMeta('property', 'og:image', absoluteImage)
    upsertMeta('property', 'og:locale', 'en_IN')

    upsertMeta('name', 'twitter:card', 'summary_large_image')
    upsertMeta('name', 'twitter:title', fullTitle)
    upsertMeta('name', 'twitter:description', description)
    upsertMeta('name', 'twitter:image', absoluteImage)

    const robots = document.head.querySelector('meta[name="robots"]')
    if (noindex) upsertMeta('name', 'robots', 'noindex,nofollow')
    else robots?.remove()

    let ld = document.head.querySelector('script[data-seo-jsonld="true"]')
    if (jsonLdString) {
      if (!ld) {
        ld = document.createElement('script')
        ld.type = 'application/ld+json'
        ld.dataset.seoJsonld = 'true'
        document.head.appendChild(ld)
      }
      ld.textContent = jsonLdString
    } else {
      ld?.remove()
    }

    return () => {
      document.title = previousTitle
    }
  }, [fullTitle, description, canonical, absoluteImage, noindex, jsonLdString])

  return null
}
