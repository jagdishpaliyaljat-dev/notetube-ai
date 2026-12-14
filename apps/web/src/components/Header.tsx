import { useEffect, useState, type ReactNode } from 'react'
import { BrandLink } from './Brand'

interface HeaderProps {
  right?: ReactNode
  children?: ReactNode
  sticky?: boolean
}

export function Header({ right, children, sticky = true }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    if (!sticky) return
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [sticky])

  return (
    <header
      className={`safe-top z-40 px-4 transition-shadow duration-300 ${
        sticky
          ? `sticky top-0 border-b border-line bg-bg/80 backdrop-blur-xl ${
              scrolled ? 'shadow-[0_14px_34px_-24px_rgb(28_25_35/0.4)]' : ''
            }`
          : ''
      }`}
    >
      <div className="mx-auto flex h-[60px] max-w-[648px] items-center justify-between gap-3">
        {children ?? <BrandLink />}
        <div className="flex items-center gap-2">{right}</div>
      </div>
    </header>
  )
}
