'use client'
import Link from 'next/link'
import { m } from 'motion/react'
import { BadgeCheck } from 'lucide-react'
import { DoctorPhoto } from '@/components/shared/doctor-photo'
import { doctors } from '@/lib/data/catalog'

const ease = [0.16, 1, 0.3, 1] as const
const big = doctors.find(d => d.id === 'doc-sara')!
const small = doctors.find(d => d.id === 'doc-ahmed')!
const third = doctors.find(d => d.id === 'doc-fatima')!

/** Editorial composition: doctor portraits in arch frames, one orchestrated entrance. */
export function HeroVisual() {
  return (
    <div className="relative mx-auto aspect-[1/1.05] w-full max-w-[560px] select-none">
      <m.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.8, ease, delay: 0.3 }}
        className="absolute top-[3%] right-[2%] size-[26%] rounded-full bg-sun-400"
      />
      <m.svg
        viewBox="0 0 24 24"
        initial={{ opacity: 0, rotate: -45 }}
        animate={{ opacity: 1, rotate: 0 }}
        transition={{ duration: 0.6, ease, delay: 0.55 }}
        className="absolute top-[8%] left-[6%] size-[9%] text-brand-600"
        aria-hidden
      >
        <path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z" fill="currentColor" />
      </m.svg>

      {/* Main arch */}
      <m.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease }}
        className="absolute top-[10%] right-[8%] bottom-0 w-[56%]"
      >
        <Link href={`/doctors/${big.slug}`} className="group absolute inset-0 overflow-hidden rounded-t-full bg-brand-100 shadow-lift ring-[6px] ring-white">
          <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
            <DoctorPhoto src={big.photo} name={big.name} priority sizes="(min-width: 1024px) 320px, 55vw" />
          </div>
          <span className="sr-only">{big.name}</span>
        </Link>
      </m.div>

      {/* Secondary arch */}
      <m.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease, delay: 0.12 }}
        className="absolute bottom-[4%] left-0 h-[58%] w-[38%]"
      >
        <Link href={`/doctors/${small.slug}`} className="group absolute inset-0 overflow-hidden rounded-t-full bg-brand-100 shadow-lift ring-[6px] ring-white">
          <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
            <DoctorPhoto src={small.photo} name={small.name} priority sizes="(min-width: 1024px) 220px, 38vw" />
          </div>
          <span className="sr-only">{small.name}</span>
        </Link>
      </m.div>

      {/* Round portrait */}
      <m.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease, delay: 0.35 }}
        className="absolute top-[22%] left-[14%] size-[24%]"
      >
        <Link href={`/doctors/${third.slug}`} className="absolute inset-0 overflow-hidden rounded-full bg-brand-100 shadow-lift ring-[5px] ring-white">
          <DoctorPhoto src={third.photo} name={third.name} sizes="140px" focus="50% 10%" />
          <span className="sr-only">{third.name}</span>
        </Link>
      </m.div>

      {/* Credential chip */}
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease, delay: 0.7 }}
        className="absolute right-0 bottom-[7%] rounded-2xl bg-white px-4 py-3 shadow-lift"
      >
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ink-950">
          {big.name} <BadgeCheck className="size-4 text-brand-600" />
        </p>
        <p className="text-xs text-ink-500">
          {big.specialty}, {big.experienceYears} years
        </p>
      </m.div>
    </div>
  )
}
