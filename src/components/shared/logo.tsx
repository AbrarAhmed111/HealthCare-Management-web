import Link from 'next/link'
import { site } from '@/config/site'
import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <defs>
        <linearGradient id="lm" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3fb3a5" />
          <stop offset="1" stopColor="#0f4f4a" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="10" fill="url(#lm)" />
      <path d="M16 7.5c.9 0 1.6.7 1.6 1.6v5.3h5.3a1.6 1.6 0 0 1 0 3.2h-5.3v5.3a1.6 1.6 0 0 1-3.2 0v-5.3H9.1a1.6 1.6 0 0 1 0-3.2h5.3V9.1c0-.9.7-1.6 1.6-1.6Z" fill="#fff" />
      <circle cx="23.5" cy="8.5" r="2.5" fill="#f88e6f" />
    </svg>
  )
}

export function Logo({ href = '/', className, light }: { href?: string; className?: string; light?: boolean }) {
  return (
    <Link href={href} className={cn('group inline-flex items-center gap-2.5', className)} aria-label={`${site.name} home`}>
      <LogoMark className="transition-transform duration-300 group-hover:rotate-[8deg]" />
      <span className={cn('font-display text-[19px] font-semibold tracking-tight', light ? 'text-white' : 'text-ink-950')}>
        {site.shortName}
        <span className={cn('font-sans text-[13px] font-medium', light ? 'text-white/60' : 'text-ink-500')}> Health</span>
      </span>
    </Link>
  )
}
