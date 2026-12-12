import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useToasts } from '@/store/toasts'

export function Toaster() {
  const items = useToasts((s) => s.items)
  const dismiss = useToasts((s) => s.dismiss)
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex flex-col items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
      {items.map((toast) => {
        const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertCircle : Info
        return (
          <div
            key={toast.id}
            role="status"
            className="animate-fade-up pointer-events-auto flex w-full max-w-[480px] items-center gap-2.5 rounded-full border border-accent/25 bg-surface/95 py-2.5 pl-4 pr-2.5 text-[13.5px] font-semibold shadow-float backdrop-blur-xl"
          >
            <Icon
              className={`h-[18px] w-[18px] shrink-0 ${
                toast.kind === 'success' ? 'text-good' : toast.kind === 'error' ? 'text-bad' : 'text-accent'
              }`}
            />
            <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
            <button onClick={() => dismiss(toast.id)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-accent-soft hover:text-accent" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
