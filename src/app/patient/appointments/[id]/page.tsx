'use client'
import { use, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { m } from 'motion/react'
import { ArrowLeft, CalendarCheck2, CheckCircle2, Clock, FileText, Hash, MapPin, MessageCircle, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, ErrorState, Skeleton } from '@/components/ui/primitives'
import { AppointmentStatusBadge } from '@/components/shared/status'
import { DoctorPhoto } from '@/components/shared/doctor-photo'
import { CancelDialog, RescheduleDialog } from '@/components/patient/appointment-actions'
import { useAppointment } from '@/hooks/queries'
import { site } from '@/config/site'
import { fmt } from '@/lib/time'
import { formatCurrency } from '@/lib/utils'

function calendarLink(title: string, start: string, end: string) {
  const f = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${f(start)}/${f(end)}`, location: `${site.name}, ${site.address.line1}, ${site.address.city}` })
  return `https://calendar.google.com/calendar/render?${p}`
}

export default function AppointmentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const confirmed = useSearchParams().get('confirmed') === '1'
  const { data: a, isLoading, isError, refetch, error } = useAppointment(id)
  const [dialog, setDialog] = useState<'cancel' | 'reschedule' | null>(null)

  if (isLoading) return <Skeleton className="h-96 rounded-3xl" />
  if (isError || !a) return <ErrorState message={error?.message} onRetry={() => refetch()} />
  const upcoming = a.status === 'booked' && Date.parse(a.startsAt) > Date.now()

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/patient/appointments" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-950">
        <ArrowLeft className="size-4" /> Appointments
      </Link>

      {confirmed && a.status === 'booked' && (
        <m.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 flex items-start gap-4 rounded-3xl bg-emerald-50 p-5 ring-1 ring-emerald-100">
          <m.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 15, delay: 0.1 }} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
            <CheckCircle2 className="size-6" />
          </m.span>
          <div>
            <p className="text-lg font-semibold text-emerald-900">You’re booked</p>
            <p className="text-sm text-emerald-800">We’ve saved your appointment and sent a confirmation to your updates. Please arrive 10 minutes early.</p>
          </div>
        </m.div>
      )}

      <Card className="mt-5 overflow-hidden">
        <div className="relative flex min-h-44 items-end overflow-hidden bg-brand-800 p-6 text-white sm:p-8">
          <div className="absolute top-5 right-4 bottom-0 w-32 overflow-hidden rounded-t-full ring-4 ring-brand-700 sm:right-8 sm:w-44">
            <DoctorPhoto src={a.doctor.photo} name={a.doctor.name} sizes="220px" />
          </div>
          <div className="relative max-w-[60%]">
            <AppointmentStatusBadge status={a.status} />
            <h1 className="mt-3 font-display text-3xl leading-tight font-bold tracking-tight">{a.doctor.name}</h1>
            <p className="text-brand-100">{a.doctor.specialty}</p>
          </div>
        </div>
        <dl className="grid gap-px bg-ink-100 sm:grid-cols-2">
          {[
            { icon: CalendarCheck2, label: 'Date', value: fmt.longDate(a.startsAt) },
            { icon: Clock, label: 'Time', value: `${fmt.time(a.startsAt)} – ${fmt.time(a.endsAt)}` },
            { icon: Hash, label: 'Reference', value: a.reference },
            { icon: Wallet, label: 'Fee (pay at clinic)', value: formatCurrency(a.doctor.consultationFee) },
            { icon: FileText, label: 'Reason', value: a.reason },
            { icon: MapPin, label: 'Location', value: `${site.address.line1}, ${site.address.line2}` },
          ].map(r => (
            <div key={r.label} className="flex gap-3 bg-white p-5">
              <r.icon className="mt-0.5 size-4 shrink-0 text-brand-600" />
              <div>
                <dt className="text-xs text-ink-500">{r.label}</dt>
                <dd className="font-semibold text-ink-900">{r.value}</dd>
              </div>
            </div>
          ))}
        </dl>
        {upcoming && (
          <div className="flex flex-wrap gap-2 border-t border-ink-100 p-5">
            <Button onClick={() => setDialog('reschedule')}>Reschedule</Button>
            <Button variant="secondary" asChild>
              <a href={calendarLink(`Appointment with ${a.doctor.name}`, a.startsAt, a.endsAt)} target="_blank" rel="noreferrer">
                Add to Google Calendar
              </a>
            </Button>
            <Button variant="danger-soft" className="sm:ml-auto" onClick={() => setDialog('cancel')}>
              Cancel appointment
            </Button>
          </div>
        )}
      </Card>

      <div className="mt-5 flex items-center gap-3 rounded-2xl bg-white p-4 text-sm text-ink-600 ring-1 ring-ink-200/70">
        <MessageCircle className="size-5 shrink-0 text-brand-600" />
        Questions about this visit?
        <Link href="/patient/chat" className="font-semibold text-brand-700 hover:underline">
          Message the clinic
        </Link>
      </div>

      <RescheduleDialog appt={a} open={dialog === 'reschedule'} onOpenChange={o => setDialog(o ? 'reschedule' : null)} onDone={nid => router.replace(`/patient/appointments/${nid}`)} />
      <CancelDialog appt={a} open={dialog === 'cancel'} onOpenChange={o => setDialog(o ? 'cancel' : null)} onDone={() => refetch()} />
    </div>
  )
}
