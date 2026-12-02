'use client'
import { useState } from 'react'
import Link from 'next/link'
import { CalendarCheck2, CalendarClock, Link2, Pencil, Plus, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DoctorFormDialog } from '@/components/staff/doctor-form'
import type { Doctor } from '@/types'
import { Avatar, Badge, ErrorState, Select, Skeleton } from '@/components/ui/primitives'
import { Switch, Tooltip } from '@/components/ui/overlay'
import { PageHeader } from '@/components/staff/staff-shell'
import { NextAvailable } from '@/components/public/doctor-card'
import { useAllAppointments, useDoctors, useUpdateDoctor } from '@/hooks/queries'
import { can, useSession } from '@/lib/auth/session'
import { formatCurrency, doctorAvatarSrc } from '@/lib/utils'

export default function StaffDoctorsPage() {
  const role = useSession(s => (s.session?.kind === 'staff' ? s.session.role : null))
  const admin = !!role && can.manageDoctors(role)
  const { data, isLoading, isError, refetch } = useDoctors()
  const appts = useAllAppointments()
  const update = useUpdateDoctor()
  const [editing, setEditing] = useState<Doctor | null | 'new'>(null)

  const upcomingFor = (id: string) => (appts.data ?? []).filter(a => a.doctorId === id && a.status === 'booked' && Date.parse(a.startsAt) > Date.now()).length

  return (
    <div>
      <PageHeader
        title="Doctors"
        description={admin ? 'Profiles, visit length, availability and calendar connection.' : 'View doctor profiles and availability. Editing requires an administrator.'}
        actions={
          admin && (
            <Button onClick={() => setEditing('new')}>
              <Plus /> Add doctor
            </Button>
          )
        }
      />
      {isError && <ErrorState onRetry={() => refetch()} />}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)
          : data?.map(d => (
              <article key={d.id} className="rounded-2xl bg-white p-5 ring-1 ring-ink-200/70">
                <div className="flex items-start gap-4">
                  <Avatar name={d.name} accent={d.accent} src={doctorAvatarSrc(d)} size={56} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate font-semibold text-ink-950">{d.name}</h2>
                      {!d.active && <Badge tone="neutral">Inactive</Badge>}
                    </div>
                    <p className="text-sm text-brand-700">{d.specialty}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-500">
                      <Star className="size-3 fill-amber-400 text-amber-400" /> {d.rating} · {formatCurrency(d.consultationFee)}
                    </p>
                  </div>
                  <Tooltip content={d.active ? 'Active: bookable' : 'Inactive: hidden from booking'}>
                    <span>
                      <Switch checked={d.active} disabled={!admin || update.isPending} onCheckedChange={v => update.mutate({ id: d.id, patch: { active: v } })} aria-label={`${d.name} active`} />
                    </span>
                  </Tooltip>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-ink-50 p-2.5">
                    <p className="font-display text-lg font-bold text-ink-950">{appts.data ? upcomingFor(d.id) : '–'}</p>
                    <p className="text-[11px] text-ink-500">Upcoming</p>
                  </div>
                  <div className="rounded-xl bg-ink-50 p-2.5">
                    <Select
                      value={d.appointmentDuration}
                      disabled={!admin}
                      onChange={e => update.mutate({ id: d.id, patch: { appointmentDuration: Number(e.target.value) } })}
                      className="h-7 border-0 bg-transparent px-0 pr-5 text-center font-display text-lg font-bold"
                      aria-label="Visit length"
                    >
                      {[15, 20, 30, 45, 60].map(m => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </Select>
                    <p className="text-[11px] text-ink-500">Min / visit</p>
                  </div>
                  <button
                    disabled={!admin}
                    onClick={() => update.mutate({ id: d.id, patch: { calendarConnected: !d.calendarConnected } })}
                    className="rounded-xl bg-ink-50 p-2.5 transition hover:bg-ink-100 disabled:cursor-default disabled:hover:bg-ink-50"
                  >
                    <Link2 className={d.calendarConnected ? 'mx-auto size-5 text-emerald-600' : 'mx-auto size-5 text-ink-400'} />
                    <p className="mt-0.5 text-[11px] text-ink-500">{d.calendarConnected ? 'Calendar on' : 'Connect calendar'}</p>
                  </button>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-ink-100 pt-4">
                  <NextAvailable doctorId={d.id} />
                  <div className="flex gap-1">
                    {admin && (
                      <button onClick={() => setEditing(d)} className="rounded-lg p-2 text-ink-500 hover:bg-ink-100 hover:text-ink-900" aria-label={`Edit ${d.name}`}>
                        <Pencil className="size-4" />
                      </button>
                    )}
                    <Link href={`/staff/schedules?doctor=${d.id}`} className="rounded-lg p-2 text-ink-500 hover:bg-ink-100 hover:text-ink-900" aria-label="Schedule">
                      <CalendarClock className="size-4" />
                    </Link>
                    <Link href={`/staff/appointments?doctor=${d.id}`} className="rounded-lg p-2 text-ink-500 hover:bg-ink-100 hover:text-ink-900" aria-label="Appointments">
                      <CalendarCheck2 className="size-4" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
      </div>
      <DoctorFormDialog open={editing !== null} onOpenChange={o => !o && setEditing(null)} doctor={editing === 'new' ? null : editing} />
    </div>
  )
}
