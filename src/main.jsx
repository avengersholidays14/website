import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/admin/ErrorBoundary.jsx'
import { isFirebaseConfigured, missingFirebaseKeys } from './firebase/config.js'

/**
 * Visible startup failure instead of a blank white page when the build is
 * missing its Firebase configuration (e.g. Vercel env vars not set).
 */
function StartupError({ missing }) {
  return (
    <div className="grid min-h-screen place-content-center bg-sand-100 px-6">
      <div className="max-w-lg rounded-3xl bg-white p-8 text-center shadow-lift">
        <h1 className="font-display text-xl font-extrabold text-navy-900">
          The site is not configured
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-navy-500">
          This deployment is missing its Firebase web configuration, so the
          application cannot start. Set the following environment variables in
          the hosting project (Vercel → Settings → Environment Variables) and
          redeploy:
        </p>
        <p className="mt-4 rounded-xl bg-sand-50 px-4 py-3 font-mono text-xs font-semibold text-navy-800">
          {missing.join(', ')}
        </p>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isFirebaseConfigured ? (
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    ) : (
      <StartupError missing={missingFirebaseKeys} />
    )}
  </StrictMode>,
)
