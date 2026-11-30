import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Section heading: display type does the work, no eyebrow labels. */
export function SectionHeading({
  title,
  description,
  light,
  action,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  light?: boolean
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-5 md:flex-row md:items-end md:justify-between', className)}>
      <div className="max-w-2xl">
        <h2 className={cn('font-display text-[2rem] leading-[1.05] font-bold tracking-[-0.03em] text-balance sm:text-5xl', light ? 'text-white' : 'text-ink-950')}>{title}</h2>
        {description && <p className={cn('mt-4 max-w-xl text-[17px] leading-relaxed', light ? 'text-brand-100/80' : 'text-ink-600')}>{description}</p>}
      </div>
      {action}
    </div>
  )
}

/** Inner-page header with a real breadcrumb instead of a decorative label. */
export function PageHero({ crumb, title, description, children }: { crumb: string; title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="border-b border-ink-200/70">
      <div className="container-page pt-8 pb-10 sm:pt-10 sm:pb-14">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-ink-500">
          <Link href="/" className="hover:text-ink-950">
            Home
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="text-ink-800">{crumb}</span>
        </nav>
        <h1 className="mt-6 max-w-3xl font-display text-[2.6rem] leading-[1] font-bold tracking-[-0.035em] text-balance text-ink-950 sm:text-6xl">{title}</h1>
        {description && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-600">{description}</p>}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  )
}
