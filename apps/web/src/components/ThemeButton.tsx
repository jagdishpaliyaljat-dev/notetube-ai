import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { usePrefs } from '@/store/prefs'
import { t } from '@/lib/i18n'

export function ThemeButton({ className = '' }: { className?: string }) {
  const theme = usePrefs((s) => s.theme)
  const setTheme = usePrefs((s) => s.setTheme)
  const ui = usePrefs((s) => s.uiLang)
  const [systemDark, setSystemDark] = useState(
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : true
  )

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystemDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const dark = theme === 'dark' || (theme === 'system' && systemDark)

  return (
    <button
      className={`icon-btn ${className}`}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={t(ui, 'a11y.theme')}
      title={t(ui, 'a11y.theme')}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  )
}
