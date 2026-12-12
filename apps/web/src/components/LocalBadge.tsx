import { HardDrive } from 'lucide-react'
import { t } from '@/lib/i18n'
import { usePrefs } from '@/store/prefs'

export function LocalBadge() {
  const ui = usePrefs((s) => s.uiLang)
  return (
    <span
      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft/70 px-3 text-[10px] font-bold text-accent"
      title={ui === 'hi' ? 'सारा डेटा इसी फोन में रहता है' : 'All data stays on this device'}
    >
      <HardDrive className="h-3 w-3 text-good" />
      {t(ui, 'common.local')}
    </span>
  )
}
