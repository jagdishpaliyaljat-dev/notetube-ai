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
    <div className={`relative shrink-0 overflow-hidden bg-[linear-gradient(145deg,#1f3a38_0%,#0f766e_55%,#134e4a_100%)] ${rounded} ${className}`}>
      {ok ? (
        <img src={src ?? ''} alt={alt} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]" />
      ) : (
        <div className="grid h-full w-full place-items-center">
          <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_20%,white_0,transparent_42%),radial-gradient(circle_at_80%_75%,#5eead4_0,transparent_38%)]" />
          <Play className="relative h-6 w-6 text-white/85" fill="currentColor" />
        </div>
      )}
      {showPlay && ok && (
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm ring-1 ring-white/15 transition-transform duration-200 group-hover:scale-105">
            <Play className="ml-0.5 h-4 w-4" fill="currentColor" />
          </span>
        </span>
      )}
      {duration ? (
        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur-sm">
          {formatTime(duration, false)}
        </span>
      ) : null}
    </div>
  )
}
