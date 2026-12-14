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
      className="safe-bottom fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface/85 backdrop-blur-xl"
      aria-label="Main navigation"
    >
      <div className="mx-auto grid w-full max-w-[680px] grid-cols-3 px-2">
        {items.map(({ to, key, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `relative flex min-h-[58px] flex-col items-center justify-center gap-1 px-2 text-[11px] font-bold tracking-[0.01em] transition-[color,transform] duration-150 ease-out active:scale-95 ${
                isActive ? 'text-accent' : 'text-muted hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden="true"
                  className={`absolute top-0 h-[3px] w-8 rounded-full bg-accent transition-[opacity,transform] duration-200 ease-out ${
                    isActive ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'
                  }`}
                />
                <span key={isActive ? 'on' : 'off'} className={`leading-none ${isActive ? 'animate-pop' : ''}`}>
                  <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.3 : 1.9} />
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
