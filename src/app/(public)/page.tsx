import Link from 'next/link'
import { MessageCircle, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { HeroVisual } from '@/components/public/hero-visual'
import { Scene } from '@/components/public/scene'
import { hasAsset, scenes } from '@/lib/assets'
import { SlotFinder } from '@/components/public/slot-finder'
import { DoctorsMarquee } from '@/components/public/doctors-marquee'
import { FaqAccordion } from '@/components/public/faq-list'
import { AiChatDemo } from '@/components/public/ai-demo'
import { SectionHeading } from '@/components/public/section'
import { ServiceIcon } from '@/components/shared/service-icon'
import { ClinicPhoto } from '@/components/shared/clinic-photo'
import { ClinicMap } from '@/components/shared/clinic-map'
import { site } from '@/config/site'
import { doctors, doctorsForService, faqs, services } from '@/lib/data/catalog'
import { formatCurrency } from '@/lib/utils'

export default function HomePage() {
  return (
    <>
      <Hero />
      <Directory />
      <FamilyCare />
      <Doctors />
      <Receptionist />
      <Clinic />
      <Questions />
    </>
  )
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-ink-200/70">
      <div className="container-page grid items-end gap-10 pt-10 lg:grid-cols-[1.1fr_1fr] lg:gap-6 lg:pt-14">
        <div className="min-w-0 pb-10 lg:pb-20">
          <h1 className="font-display text-[3.1rem] leading-[0.95] font-bold tracking-[-0.045em] text-balance text-ink-950 sm:text-7xl lg:text-[5.4rem]">
            See a specialist this week, not next month.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-600">
            Eight specialties in one clinic in F-7, Islamabad. Every opening below is a real slot you can book right now.
          </p>
          <div className="mt-8 max-w-xl">
            <SlotFinder />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
            <Link href="/patient/chat" className="inline-flex items-center gap-2 font-semibold text-ink-900 underline decoration-ink-300 underline-offset-4 hover:decoration-ink-900">
              <MessageCircle className="size-4 text-brand-600" /> Ask the AI receptionist
            </Link>
            <a href={site.phoneHref} className="inline-flex items-center gap-2 font-semibold text-ink-900 underline decoration-ink-300 underline-offset-4 hover:decoration-ink-900">
              <Phone className="size-4 text-brand-600" /> {site.phone}
            </a>
          </div>
        </div>
        <div className="relative hidden sm:block">
          <HeroVisual />
        </div>
      </div>
    </section>
  )
}

