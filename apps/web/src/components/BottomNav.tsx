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
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-line/70 bg-bg/90 backdrop-blur-xl" aria-label="Main navigation">
      <div className="safe-bottom mx-auto flex max-w-[680px] items-stretch justify-around px-3">
        {items.map(({ to, key, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `group relative flex min-h-[3.75rem] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 text-[10.5px] font-semibold tracking-[0.01em] transition-colors duration-200 ${
                isActive ? 'text-accent' : 'text-muted hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`relative grid h-8 w-14 place-items-center rounded-full transition-all duration-200 ease-out ${
                    isActive ? 'bg-accent-soft' : 'bg-transparent group-hover:bg-surface2'
                  }`}
                >
                  <Icon className="h-[21px] w-[21px] transition-transform duration-200" strokeWidth={isActive ? 2.2 : 1.8} />
                </span>
                <span className="leading-none">{t(ui, key)}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
