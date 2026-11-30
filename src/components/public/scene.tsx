import Image from 'next/image'
import { cn } from '@/lib/utils'

/**
 * Transparent scene cutout standing on a teal arch with a marigold disc.
 * Pass a CSS aspect ratio matching the image so people stand on the arch base.
 */
export function Scene({
  src,
  alt,
  ratio = '3 / 2',
  className,
  priority,
  sizes = '(min-width: 1024px) 50vw, 100vw',
  arch = 'inset-x-[8%] top-[10%]',
  disc = 'top-[4%] right-[6%] size-[16%]',
}: {
  src: string
  alt: string
  ratio?: string
  className?: string
  priority?: boolean
  sizes?: string
  arch?: string
  disc?: string
}) {
  return (
    <div className={cn('relative w-full', className)} style={{ aspectRatio: ratio }}>
      <div className={cn('absolute bottom-0 rounded-t-[999px] bg-brand-600', arch)} />
      <div className={cn('absolute rounded-full bg-sun-400', disc)} />
      <Image src={src} alt={alt} fill priority={priority} sizes={sizes} className="object-contain object-bottom drop-shadow-[0_22px_32px_rgb(14_42_47/0.22)]" />
    </div>
  )
}
