import { Camera, ChevronRight, Images } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import GalleryGrid from '../components/sections/GalleryGrid'
import CTASection from '../components/sections/CTASection'
import Button from '../components/ui/Button'
import FilterPills from '../components/ui/FilterPills'
import { CardSkeletonGrid, EmptyState, ErrorState } from '../components/ui/States'
import Seo from '../components/seo/Seo'
import { GALLERY_CATEGORIES } from '../data/constants'
import { img } from '../data/images'
import { usePublishedGallery } from '../firebase/collections/gallery'

export default function Gallery() {
  const [category, setCategory] = useState('All')

  // Live Firestore subscription — published items only (legacy docs included).
  const { data, loading, error, reload } = usePublishedGallery()

  const options = useMemo(() => {
    const list = data ?? []
    return [
      { value: 'All', label: 'All photos', count: list.length },
      ...GALLERY_CATEGORIES.filter((name) => list.some((item) => item.category === name)).map(
        (name) => ({
          value: name,
          label: name,
          count: list.filter((item) => item.category === name).length,
        }),
      ),
    ]
  }, [data])

  const visible = useMemo(
    () => (data ?? []).filter((item) => category === 'All' || item.category === category),
    [data, category],
  )

  return (
    <>
      <Seo
        title="Photo Gallery"
        description="Photos from Avengers Holidays group trips across South India: hill stations, backwaters, wildlife and heritage circuits."
        path="/gallery"
      />
      <div className="bg-[#100E0D] -mt-[7.25rem] pt-[7.25rem] pb-4 sm:pb-6 flex items-end">
        <div className="mx-auto w-full max-w-[80rem] px-6 sm:px-8 lg:px-10">
          <nav aria-label="Breadcrumb" className="mt-4 mb-3 sm:mt-6">
            <ol className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] font-medium text-navy-300">
              <li className="flex items-center gap-1.5">
                <Link to="/" className="transition-colors hover:text-white">
                  Home
                </Link>
              </li>
              <li className="flex items-center gap-1.5">
                <ChevronRight size={13} className="text-navy-400" aria-hidden="true" />
                <span className="text-white">Gallery</span>
              </li>
            </ol>
          </nav>
          <h1 className="inline-block font-display text-2xl font-bold tracking-[0.2em] text-white sm:text-3xl">
            GALLERY
          </h1>
        </div>
      </div>
      <section className="shell pt-4 sm:pt-6 pb-12 sm:pb-16">
        {/* Category filter */}
        <div className="rounded-3xl bg-white p-5 shadow-card sm:p-6">
          <FilterPills
            label="Photo category"
            options={options}
            value={category}
            onChange={setCategory}
          />
        </div>

        <div className="mt-8">
          {loading && <CardSkeletonGrid count={6} />}

          {!loading && error && (
            <ErrorState
              title="Could not load the gallery"
              message="Something went wrong while fetching photos."
              onRetry={reload}
            />
          )}

          {!loading && !error && visible.length === 0 && (
            <EmptyState
              icon={Images}
              title={`No ${category.toLowerCase()} photos yet`}
              message="New albums are added after every season. Check another category or come back soon."
              action={
                <Button variant="outline" size="sm" onClick={() => setCategory('All')}>
                  View all photos
                </Button>
              }
            />
          )}

          {!loading && !error && visible.length > 0 && (
            <>
              <p className="mb-6 flex items-center gap-2 text-sm font-medium text-navy-500">
                <Camera size={15} aria-hidden="true" />
                Showing <span className="font-bold text-navy-900">{visible.length}</span>{' '}
                {visible.length === 1 ? 'photo' : 'photos'}
                {category !== 'All' && (
                  <>
                    {' '}
                    in <span className="font-bold text-navy-900">{category}</span>
                  </>
                )}
              </p>

              <GalleryGrid items={visible} columns="sm:grid-cols-2 lg:grid-cols-3" />
            </>
          )}
        </div>
      </section>

      <CTASection
        eyebrow="Be in the next album"
        title="Your trip could be in this gallery next season"
        lead="Pick a destination and a date — we will handle the rest, right down to the group photo at the viewpoint."
        image={img.campfire}
      />
    </>
  )
}
