'use client'
import { useEffect } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, CalendarCheck2, CalendarClock, CalendarX2, CircleSlash, Headset, MessagesSquare, Stethoscope, UsersRound } from 'lucide-react'
import { Card, CardBody, CardHeader, CardTitle, CardDescription, ErrorState, Skeleton, Avatar } from '@/components/ui/primitives'
import { PageHeader } from '@/components/staff/staff-shell'
import { PriorityBadge } from '@/components/shared/status'
import { useAllAppointments, useAudit, useHandoffs, useOverview } from '@/hooks/queries'
import { useSession } from '@/lib/auth/session'
import { clinicDate, fmt } from '@/lib/time'
import { cn, doctorAvatarSrc } from '@/lib/utils'

const TrendChart = dynamic(() => import('@/components/staff/charts').then(m => m.TrendChart), { ssr: false, loading: () => <Skeleton className="h-[260px]" /> })
const StatusDonut = dynamic(() => import('@/components/staff/charts').then(m => m.StatusDonut), { ssr: false, loading: () => <Skeleton className="h-40" /> })

export default function StaffDashboard() {
  const router = useRouter()
  const role = useSession(s => (s.session?.kind === 'staff' ? s.session.role : null))
  // Doctors have their own home; the clinic overview is for the front office.
  useEffect(() => {
    if (role === 'doctor') router.replace('/staff/my-day')
  }, [role, router])
  if (!role || role === 'doctor') return null
  return <ClinicDashboard />
}

