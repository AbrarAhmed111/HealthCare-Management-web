'use client'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AnimatePresence, m } from 'motion/react'
import { CalendarOff, Plus, RotateCcw, Save, Trash2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, Badge, Card, CardBody, CardHeader, CardTitle, CardDescription, Field, Input, Select, Skeleton } from '@/components/ui/primitives'
import { Dialog, DialogContent } from '@/components/ui/overlay'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { useAddTimeOff, useDeleteTimeOff, useDoctors, useSaveWindows, useSchedule } from '@/hooks/queries'
import { schedulesApi, type AppointmentView } from '@/lib/api/services'
import { can, canEditSchedule, useSession } from '@/lib/auth/session'
import { validateWindows } from '@/lib/scheduling'
import { addDays, clinicDate, clinicTimeToUtc, fmt, WEEKDAYS } from '@/lib/time'
import { cn, uid, doctorAvatarSrc } from '@/lib/utils'
import type { ScheduleWindow, TimeOff, Weekday } from '@/types'

const ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0]

function SchedulesView() {
  const params = useSearchParams()
  const staff = useSession(s => (s.session?.kind === 'staff' ? s.session : null))
  const role = staff?.role ?? null
  // A doctor account is pinned to its own profile.
  const ownId = role === 'doctor' ? (staff?.doctorId ?? '') : null
  const doctors = useDoctors()
  const [picked, setDoctorId] = useState(params.get('doctor') ?? '')
  const doctorId = ownId ?? picked
  useEffect(() => {
    if (ownId === null && !picked && doctors.data?.length) setDoctorId(doctors.data[0].id)
  }, [doctors.data, picked, ownId])
  const schedule = useSchedule(doctorId || undefined)
  const doctor = doctors.data?.find(d => d.id === doctorId)

  const [draft, setDraft] = useState<ScheduleWindow[]>([])
  // Hours update live when someone else edits them. Unsaved edits here are never
  // overwritten: the editor flags the newer version instead.
  const draftRef = useRef(draft)
  const baseRef = useRef<string | null>(null) // `${doctorId}|${windows json}` the draft started from
  const [staleDraft, setStaleDraft] = useState(false)
  useEffect(() => {
    draftRef.current = draft
  }, [draft])
  const loadServer = () => {
    if (!schedule.data) return
    baseRef.current = `${doctorId}|${JSON.stringify(normalize(schedule.data.windows))}`
    setStaleDraft(false)
    setDraft(schedule.data.windows.map(w => ({ ...w })))
  }
  useEffect(() => {
    if (!schedule.data) return
    const server = JSON.stringify(normalize(schedule.data.windows))
    const mine = JSON.stringify(normalize(draftRef.current))
    const base = baseRef.current
    const editing = !!base && base.startsWith(`${doctorId}|`) && mine !== base.slice(doctorId.length + 1)
    if (editing && mine !== server) {
      if (base !== `${doctorId}|${server}`) setStaleDraft(true)
      return
    }
    baseRef.current = `${doctorId}|${server}`
    setStaleDraft(false)
    setDraft(schedule.data.windows.map(w => ({ ...w })))
  }, [schedule.data, doctorId])
  const dirty = useMemo(() => JSON.stringify(normalize(draft)) !== JSON.stringify(normalize(schedule.data?.windows ?? [])), [draft, schedule.data])
  const errors = validateWindows(draft)

  const [review, setReview] = useState<{ kind: 'windows' } | { kind: 'timeoff'; timeOff: Omit<TimeOff, 'id'> } | null>(null)
  const [affected, setAffected] = useState<AppointmentView[] | null>(null)
  const [checking, setChecking] = useState(false)
  const [timeOffOpen, setTimeOffOpen] = useState(params.get('timeoff') === '1')

  if (role && !(can.manageSchedules(role) || (ownId && canEditSchedule(staff!, ownId)))) return <NoAccess />

  async function startReview(r: NonNullable<typeof review>) {
    setChecking(true)
    try {
      const list = await schedulesApi.preview(doctorId, r.kind === 'windows' ? { windows: draft } : { timeOff: [r.timeOff] })
      setAffected(list)
      setReview(r)
      setTimeOffOpen(false)
    } finally {
      setChecking(false)
    }
  }

  const setDay = (wd: Weekday, list: ScheduleWindow[]) => setDraft(d => [...d.filter(w => w.weekday !== wd), ...list])

  return (
    <div>
      <PageHeader
        title={ownId ? 'My schedule' : 'Schedules'}
        description={ownId ? 'Your weekly hours, breaks and time off. Changes are checked against your booked appointments before saving.' : 'Weekly working hours, breaks and time off. Changes are checked against booked appointments before saving.'}
        actions={
          <Button variant="secondary" onClick={() => setTimeOffOpen(true)} disabled={!doctorId}>
            <CalendarOff /> Add time off
          </Button>
        }
      />

      <div className={cn('scrollbar-none -mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1', ownId !== null && 'hidden')}>
        {doctors.data?.map(d => (
          <button
            key={d.id}
            onClick={() => setDoctorId(d.id)}
            className={cn('flex shrink-0 items-center gap-2 rounded-full py-1 pr-4 pl-1 text-sm font-semibold transition', d.id === doctorId ? 'bg-ink-950 text-white' : 'bg-white text-ink-700 ring-1 ring-ink-200 hover:ring-ink-300')}
          >
            <Avatar name={d.name} accent={d.accent} src={doctorAvatarSrc(d)} size={28} />
            {d.name.replace('Dr. ', '')}
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Weekly hours</CardTitle>
              <CardDescription>{doctor ? `${doctor.name}, ${doctor.appointmentDuration}-minute visits. Add a second window to create a break.` : ''}</CardDescription>
            </div>
          </CardHeader>
          <CardBody className="space-y-1">
            {schedule.isLoading || !doctorId ? (
              <Skeleton className="h-80" />
            ) : (
              ORDER.map(wd => {
                const list = draft.filter(w => w.weekday === wd).sort((a, b) => a.start.localeCompare(b.start))
                return (
                  <div key={wd} className="grid gap-3 border-b border-ink-100 py-3 last:border-0 sm:grid-cols-[110px_1fr]">
                    <p className={cn('pt-2 text-sm font-semibold', list.length ? 'text-ink-950' : 'text-ink-400')}>{WEEKDAYS[wd]}</p>
                    <div className="space-y-2">
                      <AnimatePresence initial={false}>
                        {list.map(w => (
                          <m.div key={w.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-2">
                            <Input type="time" step={300} value={w.start} onChange={e => setDay(wd, list.map(x => (x.id === w.id ? { ...x, start: e.target.value } : x)))} className="h-9 w-32" aria-label="Start" />
                            <span className="text-ink-400">to</span>
                            <Input type="time" step={300} value={w.end} onChange={e => setDay(wd, list.map(x => (x.id === w.id ? { ...x, end: e.target.value } : x)))} className="h-9 w-32" aria-label="End" />
                            <button onClick={() => setDay(wd, list.filter(x => x.id !== w.id))} className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove window">
                              <Trash2 className="size-4" />
                            </button>
                          </m.div>
                        ))}
                      </AnimatePresence>
                      <button
                        onClick={() => {
                          const last = list.at(-1)
                          const start = last ? last.end : '09:00'
                          const end = last ? (Number(last.end.slice(0, 2)) + 3).toString().padStart(2, '0') + ':00' : '13:00'
                          setDay(wd, [...list, { id: uid(), doctorId, weekday: wd, start, end: end > '23:59' ? '23:00' : end }])
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                      >
                        <Plus className="size-3.5" /> {list.length ? 'Add window' : 'Add hours'}
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </CardBody>
          <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 px-6 py-4">
            {errors.length > 0 && (
              <p className="flex items-center gap-2 text-sm text-red-600">
                <TriangleAlert className="size-4" /> {errors[0]}
              </p>
            )}
            <div className="ml-auto flex gap-2">
              {staleDraft && <p className="text-sm font-medium text-sky-700">Someone just changed these hours. Reset to load their version.</p>}
              <Button variant="ghost" disabled={!dirty && !staleDraft} onClick={loadServer}>
                <RotateCcw /> Reset
              </Button>
              <Button disabled={!dirty || errors.length > 0} loading={checking && review === null} onClick={() => startReview({ kind: 'windows' })}>
                {!checking && <Save />} Review & save
              </Button>
            </div>
          </div>
        </Card>

        <TimeOffList doctorId={doctorId} items={schedule.data?.timeOff ?? []} loading={schedule.isLoading} />
      </div>

      <TimeOffDialog open={timeOffOpen} onOpenChange={setTimeOffOpen} doctorId={doctorId} ownOnly={ownId !== null} checking={checking} onReview={t => startReview({ kind: 'timeoff', timeOff: t })} />
      <ConflictDialog
        review={review}
        affected={affected}
        doctorId={doctorId}
        draft={draft}
        onClose={() => {
          setReview(null)
          setAffected(null)
        }}
      />
    </div>
  )
}

function normalize(ws: ScheduleWindow[]) {
  return ws.map(w => `${w.weekday}-${w.start}-${w.end}`).sort()
}

function TimeOffList({ doctorId, items, loading }: { doctorId: string; items: TimeOff[]; loading: boolean }) {
  const del = useDeleteTimeOff()
  const upcoming = items.filter(t => Date.parse(t.endsAt) > Date.now())
  return (
    <Card className="h-fit">
      <CardHeader>
        <div>
          <CardTitle>Time off & holidays</CardTitle>
          <CardDescription>Leave, blocked periods and clinic holidays</CardDescription>
        </div>
      </CardHeader>
      <CardBody>
        {loading ? (
          <Skeleton className="h-32" />
        ) : upcoming.length ? (
          <ul className="space-y-2">
            {upcoming.map(t => (
              <li key={t.id} className="flex items-start gap-3 rounded-xl bg-ink-50 p-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={t.kind === 'holiday' ? 'sun' : t.kind === 'leave' ? 'violet' : 'neutral'}>{t.kind === 'block' ? 'Blocked' : t.kind === 'leave' ? 'Leave' : 'Holiday'}</Badge>
                    {t.doctorId === null && <span className="text-xs text-ink-500">All doctors</span>}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink-900">
                    {fmt.dateTime(t.startsAt)} → {fmt.dateTime(t.endsAt)}
                  </p>
                  {t.reason && <p className="text-xs text-ink-500">{t.reason}</p>}
                </div>
                {t.doctorId === doctorId && (
                  <button onClick={() => del.mutate(t.id)} className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove time off">
                    <Trash2 className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-500">No upcoming time off.</p>
        )}
      </CardBody>
    </Card>
  )
}

function TimeOffDialog({
  open,
  onOpenChange,
  doctorId,
  ownOnly,
  onReview,
  checking,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  doctorId: string
  /** Doctor accounts can only add time off for themselves, never clinic-wide. */
  ownOnly: boolean
  onReview: (t: Omit<TimeOff, 'id'>) => void
  checking: boolean
}) {
  const today = clinicDate()
  const [kind, setKind] = useState<TimeOff['kind']>('leave')
  const [from, setFrom] = useState(addDays(today, 1))
  const [to, setTo] = useState(addDays(today, 1))
  const [allDay, setAllDay] = useState(true)
  const [startT, setStartT] = useState('13:00')
  const [endT, setEndT] = useState('17:00')
  const [reason, setReason] = useState('')
  const [scope, setScope] = useState<'doctor' | 'clinic'>('doctor')
  const valid = to >= from && (allDay || from !== to || endT > startT)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add time off" description="We’ll show any booked appointments this affects before saving.">
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['leave', 'Leave'],
                ['block', 'Block time'],
                ['holiday', 'Holiday'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} onClick={() => (setKind(k), k === 'holiday' && !ownOnly && setScope('clinic'))} className={cn('rounded-xl py-2.5 text-sm font-semibold transition', kind === k ? 'bg-ink-950 text-white' : 'bg-ink-50 text-ink-700 hover:bg-ink-100')}>
                {l}
              </button>
            ))}
          </div>
          {kind === 'holiday' && !ownOnly && (
            <Field label="Applies to">
              <Select value={scope} onChange={e => setScope(e.target.value as typeof scope)}>
                <option value="clinic">Whole clinic</option>
                <option value="doctor">This doctor only</option>
              </Select>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">
              <Input type="date" value={from} min={today} onChange={e => setFrom(e.target.value)} />
            </Field>
            <Field label="To">
              <Input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-700">
            <input type="checkbox" checked={allDay} onChange={e => setAllDay(e.target.checked)} className="size-4 accent-brand-600" /> All day
          </label>
          {!allDay && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time">
                <Input type="time" value={startT} onChange={e => setStartT(e.target.value)} />
              </Field>
              <Field label="End time">
                <Input type="time" value={endT} onChange={e => setEndT(e.target.value)} />
              </Field>
            </div>
          )}
          <Field label="Note (optional)">
            <Input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Conference" maxLength={80} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button
              disabled={!valid}
              loading={checking}
              onClick={() =>
                onReview({
                  doctorId: kind === 'holiday' && scope === 'clinic' && !ownOnly ? null : doctorId,
                  kind,
                  startsAt: clinicTimeToUtc(from, allDay ? '00:00' : startT),
                  endsAt: allDay ? clinicTimeToUtc(addDays(to, 1), '00:00') : clinicTimeToUtc(to, endT),
                  reason: reason.trim() || undefined,
                })
              }
            >
              Check conflicts
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ConflictDialog({
  review,
  affected,
  doctorId,
  draft,
  onClose,
}: {
  review: { kind: 'windows' } | { kind: 'timeoff'; timeOff: Omit<TimeOff, 'id'> } | null
  affected: AppointmentView[] | null
  doctorId: string
  draft: ScheduleWindow[]
  onClose: () => void
}) {
  const save = useSaveWindows()
  const addTimeOff = useAddTimeOff()
  const [cancelIds, setCancelIds] = useState<string[]>([])
  useEffect(() => setCancelIds([]), [review])
  const busy = save.isPending || addTimeOff.isPending

  const confirm = () => {
    if (!review) return
    if (review.kind === 'windows') save.mutate({ doctorId, windows: draft, cancelIds }, { onSuccess: onClose })
    else addTimeOff.mutate({ timeOff: review.timeOff, cancelIds }, { onSuccess: onClose })
  }

  return (
    <Dialog open={!!review} onOpenChange={o => !o && onClose()}>
      <DialogContent
        title={affected?.length ? `${affected.length} booked ${affected.length === 1 ? 'appointment is' : 'appointments are'} affected` : 'No appointments affected'}
        description={affected?.length ? 'Choose what happens to each booking. Kept appointments stay as they are. Cancelled patients are notified to rebook.' : 'This change doesn’t touch any booked appointments.'}
        size="lg"
      >
        {!!affected?.length && (
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {affected.map(a => {
              const cancel = cancelIds.includes(a.id)
              return (
                <li key={a.id} className={cn('flex items-center gap-3 rounded-xl p-3 ring-1 transition', cancel ? 'bg-red-50 ring-red-100' : 'bg-white ring-ink-200')}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink-950">{a.patient?.fullName}</p>
                    <p className="text-xs text-ink-500">{fmt.dateTime(a.startsAt)}</p>
                  </div>
                  <div className="inline-flex rounded-full bg-ink-100 p-0.5 text-xs font-semibold">
                    <button onClick={() => setCancelIds(ids => ids.filter(x => x !== a.id))} className={cn('rounded-full px-3 py-1', !cancel ? 'bg-white text-ink-950 shadow-soft' : 'text-ink-500')}>
                      Keep
                    </button>
                    <button onClick={() => setCancelIds(ids => [...new Set([...ids, a.id])])} className={cn('rounded-full px-3 py-1', cancel ? 'bg-red-600 text-white' : 'text-ink-500')}>
                      Cancel & notify
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-4 text-xs text-ink-500">This change is recorded in the audit log under your name.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Go back
          </Button>
          <Button loading={busy} onClick={confirm}>
            Confirm change{cancelIds.length ? ` and cancel ${cancelIds.length}` : ''}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function SchedulesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
      <SchedulesView />
    </Suspense>
  )
}
