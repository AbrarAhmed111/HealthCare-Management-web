import type { Metadata } from 'next'
import Link from 'next/link'
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { PageHero } from '@/components/public/section'
import { ContactForm } from '@/components/public/contact-form'
import { Button } from '@/components/ui/button'
import { site } from '@/config/site'
import { ClinicMap } from '@/components/shared/clinic-map'

export const metadata: Metadata = { title: 'Contact', description: `Contact ${site.name}: address, phone, email and opening hours.` }

export default function ContactPage() {
  const address = `${site.address.line1}, ${site.address.line2}, ${site.address.city}`
  return (
    <>
      <PageHero crumb="Contact" title="We’re here to help" description="Reach the front desk, send us a message, or chat with our AI receptionist anytime." />
      <section className="container-page grid gap-6 pb-24 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          {[
            { icon: MapPin, label: 'Address', value: address, href: `https://maps.google.com/?q=${encodeURIComponent(address)}` },
            { icon: Phone, label: 'Phone', value: site.phone, href: site.phoneHref },
            { icon: Mail, label: 'Email', value: site.email, href: `mailto:${site.email}` },
          ].map(c => (
            <a key={c.label} href={c.href} target={c.label === 'Address' ? '_blank' : undefined} rel="noreferrer" className="group flex items-center gap-4 rounded-3xl bg-white p-5 ring-1 ring-ink-200/70 shadow-soft transition hover:ring-brand-300">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-600 group-hover:text-white">
                <c.icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-500">{c.label}</p>
                <p className="font-semibold text-ink-950">{c.value}</p>
              </div>
            </a>
          ))}
          <div className="rounded-3xl bg-white p-6 ring-1 ring-ink-200/70 shadow-soft">
            <p className="flex items-center gap-2 font-semibold text-ink-950">
              <Clock className="size-4 text-brand-600" /> Opening hours
            </p>
            <ul className="mt-3 divide-y divide-ink-100 text-sm">
              {site.hours.map(h => (
                <li key={h.days} className="flex justify-between gap-4 py-2.5">
                  <span className="text-ink-600">{h.days}</span>
                  <span className="text-right font-medium text-ink-900">{h.time}</span>
                </li>
              ))}
            </ul>
          </div>
          <ClinicMap className="h-72" />
        </div>
        <div className="rounded-[2rem] bg-white p-6 ring-1 ring-ink-200/70 shadow-soft sm:p-10">
          <h2 className="text-2xl font-semibold tracking-tight text-ink-950">Send us a message</h2>
          <p className="mt-1 text-ink-500">For appointments, booking online is fastest.</p>
          <div className="mt-8">
            <ContactForm />
          </div>
          <div className="mt-8 flex flex-col items-start gap-4 rounded-2xl bg-ink-50 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-sm text-ink-700">
              <MessageCircle className="size-4 text-brand-600" /> Need an answer right now?
            </p>
            <Button asChild variant="dark" size="sm">
              <Link href="/patient/chat">Chat with AI receptionist</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  )
}
