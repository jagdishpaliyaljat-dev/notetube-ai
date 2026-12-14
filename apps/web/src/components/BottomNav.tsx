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
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      aria-label="Main navigation"
    >
      <div className="shadow-float pointer-events-auto mx-auto flex w-full max-w-[400px] items-center gap-1 rounded-[26px] border border-line/70 bg-surface/90 p-1.5 backdrop-blur-xl">
        {items.map(({ to, key, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-[3.4rem] flex-1 flex-col items-center justify-center gap-1 rounded-[20px] px-2 text-[10px] font-bold tracking-[0.01em] transition-all duration-200 ease-out active:scale-95 ${
                isActive
                  ? 'bg-accent text-accent-ink shadow-[0_10px_22px_-10px_color-mix(in_srgb,var(--c-accent)_80%,transparent)]'
                  : 'text-muted hover:bg-surface2 hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span key={isActive ? 'on' : 'off'} className={`leading-none ${isActive ? 'animate-pop' : ''}`}>
                  <Icon
                    className={`h-[21px] w-[21px] transition-transform duration-200 ${isActive ? 'scale-105' : ''}`}
                    strokeWidth={isActive ? 2.3 : 1.9}
                  />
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
