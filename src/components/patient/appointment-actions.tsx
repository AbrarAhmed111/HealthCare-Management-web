'use client'
import { useEffect, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { CalendarX2 } from 'lucide-react'
import { DateStrip } from '@/components/booking/date-strip'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/overlay'
import { Skeleton } from '@/components/ui/primitives'
import { useAvailability, useCancel, useReschedule, useSlots } from '@/hooks/queries'
import { useAvailabilityLive } from '@/hooks/realtime'
import type { AppointmentView } from '@/lib/api/services'
import { fmt } from '@/lib/time'
import { cn } from '@/lib/utils'

export function CancelDialog({ appt, open, onOpenChange, onDone }: { appt: AppointmentView; open: boolean; onOpenChange: (o: boolean) => void; onDone?: () => void }) {
  const cancel = useCancel()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Cancel this appointment?" description={`${appt.doctor.name}, ${fmt.longDate(appt.startsAt)} at ${fmt.time(appt.startsAt)}`} size="sm">
        <p className="text-sm text-ink-600">The time will be released for other patients. You can book a new appointment anytime.</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <DialogClose asChild>
            <Button variant="secondary">Keep appointment</Button>
          </DialogClose>
          <Button
            variant="danger"
            loading={cancel.isPending}
            onClick={() =>
              cancel.mutate(appt.id, {
                onSuccess: () => {
                  onOpenChange(false)
                  onDone?.()
                },
              })
            }
          >
            Cancel appointment
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function RescheduleDialog({ appt, open, onOpenChange, onDone }: { appt: AppointmentView; open: boolean; onOpenChange: (o: boolean) => void; onDone?: (id: string) => void }) {
  const availability = useAvailability(open ? appt.doctorId : undefined)
  const [date, setDate] = useState<string>()
  const [slot, setSlot] = useState<string>()
  useAvailabilityLive(open) // slots refresh as others book
  const slots = useSlots(open ? appt.doctorId : undefined, date, appt.id)
  const reschedule = useReschedule()

  useEffect(() => {
    if (open && !date && availability.data) setDate(availability.data.find(d => d.count > 0)?.date)
    if (!open) {
      setDate(undefined)
      setSlot(undefined)
    }
  }, [open, availability.data, date])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Choose a new time" description={`Currently ${fmt.dateTime(appt.startsAt)} with ${appt.doctor.name}`} size="lg">
        {availability.data ? (
          <DateStrip
            layoutId="resched-pill"
            days={availability.data}
            value={date}
            onChange={d => {
              setDate(d)
              setSlot(undefined)
            }}
          />
        ) : (
          <Skeleton className="h-[76px] rounded-2xl" />
        )}
        <div className="mt-5 min-h-32">
          <AnimatePresence mode="wait">
            {slots.isLoading || !date ? (
              <m.div key="l" exit={{ opacity: 0 }} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {Array.from({ length: 10 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 rounded-xl" />
                ))}
              </m.div>
            ) : slots.data?.length ? (
              <m.div key={date} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {slots.data.map(s => (
                  <button
                    key={s.startsAt}
                    onClick={() => setSlot(s.startsAt)}
                    aria-pressed={s.startsAt === slot}
                    className={cn(
                      'h-11 rounded-xl text-sm font-semibold transition active:scale-95',
                      s.startsAt === slot ? 'bg-brand-600 text-white shadow-glow' : 'bg-white text-ink-800 ring-1 ring-ink-200 hover:ring-brand-400',
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </m.div>
            ) : (
              <m.p key="e" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 rounded-2xl bg-ink-50 p-5 text-sm text-ink-600">
                <CalendarX2 className="size-4" /> No open times this day.
              </m.p>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-4 text-xs text-ink-500">Your current booking stays in place until the new time is confirmed.</p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <DialogClose asChild>
            <Button variant="secondary">Keep current time</Button>
          </DialogClose>
          <Button
            disabled={!slot}
            loading={reschedule.isPending}
            onClick={() =>
              slot &&
              reschedule.mutate(
                { id: appt.id, startsAt: slot },
                {
                  onSuccess: n => {
                    onOpenChange(false)
                    onDone?.(n.id)
                  },
                },
              )
            }
          >
            {slot ? `Move to ${fmt.time(slot)}` : 'Pick a time'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
