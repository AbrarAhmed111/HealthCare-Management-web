'use client'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarPlus, CalendarSearch, Check, CircleSlash, RefreshCw, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Avatar, EmptyState, ErrorState, Field, Input, Select, Skeleton, Textarea } from '@/components/ui/primitives'
import { Dialog, DialogContent, SheetContent } from '@/components/ui/overlay'
import { ScrollLoader, useScrollLoad } from '@/components/ui/scroll-loader'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { AppointmentStatusBadge, SourceBadge, SyncBadge } from '@/components/shared/status'
import { CancelDialog, RescheduleDialog } from '@/components/patient/appointment-actions'
import { DateStrip } from '@/components/booking/date-strip'
import { DayBoard } from '@/components/staff/day-board'
import { qk, useAllAppointments, useAvailability, useBook, useDoctors, usePatients, useSetStatus, useSlots } from '@/hooks/queries'
import { appointmentsApi, patientsApi, type AppointmentView } from '@/lib/api/services'
import { can, useSession } from '@/lib/auth/session'
import { clinicDate, fmt } from '@/lib/time'
import { cn, maskPhone, toE164, doctorAvatarSrc } from '@/lib/utils'
import type { AppointmentStatus } from '@/types'

type Range = 'today' | 'upcoming' | 'past' | 'all'

