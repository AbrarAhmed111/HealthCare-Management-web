'use client'
import Link from 'next/link'
import { ArrowUpRight, Languages, Star } from 'lucide-react'
import { Skeleton } from '@/components/ui/primitives'
import { DoctorPhoto } from '@/components/shared/doctor-photo'
import { useNextAvailable } from '@/hooks/queries'
import { fmt } from '@/lib/time'
import { cn, formatCurrency } from '@/lib/utils'
import type { Doctor } from '@/types'

export function NextAvailable({ doctorId, className }: { doctorId: string; className?: string }) {
  const { data, isLoading } = useNextAvailable(doctorId)
  if (isLoading) return <Skeleton className={cn('h-5 w-40', className)} />
  if (!data) return <span className={cn('text-xs font-medium text-ink-500', className)}>No openings in the next 30 days</span>
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700', className)}>
      <span className="relative flex size-2">
        <span className="absolute inset-0 animate-ping rounded-full bg-brand-400 opacity-60" />
        <span className="relative size-2 rounded-full bg-brand-500" />
      </span>
      Next: {fmt.date(data.slot.startsAt)}, {data.slot.label}
    </span>
  )
}

/** Photo-first doctor card: transparent cutout rises out of a tinted arch on hover. */
export function DoctorCard({ doctor, compact }: { doctor: Doctor; compact?: boolean }) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white ring-1 ring-ink-200/70 shadow-soft transition-[box-shadow,transform] duration-300 hover:-translate-y-1 hover:shadow-lift">
      <div className="relative h-64 overflow-hidden">
        {doctor.cutout ? (
          <>
            <div className="absolute inset-x-8 top-12 bottom-0 overflow-hidden rounded-t-[999px] bg-brand-100">
              <span className="absolute -right-8 -bottom-8 size-28 rounded-full bg-sun-400/50 transition-transform duration-500 group-hover:scale-110" />
            </div>
            <div className="absolute inset-x-4 top-4 bottom-0 origin-bottom transition-transform duration-500 ease-out group-hover:scale-[1.04]">
              <DoctorPhoto src={doctor.cutout} name={doctor.name} sizes="(min-width: 1024px) 300px, (min-width: 640px) 45vw, 90vw" />
            </div>
          </>
        ) : (
          <div className="absolute inset-x-5 top-5 bottom-0 overflow-hidden rounded-t-[999px] bg-brand-100">
            <div className="absolute inset-0 transition-transform duration-500 ease-out group-hover:scale-[1.05]">
              <DoctorPhoto src={doctor.photo} name={doctor.name} sizes="(min-width: 1024px) 300px, (min-width: 640px) 45vw, 90vw" />
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink-950/25 to-transparent" />
          </div>
        )}
        <span className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-ink-900 shadow-soft backdrop-blur">
          <Star className="size-3 fill-amber-400 text-amber-400" /> {doctor.rating.toFixed(1)}
          <span className="font-normal text-ink-500">({doctor.reviews})</span>
        </span>
        <span className="absolute top-3 left-3 rounded-full bg-ink-950/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
          {doctor.experienceYears} yrs exp.
        </span>
      </div>
      <div className="relative flex flex-1 flex-col border-t border-ink-100 px-5 pt-4 pb-5">
        <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">{doctor.specialty}</p>
        <h3 className="mt-1 text-lg font-semibold tracking-tight text-ink-950">
          <Link href={`/doctors/${doctor.slug}`} className="after:absolute after:inset-0 after:-top-64">
            {doctor.name}
          </Link>
        </h3>
        <p className="text-xs text-ink-500">{doctor.title}</p>
        {!compact && <p className="mt-2.5 line-clamp-2 text-sm text-ink-500">{doctor.bio}</p>}
        {!compact && (
          <p className="mt-2 flex items-center gap-1 text-xs text-ink-500">
            <Languages className="size-3.5" /> {doctor.languages.join(', ')}
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div className="space-y-1">
            <NextAvailable doctorId={doctor.id} />
            <p className="text-xs text-ink-400">Fee {formatCurrency(doctor.consultationFee)}</p>
          </div>
          <Link
            href={`/book?doctor=${doctor.id}`}
            className="relative z-10 inline-flex items-center gap-1 rounded-full bg-ink-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-700 active:scale-95"
          >
            Book <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </article>
  )
}
