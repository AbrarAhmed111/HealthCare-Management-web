import Link from 'next/link'
import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import { Logo } from '@/components/shared/logo'
import { site } from '@/config/site'
import { services } from '@/lib/data/catalog'
import { socialIcon } from '@/components/shared/social-icons'

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-ink-950 text-ink-300">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-brand-600/20 blur-3xl" />
      <div className="container-page relative grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-400">{site.tagline}</p>
          <ul className="mt-6 flex gap-2">
            {site.socials.map(s => {
              const Icon = socialIcon[s.name as keyof typeof socialIcon]
              return (
                <li key={s.name}>
                  <a
                    href={s.href}
                    aria-label={s.name}
                    title={s.name}
                    target={s.href.startsWith('http') ? '_blank' : undefined}
                    rel="noreferrer"
                    className="flex size-10 items-center justify-center rounded-full bg-white/5 text-ink-300 ring-1 ring-white/10 transition hover:bg-sun-400 hover:text-ink-950 hover:ring-sun-400"
                  >
                    <Icon className="size-[18px]" />
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Clinic</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {[
              ['/doctors', 'Our doctors'],
              ['/services', 'Services'],
              ['/about', 'About us'],
              ['/faq', 'FAQ'],
              ['/contact', 'Contact'],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="transition hover:text-white">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Services</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {services.slice(0, 5).map(s => (
              <li key={s.id}>
                <Link href={`/services#${s.slug}`} className="transition hover:text-white">
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-3 text-sm">
          <p className="text-sm font-semibold text-white">Visit us</p>
          <p className="flex gap-3">
            <MapPin className="mt-0.5 size-4 shrink-0 text-brand-400" />
            {site.address.line1}, {site.address.line2}, {site.address.city}
          </p>
          <a href={site.phoneHref} className="flex gap-3 hover:text-white">
            <Phone className="mt-0.5 size-4 shrink-0 text-brand-400" /> {site.phone}
          </a>
          <a href={`mailto:${site.email}`} className="flex gap-3 hover:text-white">
            <Mail className="mt-0.5 size-4 shrink-0 text-brand-400" /> {site.email}
          </a>
          <div className="flex gap-3">
            <Clock className="mt-0.5 size-4 shrink-0 text-brand-400" />
            <div>
              {site.hours.map(h => (
                <p key={h.days}>
                  <span className="text-ink-400">{h.days}:</span> {h.time}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-3 py-6 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {site.name}. Not for medical emergencies. Call 1122.
          </p>
          <div className="flex gap-5">
            <Link href="/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-white">
              Terms
            </Link>
            <Link href="/staff/login" className="hover:text-white">
              Staff portal
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