/** Specialties as a wayfinding directory, like the board in a clinic lobby. */
function Directory() {
  return (
    <section className="container-page py-20 sm:py-28">
      <div className="grid items-end gap-10 lg:grid-cols-[1fr_1.15fr]">
        <SectionHeading
          className="pb-4"
          title="Find your way around the clinic"
          description="Each specialty has its own doctors, visit length and starting fee. Pick one to see who’s available."
        />
        {hasAsset(scenes.consultation) && (
          <Scene
            src={scenes.consultation}
            alt="A doctor in a consultation with a patient at a table"
            ratio="1384 / 727"
            arch="inset-x-[20%] -top-[30%]"
            disc="-top-[26%] right-[14%] size-[15%]"
            sizes="(min-width: 1024px) 640px, 100vw"
            className="mt-[16%] lg:mt-[12%]"
          />
        )}
      </div>
      <ul className="mt-12 grid border-t border-ink-950 md:grid-cols-2 md:gap-x-12">
        {services.map(s => {
          const docs = doctorsForService(s.id)
          return (
            <li key={s.id} className="border-b border-ink-200">
              <Link href={`/services#${s.slug}`} className="group grid grid-cols-[auto_1fr_auto] items-center gap-5 py-5">
                <span className="flex size-12 items-center justify-center rounded-full bg-white text-brand-700 ring-1 ring-ink-200 transition-colors group-hover:bg-brand-600 group-hover:text-white group-hover:ring-brand-600">
                  <ServiceIcon name={s.icon} className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-xl font-bold tracking-tight text-ink-950">{s.name}</span>
                  <span className="block truncate text-sm text-ink-500">{s.summary}</span>
                </span>
                <span className="text-right text-sm">
                  <span className="block font-semibold text-ink-900">{s.priceFrom ? `from ${formatCurrency(s.priceFrom)}` : ''}</span>
                  <span className="block text-ink-500">
                    {docs.length ? `${docs.length} ${docs.length === 1 ? 'doctor' : 'doctors'}` : 'Ask the front desk'}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Real care moment: pediatric visit cutout on a teal arch with marigold accent. */
function FamilyCare() {
  return (
    <section className="relative overflow-hidden bg-white">
      <div className="container-page grid items-end gap-10 pt-16 lg:grid-cols-[1fr_1.1fr] lg:pt-20">
        <div className="pb-16 lg:pb-24">
          <SectionHeading
            title="Gentle with children, clear with parents"
            description="Our pediatric team keeps visits calm for little ones and explains every next step to you. Same-day slots are often open."
          />
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/book?service=svc-peds">Book a pediatric visit</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/doctors?specialty=Pediatrics">Meet the pediatrician</Link>
            </Button>
          </div>
        </div>
        <Scene src={scenes.pediatric} alt="A pediatric nurse smiling with a young patient on a playground slide" ratio="1537 / 1023" className="mx-auto max-w-[720px]" sizes="(min-width: 1024px) 720px, 100vw" />
      </div>
    </section>
  )
}

function Doctors() {
  return (
    <section className="bg-white py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading
          title="The doctors you’ll actually see"
          description="Every profile shows live availability and the consultation fee before you book."
          action={
            <Button asChild variant="secondary">
              <Link href="/doctors">All {doctors.length} doctors</Link>
            </Button>
          }
        />
      </div>
      <div className="mt-10">
        <DoctorsMarquee doctors={doctors} />
      </div>
    </section>
  )
}

function Receptionist() {
  return (
    <section className="relative overflow-hidden bg-brand-900 py-20 text-white sm:py-28">
      <div className="container-page grid items-center gap-14 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <SectionHeading
            light
            title="A receptionist that never puts you on hold"
            description="Ask about timings, fees or parking, or book and reschedule in the chat. It replies in English, Urdu or Roman Urdu, whichever you write in."
          />
          <dl className="mt-10 grid gap-6 sm:grid-cols-2">
            {[
              ['Books real slots', 'It reads the same live schedule as the front desk.'],
              ['Hands over to people', 'Ask for a person and a staff member replies in the same chat.'],
              ['Stays in its lane', 'No diagnoses, prescriptions or dosage advice.'],
              ['Knows emergencies', 'Urgent symptoms get directed to 1122 straight away.'],
            ].map(([t, d]) => (
              <div key={t} className="border-l-2 border-sun-400 pl-4">
                <dt className="font-semibold">{t}</dt>
                <dd className="mt-1 text-sm text-brand-100/75">{d}</dd>
              </div>
            ))}
          </dl>
          <Button asChild size="lg" className="mt-10 bg-sun-400 text-ink-950 hover:bg-sun-300 hover:shadow-none">
            <Link href="/patient/chat">
              <MessageCircle /> Start a chat
            </Link>
          </Button>
        </div>
        <AiChatDemo />
      </div>
      {hasAsset(scenes.doctorPatient) && (
        <div className="container-page mt-16 grid items-end gap-10 lg:grid-cols-[1.1fr_1fr]">
          <Scene src={scenes.doctorPatient} alt="A doctor reassuring a patient" ratio="994 / 667" arch="inset-x-[10%] top-[12%] bg-brand-700" disc="top-[2%] left-[6%] size-[14%]" />
          <div className="pb-16">
            <p className="font-display text-3xl leading-tight font-bold tracking-tight text-white sm:text-4xl">When it needs a person, you get one.</p>
            <p className="mt-4 max-w-md text-brand-100/80">Ask for staff at any point and the conversation moves to our front desk, with everything you already said kept in the thread.</p>
          </div>
        </div>
      )}
    </section>
  )
}

function Clinic() {
  return (
    <section className="container-page py-20 sm:py-28">
      <SectionHeading title="Inside the clinic" description="Step-free access, a family room, on-site sample collection and free basement parking." />
      <div className="mt-12 grid gap-4 md:grid-cols-[1.3fr_1fr_1fr] md:grid-rows-[260px_260px]">
        <ClinicPhoto src="/images/clinic/reception.jpg" alt="Reception" className="aspect-[4/3] rounded-3xl md:row-span-2 md:aspect-auto" sizes="(min-width: 768px) 45vw, 100vw" />
        <ClinicPhoto src="/images/clinic/consultation.jpg" alt="Consultation room" className="aspect-[16/10] rounded-3xl md:col-span-2 md:aspect-auto" sizes="(min-width: 768px) 55vw, 100vw" />
        <ClinicPhoto src="/images/clinic/waiting-area.jpg" alt="Waiting area" className="aspect-[16/10] rounded-3xl md:aspect-auto" sizes="(min-width: 768px) 28vw, 100vw" />
        <ClinicPhoto src="/images/clinic/lobby.jpg" alt="Lobby" className="aspect-[16/10] rounded-3xl md:aspect-auto" sizes="(min-width: 768px) 28vw, 100vw" />
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <ClinicMap className="h-80 lg:h-full lg:min-h-80" />
      <div className="grid content-start gap-8 border-t border-ink-200 pt-8 sm:grid-cols-2 lg:grid-cols-1 lg:border-t-0 lg:pt-0">
        <div>
          <p className="text-sm text-ink-500">Address</p>
          <p className="mt-1 font-semibold text-ink-950">
            {site.address.line1}
            <br />
            {site.address.line2}, {site.address.city}
          </p>
        </div>
        <div>
          <p className="text-sm text-ink-500">Opening hours</p>
          <ul className="mt-1 space-y-0.5 font-semibold text-ink-950">
            {site.hours.map(h => (
              <li key={h.days}>
                {h.days}: <span className="font-normal text-ink-700">{h.time}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-sm text-ink-500">Front desk</p>
          <a href={site.phoneHref} className="mt-1 block font-display text-2xl font-bold text-ink-950 hover:text-brand-700">
            {site.phone}
          </a>
          <a href={`mailto:${site.email}`} className="text-sm text-ink-600 hover:text-ink-950">
            {site.email}
          </a>
        </div>
      </div>
      </div>
    </section>
  )
}

function Questions() {
  return (
    <section className="border-t border-ink-200/70 bg-white py-20 sm:py-28">
      <div className="container-page grid gap-12 lg:grid-cols-[1fr_1.5fr] lg:gap-20">
        <div>
          <SectionHeading title="Before your visit" description="The questions the front desk hears most." />
          <Link href="/faq" className="mt-6 inline-block font-semibold text-brand-700 underline underline-offset-4">
            Read all questions
          </Link>
        </div>
        <FaqAccordion items={faqs.slice(0, 5)} />
      </div>
    </section>
  )
}
