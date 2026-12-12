import type { ReactNode } from 'react'
import { AlertTriangle, Loader2, RotateCw } from 'lucide-react'

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />
}

export function LoadingBlock({ lines = 3 }: { lines?: number }) {
  return (
    <div className="card space-y-3 p-5" aria-busy="true" aria-live="polite">
      <div className="skeleton h-4 w-1/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton h-3.5" style={{ width: `${90 - i * 12}%` }} />
      ))}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  body,
  action
}: {
  icon: ReactNode
  title: string
  body?: string
  action?: ReactNode
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-accent-soft text-accent ring-8 ring-accent-soft/45">{icon}</div>
      <h3 className="text-base font-extrabold tracking-[-0.01em]">{title}</h3>
      {body ? <p className="mt-1.5 max-w-[300px] text-[13.5px] leading-relaxed text-muted">{body}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

export function ErrorBanner({ message, onRetry, retryLabel }: { message: string; onRetry?: () => void; retryLabel: string }) {
  return (
    <div className="flex items-start gap-3 rounded-3xl border border-[color-mix(in_srgb,var(--c-bad)_30%,transparent)] bg-bad-soft p-4" role="alert">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-bad" />
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] leading-relaxed text-ink">{message}</p>
        {onRetry ? (
          <button onClick={onRetry} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-bad">
            <RotateCw className="h-3.5 w-3.5" /> {retryLabel}
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function FullScreenLoader({ label }: { label: string }) {
  return (
    <div className="grid min-h-[50dvh] place-items-center">
      <div className="flex flex-col items-center gap-3 text-muted">
        <Spinner className="h-6 w-6 text-accent" />
        <p className="text-sm font-medium">{label}</p>
      </div>
    </div>
  )
}
