import { NavLink, Outlet } from 'react-router-dom'

export function Layout() {
  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm transition focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:ring-offset-2 focus:ring-offset-zinc-900 rounded px-1 -mx-1 ${
      isActive ? 'text-amber-400 font-medium' : 'text-zinc-400 hover:text-zinc-100'
    }`

  return (
    <div className="min-h-full flex flex-col bg-[#0a0a0b]">
      <header className="absolute top-0 right-0 left-0 z-10 flex justify-end px-4 py-2 pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        <div className="flex items-center gap-3">
          <nav className="flex items-center gap-3">
            <NavLink to="/" end className={navLinkClass}>
              Board
            </NavLink>
            <NavLink to="/library" className={navLinkClass}>
              Library
            </NavLink>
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
