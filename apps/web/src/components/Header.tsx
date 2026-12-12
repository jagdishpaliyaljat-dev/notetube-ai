import type { ReactNode } from 'react'
import { BrandLink } from './Brand'

interface HeaderProps {
  right?: ReactNode
  children?: ReactNode
  sticky?: boolean
}

export function Header({ right, children, sticky = true }: HeaderProps) {
  return (
    <header className={`safe-top z-40 -mx-4 mb-2 px-4 ${sticky ? 'sticky top-0 border-b border-accent/15 bg-bg/85 shadow-[0_10px_30px_-22px_var(--c-accent)] backdrop-blur-xl' : ''}`}>
      <div className="mx-auto flex h-16 max-w-[648px] items-center justify-between gap-3">
        {children ?? <BrandLink />}
        <div className="flex items-center gap-2">{right}</div>
      </div>
    </header>
  )
}
