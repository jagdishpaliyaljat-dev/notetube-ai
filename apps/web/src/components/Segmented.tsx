import type { ReactNode } from 'react'

interface SegmentedProps<T extends string | number> {
  value: T
  options: { value: T; label: ReactNode; hint?: string }[]
  onChange: (v: T) => void
  ariaLabel: string
  className?: string
}

export function Segmented<T extends string | number>({ value, options, onChange, ariaLabel, className = '' }: SegmentedProps<T>) {
  return (
    <div className={`segmented ${className}`} role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          data-active={opt.value === value}
          aria-pressed={opt.value === value}
          onClick={() => onChange(opt.value)}
          title={opt.hint}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}
