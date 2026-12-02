import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { PageHero } from '@/components/public/section'
import { Scene } from '@/components/public/scene'
import { hasAsset, scenes } from '@/lib/assets'
import { ServiceIcon } from '@/components/shared/service-icon'
import { Avatar } from '@/components/ui/primitives'
import { Button } from '@/components/ui/button'
import { doctorsForService, faqs, services } from '@/lib/data/catalog'
import { formatCurrency, doctorAvatarSrc } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'Services',
  description: 'Clinic services and specialties: general medicine, cardiology, pediatrics, dermatology and more.',
}

export default function ServicesPage() {
  return (
    <>
      <PageHero crumb="Services" title="Specialist care, coordinated in one place" description="Explore our specialties, see who you’ll meet, and book directly with the right doctor.">
        <nav className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4" aria-label="Jump to service">
          {services.map(s => (
            <a key={s.id} href={`#${s.slug}`} className="flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 transition hover:text-brand-700 hover:ring-brand-300">
              <ServiceIcon name={s.icon} className="size-4 text-brand-600" />
              {s.name}
            </a>
          ))}
        </nav>
      </PageHero>
      {hasAsset(scenes.nurseCare) && (
        <section className="container-page grid items-end gap-8 pt-10 lg:grid-cols-[1fr_1fr]">
          <div className="pb-10">
            <p className="font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl">Care that continues after the consultation.</p>
            <p className="mt-4 max-w-md text-ink-600">Nurses, sample collection and follow-ups are coordinated in one place, so older patients and families aren’t sent from desk to desk.</p>
          </div>
          <Scene src={scenes.nurseCare} alt="A nurse supporting an older patient in a wheelchair" ratio="1145 / 1079" className="mx-auto max-w-[440px]" />
        </section>
      )}
      <section className="container-page space-y-6 pt-10 pb-24">
        {services.map((s, i) => {
          const docs = doctorsForService(s.id)
          return (
            <div key={s.id}>
              <article id={s.slug} className="scroll-mt-28 overflow-hidden rounded-[2rem] bg-white ring-1 ring-ink-200/70 shadow-soft">
                <div className="grid lg:grid-cols-[1.2fr_1fr]">
                  <div className="p-7 sm:p-10">
                    <div className="flex items-center gap-4">
                      <span className="flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-glow">
                        <ServiceIcon name={s.icon} className="size-7" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">{String(i + 1).padStart(2, '0')}</p>
                        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-950 sm:text-3xl">{s.name}</h2>
                      </div>
                    </div>
                    <p className="mt-5 max-w-xl leading-relaxed text-ink-600">{s.description}</p>
                    <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
                      {s.highlights.map(h => (
                        <li key={h} className="flex items-center gap-2.5 text-sm text-ink-800">
                          <span className="flex size-5 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                            <Check className="size-3" />
                          </span>
                          {h}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-8 flex flex-wrap items-center gap-4">
                      <Button asChild>
                        <Link href={`/book?service=${s.id}`}>
                          Book {s.name} <ArrowRight />
                        </Link>
                      </Button>
                      <span className="text-sm text-ink-500">
                        {s.priceFrom ? `From ${formatCurrency(s.priceFrom)} · ` : ''}
                        {s.durationMin} min visits
                      </span>
                    </div>
                  </div>
                  <div className="border-t border-ink-100 bg-paper/60 p-7 sm:p-10 lg:border-t-0 lg:border-l">
                    <p className="text-sm font-semibold text-ink-900">Doctors</p>
                    <div className="mt-4 space-y-3">
                      {!docs.length && <p className="text-sm text-ink-500">No doctor is scheduled for this service right now. Call the front desk and we’ll arrange a referral.</p>}
                      {docs.map(d => (
                        <Link key={d.id} href={`/doctors/${d.slug}`} className="group flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-ink-200/70 transition hover:ring-brand-300">
                          <Avatar name={d.name} accent={d.accent} src={doctorAvatarSrc(d)} size={44} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-ink-950">{d.name}</p>
                            <p className="truncate text-xs text-ink-500">{d.title}</p>
                          </div>
                          <ArrowRight className="size-4 text-ink-400 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                        </Link>
                      ))}
                    </div>
                    {i === 0 && (
                      <div className="mt-6">
                        <p className="text-sm font-semibold text-ink-900">Related questions</p>
                        <ul className="mt-2 space-y-1.5 text-sm">
                          {faqs.filter(f => f.category === 'Visits').slice(0, 2).map(f => (
                            <li key={f.id}>
                              <Link href="/faq" className="text-brand-700 hover:underline">
                                {f.question}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            </div>
          )
        })}
      </section>
    </>
  )
}
