'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Bell, CalendarPlus, Clock, MapPin, MessageCircle, Navigation, Stethoscope } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, EmptyState, ErrorState, Skeleton } from '@/components/ui/primitives'
import { DoctorPhoto } from '@/components/shared/doctor-photo'
import { AppointmentRow } from '@/components/patient/appointment-row'
import { CancelDialog, RescheduleDialog } from '@/components/patient/appointment-actions'
import { useMyAppointments, useNotifications } from '@/hooks/queries'
import { useSession } from '@/lib/auth/session'
import { site } from '@/config/site'
import { clinicDate, fmt } from '@/lib/time'
import { cn } from '@/lib/utils'

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: site.timezone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function until(iso: string) {
  const mins = Math.round((Date.parse(iso) - Date.now()) / 60000)
  if (mins < 60) return `in ${mins} min`
  const days = Math.round((Date.parse(clinicDate(iso)) - Date.parse(clinicDate())) / 86400000)
  if (days === 0) return `today`
  if (days === 1) return 'tomorrow'
  return `in ${days} days`
}

export default function PatientDashboard() {
  const name = useSession(s => (s.session?.kind === 'patient' ? s.session.name : ''))
  const appts = useMyAppointments()
  const notes = useNotifications()
  const [dialog, setDialog] = useState<'cancel' | 'reschedule' | null>(null)

  const upcoming = (appts.data ?? []).filter(a => a.status === 'booked' && Date.parse(a.startsAt) > Date.now()).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const next = upcoming[0]
  const past = (appts.data ?? []).filter(a => a.status !== 'booked').slice(0, 3)

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-ink-500">{fmt.longDate(new Date().toISOString())}</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl">
            {greeting()}, {name.split(' ')[0]}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href="/patient/chat">
              <MessageCircle /> Message the clinic
            </Link>
          </Button>
          <Button asChild>
            <Link href="/patient/book">
              <CalendarPlus /> Book appointment
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Next appointment */}
        {appts.isLoading ? (
          <Skeleton className="h-72 rounded-3xl" />
        ) : appts.isError ? (
          <ErrorState onRetry={() => appts.refetch()} />
        ) : next ? (
          <section className="relative overflow-hidden rounded-3xl bg-brand-800 text-white" aria-label="Next appointment">
            <div className="absolute top-6 right-6 bottom-0 hidden w-[34%] overflow-hidden rounded-t-full ring-4 ring-brand-700 sm:block">
              <DoctorPhoto src={next.doctor.photo} name={next.doctor.name} sizes="300px" />
            </div>
            <div className="relative p-6 sm:max-w-[60%] sm:p-8">
              <p className="inline-flex items-center gap-2 rounded-full bg-sun-400 px-3 py-1 text-xs font-bold text-ink-950">
                <Clock className="size-3.5" /> Next visit {until(next.startsAt)}
              </p>
              <p className="mt-5 font-display text-4xl leading-none font-bold tracking-tight sm:text-5xl">{fmt.time(next.startsAt)}</p>
              <p className="mt-2 text-lg text-brand-100">{fmt.longDate(next.startsAt)}</p>
              <div className="mt-6 space-y-2 text-sm text-brand-100">
                <p className="flex items-center gap-2">
                  <Stethoscope className="size-4 text-sun-300" /> {next.doctor.name}, {next.doctor.specialty}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin className="size-4 text-sun-300" /> {site.address.line1}
                </p>
              </div>
              <div className="mt-7 flex flex-wrap gap-2">
                <Button size="sm" className="bg-white text-ink-950 hover:bg-brand-50 hover:shadow-none" onClick={() => setDialog('reschedule')}>
                  Reschedule
                </Button>
                <Button size="sm" variant="ghost" className="text-white ring-1 ring-white/30 hover:bg-white/10 hover:text-white" onClick={() => setDialog('cancel')}>
                  Cancel
                </Button>
                <Button asChild size="sm" variant="ghost" className="text-white hover:bg-white/10 hover:text-white">
                  <a href={`https://maps.google.com/?q=${encodeURIComponent(`${site.address.line1}, ${site.address.line2}, ${site.address.city}`)}`} target="_blank" rel="noreferrer">
                    <Navigation /> Directions
                  </a>
                </Button>
              </div>
            </div>
            <RescheduleDialog appt={next} open={dialog === 'reschedule'} onOpenChange={o => setDialog(o ? 'reschedule' : null)} />
            <CancelDialog appt={next} open={dialog === 'cancel'} onOpenChange={o => setDialog(o ? 'cancel' : null)} />
          </section>
        ) : (
          <Card className="flex items-center">
            <EmptyState
              icon={<CalendarPlus />}
              title="No upcoming appointments"
              description="Find a doctor and book a time that suits you."
              action={
                <Button asChild>
                  <Link href="/patient/book">Book an appointment</Link>
                </Button>
              }
              className="w-full"
            />
          </Card>
        )}

        {/* Updates */}
        <Card className="flex flex-col">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="font-semibold text-ink-950">Recent updates</h2>
            <Link href="/patient/notifications" className="text-sm font-semibold text-brand-700 hover:underline">
              See all
            </Link>
          </div>
          <ul className="flex-1 px-2 py-3">
            {notes.isLoading
              ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="mx-3 my-3 h-12" />)
              : (notes.data ?? []).slice(0, 4).map(n => (
                  <li key={n.id}>
                    <Link href={n.href ?? '/patient/notifications'} className="flex gap-3 rounded-xl px-3 py-3 transition hover:bg-ink-50">
                      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-ink-200' : 'bg-sun-400')} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink-900">{n.title}</span>
                        <span className="block truncate text-xs text-ink-500">{n.body}</span>
                      </span>
                      <span className="ml-auto shrink-0 text-xs text-ink-400">{fmt.relative(n.createdAt)}</span>
                    </Link>
                  </li>
                ))}
            {!notes.isLoading && !notes.data?.length && (
              <li className="flex flex-col items-center py-8 text-center text-sm text-ink-500">
                <Bell className="mb-2 size-5 text-ink-300" /> Nothing new yet.
              </li>
            )}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-ink-950">Coming up</h2>
            <Link href="/patient/appointments" className="text-sm font-semibold text-brand-700 hover:underline">
              All appointments
            </Link>
          </div>
          <div className="space-y-2">
            {appts.isLoading ? (
              <Skeleton className="h-20 rounded-2xl" />
            ) : upcoming.length > 1 ? (
              upcoming.slice(1, 4).map(a => <AppointmentRow key={a.id} appt={a} href={`/patient/appointments/${a.id}`} />)
            ) : (
              <p className="rounded-2xl bg-white p-5 text-sm text-ink-500 ring-1 ring-ink-200/70">No other upcoming visits.</p>
            )}
          </div>
        </section>
        <section>
          <h2 className="mb-3 font-semibold text-ink-950">History</h2>
          <div className="space-y-2">
            {appts.isLoading ? (
              <Skeleton className="h-20 rounded-2xl" />
            ) : past.length ? (
              past.map(a => <AppointmentRow key={a.id} appt={a} href={`/patient/appointments/${a.id}`} />)
            ) : (
              <p className="rounded-2xl bg-white p-5 text-sm text-ink-500 ring-1 ring-ink-200/70">Your past visits will appear here.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
