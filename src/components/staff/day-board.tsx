'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Avatar } from '@/components/ui/primitives'
import { useDoctors, useSchedule } from '@/hooks/queries'
import type { AppointmentView } from '@/lib/api/services'
import { addDays, clinicDate, clinicMinutesOfDay, fmt, toMinutes, weekdayOf } from '@/lib/time'
import { cn, doctorAvatarSrc } from '@/lib/utils'
import type { Doctor } from '@/types'

const START = 8 * 60
const END = 22 * 60
const PX = 1.1 // pixels per minute

const tone: Record<string, string> = {
  booked: 'bg-brand-50 ring-brand-200 text-brand-900 hover:bg-brand-100',
  completed: 'bg-emerald-50 ring-emerald-200 text-emerald-900',
  no_show: 'bg-amber-50 ring-amber-200 text-amber-900',
  cancelled: 'bg-ink-50 ring-ink-200 text-ink-500 line-through',
}

/** Day view: one column per doctor on a time grid, with working hours shaded. */
export function DayBoard({ appointments, onSelect }: { appointments: AppointmentView[]; onSelect: (id: string) => void }) {
  const [date, setDate] = useState(clinicDate())
  const { data: doctors } = useDoctors()
  const [showCancelled, setShowCancelled] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const today = clinicDate()
  const nowMin = clinicMinutesOfDay(new Date())

  const dayAppts = useMemo(
    () => appointments.filter(a => clinicDate(a.startsAt) === date && (showCancelled || a.status !== 'cancelled')),
    [appointments, date, showCancelled],
  )
  const cols = (doctors ?? []).filter(d => d.active)

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = Math.max(0, ((date === today ? nowMin : 9 * 60) - START - 30) * PX)
  }, [date, today, nowMin])

  const hours = Array.from({ length: (END - START) / 60 + 1 }, (_, i) => START + i * 60)

  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-ink-200/70">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 px-4 py-3">
        <div className="flex items-center gap-1">
          <button onClick={() => setDate(d => addDays(d, -1))} className="rounded-lg p-1.5 text-ink-600 hover:bg-ink-100" aria-label="Previous day">
            <ChevronLeft className="size-4" />
          </button>
          <button onClick={() => setDate(today)} className="rounded-lg px-2.5 py-1 text-sm font-semibold text-ink-700 hover:bg-ink-100">
            Today
          </button>
          <button onClick={() => setDate(d => addDays(d, 1))} className="rounded-lg p-1.5 text-ink-600 hover:bg-ink-100" aria-label="Next day">
            <ChevronRight className="size-4" />
          </button>
        </div>
        <p className="font-semibold text-ink-950">{fmt.longDate(new Date(date + 'T12:00:00+05:00').toISOString())}</p>
        <span className="text-sm text-ink-500">{dayAppts.filter(a => a.status !== 'cancelled').length} appointments</span>
        <label className="ml-auto flex items-center gap-2 text-sm text-ink-600">
          <input type="checkbox" checked={showCancelled} onChange={e => setShowCancelled(e.target.checked)} className="size-4 accent-brand-600" /> Show cancelled
        </label>
      </div>
      <div ref={scroller} className="max-h-[70dvh] overflow-auto">
        <div className="relative flex min-w-max">
          {/* time gutter */}
          <div className="sticky left-0 z-20 w-16 shrink-0 border-r border-ink-100 bg-white">
            <div className="sticky top-0 z-10 h-14 border-b border-ink-100 bg-white" />
            <div className="relative" style={{ height: (END - START) * PX }}>
              {hours.map(h => (
                <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-ink-400 tabular-nums" style={{ top: (h - START) * PX }}>
                  {fmt.hhmm(`${String(h / 60).padStart(2, '0')}:00`).replace(':00', '')}
                </span>
              ))}
            </div>
          </div>
          {cols.map(d => (
            <Column key={d.id} doctor={d} date={date} appts={dayAppts.filter(a => a.doctorId === d.id)} onSelect={onSelect} hours={hours} />
          ))}
          {date === today && nowMin > START && nowMin < END && (
            <div className="pointer-events-none absolute right-0 left-16 z-10 h-px bg-red-500" style={{ top: 56 + (nowMin - START) * PX }}>
              <span className="absolute -top-1 -left-1 size-2 rounded-full bg-red-500" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Column({ doctor, date, appts, onSelect, hours }: { doctor: Doctor; date: string; appts: AppointmentView[]; onSelect: (id: string) => void; hours: number[] }) {
  const { data } = useSchedule(doctor.id)
  const wd = weekdayOf(date)
  const windows = (data?.windows ?? []).filter(w => w.weekday === wd)
  return (
    <div className="w-48 shrink-0 border-r border-ink-100 last:border-r-0">
      <div className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-ink-100 bg-white px-3">
        <Avatar name={doctor.name} accent={doctor.accent} src={doctorAvatarSrc(doctor)} size={28} />
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-ink-950">{doctor.name.replace('Dr. ', '')}</p>
          <p className="truncate text-[11px] text-ink-500">{windows.length ? doctor.specialty : 'Off today'}</p>
        </div>
      </div>
      <div className={cn('relative', !windows.length && 'bg-[repeating-linear-gradient(135deg,transparent,transparent_6px,rgb(229_237_237)_6px,rgb(229_237_237)_7px)]')} style={{ height: (END - START) * PX }}>
        {hours.map(h => (
          <div key={h} className="absolute inset-x-0 border-t border-ink-100" style={{ top: (h - START) * PX }} />
        ))}
        {windows.map(w => (
          <div key={w.id} className="absolute inset-x-0 bg-brand-50/40" style={{ top: (toMinutes(w.start) - START) * PX, height: (toMinutes(w.end) - toMinutes(w.start)) * PX }} />
        ))}
        {appts.map(a => {
          const s = clinicMinutesOfDay(a.startsAt)
          const e = clinicMinutesOfDay(a.endsAt)
          return (
            <button
              key={a.id}
              onClick={() => onSelect(a.id)}
              className={cn('absolute inset-x-1 overflow-hidden rounded-lg px-2 py-1 text-left ring-1 transition', tone[a.status])}
              style={{ top: (s - START) * PX + 1, height: Math.max(18, (e - s) * PX - 2) }}
              title={`${a.patient?.fullName}, ${fmt.time(a.startsAt)}`}
            >
              <p className="truncate text-[11px] leading-tight font-semibold">{a.patient?.fullName}</p>
              {(e - s) * PX > 28 && <p className="truncate text-[10px] opacity-75">{fmt.time(a.startsAt)}</p>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