function ClinicDashboard() {
  const name = useSession(s => s.session?.name ?? '')
  const ov = useOverview()
  const appts = useAllAppointments()
  const handoffs = useHandoffs()
  const audit = useAudit()

  const today = clinicDate()
  const todays = (appts.data ?? []).filter(a => clinicDate(a.startsAt) === today && a.status !== 'cancelled')
  const openHandoffs = (handoffs.data ?? []).filter(h => h.status !== 'resolved').sort((a, b) => ['urgent', 'high', 'normal', 'low'].indexOf(a.priority) - ['urgent', 'high', 'normal', 'low'].indexOf(b.priority))

  const stats = ov.data
    ? [
        { label: 'Today', value: ov.data.today, icon: CalendarCheck2, href: '/staff/appointments?range=today', tone: 'text-brand-700 bg-brand-50' },
        { label: 'Upcoming', value: ov.data.upcoming, icon: CalendarClock, href: '/staff/appointments', tone: 'text-sky-700 bg-sky-50' },
        { label: 'Open handoffs', value: ov.data.pendingHandoffs, icon: Headset, href: '/staff/handoffs', tone: 'text-sun-600 bg-sun-50', alert: ov.data.pendingHandoffs > 0 },
        { label: 'Unresolved chats', value: ov.data.unresolvedConversations, icon: MessagesSquare, href: '/staff/conversations', tone: 'text-violet-700 bg-violet-50' },
        { label: 'Completed', value: ov.data.completed, icon: CalendarCheck2, tone: 'text-emerald-700 bg-emerald-50' },
        { label: 'Cancelled', value: ov.data.cancelled, icon: CalendarX2, tone: 'text-ink-600 bg-ink-100' },
        { label: 'No-shows', value: ov.data.noShow, icon: CircleSlash, tone: 'text-amber-700 bg-amber-50' },
        { label: 'Patients', value: ov.data.patients, icon: UsersRound, href: '/staff/patients', tone: 'text-ink-700 bg-ink-100' },
        { label: 'Active doctors', value: ov.data.activeDoctors, icon: Stethoscope, href: '/staff/doctors', tone: 'text-brand-700 bg-brand-50' },
        { label: 'All appointments', value: ov.data.total, icon: CalendarClock, href: '/staff/appointments', tone: 'text-ink-700 bg-ink-100' },
      ]
    : []

  return (
    <div className="space-y-6">
      <PageHeader title={`Good to see you, ${name.split(' ')[0]}`} description={`${fmt.longDate(new Date().toISOString())}. Here’s the clinic at a glance.`} />

      {ov.isError ? (
        <ErrorState onRetry={() => ov.refetch()} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {ov.isLoading
            ? Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-[92px] rounded-2xl" />)
            : stats.map(s => {
                const inner = (
                  <>
                    <div className="flex items-center justify-between">
                      <span className={cn('flex size-8 items-center justify-center rounded-lg', s.tone)}>
                        <s.icon className="size-4" />
                      </span>
                      {s.alert && <span className="size-2 animate-pulse rounded-full bg-sun-500" />}
                    </div>
                    <p className="mt-3 font-display text-2xl font-bold text-ink-950 tabular-nums">{s.value}</p>
                    <p className="text-xs text-ink-500">{s.label}</p>
                  </>
                )
                return s.href ? (
                  <Link key={s.label} href={s.href} className="rounded-2xl bg-white p-4 ring-1 ring-ink-200/70 transition hover:ring-brand-300">
                    {inner}
                  </Link>
                ) : (
                  <div key={s.label} className="rounded-2xl bg-white p-4 ring-1 ring-ink-200/70">
                    {inner}
                  </div>
                )
              })}
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Bookings in the last 14 days</CardTitle>
              <CardDescription>By booking source</CardDescription>
            </div>
            <div className="hidden gap-3 text-xs text-ink-500 sm:flex">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand-600" /> Portal</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#7c6fd6]" /> AI</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-sun-400" /> Staff</span>
            </div>
          </CardHeader>
          <CardBody>{ov.data ? <TrendChart data={ov.data.trend} /> : <Skeleton className="h-[260px]" />}</CardBody>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Appointments by status</CardTitle>
          </CardHeader>
          <CardBody>{ov.data ? <StatusDonut data={ov.data.byStatus} /> : <Skeleton className="h-40" />}</CardBody>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Today’s schedule</CardTitle>
              <CardDescription>{todays.length} appointments</CardDescription>
            </div>
            <Link href="/staff/appointments?range=today" className="flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              Open <ArrowUpRight className="size-4" />
            </Link>
          </CardHeader>
          <div className="mt-3 max-h-[360px] overflow-y-auto px-2 pb-3">
            {appts.isLoading ? (
              <Skeleton className="mx-3 h-40" />
            ) : todays.length ? (
              <ul>
                {todays.map(a => {
                  const past = Date.parse(a.endsAt) < Date.now()
                  return (
                    <li key={a.id} className={cn('flex items-center gap-3 rounded-xl px-3 py-2.5', past && 'opacity-60')}>
                      <span className="w-16 shrink-0 text-sm font-semibold text-ink-900 tabular-nums">{fmt.time(a.startsAt)}</span>
                      <Avatar name={a.doctor.name} accent={a.doctor.accent} src={doctorAvatarSrc(a.doctor)} size={28} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-950">{a.patient?.fullName}</p>
                        <p className="truncate text-xs text-ink-500">{a.doctor.name}, {a.reason}</p>
                      </div>
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', a.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : a.status === 'no_show' ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700')}>
                        {a.status === 'booked' ? (past ? 'Awaiting update' : 'Booked') : a.status === 'completed' ? 'Completed' : 'No-show'}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="px-3 py-8 text-center text-sm text-ink-500">No appointments today.</p>
            )}
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Needs a person</CardTitle>
              <Link href="/staff/handoffs" className="text-sm font-semibold text-brand-700 hover:underline">
                Queue
              </Link>
            </CardHeader>
            <ul className="mt-3 px-2 pb-3">
              {handoffs.isLoading ? (
                <Skeleton className="mx-3 h-24" />
              ) : openHandoffs.length ? (
                openHandoffs.slice(0, 4).map(h => (
                  <li key={h.id}>
                    <Link href={`/staff/handoffs?id=${h.id}`} className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-ink-50">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-950">{h.patientName}</p>
                        <p className="truncate text-xs text-ink-500">{h.reason}</p>
                      </div>
                      <PriorityBadge priority={h.priority} />
                    </Link>
                  </li>
                ))
              ) : (
                <li className="px-3 py-6 text-center text-sm text-ink-500">Queue is clear.</li>
              )}
            </ul>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
            </CardHeader>
            <ul className="mt-3 space-y-3 px-5 pb-5">
              {(audit.data ?? []).slice(0, 5).map(l => (
                <li key={l.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                  <span className="min-w-0">
                    <span className="text-ink-900">
                      <b className="font-semibold">{l.actorName}</b> {l.summary.charAt(0).toLowerCase() + l.summary.slice(1)}
                    </span>
                    <span className="block text-xs text-ink-400">
                      {l.entity}, {fmt.relative(l.createdAt)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
