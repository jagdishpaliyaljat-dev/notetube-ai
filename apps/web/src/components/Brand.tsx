import { Link } from 'react-router-dom'

export function Logo({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[28%] bg-accent text-accent-ink shadow-[0_6px_18px_-10px_color-mix(in_srgb,var(--c-accent)_75%,transparent)] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="none">
        <path d="M8.8 6.2v11.6L18 12 8.8 6.2Z" fill="currentColor" />
        <path d="M4.4 8.6h2M4.4 12h2M4.4 15.4h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".72" />
      </svg>
    </span>
  )
}

export function Wordmark({ size = 18 }: { size?: number }) {
  return (
    <span className="flex items-center gap-1.5 font-extrabold tracking-[-0.03em]" style={{ fontSize: size }}>
      <span>Note<span className="text-accent">Tube</span></span>
      <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-accent">AI</span>
    </span>
  )
}

export function BrandLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 tap" aria-label="NoteTube AI home">
      <Logo size={compact ? 30 : 34} />
      <Wordmark size={compact ? 16 : 17} />
    </Link>
  )
}
