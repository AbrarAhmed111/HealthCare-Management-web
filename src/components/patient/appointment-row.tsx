import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Avatar } from '@/components/ui/primitives'
import { AppointmentStatusBadge } from '@/components/shared/status'
import type { AppointmentView } from '@/lib/api/services'
import { fmt } from '@/lib/time'
import { cn, doctorAvatarSrc } from '@/lib/utils'

const dayFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Karachi', day: 'numeric' })
const monFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Karachi', month: 'short' })

export function AppointmentRow({ appt, href }: { appt: AppointmentView; href: string }) {
  const muted = appt.status === 'cancelled'
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-2xl bg-white p-3.5 ring-1 ring-ink-200/70 transition hover:ring-brand-300 sm:p-4">
      <div className={cn('flex w-14 shrink-0 flex-col items-center rounded-xl py-2', muted ? 'bg-ink-50 text-ink-400' : 'bg-brand-50 text-brand-800')}>
        <span className="text-[11px] font-semibold uppercase">{monFmt.format(new Date(appt.startsAt))}</span>
        <span className="font-display text-2xl leading-none font-bold">{dayFmt.format(new Date(appt.startsAt))}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn('truncate font-semibold', muted ? 'text-ink-500 line-through decoration-ink-300' : 'text-ink-950')}>{appt.doctor.name}</p>
        <p className="truncate text-sm text-ink-500">
          {fmt.time(appt.startsAt)}, {appt.doctor.specialty}
        </p>
      </div>
      <div className="hidden items-center gap-3 sm:flex">
        <Avatar name={appt.doctor.name} accent={appt.doctor.accent} src={doctorAvatarSrc(appt.doctor)} size={32} />
        <AppointmentStatusBadge status={appt.status} />
      </div>
      <ChevronRight className="size-4 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-ink-600" />
    </Link>
  )
}
