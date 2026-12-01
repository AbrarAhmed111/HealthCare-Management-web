'use client'
import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Search, SearchX } from 'lucide-react'
import { DoctorCard } from './doctor-card'
import { EmptyState, Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { useDoctors } from '@/hooks/queries'
import type { Doctor } from '@/types'

export function DoctorsBrowser({ doctors: initial }: { doctors: Doctor[] }) {
  const doctors = useDoctors(initial).data ?? initial
  const [q, setQ] = useState('')
  const [specialty, setSpecialtyState] = useState('All')
  // Read the filter after hydration so the full list is server-rendered (fast first paint, SEO).
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get('specialty')
    if (s) setSpecialtyState(s)
  }, [])
  const specialties = ['All', ...Array.from(new Set(doctors.map(d => d.specialty)))]

  const setSpecialty = (s: string) => {
    setSpecialtyState(s)
    const url = new URL(window.location.href)
    if (s === 'All') url.searchParams.delete('specialty')
    else url.searchParams.set('specialty', s)
    window.history.replaceState(null, '', url)
  }

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return doctors.filter(
      d =>
        d.active &&
        (specialty === 'All' || d.specialty === specialty) &&
        (!s || `${d.name} ${d.specialty} ${d.bio} ${d.languages.join(' ')}`.toLowerCase().includes(s)),
    )
  }, [doctors, q, specialty])

  return (
    <div>
      <div className="sticky top-16 z-20 -mx-4 bg-paper/85 px-4 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:px-0 lg:top-[72px]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative lg:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name, specialty, language" className="pl-10" aria-label="Search doctors" />
          </div>
          <div className="scrollbar-none flex gap-2 overflow-x-auto">
            {specialties.map(s => (
              <button
                key={s}
                onClick={() => setSpecialty(s)}
                className={cn(
                  'relative shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors active:scale-95',
                  specialty === s ? 'text-white' : 'bg-white text-ink-600 ring-1 ring-ink-200 hover:text-ink-950',
                )}
              >
                {specialty === s && <m.span layoutId="spec-pill" className="absolute inset-0 rounded-full bg-ink-950" />}
                <span className="relative">{s}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-4 text-sm text-ink-500" aria-live="polite">
        {list.length} {list.length === 1 ? 'doctor' : 'doctors'}
      </p>
      {list.length ? (
        <m.div layout className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {list.map(d => (
              <m.div key={d.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.2 }}>
                <DoctorCard doctor={d} />
              </m.div>
            ))}
          </AnimatePresence>
        </m.div>
      ) : (
        <EmptyState icon={<SearchX />} title="No doctors match your search" description="Try a different name or specialty." />
      )}
    </div>
  )
}
