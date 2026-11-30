'use client'
import { useState } from 'react'
import Image from 'next/image'
import { Building2 } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Clinic photo with a styled placeholder until the real image is added to public/images/clinic. */
export function ClinicPhoto({ src, alt, className, sizes = '(min-width: 1024px) 40vw, 100vw', priority }: { src: string; alt: string; className?: string; sizes?: string; priority?: boolean }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={cn('group relative overflow-hidden bg-gradient-to-br from-brand-100 via-brand-50 to-sun-50', className)}>
      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-brand-700/60">
          <div className="bg-grid absolute inset-0 opacity-60" />
          <Building2 className="relative size-8" />
          <span className="relative text-xs font-semibold">{alt}</span>
        </div>
      ) : (
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} onError={() => setFailed(true)} className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/50 via-transparent to-transparent opacity-80" />
      <span className="absolute bottom-3 left-4 text-sm font-semibold text-white drop-shadow">{alt}</span>
    </div>
  )
}
