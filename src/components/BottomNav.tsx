import { NavLink } from 'react-router-dom'
import { Shirt, CalendarDays, BarChart3, Users } from 'lucide-react'

const TABS = [
  { to: '/vestiario', label: 'Vestiário', icon: Shirt },
  { to: '/eventos', label: 'Eventos', icon: CalendarDays },
  { to: '/stats', label: 'Stats', icon: BarChart3 },
  { to: '/equipa', label: 'Equipa', icon: Users },
]

export default function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-black/5 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
      <ul className="mx-auto grid h-16 max-w-md grid-cols-4">
        {TABS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} className="group flex h-full flex-col items-center justify-center gap-1">
              {({ isActive }) => (
                <>
                  <span
                    className={`grid h-8 w-14 place-items-center rounded-full transition-all ${
                      isActive ? 'bg-brand-gradient text-white shadow-md shadow-brand-500/30' : 'text-neutral-400'
                    }`}
                  >
                    <Icon className="size-[20px]" strokeWidth={isActive ? 2.4 : 2} />
                  </span>
                  <span className={`text-[11px] font-semibold ${isActive ? 'text-neutral-900' : 'text-neutral-400'}`}>{label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
