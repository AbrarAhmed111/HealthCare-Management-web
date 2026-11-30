'use client'
import { useState } from 'react'
import Link from 'next/link'
import { CalendarPlus, CalendarRange } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/primitives'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/overlay'
import { AppointmentRow } from '@/components/patient/appointment-row'
import { useMyAppointments } from '@/hooks/queries'

type Tab = 'upcoming' | 'past' | 'cancelled'

export default function AppointmentsPage() {
  const { data, isLoading, isError, refetch } = useMyAppointments()
  const [tab, setTab] = useState<Tab>('upcoming')
  const now = Date.now()
  const groups = {
    upcoming: (data ?? []).filter(a => a.status === 'booked' && Date.parse(a.startsAt) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    past: (data ?? []).filter(a => a.status === 'completed' || a.status === 'no_show' || (a.status === 'booked' && Date.parse(a.startsAt) <= now)),
    cancelled: (data ?? []).filter(a => a.status === 'cancelled'),
  }
  const list = groups[tab]

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl">Appointments</h1>
        <Button asChild>
          <Link href="/patient/book">
            <CalendarPlus /> Book appointment
          </Link>
        </Button>
      </div>
      <Tabs value={tab} onValueChange={v => setTab(v as Tab)} className="mt-6">
        <TabsList>
          {(['upcoming', 'past', 'cancelled'] as Tab[]).map(t => (
            <TabsTrigger key={t} value={t} className="capitalize">
              {t}
              {data && <span className="rounded-full bg-ink-100 px-1.5 text-[11px] text-ink-600">{groups[t].length}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="mt-5 space-y-2">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)
        ) : isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : list.length ? (
          list.map(a => <AppointmentRow key={a.id} appt={a} href={`/patient/appointments/${a.id}`} />)
        ) : (
          <div className="rounded-3xl bg-white ring-1 ring-ink-200/70">
            <EmptyState
              icon={<CalendarRange />}
              title={tab === 'upcoming' ? 'No upcoming appointments' : tab === 'past' ? 'No past visits yet' : 'No cancelled appointments'}
              description={tab === 'upcoming' ? 'Book a visit and it will show up here.' : undefined}
              action={
                tab === 'upcoming' && (
                  <Button asChild>
                    <Link href="/patient/book">Book an appointment</Link>
                  </Button>
                )
              }
            />
          </div>
        )}
      </div>
    </div>
  )
}
