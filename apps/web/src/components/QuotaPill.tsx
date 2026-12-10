import { useQuery } from '@tanstack/react-query'
import { Zap } from 'lucide-react'
import { api } from '@/lib/api'
import { usePrefs } from '@/store/prefs'
import { t } from '@/lib/i18n'

export function useQuota() {
  return useQuery({ queryKey: ['quota'], queryFn: () => api.getQuota(), staleTime: 30_000, retry: 1 })
}

export function QuotaPill({ compact = false }: { compact?: boolean }) {
  const ui = usePrefs((s) => s.uiLang)
  const { data, isError } = useQuota()

  if (isError) return null
  const remaining = data?.remaining ?? 3
  const none = remaining <= 0
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
        none ? 'border-bad/25 bg-bad-soft text-bad' : 'border-line bg-surface text-muted'
      }`}
      title={data ? t(ui, 'profile.quotaSub', { used: data.used, limit: data.limit }) : ''}
    >
      <Zap className={`h-3 w-3 ${none ? 'text-bad' : 'text-accent'}`} fill="currentColor" />
      {none ? t(ui, 'home.quotaNone') : compact ? `${remaining}` : t(ui, 'home.quotaLeft', { n: remaining })}
    </span>
  )
}
