import { MapPinned, Route, Users, CalendarCheck } from 'lucide-react'
import { useMemo } from 'react'
import PackageCard from '../components/cards/PackageCard'
import StatsCard from '../components/cards/StatsCard'
import CTASection from '../components/sections/CTASection'
import FAQSection from '../components/sections/FAQSection'
import CompanyIntroSection from '../components/sections/CompanyIntroSection'
import CinematicHero from '../components/sections/CinematicHero'
import TestimonialCarousel from '../components/sections/TestimonialCarousel'
import BusRouteJourney from '../components/sections/BusRouteJourney'
import TrustStrip from '../components/sections/TrustStrip'
import Button from '../components/ui/Button'
import SectionTitle from '../components/ui/SectionTitle'
import SmartImage from '../components/ui/SmartImage'
import Seo from '../components/seo/Seo'
import { company } from '../data/company'
import { usePublishedReviews } from '../firebase/collections/reviews'
import { usePublishedPackages } from '../firebase/collections/packages'
import { usePublishedGallery } from '../firebase/collections/gallery'
import { useReveal } from '../hooks'

const STAT_ICONS = {
  travellers: Users,
  years: CalendarCheck,
  destinations: MapPinned,
  trips: Route,
}

function HighlightTile({ item, index }) {
  const ref = useReveal()
  const hasCaption = Boolean(item.title || item.note)

  return (
    <article
      ref={ref}
      className="reveal group relative isolate aspect-[4/3] overflow-hidden rounded-2xl"
      style={{ transitionDelay: `${index * 60}ms` }}
    >
      {/* absolute! overrides SmartImage's hard-coded `relative` wrapper so the
          photo fills the whole card (no grey strip under short images). */}
      <SmartImage
        src={item.image}
        alt={item.title || ''}
        className="absolute! inset-0 -z-10 h-full w-full"
        imgClassName="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-108"
        imgStyle={{ objectPosition: item.focus || 'center' }}
      />
      {hasCaption && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-linear-to-t from-navy-950/88 via-navy-950/35 to-navy-950/5"
          />

          <div className="flex h-full flex-col justify-end p-5 sm:p-6">
            {item.title && (
              <h3 className="mt-4 font-display text-xl font-bold text-white">{item.title}</h3>
            )}
            {item.note && (
              <p className="mt-1.5 text-sm leading-relaxed text-navy-200">{item.note}</p>
            )}
          </div>
        </>
      )}
    </article>
  )
}


export default function Home() {
  // Live Firestore data — published destinations, reviews, packages, gallery.
  const { data: publishedReviews } = usePublishedReviews()
  const { data: publishedPackages } = usePublishedPackages()
  const { data: publishedGallery } = usePublishedGallery()

  const highlights = useMemo(
    () =>
      (publishedGallery ?? []).slice(0, 6).map((item) => ({
        image: item.src,
        title: item.title || 'Gallery highlight',
        note: item.destination || item.category || '',
        focus: item.focus || item.objectPosition || '',
      })),
    [publishedGallery],
  )

  const averageRating = useMemo(() => {
    if (!publishedReviews || publishedReviews.length === 0) return 0
    const total = publishedReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0)
    return total / publishedReviews.length
  }, [publishedReviews])

  const reviewCount = (publishedReviews ?? []).length
  const featuredReviews = useMemo(
    () => (publishedReviews ?? []).filter((review) => review.featured),
    [publishedReviews],
  )

  const featuredPackages = useMemo(
    () => (publishedPackages ?? []).filter((pkg) => pkg.featured).slice(0, 6),
    [publishedPackages],
  )

  return (
    <>
      <Seo title="South India Tour Packages & Group Trips" path="/" />

      {/* ── 1. Cinematic Hero ──────────────────────────────────────────── */}
      <CinematicHero />

      {/* ── 2. About Avengers / Company Introduction ───────────────────── */}
      <CompanyIntroSection />

      <div 
        className="relative bg-fixed bg-center bg-cover bg-no-repeat"
        style={{ backgroundImage: 'url(/background1.png)' }}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 z-0 bg-navy-950/75"
        />

        <div className="relative z-10">
          {/* ── 3. Trust Strip ─────────────────────────────────────────────── */}
          <TrustStrip averageRating={averageRating} reviewCount={reviewCount} className="!bg-transparent !py-6 sm:!py-8" />

          {/* ── 4. Statistics ──────────────────────────────────────────────── */}
          <section className="pt-6 sm:pt-8 pb-12 sm:pb-14 lg:pb-16">
            <div className="shell">
          <div className="mb-6 lg:mb-8">
            <p className="mb-3 text-[0.6875rem] font-semibold tracking-[0.2em] uppercase text-gold-400">
              By the numbers
            </p>
            <h2 className="font-display text-3xl font-bold text-bone-100 sm:text-4xl">
              A decade of South India travel
            </h2>
            <span
              aria-hidden="true"
              className="mt-4 block h-px w-16 bg-gold-400/40"
            />
          </div>

          <div className="grid grid-cols-2 gap-8 lg:grid-cols-4 lg:gap-0">
            {company.stats.map((stat, index) => (
              <StatsCard
                key={stat.id}
                value={stat.value}
                suffix={stat.suffix}
                label={stat.label}
                icon={STAT_ICONS[stat.id]}
                tone="dark"
                delay={index * 80}
              />
            ))}
          </div>

          </div>
        </section>
        </div>
      </div>

      {/* ── 5. Happy Clients / Testimonials ────────────────────────────── */}
      <section>
        <TestimonialCarousel reviews={featuredReviews} />
      </section>

      {/* ── 6. Destination Bus / South India Journey ───────────────────── */}
      <BusRouteJourney />

      {/* ── 7c. Featured packages ──────────────────────────────────────── */}
      {featuredPackages.length > 0 && (
        <section className="shell py-16 sm:py-20 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionTitle
              eyebrow="Featured Packages"
              title="Hand-picked trips our travellers love most"
              lead="Every package includes stay, travel, listed meals and entry tickets. Prices are per person on twin sharing."
            />
            <Button to="/packages" variant="outline" size="md">
              View All Packages
            </Button>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featuredPackages.map((pkg, index) => (
              <PackageCard key={pkg.id} pkg={pkg} delay={index * 70} />
            ))}
          </div>
        </section>
      )}


      {/* ── 9. Trip Highlights / Adventure Holidays ────────────────────── */}
      <section className="shell py-16 sm:py-20 lg:py-24">
        <SectionTitle
          eyebrow="Trip highlights"
          title="The moments people actually remember"
          lead="A quick look at what sits inside our itineraries — the experiences we build the driving schedule around."
        />

        {highlights.length > 0 ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {highlights.map((item, index) => (
              <HighlightTile key={`${item.image}-${index}`} item={item} index={index} />
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-navy-400">Photos will appear here once uploaded to the gallery.</p>
        )}
      </section>

      {/* ── 10. Final CTA ─────────────────────────────────────────────── */}
      <CTASection />

      {/* ── 11. FAQ ───────────────────────────────────────────────────── */}
      <FAQSection />
    </>
  )
}
