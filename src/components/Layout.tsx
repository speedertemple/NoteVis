import { useState } from 'react'
import { Link, Outlet, useNavigate } from 'react-router-dom'
import { loadExampleData } from '../lib/seed'

export function Layout() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)

  async function handleLoadExamples() {
    if (loading) return
    setLoading(true)
    try {
      await loadExampleData()
      navigate('/')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-full flex flex-col bg-[#0a0a0b]">
      <header className="absolute top-0 right-0 left-0 z-10 flex justify-end px-4 py-2 pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        <div className="flex items-center gap-3">
          <nav className="flex items-center gap-3">
            <Link to="/" className="text-sm text-zinc-400 hover:text-zinc-100 transition focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:ring-offset-2 focus:ring-offset-zinc-900 rounded px-1 -mx-1">
              Board
            </Link>
            <Link to="/library" className="text-sm text-zinc-400 hover:text-zinc-100 transition focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:ring-offset-2 focus:ring-offset-zinc-900 rounded px-1 -mx-1">
              Library
            </Link>
            <button
              type="button"
              onClick={handleLoadExamples}
              disabled={loading}
              className="text-sm text-amber-400/90 hover:text-amber-400 transition disabled:opacity-50"
            >
              {loading ? 'Loading…' : 'Load example data'}
            </button>
          </nav>
        </div>
      </header>

      <main className="pinboard-bg flex-1">
        <div className="mx-auto max-w-6xl px-4 pt-10 pb-12 sm:pb-16">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

