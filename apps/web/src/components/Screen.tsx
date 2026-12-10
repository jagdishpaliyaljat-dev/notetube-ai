import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

interface ScreenProps {
  children: ReactNode
  className?: string
  nav?: boolean
}

export function Screen({ children, className = '' }: ScreenProps) {
  return <div className={`mx-auto w-full max-w-[680px] px-4 ${className}`}>{children}</div>
}

export function BackHeader({ title, right, onBack }: { title?: ReactNode; right?: ReactNode; onBack?: () => void }) {
  const navigate = useNavigate()
  return (
    <header className="safe-top sticky top-0 z-40 -mx-4 mb-4 border-b border-line/70 bg-bg/85 px-4 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[648px] items-center gap-2">
        <button
          className="icon-btn -ml-1 border-transparent bg-transparent"
          onClick={() => (onBack ? onBack() : navigate(-1))}
          aria-label="Back"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 truncate text-[15px] font-bold">{title}</div>
        {right}
      </div>
    </header>
  )
}
