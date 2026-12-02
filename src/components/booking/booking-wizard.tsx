'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence, m } from 'motion/react'
import { ArrowLeft, ArrowRight, CalendarCheck2, CalendarX2, Check, Clock, LogIn, Search, ShieldCheck, Stethoscope, Wallet } from 'lucide-react'
import { DateStrip } from './date-strip'
import { Button } from '@/components/ui/button'
import { Avatar, Field, Input, Skeleton, Textarea } from '@/components/ui/primitives'
import { useAvailability, useBook, useDoctors, useSlots } from '@/hooks/queries'
import { useAvailabilityLive } from '@/hooks/realtime'
import { isQuiet } from '@/lib/realtime/store'
import { toast } from 'sonner'
import { useSession } from '@/lib/auth/session'
import { services } from '@/lib/data/catalog'
import { fmt } from '@/lib/time'
import { cn, formatCurrency, doctorAvatarSrc } from '@/lib/utils'

const steps = ['Doctor', 'Date & time', 'Confirm'] as const

export function BookingWizard({ portal = false }: { portal?: boolean }) {
  const params = useSearchParams()
  const router = useRouter()
  const session = useSession(s => s.session)
  const hydrated = useSession(s => s.hydrated)
  const { data: doctors, isLoading: loadingDoctors } = useDoctors()

  const [doctorId, setDoctorId] = useState<string | undefined>(params.get('doctor') ?? undefined)
  const [date, setDate] = useState<string | undefined>(params.get('date') ?? undefined)
  const [slot, setSlot] = useState<string | undefined>(params.get('slot') ?? undefined)
  const [service, setService] = useState<string>(params.get('service') ?? 'all')
  const [reason, setReason] = useState('')
  const [q, setQ] = useState('')
  const [step, setStep] = useState(() => (params.get('slot') ? 2 : params.get('doctor') ? 1 : 0))
  const [dir, setDir] = useState(1)

  const doctor = doctors?.find(d => d.id === doctorId)
  const availability = useAvailability(doctorId)
  const slots = useSlots(doctorId, date)
  const selectedSlot = slots.data?.find(s => s.startsAt === slot)
  const book = useBook()

  // Keep URL in sync so the flow survives refresh and sign-in redirects.
  useEffect(() => {
    const sp = new URLSearchParams()
    if (doctorId) sp.set('doctor', doctorId)
    if (date) sp.set('date', date)
    if (slot) sp.set('slot', slot)
    if (service !== 'all') sp.set('service', service)
    router.replace(`?${sp.toString()}`, { scroll: false })
  }, [doctorId, date, slot, service, router])

  useEffect(() => {
    if (doctorId && !date && availability.data) setDate(availability.data.find(d => d.count > 0)?.date)
  }, [availability.data, date, doctorId])

  // Slots refresh live as other people book, so a taken time disappears on its own.
  useAvailabilityLive()

  // If the chosen slot disappears (someone else took it), drop it and say so.
  useEffect(() => {
    if (!slot || !slots.data || slots.isFetching || slots.data.some(s => s.startsAt === slot)) return
    setSlot(undefined)
    if (!book.isPending && !book.isSuccess && !isQuiet('booking')) {
      toast.warning('That time was just booked by someone else', { description: 'Please pick another time. Everything else is saved.', id: 'slot-taken' })
      setStep(s => Math.min(s, 1))
    }
  }, [slots.data, slots.isFetching, slot, book.isPending, book.isSuccess])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (doctors ?? []).filter(d => d.active && (service === 'all' || d.serviceIds.includes(service)) && (!s || `${d.name} ${d.specialty}`.toLowerCase().includes(s)))
  }, [doctors, service, q])

  const go = (n: number) => {
    setDir(n > step ? 1 : -1)
    setStep(n)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const canNext = step === 0 ? !!doctorId : step === 1 ? !!selectedSlot : reason.trim().length >= 3
  const returnUrl = `/book?${new URLSearchParams({ ...(doctorId && { doctor: doctorId }), ...(date && { date }), ...(slot && { slot }) }).toString()}`

  async function confirm() {
    if (!doctorId || !slot) return
    const appt = await book.mutateAsync({ doctorId, startsAt: slot, reason }).catch(() => null)
    if (appt) router.push(`/patient/appointments/${appt.id}?confirmed=1`)
    else {
      setSlot(undefined)
      go(1)
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0">
        {/* Stepper */}
        <ol className="mb-8 flex items-center gap-2">
          {steps.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-2">
              <button
                disabled={i > step}
                onClick={() => go(i)}
                className={cn('flex items-center gap-2 text-sm font-semibold transition', i <= step ? 'text-ink-950' : 'text-ink-400')}
              >
                <span
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full text-xs transition-colors duration-300',
                    i < step ? 'bg-brand-600 text-white' : i === step ? 'bg-ink-950 text-white' : 'bg-ink-100 text-ink-500',
                  )}
                >
                  {i < step ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className="hidden sm:inline">{s}</span>
              </button>
              {i < steps.length - 1 && (
                <span className="relative h-0.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                  <m.span className="absolute inset-y-0 left-0 bg-brand-500" initial={false} animate={{ width: i < step ? '100%' : '0%' }} transition={{ duration: 0.4 }} />
                </span>
              )}
            </li>
          ))}
        </ol>

        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <m.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            {step === 0 && (
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-ink-950">Who would you like to see?</h2>
                <p className="mt-1 text-ink-500">Choose a specialty or search for a doctor.</p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" />
                    <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search doctors" className="pl-10" aria-label="Search doctors" />
                  </div>
                </div>
                <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto pb-1">
                  {[{ id: 'all', name: 'All specialties' }, ...services].map(s => (
                    <button
                      key={s.id}
                      onClick={() => setService(s.id)}
                      className={cn(
                        'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition active:scale-95',
                        service === s.id ? 'bg-ink-950 text-white' : 'bg-white text-ink-600 ring-1 ring-ink-200 hover:text-ink-950',
                      )}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {loadingDoctors
                    ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px] rounded-2xl" />)
                    : filtered.map(d => {
                        const active = d.id === doctorId
                        return (
                          <button
                            key={d.id}
                            onClick={() => {
                              if (d.id !== doctorId) {
                                setDoctorId(d.id)
                                setDate(undefined)
                                setSlot(undefined)
                              }
                              go(1)
                            }}
                            className={cn(
                              'group flex items-center gap-4 rounded-2xl bg-white p-4 text-left ring-1 transition-all active:scale-[0.99]',
                              active ? 'ring-2 ring-brand-500 shadow-glow' : 'ring-ink-200/80 hover:ring-brand-300 hover:shadow-soft',
                            )}
                          >
                            <Avatar name={d.name} accent={d.accent} src={doctorAvatarSrc(d)} size={52} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold text-ink-950">{d.name}</p>
                              <p className="truncate text-sm text-brand-700">{d.specialty}</p>
                              <p className="mt-0.5 text-xs text-ink-500">
                                {formatCurrency(d.consultationFee)} · {d.appointmentDuration} min
                              </p>
                            </div>
                            <ArrowRight className="size-4 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                          </button>
                        )
                      })}
                </div>
                {!loadingDoctors && !filtered.length && <p className="mt-8 text-center text-ink-500">No doctors match. Try another specialty.</p>}
              </div>
            )}

            {step === 1 && doctor && (
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-ink-950">Pick a date & time</h2>
                <p className="mt-1 text-ink-500">Times shown in clinic time (PKT). Only real open slots are listed.</p>
                <div className="mt-6 rounded-3xl bg-white p-5 ring-1 ring-ink-200/70 sm:p-6">
                  {availability.isLoading || !availability.data ? (
                    <Skeleton className="h-[76px] w-full rounded-2xl" />
                  ) : (
                    <DateStrip
                      days={availability.data}
                      value={date}
                      onChange={d => {
                        setDate(d)
                        setSlot(undefined)
                      }}
                    />
                  )}
                  <div className="mt-6 min-h-40">
                    {date && (
                      <p className="mb-3 text-sm font-semibold text-ink-900">{fmt.day(date)}</p>
                    )}
                    <AnimatePresence mode="wait">
                      {slots.isLoading || !date ? (
                        <m.div key="l" exit={{ opacity: 0 }} className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                          {Array.from({ length: 10 }).map((_, i) => (
                            <Skeleton key={i} className="h-12 rounded-xl" />
                          ))}
                        </m.div>
                      ) : slots.data?.length ? (
                        <m.div key={date} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                          {slots.data.map(s => {
                            const active = s.startsAt === slot
                            return (
                              <button
                                key={s.startsAt}
                                onClick={() => setSlot(s.startsAt)}
                                aria-pressed={active}
                                className={cn(
                                  'relative h-12 rounded-xl text-sm font-semibold transition-all active:scale-95',
                                  active ? 'bg-brand-600 text-white shadow-glow' : 'bg-white text-ink-800 ring-1 ring-ink-200 hover:ring-brand-400 hover:text-brand-700',
                                )}
                              >
                                {s.label}
                              </button>
                            )
                          })}
                        </m.div>
                      ) : (
                        <m.div key="e" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center rounded-2xl bg-ink-50 py-10 text-center">
                          <CalendarX2 className="size-8 text-ink-300" />
                          <p className="mt-3 font-semibold text-ink-800">No open slots this day</p>
                          <p className="text-sm text-ink-500">Choose another date above.</p>
                        </m.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && doctor && (
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-ink-950">Confirm your visit</h2>
                <p className="mt-1 text-ink-500">Check the details, add a short reason, and confirm.</p>
                {!hydrated ? (
                  <Skeleton className="mt-6 h-48 rounded-3xl" />
                ) : !session ? (
                  <div className="mt-6 rounded-3xl bg-white p-6 ring-1 ring-ink-200/70 sm:p-8">
                    <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                      <LogIn className="size-5" />
                    </span>
                    <p className="mt-4 text-lg font-semibold text-ink-950">Sign in to confirm</p>
                    <p className="mt-1 text-ink-500">We’ll hold your selection while you sign in with your mobile number. It takes 30 seconds.</p>
                    <div className="mt-6 flex flex-wrap gap-3">
                      <Button asChild size="lg">
                        <Link href={`/login?next=${encodeURIComponent(returnUrl)}`}>Sign in / create account</Link>
                      </Button>
                    </div>
                  </div>
                ) : session.kind === 'staff' ? (
                  <div className="mt-6 rounded-3xl bg-amber-50 p-6 text-amber-900 ring-1 ring-amber-100">
                    You’re signed in as staff. Book on behalf of a patient from the{' '}
                    <Link href="/staff/appointments" className="font-semibold underline">
                      staff appointments page
                    </Link>
                    .
                  </div>
                ) : (
                  <div className="mt-6 space-y-5 rounded-3xl bg-white p-6 ring-1 ring-ink-200/70 sm:p-8">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Patient">
                        <Input value={session.name} disabled />
                      </Field>
                      <Field label="Mobile">
                        <Input value={session.phone} disabled />
                      </Field>
                    </div>
                    <Field label="Reason for visit" htmlFor="reason" hint="A few words is enough, e.g. “follow-up” or “skin rash”. Avoid sensitive details.">
                      <Textarea id="reason" value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={200} placeholder="Short reason for your visit" autoFocus />
                    </Field>
                    <p className="flex items-center gap-2 text-xs text-ink-500">
                      <ShieldCheck className="size-4 text-brand-600" /> We re-check availability the moment you confirm.
                    </p>
                  </div>
                )}
              </div>
            )}
          </m.div>
        </AnimatePresence>

        {/* Nav buttons */}
        <div className="sticky bottom-0 z-10 -mx-4 mt-8 flex items-center justify-between gap-3 border-t border-ink-100 bg-paper/90 px-4 py-3 backdrop-blur-lg sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0} className={step === 0 ? 'invisible' : ''}>
            <ArrowLeft /> Back
          </Button>
          {step < 2 ? (
            <Button size="lg" onClick={() => go(step + 1)} disabled={!canNext}>
              Continue <ArrowRight />
            </Button>
          ) : (
            session?.kind === 'patient' && (
              <Button size="lg" onClick={confirm} disabled={!canNext || !selectedSlot} loading={book.isPending}>
                {!book.isPending && <CalendarCheck2 />} Confirm booking
              </Button>
            )
          )}
        </div>
      </div>

      {/* Summary */}
      <aside className="h-fit lg:sticky lg:top-24">
        <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-ink-200/70 shadow-soft">
          <div className="bg-gradient-to-br from-ink-900 to-ink-950 px-6 py-5 text-white">
            <p className="text-xs font-medium text-ink-400">Your appointment</p>
            <p className="mt-0.5 text-lg font-semibold">{doctor ? doctor.specialty : 'Select a doctor'}</p>
          </div>
          <div className="space-y-4 p-6">
            <SummaryRow icon={<Stethoscope />} label="Doctor">
              {doctor ? (
                <span className="flex items-center gap-2">
                  <Avatar name={doctor.name} accent={doctor.accent} src={doctorAvatarSrc(doctor)} size={24} /> {doctor.name}
                </span>
              ) : (
                '-'
              )}
            </SummaryRow>
            <SummaryRow icon={<CalendarCheck2 />} label="Date">
              {selectedSlot ? fmt.longDate(selectedSlot.startsAt) : date ? fmt.day(date) : '-'}
            </SummaryRow>
            <SummaryRow icon={<Clock />} label="Time">
              {selectedSlot ? `${selectedSlot.label} · ${doctor?.appointmentDuration} min` : '-'}
            </SummaryRow>
            <SummaryRow icon={<Wallet />} label="Fee (pay at clinic)">
              {doctor ? formatCurrency(doctor.consultationFee) : '-'}
            </SummaryRow>
          </div>
        </div>
        {!portal && (
          <p className="mt-4 px-2 text-xs leading-relaxed text-ink-500">
            Not an emergency service. If you need urgent help, call 1122 or go to the nearest emergency department.
          </p>
        )}
      </aside>
    </div>
  )
}

function SummaryRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink-50 text-ink-500 [&_svg]:size-4">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs text-ink-500">{label}</p>
        <div className="text-sm font-semibold text-ink-900">{children}</div>
      </div>
    </div>
  )
}
