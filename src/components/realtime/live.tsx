'use client'
// Small realtime UI pieces: connection dot, typing bubble, "who's here" line.
import { AnimatePresence, m } from 'motion/react'
import { UserRound } from 'lucide-react'
import { Tooltip } from '@/components/ui/overlay'
import { useRealtime } from '@/lib/realtime/store'
import type { Typer } from '@/hooks/realtime'
import type { PresenceMeta } from '@/lib/realtime/transport'
import { cn } from '@/lib/utils'

/** Green when live updates are flowing; amber while reconnecting (pages fall back to refreshing). */
export function LiveIndicator({ className, label }: { className?: string; label?: boolean }) {
  const status = useRealtime(s => s.status)
  const text = status === 'live' ? 'Live updates on' : status === 'connecting' ? 'Connecting to live updates…' : 'Reconnecting… pages refresh every few seconds meanwhile'
  return (
    <Tooltip content={text}>
      <span className={cn('inline-flex items-center gap-1.5 text-[11px] font-semibold', status === 'live' ? 'text-brand-700' : 'text-sun-600', className)} role="status" aria-label={text}>
        <span className="relative flex size-2">
          {status === 'live' && <span className="absolute inset-0 animate-ping rounded-full bg-brand-400 opacity-60 [animation-duration:2.4s]" />}
          <span className={cn('relative size-2 rounded-full', status === 'live' ? 'bg-brand-500' : 'bg-sun-400')} />
        </span>
        {label && (status === 'live' ? 'Live' : 'Reconnecting')}
      </span>
    </Tooltip>
  )
}

/** Typing bubble for people (staff or patient). The AI's own bubble lives in message-bubble.tsx. */
export function PeopleTyping({ typers, viewer }: { typers: Typer[]; viewer: 'patient' | 'staff' }) {
  // Show the other side only: patients see staff typing, staff see the patient (and colleagues).
  const shown = typers.filter(t => (viewer === 'patient' ? t.kind === 'staff' : true))
  const first = shown[0]
  const who = !first ? '' : viewer === 'patient' ? `${first.name.split(' ')[0]} from the clinic` : first.kind === 'patient' ? 'Patient' : first.name.split(' ')[0]
  return (
    <AnimatePresence>
      {first && (
        <m.div key="typing" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} className="flex items-end gap-2.5">
          <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', first.kind === 'staff' ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-600')}>
            <UserRound className="size-4" />
          </span>
          <div className="flex flex-col">
            <span className="mb-1 px-1 text-[11px] font-semibold text-ink-500">
              {who}
              {shown.length > 1 ? ` and ${shown.length - 1} more` : ''} is typing
            </span>
            <span className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 ring-1 ring-ink-200/70" aria-live="polite" aria-label={`${who} is typing`}>
              {[0, 1, 2].map(i => (
                <span key={i} className="size-1.5 animate-bounce rounded-full bg-ink-400" style={{ animationDelay: `${i * 120}ms` }} />
              ))}
            </span>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  )
}

/** "Sara (front desk) is here" / "Patient is viewing". */
export function PresenceLine({ present, viewer, pill }: { present: PresenceMeta[]; viewer: 'patient' | 'staff'; pill?: boolean }) {
  const staff = present.filter(p => p.kind === 'staff')
  const patientHere = present.some(p => p.kind === 'patient')
  const text =
    viewer === 'patient'
      ? staff.length
        ? `${staff[0].name.split(' ')[0]} from the clinic is here`
        : null
      : [patientHere && 'Patient is viewing', staff.length && `${staff.map(s => s.name.split(' ')[0]).join(', ')} also here`].filter(Boolean).join(' · ') || null
  return (
    <AnimatePresence initial={false}>
      {text && (
        <m.span key={text} initial={{ opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn('flex h-fit items-center gap-1.5 text-xs font-medium text-brand-700', pill && 'rounded-full bg-white/95 px-3 py-1 shadow-soft ring-1 ring-brand-200')}>
          <span className="size-1.5 rounded-full bg-brand-500" />
          {text}
        </m.span>
      )}
    </AnimatePresence>
  )
}
