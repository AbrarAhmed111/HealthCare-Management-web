'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, m } from 'motion/react'
import { CalendarX2 } from 'lucide-react'
import { DateStrip } from '@/components/booking/date-strip'
import { Skeleton } from '@/components/ui/primitives'
import { useAvailability, useSlots } from '@/hooks/queries'
import { useAvailabilityLive } from '@/hooks/realtime'

/** Read-only live availability on a doctor's profile. Tapping a slot jumps to booking with it preselected. */
export function AvailabilityPreview({ doctorId }: { doctorId: string }) {
  const { data: days, isLoading } = useAvailability(doctorId)
  const [date, setDate] = useState<string>()
  useEffect(() => {
    if (!date && days) setDate(days.find(d => d.count > 0)?.date ?? days[0]?.date)
  }, [days, date])
  useAvailabilityLive() // slots refresh as others book
  const slots = useSlots(doctorId, date)

  return (
    <div>
      {isLoading || !days ? <Skeleton className="h-[76px] w-full rounded-2xl" /> : <DateStrip days={days} value={date} onChange={setDate} />}
      <div className="mt-5 min-h-28">
        <AnimatePresence mode="wait">
          {slots.isLoading || !date ? (
            <m.div key="l" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-11 rounded-xl" />
              ))}
            </m.div>
          ) : slots.data?.length ? (
            <m.div key={date} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots.data.map(s => (
                <Link
                  key={s.startsAt}
                  href={`/book?doctor=${doctorId}&date=${date}&slot=${encodeURIComponent(s.startsAt)}`}
                  className="rounded-xl bg-white py-3 text-center text-sm font-semibold text-ink-800 ring-1 ring-ink-200 transition hover:bg-brand-600 hover:text-white hover:ring-brand-600 active:scale-95"
                >
                  {s.label}
                </Link>
              ))}
            </m.div>
          ) : (
            <m.div key="e" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3 rounded-2xl bg-ink-50 p-5 text-sm text-ink-600">
              <CalendarX2 className="size-5 text-ink-400" /> No open slots on this day. Try another date.
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