function AppointmentsView() {
  const params = useSearchParams()
  const router = useRouter()
  const role = useSession(s => (s.session?.kind === 'staff' ? s.session.role : null))
  const { data, isLoading, isError, refetch } = useAllAppointments()
  const doctors = useDoctors()
  const [q, setQ] = useState('')
  const [doctor, setDoctor] = useState(params.get('doctor') ?? 'all')
  const [status, setStatus] = useState<'all' | AppointmentStatus>('all')
  const [range, setRange] = useState<Range>((params.get('range') as Range) ?? 'upcoming')
  const [selected, setSelected] = useState<string | null>(null)
  const [creating, setCreating] = useState(params.get('new') === '1')
  const [view, setView] = useState<'list' | 'day'>('list')

  const today = clinicDate()
  // Rounded to the minute so `rows` keeps its identity between renders (scroll loader resets on change).
  const now = Math.floor(Date.now() / 60_000) * 60_000
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    let list = (data ?? []).filter(
      a =>
        (doctor === 'all' || a.doctorId === doctor) &&
        (status === 'all' || a.status === status) &&
        (range === 'all' || (range === 'today' ? clinicDate(a.startsAt) === today : range === 'upcoming' ? Date.parse(a.startsAt) >= now : Date.parse(a.startsAt) < now)) &&
        (!s || `${a.patient?.fullName} ${a.patient?.phone} ${a.reference} ${a.doctor.name}`.toLowerCase().includes(s)),
    )
    if (range === 'past') list = list.slice().reverse()
    return list
  }, [data, q, doctor, status, range, today, now])
  const page = useScrollLoad(rows)
  const current = data?.find(a => a.id === selected)

  if (role && !can.manageAppointments(role)) return <NoAccess />

  return (
    <div>
      <PageHeader
        title="Appointments"
        description="Search, filter and manage every booking."
        actions={
          <Button onClick={() => setCreating(true)}>
            <CalendarPlus /> New appointment
          </Button>
        }
      />

      <div className="mb-4 inline-flex rounded-full bg-ink-100 p-1">
        {(['list', 'day'] as const).map(v => (
          <button key={v} onClick={() => setView(v)} className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition', view === v ? 'bg-white text-ink-950 shadow-soft' : 'text-ink-500')}>
            {v === 'list' ? 'List' : 'Day calendar'}
          </button>
        ))}
      </div>

      {view === 'day' ? (
        data ? <DayBoard appointments={data} onSelect={setSelected} /> : <Skeleton className="h-96 rounded-2xl" />
      ) : (
      <>
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center">
        <div className="relative xl:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Patient, phone or reference" className="h-10 pl-10" aria-label="Search appointments" />
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-full bg-ink-100 p-1">
            {(['today', 'upcoming', 'past', 'all'] as Range[]).map(r => (
              <button key={r} onClick={() => setRange(r)} className={cn('rounded-full px-3 py-1 text-[13px] font-semibold capitalize transition', range === r ? 'bg-white text-ink-950 shadow-soft' : 'text-ink-500 hover:text-ink-900')}>
                {r}
              </button>
            ))}
          </div>
          <Select value={doctor} onChange={e => setDoctor(e.target.value)} className="h-10 w-auto" aria-label="Doctor">
            <option value="all">All doctors</option>
            {doctors.data?.map(d => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Select value={status} onChange={e => setStatus(e.target.value as typeof status)} className="h-10 w-auto" aria-label="Status">
            <option value="all">Any status</option>
            <option value="booked">Booked</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="no_show">No-show</option>
          </Select>
        </div>
        <p className="text-sm text-ink-500 xl:ml-auto">{rows.length} results</p>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-ink-200/70">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-4">
            <ErrorState onRetry={() => refetch()} />
          </div>
        ) : rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                <tr>
                  {['When', 'Patient', 'Doctor', 'Status', 'Source', 'Calendar', 'Ref'].map(h => (
                    <th key={h} className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {page.visible.map(a => (
                  <tr key={a.id} onClick={() => setSelected(a.id)} className="cursor-pointer transition-colors hover:bg-brand-50/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink-950 tabular-nums">{fmt.time(a.startsAt)}</p>
                      <p className="text-xs text-ink-500">{fmt.date(a.startsAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink-900">{a.patient?.fullName}</p>
                      <p className="text-xs text-ink-500">{a.patient ? maskPhone(a.patient.phone) : ''}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <Avatar name={a.doctor.name} accent={a.doctor.accent} src={doctorAvatarSrc(a.doctor)} size={26} />
                        <span className="text-ink-800">{a.doctor.name}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <AppointmentStatusBadge status={a.status} />
                    </td>
                    <td className="px-4 py-3">
                      <SourceBadge source={a.source} />
                    </td>
                    <td className="px-4 py-3">
                      <SyncBadge status={a.calendarSync} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-500">{a.reference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ScrollLoader {...page} />
          </div>
        ) : (
          <EmptyState icon={<CalendarSearch />} title="No appointments match" description="Try a different date range or clear the filters." />
        )}
      </div>

      </>
      )}

      <Dialog open={!!current} onOpenChange={o => !o && setSelected(null)}>
        {current && <AppointmentSheet appt={current} onClose={() => setSelected(null)} />}
      </Dialog>
      <NewAppointmentDialog
        open={creating}
        onOpenChange={o => {
          setCreating(o)
          if (!o && params.get('new')) router.replace('/staff/appointments')
        }}
      />
    </div>
  )
}

function AppointmentSheet({ appt, onClose }: { appt: AppointmentView; onClose: () => void }) {
  const setStatus = useSetStatus()
  const qc = useQueryClient()
  const [dialog, setDialog] = useState<'cancel' | 'reschedule' | null>(null)
  const [syncing, setSyncing] = useState(false)
  const past = Date.parse(appt.startsAt) < Date.now()

  return (
    <SheetContent title={appt.patient?.fullName ?? 'Appointment'} description={`${appt.reference}, booked ${fmt.relative(appt.createdAt)}`}>
      <div className="space-y-6 p-6">
        <div className="flex items-center gap-2">
          <AppointmentStatusBadge status={appt.status} />
          <SourceBadge source={appt.source} />
          <SyncBadge status={appt.calendarSync} />
        </div>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          {[
            ['Date', fmt.longDate(appt.startsAt)],
            ['Time', `${fmt.time(appt.startsAt)} – ${fmt.time(appt.endsAt)}`],
            ['Doctor', appt.doctor.name],
            ['Specialty', appt.doctor.specialty],
            ['Patient phone', appt.patient?.phone ?? '-'],
            ['Reason', appt.reason],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-ink-500">{k}</dt>
              <dd className="font-semibold text-ink-900">{v}</dd>
            </div>
          ))}
        </dl>
        {appt.status === 'booked' && (
          <div className="space-y-3 border-t border-ink-100 pt-6">
            <p className="text-sm font-semibold text-ink-900">Actions</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="soft" disabled={!past} onClick={() => setStatus.mutate({ id: appt.id, status: 'completed' }, { onSuccess: onClose })}>
                <Check /> Completed
              </Button>
              <Button variant="secondary" disabled={!past} onClick={() => setStatus.mutate({ id: appt.id, status: 'no_show' }, { onSuccess: onClose })}>
                <CircleSlash /> No-show
              </Button>
              <Button variant="secondary" disabled={past} onClick={() => setDialog('reschedule')}>
                Reschedule
              </Button>
              <Button variant="danger-soft" disabled={past} onClick={() => setDialog('cancel')}>
                Cancel
              </Button>
            </div>
            {!past && <p className="text-xs text-ink-500">Completed and no-show become available once the visit time has passed.</p>}
          </div>
        )}
        {appt.calendarSync === 'failed' && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-100">
            Google Calendar sync failed. The booking itself is safe.
            <Button
              size="sm"
              variant="secondary"
              loading={syncing}
              onClick={async () => {
                setSyncing(true)
                await appointmentsApi.retrySync(appt.id).catch(() => toast.error('Retry failed'))
                setSyncing(false)
                toast.success('Calendar synced')
                qc.invalidateQueries({ queryKey: ['appointments'] })
              }}
            >
              {!syncing && <RefreshCw />} Retry
            </Button>
          </div>
        )}
      </div>
      <RescheduleDialog appt={appt} open={dialog === 'reschedule'} onOpenChange={o => setDialog(o ? 'reschedule' : null)} onDone={onClose} />
      <CancelDialog appt={appt} open={dialog === 'cancel'} onOpenChange={o => setDialog(o ? 'cancel' : null)} onDone={onClose} />
    </SheetContent>
  )
}

function NewAppointmentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const patients = usePatients()
  const doctors = useDoctors()
  const book = useBook()
  const [patientQ, setPatientQ] = useState('')
  const [patientId, setPatientId] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [date, setDate] = useState<string>()
  const [slot, setSlot] = useState<string>()
  const [reason, setReason] = useState('')
  const [newPatient, setNewPatient] = useState<{ fullName: string; phone: string } | null>(null)
  const [creatingPatient, setCreatingPatient] = useState(false)
  const qc = useQueryClient()
  const availability = useAvailability(doctorId || undefined)
  const slots = useSlots(doctorId || undefined, date)

  useEffect(() => {
    if (!open) {
      setPatientQ('')
      setPatientId('')
      setDoctorId('')
      setDate(undefined)
      setSlot(undefined)
      setReason('')
      setNewPatient(null)
    }
  }, [open])
  useEffect(() => {
    if (doctorId && availability.data) setDate(availability.data.find(d => d.count > 0)?.date)
    setSlot(undefined)
  }, [doctorId, availability.data])

  const matches = (patients.data ?? []).filter(p => patientQ.length > 1 && `${p.fullName} ${p.phone}`.toLowerCase().includes(patientQ.toLowerCase())).slice(0, 5)
  const chosen = patients.data?.find(p => p.id === patientId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New appointment" description="Book on behalf of a registered patient." size="lg">
        <div className="space-y-5">
          <Field label="Patient">
            {chosen ? (
              <div className="flex items-center justify-between rounded-xl bg-brand-50 px-3.5 py-2.5 ring-1 ring-brand-100">
                <span className="text-sm font-semibold text-ink-900">
                  {chosen.fullName} <span className="font-normal text-ink-500">{maskPhone(chosen.phone)}</span>
                </span>
                <button className="text-sm font-semibold text-brand-700" onClick={() => setPatientId('')}>
                  Change
                </button>
              </div>
            ) : (
              <div className="relative">
                <Input value={patientQ} onChange={e => setPatientQ(e.target.value)} placeholder="Search by name or phone" autoFocus />
                {patientQ.length > 1 && !matches.length && !newPatient && (
                  <div className="mt-2 flex items-center justify-between rounded-xl bg-ink-50 px-3.5 py-2.5 text-sm">
                    <span className="text-ink-600">No patient found.</span>
                    <button
                      type="button"
                      className="font-semibold text-brand-700"
                      onClick={() => {
                        const digits = patientQ.replace(/\D/g, '')
                        setNewPatient({ fullName: digits.length > 6 ? '' : patientQ, phone: digits.length > 6 ? patientQ : '' })
                      }}
                    >
                      Register new patient
                    </button>
                  </div>
                )}
                {newPatient && (
                  <div className="mt-2 grid gap-2 rounded-xl bg-ink-50 p-3 sm:grid-cols-[1fr_1fr_auto]">
                    <Input value={newPatient.fullName} onChange={e => setNewPatient({ ...newPatient, fullName: e.target.value })} placeholder="Full name" className="h-10" aria-label="New patient name" />
                    <Input value={newPatient.phone} onChange={e => setNewPatient({ ...newPatient, phone: e.target.value })} placeholder="Mobile, e.g. 0300 1234567" className="h-10" inputMode="tel" aria-label="New patient mobile" />
                    <Button
                      type="button"
                      className="h-10"
                      loading={creatingPatient}
                      onClick={async () => {
                        const phone = toE164(newPatient.phone)
                        if (!phone) return toast.error('Enter a valid mobile number.')
                        setCreatingPatient(true)
                        try {
                          const p = await patientsApi.create({ fullName: newPatient.fullName, phone })
                          await qc.invalidateQueries({ queryKey: qk.patients })
                          setPatientId(p.id)
                          setNewPatient(null)
                          toast.success(`${p.fullName} registered`)
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : 'Could not register patient')
                        } finally {
                          setCreatingPatient(false)
                        }
                      }}
                    >
                      Add
                    </Button>
                  </div>
                )}
                {matches.length > 0 && (
                  <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl bg-white shadow-lift ring-1 ring-ink-200">
                    {matches.map(p => (
                      <li key={p.id}>
                        <button onClick={() => setPatientId(p.id)} className="flex w-full justify-between px-3.5 py-2.5 text-left text-sm hover:bg-ink-50">
                          <span className="font-medium text-ink-900">{p.fullName}</span>
                          <span className="text-ink-500">{maskPhone(p.phone)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Field>
          <Field label="Doctor">
            <Select value={doctorId} onChange={e => setDoctorId(e.target.value)}>
              <option value="">Choose a doctor</option>
              {doctors.data
                ?.filter(d => d.active)
                .map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}, {d.specialty}
                  </option>
                ))}
            </Select>
          </Field>
          {doctorId && (
            <div>
              {availability.data ? <DateStrip layoutId="staff-date" days={availability.data} value={date} onChange={d => (setDate(d), setSlot(undefined))} /> : <Skeleton className="h-[76px]" />}
              <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.isLoading ? (
                  <Skeleton className="col-span-full h-10" />
                ) : slots.data?.length ? (
                  slots.data.map(s => (
                    <button
                      key={s.startsAt}
                      onClick={() => setSlot(s.startsAt)}
                      className={cn('h-10 rounded-lg text-xs font-semibold transition', slot === s.startsAt ? 'bg-brand-600 text-white' : 'bg-white ring-1 ring-ink-200 hover:ring-brand-400')}
                    >
                      {s.label}
                    </button>
                  ))
                ) : (
                  <p className="col-span-full text-sm text-ink-500">No open times this day.</p>
                )}
              </div>
            </div>
          )}
          <Field label="Reason">
            <Textarea rows={2} value={reason} onChange={e => setReason(e.target.value)} maxLength={200} placeholder="Short reason, no sensitive details" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button
              disabled={!patientId || !slot || reason.trim().length < 3}
              loading={book.isPending}
              onClick={() =>
                book.mutate(
                  { doctorId, startsAt: slot!, reason, patientId },
                  {
                    onSuccess: a => {
                      toast.success(`Booked ${a.reference}`)
                      onOpenChange(false)
                    },
                  },
                )
              }
            >
              Book appointment
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function StaffAppointmentsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
      <AppointmentsView />
    </Suspense>
  )
}
