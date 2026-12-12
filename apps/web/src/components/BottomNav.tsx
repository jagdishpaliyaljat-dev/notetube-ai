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
    <nav className="fixed inset-x-0 bottom-0 z-50 px-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }} aria-label="Main navigation">
      <div className="mx-auto flex w-full max-w-[440px] items-center gap-1 rounded-full border border-line bg-surface/92 p-1.5 shadow-float backdrop-blur-xl">
        {items.map(({ to, key, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-[3.25rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-2 text-[10.5px] font-bold tracking-[0.01em] transition-[background-color,color,transform] duration-200 active:scale-95 ${
                isActive ? 'bg-accent text-accent-ink shadow-[0_10px_20px_-10px_var(--c-accent)]' : 'text-muted hover:bg-accent-soft hover:text-accent'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="h-[20px] w-[20px]" strokeWidth={isActive ? 2.3 : 1.9} />
                <span className="leading-none">{t(ui, key)}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
