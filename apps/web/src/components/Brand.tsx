import { Link } from 'react-router-dom'

export function Logo({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-[32%] bg-accent text-accent-ink shadow-[0_10px_22px_-10px_color-mix(in_srgb,var(--c-accent)_80%,transparent)] ring-1 ring-white/25 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size * 0.72} height={size * 0.72} fill="none" aria-hidden="true">
        {/* antenna */}
        <line x1="12" y1="5.4" x2="12" y2="3.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="12" cy="2.6" r="1.3" fill="currentColor" />
        {/* ears */}
        <rect x="3.6" y="10.2" width="1.7" height="4" rx="0.85" fill="currentColor" opacity="0.75" />
        <rect x="18.7" y="10.2" width="1.7" height="4" rx="0.85" fill="currentColor" opacity="0.75" />
        {/* head */}
        <rect x="5.2" y="6" width="13.6" height="11.4" rx="3.6" fill="currentColor" />
        {/* eyes */}
        <circle cx="9.4" cy="11" r="1.2" fill="var(--c-accent)" />
        <circle cx="14.6" cy="11" r="1.2" fill="var(--c-accent)" />
        {/* mouth */}
        <rect x="9.9" y="14.1" width="4.2" height="1.2" rx="0.6" fill="var(--c-accent)" opacity="0.8" />
        {/* neck */}
        <rect x="10.2" y="18.4" width="3.6" height="1.5" rx="0.75" fill="currentColor" opacity="0.6" />
      </svg>
    </span>
  )
}

export function Wordmark({ size = 18 }: { size?: number }) {
  return (
    <span className="flex items-center gap-1.5 font-extrabold tracking-[-0.035em]" style={{ fontSize: size }}>
      <span>
        Disha<span className="text-accent"> AI</span>
        <span className="ml-1 inline-block h-[0.32em] w-[0.32em] rounded-full bg-accent align-baseline" aria-hidden="true" />
      </span>
    </span>
  )
}

export function BrandLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 tap" aria-label="Disha AI home">
      <Logo size={compact ? 30 : 34} />
      <Wordmark size={compact ? 16 : 17} />
    </Link>
  )
}
