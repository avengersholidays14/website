/**
 * Company profile + contact details.
 * PHASE 1: static mock content. Phase 2 can source this from a Firestore
 * `settings/company` document with the same shape.
 */
export const company = {
  name: 'Avengers Holidays',
  tagline: 'South India, the way it deserves to be seen.',
  shortName: 'Avengers',
  legalName: 'Avengers Holidays Tours & Travels',
  since: 2013,
  gstin: '33AVGHL1234K1ZP',
  registration: 'TN/TOUR/2013/04417',

  phonePrimary: '+91 73388 01738',
  phoneSecondary: '+91 90031 77482',
  whatsapp: '+91 73388 01738',
  /** Digits only — used to build wa.me links. */
  whatsappDigits: '917338801738',
  emailGeneral: 'avengersholidayss@gmail.com',
  emailSupport: 'support@avengersholidays.in',

  address: {
    line1: '2nd Floor, Sundaram Arcade',
    line2: '14, Trichy Main Road, Ram Nagar',
    city: 'Coimbatore',
    state: 'Tamil Nadu',
    pincode: '641009',
  },

  mapQuery: 'Ram Nagar, Coimbatore, Tamil Nadu 641009',

  hours: [
    { days: 'Monday – Friday', time: '9:30 AM – 8:00 PM' },
    { days: 'Saturday', time: '9:30 AM – 6:30 PM' },
    { days: 'Sunday', time: '10:00 AM – 2:00 PM' },
    { days: 'Trip support line', time: 'Open 24×7 while your trip is running' },
  ],

  socials: [
    { label: 'Instagram', handle: '@avengersholidays', href: 'https://www.instagram.com/avengersholidays' },
    { label: 'WhatsApp', handle: '+91 73388 01738', href: 'https://wa.me/917338801738?text=Hi%20Avengers%20Holidays%2C%20I%27d%20like%20to%20know%20more%20about%20your%20tour%20packages.' },
  ],

  bank: {
    accountHolder: 'KARTHIK ARUMUGAM',
    accountNumber: '64062200007133',
    accountType: 'SBA',
    ifsc: 'CNRB0016406',
    branch: '6406_LAKSHMA',
    upi: 'avengersholidays@upi',
  },

  stats: [
    { id: 'travellers', label: 'Happy Travellers', value: 48200, suffix: '+' },
    { id: 'years', label: 'Years Serving South India', value: 12, suffix: '' },
    { id: 'destinations', label: 'Destinations Covered', value: 36, suffix: '+' },
    { id: 'trips', label: 'Group Trips Operated', value: 2140, suffix: '+' },
  ],

  mission:
    'To make well-planned, honestly-priced South India travel available to every group — a college batch of 60, a family of 6, or a company offsite of 200 — with the same standard of care.',
  vision:
    'To be the travel partner South India recommends by name, known for transparent pricing, dependable ground operations and trips that people talk about for years.',
}

/** Build a wa.me deep link with a pre-filled message. */
export function whatsappLink(message = "Hi Avengers Holidays, I'd like to know more about your tour packages.") {
  return `https://wa.me/${company.whatsappDigits}?text=${encodeURIComponent(message)}`
}

/**
 * Normalise user-entered GSTIN: trim, uppercase, remove spaces.
 * Never derive or "repair" the value — an invalid entry must be rejected.
 */
export function normaliseGstin(value) {
  return String(value ?? '').trim().toUpperCase().replace(/\s+/g, '')
}

/**
 * Structural GSTIN check (15 characters):
 *   2-digit state code · 5-letter PAN · 4 digits · 1 letter ·
 *   1 alphanumeric entity number · 'Z' · 1 alphanumeric checksum.
 * This validates the FORMAT only; the registration itself must be verified
 * against the GST portal before it is used on a tax invoice.
 */
export function isValidGstin(value) {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(normaliseGstin(value))
}

/** Build a tel: link for the primary number. */
export const telLink = `tel:${company.phonePrimary.replace(/\s/g, '')}`

/** Build a mailto: link for general enquiries. */
export const mailLink = `mailto:${company.emailGeneral}`

/** Single-line postal address. */
export const addressLine = [
  company.address.line1,
  company.address.line2,
  `${company.address.city} – ${company.address.pincode}`,
  company.address.state,
].join(', ')

export default company
