import { useState } from 'react'
import { Play } from 'lucide-react'
import { formatTime } from '@/lib/format'

interface ThumbProps {
  src?: string | null
  alt: string
  duration?: number
  className?: string
  rounded?: string
  showPlay?: boolean
}

export function Thumb({ src, alt, duration, className = '', rounded = 'rounded-2xl', showPlay = true }: ThumbProps) {
  const [failed, setFailed] = useState(false)
  const ok = Boolean(src) && !failed
  return (
    <div className={`relative shrink-0 overflow-hidden bg-gradient-to-br from-violet-600 via-indigo-600 to-indigo-900 ${rounded} ${className}`}>
      {ok ? (
        <img src={src ?? ''} alt={alt} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center">
          <div className="absolute inset-0 opacity-40 [background-image:radial-gradient(circle_at_20%_20%,white_0,transparent_45%),radial-gradient(circle_at_80%_70%,#a78bfa_0,transparent_40%)]" />
          <Play className="relative h-6 w-6 text-white/80" fill="currentColor" />
        </div>
      )}
      {showPlay && ok && (
        <span className="absolute inset-0 grid place-items-center bg-black/0 transition-colors">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm">
            <Play className="ml-0.5 h-4 w-4" fill="currentColor" />
          </span>
        </span>
      )}
      {duration ? (
        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
          {formatTime(duration, false)}
        </span>
      ) : null}
    </div>
  )
}
