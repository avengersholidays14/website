import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import ErrorBoundary from './components/admin/ErrorBoundary'
import RequireAuth from './components/admin/RequireAuth'
import AdminLayout from './components/admin/AdminLayout'
import { AdminAuthProvider } from './context/AdminAuthContext'
import CustomerLayout from './components/layout/CustomerLayout'
import { LoadingState } from './components/ui/States'

/**
 * Full route map.
 *
 * Public pages share CustomerLayout (navbar + footer + floating actions).
 * /admin/login stands alone; every other /admin route sits behind the
 * Firebase Authentication gate (RequireAuth) inside AdminLayout. PHASE 2C.
 *
 * Every page is code-split with React.lazy so the initial bundle stays small;
 * Suspense shows the shared loading state while a route chunk downloads.
 */

const About = lazy(() => import('./pages/About'))
const Contact = lazy(() => import('./pages/Contact'))
const DestinationDetail = lazy(() => import('./pages/DestinationDetail'))
const Destinations = lazy(() => import('./pages/Destinations'))
const Enquiry = lazy(() => import('./pages/Enquiry'))
const Gallery = lazy(() => import('./pages/Gallery'))
const Home = lazy(() => import('./pages/Home'))
const NotFound = lazy(() => import('./pages/NotFound'))
const PackageDetail = lazy(() => import('./pages/PackageDetail'))
const Packages = lazy(() => import('./pages/Packages'))
const Reviews = lazy(() => import('./pages/Reviews'))

const AdminBills = lazy(() => import('./pages/admin/AdminBills'))
const AdminCompany = lazy(() => import('./pages/admin/AdminCompany'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const AdminDestinations = lazy(() => import('./pages/admin/AdminDestinations'))
const AdminEnquiries = lazy(() => import('./pages/admin/AdminEnquiries'))
const AdminExpenses = lazy(() => import('./pages/admin/AdminExpenses'))
const AdminFAQs = lazy(() => import('./pages/admin/AdminFAQs'))
const AdminGallery = lazy(() => import('./pages/admin/AdminGallery'))
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'))
const AdminPackages = lazy(() => import('./pages/admin/AdminPackages'))
const AdminReports = lazy(() => import('./pages/admin/AdminReports'))
const AdminHappyClients = lazy(() => import('./pages/admin/AdminHappyClients'))
const AdminReviews = lazy(() => import('./pages/admin/AdminReviews'))
const AdminRouteDestinations = lazy(() => import('./pages/admin/AdminRouteDestinations'))
const AdminTripHistory = lazy(() => import('./pages/admin/AdminTripHistory'))
const AdminTrips = lazy(() => import('./pages/admin/AdminTrips'))

/** Suspense fallback shared by every lazily loaded route. */
function RouteFallback() {
  return (
    <div className="grid min-h-[60vh] place-content-center">
      <LoadingState label="Loading page…" />
    </div>
  )
}

export default function App() {
  return (
    <AdminAuthProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* ── Customer website ─────────────────────────────────────────── */}
            <Route element={<CustomerLayout />}>
              <Route index element={<Home />} />
              <Route path="destinations" element={<Destinations />} />
              <Route path="destinations/:id" element={<DestinationDetail />} />
              <Route path="packages" element={<Packages />} />
              <Route path="packages/:id" element={<PackageDetail />} />
              <Route path="about" element={<About />} />
              <Route path="gallery" element={<Gallery />} />
              <Route path="reviews" element={<Reviews />} />
              <Route path="contact" element={<Contact />} />
              <Route path="enquire" element={<Enquiry />} />
              <Route path="*" element={<NotFound />} />
            </Route>

            {/* ── Admin portal ─────────────────────────────────────────────── */}
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route
              path="/admin"
              element={
                <ErrorBoundary>
                  <RequireAuth>
                    <AdminLayout />
                  </RequireAuth>
                </ErrorBoundary>
              }
            >
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route
                path="packages"
                element={
                  <RequireAuth adminOnly>
                    <AdminPackages />
                  </RequireAuth>
                }
              />
              <Route
                path="destinations"
                element={
                  <RequireAuth adminOnly>
                    <AdminDestinations />
                  </RequireAuth>
                }
              />
              <Route path="trips" element={<AdminTrips />} />
              <Route path="expenses" element={<AdminExpenses />} />
              <Route path="bills" element={<AdminBills />} />
              <Route path="enquiries" element={<AdminEnquiries />} />
              <Route path="gallery" element={<AdminGallery />} />
              <Route path="reviews" element={<AdminReviews />} />
              <Route path="happy-clients" element={<AdminHappyClients />} />
              <Route path="faqs" element={<AdminFAQs />} />
              <Route path="route-destinations" element={<AdminRouteDestinations />} />
              <Route path="reports" element={<AdminReports />} />
              <Route path="trip-history" element={<AdminTripHistory />} />
              <Route
                path="company"
                element={
                  <RequireAuth adminStrict>
                    <AdminCompany />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AdminAuthProvider>
  )
}
