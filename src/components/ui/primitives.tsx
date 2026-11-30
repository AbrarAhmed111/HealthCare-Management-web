import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn, initials } from '@/lib/utils'

// ---------- Card
export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-2xl bg-white ring-1 ring-ink-200/70 shadow-soft', className)} {...p} />
}
export function CardHeader({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex items-start justify-between gap-4 p-5 pb-0 sm:p-6 sm:pb-0', className)} {...p} />
}
export function CardTitle({ className, ...p }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('text-[15px] font-semibold tracking-tight text-ink-950', className)} {...p} />
}
export function CardDescription({ className, ...p }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mt-0.5 text-sm text-ink-500', className)} {...p} />
}
export function CardBody({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5 sm:p-6', className)} {...p} />
}

// ---------- Badge
const badgeVariants = cva('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold [&_svg]:size-3', {
  variants: {
    tone: {
      neutral: 'bg-ink-100 text-ink-700',
      brand: 'bg-brand-50 text-brand-700 ring-1 ring-brand-100',
      green: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100',
      blue: 'bg-sky-50 text-sky-700 ring-1 ring-sky-100',
      amber: 'bg-amber-50 text-amber-800 ring-1 ring-amber-100',
      red: 'bg-red-50 text-red-700 ring-1 ring-red-100',
      violet: 'bg-violet-50 text-violet-700 ring-1 ring-violet-100',
      sun: 'bg-sun-50 text-sun-600 ring-1 ring-sun-100',
    },
  },
  defaultVariants: { tone: 'neutral' },
})
export function Badge({ className, tone, dot, children, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants> & { dot?: boolean }) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...p}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

// ---------- Form fields
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-11 w-full rounded-xl border border-ink-200 bg-white px-3.5 text-[15px] text-ink-950 transition-[border-color,box-shadow] placeholder:text-ink-400 hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15 disabled:bg-ink-50 aria-[invalid=true]:border-red-400 aria-[invalid=true]:ring-red-500/15',
        className,
      )}
      {...p}
    />
  )
})

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-[15px] text-ink-950 transition-[border-color,box-shadow] placeholder:text-ink-400 hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15',
        className,
      )}
      {...p}
    />
  )
})

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) {
  return (
    <select
      ref={ref}
      className={cn(
        "h-11 w-full appearance-none rounded-xl border border-ink-200 bg-white bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23677a83' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E\")] bg-[position:right_0.8rem_center] bg-no-repeat pr-9 pl-3.5 text-[15px] text-ink-950 transition hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15",
        className,
      )}
      {...p}
    >
      {children}
    </select>
  )
})

export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('mb-1.5 block text-sm font-medium text-ink-800', className)} {...p} />
}

export function Field({ label, hint, error, children, htmlFor, className }: { label: string; hint?: string; error?: string; children: React.ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? <p className="mt-1.5 text-sm text-red-600">{error}</p> : hint ? <p className="mt-1.5 text-xs text-ink-500">{hint}</p> : null}
    </div>
  )
}

// ---------- Skeleton
export function Skeleton({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('skeleton rounded-lg', className)} aria-hidden {...p} />
}

// ---------- Avatar (no photos needed: tinted gradient + initials)
export function Avatar({ name, accent = 'from-brand-400 to-brand-700', size = 40, className, ring, src }: { name: string; accent?: string; size?: number; className?: string; ring?: boolean; src?: string }) {
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br font-semibold text-white', accent, ring && 'ring-4 ring-white', className)}
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36) }}
      aria-hidden
    >
      <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgb(255_255_255/0.35),transparent_55%)]" />
      <span className="relative tracking-tight">{initials(name)}</span>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover object-[50%_15%]" onError={e => (e.currentTarget.style.display = 'none')} />
      )}
    </span>
  )
}

// ---------- Empty state
export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {icon && <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 [&_svg]:size-6">{icon}</div>}
      <p className="font-semibold text-ink-950">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

// ---------- Error state
export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl bg-red-50/60 px-6 py-10 text-center ring-1 ring-red-100">
      <p className="font-semibold text-red-800">We couldn’t load this</p>
      <p className="mt-1 text-sm text-red-700/80">{message ?? 'Please check your connection and try again.'}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-4 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50">
          Try again
        </button>
      )}
    </div>
  )
}

// ---------- Kbd / divider
export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-ink-100', className)} />
}
