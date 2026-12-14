import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * One-time scroll reveal (opacity + 14px rise, once).
 * Falls back to visible when IntersectionObserver is unavailable or the
 * user prefers reduced motion (handled in CSS).
 */
export function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    // Already in (or near) the viewport on mount — reveal immediately
    // instead of relying solely on the observer's first delivery.
    const rect = el.getBoundingClientRect()
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      setInView(true)
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true)
          io.disconnect()
        }
      },
      { threshold: 0, rootMargin: '0px 0px -8% 0px' }
    )
    io.observe(el)
    // Safety: never leave content hidden if observer delivery stalls.
    const fallback = window.setTimeout(() => setInView(true), 2500)
    return () => {
      io.disconnect()
      window.clearTimeout(fallback)
    }
  }, [])

  return (
    <div ref={ref} className={`reveal ${inView ? 'is-in' : ''} ${className}`}>
      {children}
    </div>
  )
}
