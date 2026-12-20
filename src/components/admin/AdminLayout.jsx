import { Outlet } from 'react-router-dom'
import { AdminToastProvider } from '../../context/AdminToastContext'
import { useAdminAuth } from '../../context/AdminAuthContext'
import AdminHeader from './AdminHeader'
import AdminSidebar from './AdminSidebar'
import { useState } from 'react'

/** Shell for every /admin/* page: sidebar + header + content outlet. */
export default function AdminLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { isTester } = useAdminAuth()

  return (
    <AdminToastProvider>
      {/* Admin routes must never be indexed (React 19 hoists these to <head>). */}
      <title>Admin | Avengers Holidays</title>
      <meta name="robots" content="noindex,nofollow" />
      <div className="min-h-screen bg-sand-100">
        <AdminSidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

        <div className="flex min-h-screen flex-col lg:pl-64">
          <AdminHeader onMenu={() => setMenuOpen(true)} />

          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {isTester && (
              <p
                role="status"
                className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800"
              >
                Read-only tester access. Every create, edit, delete, publish and
                status action is disabled in this portal and blocked by the
                database rules.
              </p>
            )}
            <Outlet />
          </main>
        </div>
      </div>
    </AdminToastProvider>
  )
}
