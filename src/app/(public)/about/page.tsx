import type { Metadata } from 'next'
import Link from 'next/link'
import { PageHero, SectionHeading } from '@/components/public/section'
import { ClinicPhoto } from '@/components/shared/clinic-photo'
import { Scene } from '@/components/public/scene'
import { hasAsset, scenes } from '@/lib/assets'
import { Button } from '@/components/ui/button'
import { site } from '@/config/site'
import { doctors, services } from '@/lib/data/catalog'

export const metadata: Metadata = { title: 'About us', description: `About ${site.name}: how we work, what we believe and what’s inside the clinic.` }

export default function AboutPage() {
  return (
    <>
      <PageHero
        crumb="About"
        title="A clinic built around appointments that start on time"
        description={`${site.name} brings ${services.length} specialties and ${doctors.length} doctors under one roof in F-7 Markaz, Islamabad. Timed slots, one patient record and an online front desk keep visits calm.`}
      />

      <section className="container-page grid gap-4 py-14 md:grid-cols-3">
        <ClinicPhoto src="/images/clinic/lobby.jpg" alt="Lobby" className="aspect-[4/5] rounded-3xl md:col-span-1" priority />
        <ClinicPhoto src="/images/clinic/reception.jpg" alt="Reception" className="aspect-[4/5] rounded-3xl md:col-span-2 md:aspect-auto" />
      </section>

      <section className="container-page grid gap-12 py-14 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <div>
          <SectionHeading title="What we hold ourselves to" />
          {hasAsset(scenes.doctorPatient) && <Scene src={scenes.doctorPatient} alt="A doctor reassuring a patient" ratio="994 / 667" className="mt-10" />}
        </div>
        <dl className="divide-y divide-ink-200 border-y border-ink-200">
          {[
            ['Your time matters', 'We book in fixed slots and keep buffers between visits, so an average wait stays under ten minutes.'],
            ['Fees before you book', 'Every doctor’s consultation fee is on their profile. Payment happens at the clinic, after your visit.'],
            ['Privacy by default', 'Only you and the staff caring for you can see your appointments and messages. Access is logged.'],
            ['People when it counts', 'Our online receptionist handles routine questions so the front desk can focus on patients who need a person.'],
          ].map(([t, d]) => (
            <div key={t} className="grid gap-2 py-6 sm:grid-cols-[220px_1fr] sm:gap-8">
              <dt className="font-display text-xl font-bold tracking-tight text-ink-950">{t}</dt>
              <dd className="leading-relaxed text-ink-600">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-white py-20">
        <div className="container-page grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <SectionHeading title="Facilities" description="Everything is on one floor with step-free access from the parking." />
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {['On-site sample collection', 'Free basement parking', 'Wheelchair accessible', 'Family and baby-care room', 'Free Wi-Fi in waiting areas', 'Digital records and reports'].map(f => (
              <li key={f} className="flex items-center gap-3 border-b border-ink-100 py-4 font-medium text-ink-900">
                <span className="size-2 rounded-full bg-sun-400" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page flex flex-col items-start gap-6 py-20 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl font-display text-3xl font-bold tracking-tight text-ink-950">Meet the doctors, or book straight away.</p>
        <div className="flex gap-3">
          <Button asChild size="lg" variant="secondary">
            <Link href="/doctors">Meet the doctors</Link>
          </Button>
          <Button asChild size="lg">
            <Link href="/book">Book an appointment</Link>
          </Button>
        </div>
      </section>
    </>
  )
}
