import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  closeLabel?: string
}

export function Sheet({ open, onClose, title, children, footer, closeLabel = 'Close' }: SheetProps) {
  const titleId = useId()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" aria-label={closeLabel} onClick={onClose} tabIndex={-1} />
      <div
        ref={ref}
        className="animate-sheet relative w-full max-w-[520px] rounded-t-[2rem] border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-float sm:rounded-[2rem] sm:pb-5"
      >
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-accent/30 sm:hidden" />
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-lg font-bold leading-snug">
            {title}
          </h2>
          <button className="icon-btn -mr-1 -mt-1 shrink-0" onClick={onClose} aria-label={closeLabel}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="text-[15px] leading-relaxed text-muted">{children}</div>
        {footer ? <div className="mt-5 flex gap-2.5">{footer}</div> : null}
      </div>
    </div>
  )
}
