'use client'
import { useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { m } from 'motion/react'
import { clinicDate } from '@/lib/time'
import { cn } from '@/lib/utils'

const dowFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })
const monFmt = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })

export function DateStrip({ days, value, onChange, layoutId = 'date-pill' }: { days: { date: string; count: number }[]; value?: string; onChange: (d: string) => void; layoutId?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const today = clinicDate()
  const scroll = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * 280, behavior: 'smooth' })

  return (
    <div className="relative">
      <div ref={ref} className="scrollbar-none -mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-1" role="listbox" aria-label="Choose a date">
        {days.map(d => {
          const dt = new Date(d.date + 'T12:00:00Z')
          const active = value === d.date
          const disabled = d.count === 0
          return (
            <button
              key={d.date}
              role="option"
              aria-selected={active}
              disabled={disabled}
              onClick={() => onChange(d.date)}
              className={cn(
                'relative flex w-[64px] shrink-0 snap-start flex-col items-center rounded-2xl py-2.5 transition-colors active:scale-95',
                active ? 'text-white' : disabled ? 'bg-ink-50 text-ink-300' : 'bg-white text-ink-800 ring-1 ring-ink-200 hover:ring-brand-400',
              )}
            >
              {active && <m.span layoutId={layoutId} className="absolute inset-0 rounded-2xl bg-brand-600 shadow-glow" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <span className="relative text-[11px] font-medium uppercase opacity-80">{d.date === today ? 'Today' : dowFmt.format(dt)}</span>
              <span className="relative text-xl font-semibold tracking-tight">{dt.getUTCDate()}</span>
              <span className={cn('relative text-[10px] font-semibold', active ? 'text-brand-100' : disabled ? '' : 'text-brand-600')}>
                {disabled ? monFmt.format(dt) : `${d.count} open`}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-2 hidden justify-end gap-1 sm:flex">
        <button onClick={() => scroll(-1)} className="rounded-full p-1.5 text-ink-500 hover:bg-ink-100" aria-label="Earlier dates">
          <ChevronLeft className="size-4" />
        </button>
        <button onClick={() => scroll(1)} className="rounded-full p-1.5 text-ink-500 hover:bg-ink-100" aria-label="Later dates">
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}
