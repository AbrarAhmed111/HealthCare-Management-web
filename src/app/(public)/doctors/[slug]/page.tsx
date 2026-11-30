import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Award, BadgeCheck, CalendarCheck2, Clock, GraduationCap, Languages, MessageCircle, Star, Wallet } from 'lucide-react'
import { Avatar } from '@/components/ui/primitives'
import { Button } from '@/components/ui/button'
import { AvailabilityPreview } from '@/components/public/availability-preview'
import { DoctorCard } from '@/components/public/doctor-card'
import { doctors, getDoctorBySlug, getServiceById, scheduleWindows } from '@/lib/data/catalog'
import { fmt, WEEKDAYS } from '@/lib/time'
import { cn, formatCurrency } from '@/lib/utils'

export function generateStaticParams() {
  return doctors.map(d => ({ slug: d.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = getDoctorBySlug((await params).slug)
  if (!d) return {}
  return { title: `${d.name} — ${d.specialty}`, description: d.bio }
}

export default async function DoctorPage({ params }: { params: Promise<{ slug: string }> }) {
  const doctor = getDoctorBySlug((await params).slug)
  if (!doctor || !doctor.active) notFound()
  const windows = scheduleWindows.filter(w => w.doctorId === doctor.id)
  const service = getServiceById(doctor.serviceIds[0])
  const others = doctors.filter(d => d.id !== doctor.id && d.active).slice(0, 3)

  return (
    <>
      <section className="relative overflow-hidden">
        <div className={cn('absolute inset-x-0 top-0 h-64 bg-gradient-to-br opacity-15', doctor.accent)} />
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_60%)]" />
        <div className="container-page relative pt-8 pb-10">
          <Link href="/doctors" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
            <ArrowLeft className="size-4" /> All doctors
          </Link>
          <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-end">
            <div>
              <Avatar name={doctor.name} accent={doctor.accent} size={112} ring className="shadow-lift" />
            </div>
            <div className="flex-1">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                <BadgeCheck className="size-4" /> {doctor.specialty}
              </p>
              <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-ink-950 sm:text-5xl">{doctor.name}</h1>
              <p className="mt-1.5 text-ink-500">{doctor.title}</p>
            </div>
            <div className="flex gap-3">
              <Button asChild size="lg">
                <Link href={`/book?doctor=${doctor.id}`}>
                  <CalendarCheck2 /> Book appointment
                </Link>
              </Button>
            </div>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { icon: Star, label: 'Rating', value: `${doctor.rating.toFixed(1)} (${doctor.reviews})` },
              { icon: Award, label: 'Experience', value: `${doctor.experienceYears} years` },
              { icon: Wallet, label: 'Consultation', value: formatCurrency(doctor.consultationFee) },
              { icon: Clock, label: 'Visit length', value: `${doctor.appointmentDuration} min` },
            ].map(s => (
              <div key={s.label} className="rounded-2xl bg-white p-4 ring-1 ring-ink-200/70 shadow-soft">
                <s.icon className="size-4 text-brand-600" />
                <p className="mt-2 text-xs text-ink-500">{s.label}</p>
                <p className="font-semibold text-ink-950">{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page grid gap-8 pb-20 lg:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6">
          <div className="rounded-3xl bg-white p-6 ring-1 ring-ink-200/70 shadow-soft sm:p-8">
            <h2 className="text-lg font-semibold text-ink-950">About</h2>
            <p className="mt-3 leading-relaxed text-ink-600">{doctor.bio}</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                  <GraduationCap className="size-4 text-brand-600" /> Education
                </p>
                <ul className="mt-2 space-y-1.5 text-sm text-ink-600">
                  {doctor.education.map(e => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                  <Languages className="size-4 text-brand-600" /> Languages
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {doctor.languages.map(l => (
                    <span key={l} className="rounded-full bg-ink-50 px-2.5 py-1 text-xs font-medium text-ink-700 ring-1 ring-ink-100">
                      {l}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {service && (
              <Link href={`/services#${service.slug}`} className="mt-6 inline-flex text-sm font-semibold text-brand-700 hover:underline">
                About {service.name} →
              </Link>
            )}
          </div>
          <div className="rounded-3xl bg-white p-6 ring-1 ring-ink-200/70 shadow-soft sm:p-8">
            <h2 className="text-lg font-semibold text-ink-950">Weekly hours</h2>
            <ul className="mt-4 divide-y divide-ink-100">
              {[1, 2, 3, 4, 5, 6, 0].map(wd => {
                const ws = windows.filter(w => w.weekday === wd)
                return (
                  <li key={wd} className="flex justify-between gap-4 py-2.5 text-sm">
                    <span className={cn('font-medium', ws.length ? 'text-ink-900' : 'text-ink-400')}>{WEEKDAYS[wd]}</span>
                    <span className={ws.length ? 'text-right text-ink-700' : 'text-ink-400'}>
                      {ws.length ? ws.map(w => `${fmt.hhmm(w.start)} – ${fmt.hhmm(w.end)}`).join(', ') : 'Not available'}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
        <div className="h-fit rounded-3xl bg-white p-6 ring-1 ring-ink-200/70 shadow-soft sm:p-8 lg:sticky lg:top-24">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-ink-950">Available appointments</h2>
              <p className="mt-0.5 text-sm text-ink-500">Live availability · tap a time to book</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-100">Live</span>
          </div>
          <div className="mt-6">
            <AvailabilityPreview doctorId={doctor.id} />
          </div>
          <div className="mt-6 flex items-center gap-3 rounded-2xl bg-ink-50 p-4 text-sm text-ink-600">
            <MessageCircle className="size-5 shrink-0 text-brand-600" />
            <p>
              Prefer to chat? <Link href="/patient/chat" className="font-semibold text-brand-700 hover:underline">Ask our AI receptionist</Link> to book for you.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-ink-100 bg-white py-20">
        <div className="container-page">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-ink-950">Other specialists</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {others.map(d => (
              <DoctorCard key={d.id} doctor={d} />
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
