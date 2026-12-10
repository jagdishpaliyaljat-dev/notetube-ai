import { Link } from 'react-router-dom'

export function Logo({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[30%] bg-accent text-accent-ink shadow-[0_8px_24px_-10px_color-mix(in_srgb,var(--c-accent)_80%,transparent)] ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none">
        <path d="M8.6 5.8v12.4L18.4 12 8.6 5.8Z" fill="currentColor" />
        <path d="M4.2 8.4h2.2M4.2 12h2.2M4.2 15.6h2.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
      </svg>
    </span>
  )
}

export function Wordmark({ size = 18 }: { size?: number }) {
  return (
    <span className="flex items-center gap-1 font-extrabold tracking-tight" style={{ fontSize: size }}>
      Note<span className="text-accent">Tube</span>
      <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-accent">AI</span>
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
