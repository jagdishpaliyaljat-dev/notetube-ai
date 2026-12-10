import { NavLink } from 'react-router-dom'
import { House, Library, User } from 'lucide-react'
import { usePrefs } from '@/store/prefs'
import { t, type TKey } from '@/lib/i18n'

const items: { to: string; key: TKey; icon: typeof House; end?: boolean }[] = [
  { to: '/', key: 'nav.home', icon: House, end: true },
  { to: '/library', key: 'nav.library', icon: Library },
  { to: '/profile', key: 'nav.profile', icon: User }
]

export function BottomNav() {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-line/80 bg-bg/92 backdrop-blur-xl" aria-label="Main navigation">
      <div className="safe-bottom mx-auto flex max-w-[680px] items-stretch justify-around px-2">
        {items.map(({ to, key, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `relative flex min-h-[3.5rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-semibold transition-colors ${
                isActive ? 'text-accent' : 'text-muted'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`relative grid h-7 w-12 place-items-center rounded-full transition-colors ${isActive ? 'bg-accent-soft' : ''}`}>
                  <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.4 : 1.9} />
                </span>
                <span>{t(ui, key)}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
