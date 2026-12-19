import { ArrowUpRight, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { addressLine, company, whatsappLink } from '../../data/company'
import Logo from '../ui/Logo'

const QUICK_LINKS = [
  { label: 'Destinations', to: '/destinations' },
  { label: 'Tour Packages', to: '/packages' },
  { label: 'Photo Gallery', to: '/gallery' },
  { label: 'Traveller Reviews', to: '/reviews' },
  { label: 'About Us', to: '/about' },
  { label: 'Contact Us', to: '/contact' },
]

const SOCIAL_ICONS = {
  Instagram: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
    </svg>
  ),
  WhatsApp: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.149-2.03 0-.272.149-.466.387-.586.586-.087.152-.173.346-.27.346-.098 0-.354-.114-.606-.27-.308-.152-1.178-.616-2.053-1.51-.763-.764-1.273-1.707-1.42-1.994-.149-.287-.016-.443.112-.586.116-.131.258-.306.387-.459.13-.153.172-.258.258-.43.087-.172.044-.322-.021-.45-.065-.127-.586-1.41-.803-1.932-.21-.504-.423-.435-.586-.443-.149-.007-.322-.009-.495-.009-.172 0-.452.065-.689.315-.237.249-.905.884-.905 2.156 0 1.272.924 2.5 1.053 2.671.13.172 1.82 2.778 4.41 3.896 1.978.853 2.624.93 3.52.779.545-.091 1.772-.725 2.022-1.426.25-.7.25-1.29.175-1.414-.074-.124-.272-.203-.568-.353M12.05 21.785h-.002a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.235a9.87 9.87 0 0 1-1.51-5.26c0-5.45 4.436-9.88 9.888-9.88a9.87 9.87 0 0 1 6.997 2.898 9.87 9.87 0 0 1 2.89 6.994c0 5.45-4.436 9.88-9.893 9.88m8.413-18.298A11.82 11.82 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 6.236L.157 24l6.305-1.654a11.9 11.9 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.892 0-3.176-1.236-6.165-3.48-8.413Z" />
    </svg>
  ),
}

function FooterLink({ to, children }) {
  return (
    <li>
      <Link
        to={to}
        className="group inline-flex items-center gap-1.5 text-sm text-navy-200 transition-colors hover:text-white"
      >
        {children}
        <ArrowUpRight
          size={13}
          aria-hidden="true"
          className="opacity-0 transition-opacity group-hover:opacity-100"
        />
      </Link>
    </li>
  )
}

export default function Footer() {
  return (
    <footer
      className="relative bg-center bg-cover bg-no-repeat text-white"
      style={{ backgroundImage: 'url(/footer1.png)' }}
    >
      <span aria-hidden="true" className="absolute inset-0 bg-navy-950/80" />
      <div className="shell relative z-10 grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8 lg:py-12">
        {/* Left — Brand */}
        <div>
          <Logo size="lg" tone="light" showName={false} />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-navy-200">
            Avengers Holidays plans and operates group tours across South India — hill stations,
            backwaters, wildlife and heritage circuits — for colleges, schools, families, friends
            and corporate teams.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {company.socials.map((social) => (
              <a
                key={social.label}
                href={social.href}
                aria-label={social.label}
                className="grid size-9 place-content-center rounded-full bg-white/8 text-navy-100 ring-1 ring-inset ring-white/12 transition-colors hover:bg-crimson-600 hover:text-white hover:ring-crimson-600"
              >
                {SOCIAL_ICONS[social.label]}
              </a>
            ))}
          </div>
        </div>

        {/* Center — Quick Links */}
        <div>
          <h3 className="text-xs font-bold tracking-[0.18em] text-bone-200 uppercase">
            Quick Links
          </h3>
          <ul className="mt-3 space-y-2">
            {QUICK_LINKS.map((link) => (
              <FooterLink key={link.to} to={link.to}>
                {link.label}
              </FooterLink>
            ))}
          </ul>
        </div>

        {/* Right — Contact Info */}
        <div>
          <h3 className="text-xs font-bold tracking-[0.18em] text-bone-200 uppercase">
            Contact Info
          </h3>
          <div className="mt-3 space-y-3 text-sm">
            <a
              href={`tel:${company.phonePrimary.replace(/\s/g, '')}`}
              className="flex items-center gap-2.5 text-navy-200 transition-colors hover:text-white"
            >
              <Phone size={15} strokeWidth={2.2} aria-hidden="true" className="shrink-0" />
              {company.phonePrimary}
            </a>
            <a
              href={`mailto:${company.emailGeneral}`}
              className="flex items-center gap-2.5 text-navy-200 transition-colors hover:text-white"
            >
              <Mail size={15} strokeWidth={2.2} aria-hidden="true" className="shrink-0" />
              {company.emailGeneral}
            </a>
            <p className="flex gap-2.5 leading-relaxed text-navy-200">
              <MapPin size={15} strokeWidth={2.2} aria-hidden="true" className="mt-0.5 shrink-0" />
              {addressLine}
            </p>
            <a
              href={whatsappLink()}
              target="_blank"
              rel="noreferrer noopener"
              className="flex items-center gap-2.5 text-navy-200 transition-colors hover:text-white"
            >
              <MessageCircle size={15} strokeWidth={2.2} aria-hidden="true" className="shrink-0" />
              WhatsApp {company.whatsapp}
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="shell flex flex-col items-center justify-between gap-3 py-4 text-xs text-navy-300 sm:flex-row">
          <p>
            © {company.since}–2026 {company.legalName}. All rights reserved.
          </p>
          <p className="text-center sm:text-right">
            Demonstration website · prices and availability are indicative and confirmed at the time
            of enquiry.
          </p>
        </div>
      </div>
    </footer>
  )
}
