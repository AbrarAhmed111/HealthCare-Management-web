import Link from 'next/link'
import { ArrowLeft, CalendarCheck2, MessageCircle, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/shared/logo'

export function AuthShell({ children, staff }: { children: React.ReactNode; staff?: boolean }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-950">
            <ArrowLeft className="size-4" /> Back to site
          </Link>
        </div>
        <main id="main" className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[400px] animate-page-in">{children}</div>
        </main>
      </div>
      <aside className="relative hidden overflow-hidden bg-ink-950 lg:block">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-700 via-brand-900 to-ink-950" />
        <div className="bg-grid absolute inset-0 opacity-20 invert" />
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-brand-400/30 blur-3xl" />
        <div className="absolute bottom-0 left-0 size-80 rounded-full bg-sun-500/20 blur-3xl" />
        <div className="relative flex h-full flex-col justify-end p-14 text-white">
          <p className="font-display text-4xl leading-tight font-semibold tracking-tight text-balance">
            {staff ? 'Everything your clinic runs on, in one calm workspace.' : 'Your appointments, messages and care — all in one place.'}
          </p>
          <ul className="mt-10 space-y-4 text-brand-100">
            {(staff
              ? [
                  [CalendarCheck2, 'Appointments, schedules and doctors'],
                  [MessageCircle, 'Patient conversations & handoffs'],
                  [ShieldCheck, 'Role-based access, fully audited'],
                ]
              : [
                  [CalendarCheck2, 'Book, reschedule or cancel in seconds'],
                  [MessageCircle, '24/7 AI receptionist in English & Urdu'],
                  [ShieldCheck, 'No passwords — sign in with a one-time code'],
                ]
            ).map(([Icon, text], i) => {
              const I = Icon as typeof CalendarCheck2
              return (
                <li key={i} className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                    <I className="size-4" />
                  </span>
                  {text as string}
                </li>
              )
            })}
          </ul>
        </div>
      </aside>
    </div>
  )
}
