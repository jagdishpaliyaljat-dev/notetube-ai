import type { ReactNode } from 'react'
import { BrandLink } from './Brand'

interface HeaderProps {
  right?: ReactNode
  children?: ReactNode
  sticky?: boolean
}

export function Header({ right, children, sticky = true }: HeaderProps) {
  return (
    <header className={`safe-top z-40 -mx-4 mb-2 px-4 ${sticky ? 'sticky top-0 border-b border-line/60 bg-bg/88 backdrop-blur-xl' : ''}`}>
      <div className="mx-auto flex h-[3.75rem] max-w-[648px] items-center justify-between gap-3">
        {children ?? <BrandLink />}
        <div className="flex items-center gap-2">{right}</div>
      </div>
    </header>
  )
}
