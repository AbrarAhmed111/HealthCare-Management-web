'use client'
import { useState } from 'react'
import Image from 'next/image'
import { cn, initials } from '@/lib/utils'

/**
 * Doctor portrait.
 * - `.png`/`.webp` with alpha → treated as a cutout: contained, bottom-aligned.
 * - `.jpg` → framed photo: fills the parent (which supplies the shape, e.g. an arch)
 *   with the face kept in the upper third.
 * Parent must be `relative` with a size; give it `overflow-hidden` + radius for framed photos.
 */
export function DoctorPhoto({
  src,
  name,
  className,
  priority,
  sizes = '(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw',
  focus = '50% 18%',
}: {
  src?: string
  name: string
  className?: string
  priority?: boolean
  sizes?: string
  focus?: string
}) {
  const [failed, setFailed] = useState(!src)
  const cutout = !!src && /\.(png|webp)$/i.test(src)

  if (failed) {
    return (
      <div className={cn('absolute inset-0 flex items-center justify-center bg-gradient-to-b from-brand-500 to-brand-800', className)}>
        <span className="font-display text-5xl font-bold text-white/90">{initials(name)}</span>
      </div>
    )
  }

  return (
    <Image
      src={src!}
      alt={`${name}`}
      fill
      sizes={sizes}
      priority={priority}
      onError={() => setFailed(true)}
      style={{ objectPosition: cutout ? '50% 100%' : focus }}
      className={cn(cutout ? 'object-contain drop-shadow-[0_18px_30px_rgb(14_42_47/0.25)]' : 'object-cover', className)}
    />
  )
}
