'use client'
import { useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { DoctorCard } from './doctor-card'
import { cn } from '@/lib/utils'
import { useDoctors } from '@/hooks/queries'
import type { Doctor } from '@/types'

/**
 * Slow, continuous doctor carousel. Pauses on hover/focus, has a visible
 * pause control, and stops entirely for prefers-reduced-motion (then scrolls manually).
 */
export function DoctorsMarquee({ doctors: initial, seconds = 70 }: { doctors: Doctor[]; seconds?: number }) {
  const doctors = (useDoctors(initial).data ?? initial).filter(d => d.active)
  const [paused, setPaused] = useState(false)
  const loop = [...doctors, ...doctors]

  return (
    <div className="relative">
      <div
        className="group scrollbar-none overflow-hidden motion-reduce:overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
        aria-roledescription="carousel"
        aria-label="Our doctors"
      >
        <ul
          className={cn(
            'flex w-max gap-5 py-4 motion-reduce:animate-none group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused]',
            paused && '[animation-play-state:paused]',
          )}
          style={{ animation: `marquee ${seconds}s linear infinite` }}
        >
          {loop.map((d, i) => (
            <li key={`${d.id}-${i}`} className="w-[270px] shrink-0 sm:w-[300px]" aria-hidden={i >= doctors.length || undefined}>
              <div inert={i >= doctors.length || undefined}>
                <DoctorCard doctor={d} compact />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="container-page mt-2 flex justify-end">
        <button
          onClick={() => setPaused(p => !p)}
          className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 transition hover:text-ink-950 motion-reduce:hidden"
          aria-label={paused ? 'Play carousel' : 'Pause carousel'}
        >
          {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
          {paused ? 'Play' : 'Pause'}
        </button>
      </div>
    </div>
  )
}
