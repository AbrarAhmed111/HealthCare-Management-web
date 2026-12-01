import Link from 'next/link'
import { site } from '@/config/site'
import { cn } from '@/lib/utils'

// "Aster bloom": an aster flower whose four large petals form a medical cross,
// with smaller diagonal petals and a marigold centre. Solid fills only (no
// gradient ids), so many marks can render on one page without id clashes.
// Keep src/app/icon.svg in sync with these paths.
const PETAL = 'M24 21.2C21 18 18.6 14.2 18.6 10.4a5.4 5.4 0 0 1 10.8 0c0 3.8-2.4 7.6-5.4 10.8Z'
const BUD = 'M24 20.6c-1.8-2-3.2-4.5-3.2-6.9a3.2 3.2 0 0 1 6.4 0c0 2.4-1.4 4.9-3.2 6.9Z'

export function LogoMark({ className, light }: { className?: string; light?: boolean }) {
  const cross = light ? '#ffffff' : '#0b6e69'
  const crossAlt = light ? '#d2ede8' : '#14877a'
  const bud = '#6fc0b3'
  return (
    <svg viewBox="0 0 48 48" className={cn('size-9', className)} aria-hidden>
      {[45, 135, 225, 315].map(r => (
        <path key={r} d={BUD} fill={bud} transform={`rotate(${r} 24 24)`} />
      ))}
      {[0, 180].map(r => (
        <path key={r} d={PETAL} fill={cross} transform={`rotate(${r} 24 24)`} />
      ))}
      {[90, 270].map(r => (
        <path key={r} d={PETAL} fill={crossAlt} transform={`rotate(${r} 24 24)`} />
      ))}
      <circle cx="24" cy="24" r="3.6" fill="#f2b632" />
      <circle cx="22.9" cy="22.9" r="1.1" fill="#fff9e8" />
    </svg>
  )
}

export function Logo({ href = '/', className, light }: { href?: string; className?: string; light?: boolean }) {
  return (
    <Link href={href} className={cn('group inline-flex items-center gap-2.5', className)} aria-label={`${site.name} home`}>
      <LogoMark light={light} className="transition-transform duration-500 ease-out-expo group-hover:rotate-45" />
      <span className="flex flex-col leading-none">
        <span className={cn('font-display text-[21px] font-bold tracking-tight', light ? 'text-white' : 'text-ink-950')}>
          {site.shortName}
        </span>
        <span className={cn('mt-1 text-[9.5px] font-semibold tracking-[0.24em] uppercase', light ? 'text-brand-200/80' : 'text-brand-600')}>
          Health Clinic
        </span>
      </span>
    </Link>
  )
}
