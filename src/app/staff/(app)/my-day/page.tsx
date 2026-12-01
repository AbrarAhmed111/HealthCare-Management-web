'use client'
// Doctor home: today's patients in order, the week ahead and upcoming time off.
// The API already scopes appointments and schedule to the signed-in doctor.
import Link from 'next/link'
import { CalendarCheck2, CalendarClock, CalendarOff, CircleSlash, Clock, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardBody, CardDescription, CardHeader, CardTitle, EmptyState, ErrorState, Skeleton } from '@/components/ui/primitives'
import { AppointmentStatusBadge } from '@/components/shared/status'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { useAllAppointments, useSchedule, useSetStatus } from '@/hooks/queries'
import type { AppointmentView } from '@/lib/api/services'
import { useSession } from '@/lib/auth/session'
import { addDays, clinicDate, fmt } from '@/lib/time'
import { cn } from '@/lib/utils'

export default function MyDayPage() {
  const staff = useSession(s => (s.session?.kind === 'staff' ? s.session : null))
  if (!staff) return null
  if (staff.role !== 'doctor' || !staff.doctorId) return <NoAccess />
  return <MyDay name={staff.name} doctorId={staff.doctorId} />
}

function MyDay({ name, doctorId }: { name: string; doctorId: string }) {
  const appts = useAllAppointments()
  const schedule = useSchedule(doctorId)
  const setStatus = useSetStatus()

  const today = clinicDate()
  const weekEnd = addDays(today, 7)
  const now = Date.now()
  const list = (appts.data ?? []).filter(a => a.status !== 'cancelled')
  const todays = list.filter(a => clinicDate(a.startsAt) === today)
  const remaining = todays.filter(a => a.status === 'booked' && Date.parse(a.endsAt) > now)
  const next = remaining[0]
  const week = list.filter(a => a.status === 'booked' && clinicDate(a.startsAt) > today && clinicDate(a.startsAt) <= weekEnd)
  const byDay = week.reduce<Record<string, AppointmentView[]>>((acc, a) => ((acc[clinicDate(a.startsAt)] ??= []).push(a), acc), {})
  const timeOff = (schedule.data?.timeOff ?? []).filter(t => Date.parse(t.endsAt) > now).slice(0, 4)

  const stats = [
    { label: 'Today', value: todays.length, icon: CalendarCheck2, tone: 'text-brand-700 bg-brand-50' },
    { label: 'Still to see', value: remaining.length, icon: Clock, tone: 'text-sky-700 bg-sky-50' },
    { label: 'Seen today', value: todays.filter(a => a.status === 'completed').length, icon: CalendarCheck2, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Next 7 days', value: week.length, icon: CalendarClock, tone: 'text-ink-700 bg-ink-100' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Good to see you, ${name.replace(/^Dr\.?\s+/, '').split(' ')[0]}`}
        description={`${fmt.longDate(new Date().toISOString())}. ${next ? `Next patient at ${fmt.time(next.startsAt)}.` : todays.length ? 'No more patients today.' : 'No patients booked today.'}`}
        actions={
          <Button variant="secondary" asChild>
            <Link href="/staff/schedules?timeoff=1">
              <CalendarOff /> Add time off
            </Link>
          </Button>
        }
      />

      {appts.isError ? (
        <ErrorState onRetry={() => appts.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {appts.isLoading
              ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px] rounded-2xl" />)
              : stats.map(s => (
                  <div key={s.label} className="rounded-2xl bg-white p-4 ring-1 ring-ink-200/70">
                    <span className={cn('flex size-8 items-center justify-center rounded-lg', s.tone)}>
                      <s.icon className="size-4" />
                    </span>
                    <p className="mt-3 font-display text-2xl font-bold text-ink-950 tabular-nums">{s.value}</p>
                    <p className="text-sm text-ink-500">{s.label}</p>
                  </div>
                ))}
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Today’s patients</CardTitle>
                  <CardDescription>Mark each visit once it’s over.</CardDescription>
                </div>
              </CardHeader>
              <CardBody>
                {appts.isLoading ? (
                  <Skeleton className="h-64" />
                ) : todays.length ? (
                  <ul className="divide-y divide-ink-100">
                    {todays.map(a => {
                      const started = Date.parse(a.startsAt) <= now
                      const isNext = a.id === next?.id
                      return (
                        <li key={a.id} className={cn('flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center', a.status !== 'booked' && 'opacity-70')}>
                          <div className="w-20 shrink-0">
                            <p className="font-semibold text-ink-950 tabular-nums">{fmt.time(a.startsAt)}</p>
                            <p className="text-xs text-ink-500">{Math.round((Date.parse(a.endsAt) - Date.parse(a.startsAt)) / 60000)} min</p>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-950">
                              {a.patient?.fullName ?? 'Patient'}
                              {isNext && <Badge tone="brand">Next</Badge>}
                            </p>
                            <p className="truncate text-sm text-ink-600">{a.reason}</p>
                            {a.patient?.phone && (
                              <a href={`tel:${a.patient.phone}`} className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-500 hover:text-brand-700">
                                <Phone className="size-3" /> {a.patient.phone}
                              </a>
                            )}
                          </div>
                          {a.status === 'booked' ? (
                            <div className="flex shrink-0 gap-2">
                              <Button size="sm" variant="soft" disabled={!started || setStatus.isPending} onClick={() => setStatus.mutate({ id: a.id, status: 'completed' })}>
                                <CalendarCheck2 /> Seen
                              </Button>
                              <Button size="sm" variant="secondary" disabled={!started || setStatus.isPending} onClick={() => setStatus.mutate({ id: a.id, status: 'no_show' })}>
                                <CircleSlash /> No-show
                              </Button>
                            </div>
                          ) : (
                            <AppointmentStatusBadge status={a.status} />
                          )}
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <EmptyState icon={<CalendarCheck2 />} title="No patients today" description="New bookings show up here as soon as they’re made." />
                )}
              </CardBody>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Next 7 days</CardTitle>
                    <CardDescription>{week.length ? `${week.length} booked` : 'Nothing booked yet'}</CardDescription>
                  </div>
                </CardHeader>
                <CardBody>
                  {appts.isLoading ? (
                    <Skeleton className="h-40" />
                  ) : week.length ? (
                    <ul className="space-y-4">
                      {Object.entries(byDay).map(([day, items]) => (
                        <li key={day}>
                          <p className="mb-1.5 text-xs font-semibold text-ink-500">{fmt.day(day)}</p>
                          <ul className="space-y-1">
                            {items.map(a => (
                              <li key={a.id} className="flex items-baseline gap-3 text-sm">
                                <span className="w-16 shrink-0 font-medium text-ink-900 tabular-nums">{fmt.time(a.startsAt)}</span>
                                <span className="min-w-0 truncate text-ink-700">{a.patient?.fullName ?? 'Patient'}</span>
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink-500">No appointments in the coming week.</p>
                  )}
                </CardBody>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Time off</CardTitle>
                    <CardDescription>Your leave and clinic holidays</CardDescription>
                  </div>
                  <Link href="/staff/schedules" className="text-sm font-semibold text-brand-700 hover:underline">
                    My schedule
                  </Link>
                </CardHeader>
                <CardBody>
                  {schedule.isLoading ? (
                    <Skeleton className="h-20" />
                  ) : timeOff.length ? (
                    <ul className="space-y-2">
                      {timeOff.map(t => (
                        <li key={t.id} className="rounded-xl bg-ink-50 p-3">
                          <div className="flex items-center gap-2">
                            <Badge tone={t.kind === 'holiday' ? 'sun' : t.kind === 'leave' ? 'violet' : 'neutral'}>{t.kind === 'block' ? 'Blocked' : t.kind === 'leave' ? 'Leave' : 'Holiday'}</Badge>
                            {t.doctorId === null && <span className="text-xs text-ink-500">Whole clinic</span>}
                          </div>
                          <p className="mt-1 text-sm font-semibold text-ink-900">
                            {fmt.dateTime(t.startsAt)} → {fmt.dateTime(t.endsAt)}
                          </p>
                          {t.reason && <p className="text-xs text-ink-500">{t.reason}</p>}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink-500">No upcoming time off.</p>
                  )}
                </CardBody>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
