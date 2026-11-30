import type { Metadata } from 'next'
import Link from 'next/link'
import { Bot, Phone } from 'lucide-react'
import { PageHero } from '@/components/public/section'
import { FaqSearch } from '@/components/public/faq-list'
import { Button } from '@/components/ui/button'
import { site } from '@/config/site'
import { faqs } from '@/lib/data/catalog'

export const metadata: Metadata = { title: 'FAQ', description: 'Answers to common questions about appointments, visits, fees and accounts.' }

export default function FaqPage() {
  return (
    <>
      <PageHero crumb="FAQ" title="Frequently asked questions" description="Quick answers about booking, visits, fees and your account." />
      <section className="container-page grid gap-10 pb-24 lg:grid-cols-[1fr_320px]">
        <FaqSearch items={faqs} />
        <div className="h-fit space-y-4 lg:sticky lg:top-24">
          <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-ink-900 to-ink-950 p-6 text-white">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-brand-600">
              <Bot className="size-5" />
            </span>
            <p className="mt-4 text-lg font-semibold">Still have a question?</p>
            <p className="mt-1 text-sm text-ink-400">Our AI receptionist answers instantly, 24/7, in English or Urdu.</p>
            <Button asChild className="mt-5 w-full bg-white text-ink-950 hover:bg-brand-50">
              <Link href="/patient/chat">Chat now</Link>
            </Button>
          </div>
          <a href={site.phoneHref} className="flex items-center gap-3 rounded-3xl bg-white p-5 ring-1 ring-ink-200/70 transition hover:ring-brand-300">
            <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Phone className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink-950">Call the front desk</p>
              <p className="text-sm text-ink-500">{site.phone}</p>
            </div>
          </a>
        </div>
      </section>
    </>
  )
}
