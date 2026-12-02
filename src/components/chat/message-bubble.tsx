import { m } from 'motion/react'
import { Bot, Info, UserRound } from 'lucide-react'
import { fmt } from '@/lib/time'
import { cn, isRtl } from '@/lib/utils'
import type { Message } from '@/types'
import { RichText } from './rich-text'

/** Viewer = who is looking. Their own messages sit on the right. */
export function MessageBubble({ msg, viewer, pending }: { msg: Message; viewer: 'patient' | 'staff'; pending?: boolean }) {
  if (msg.senderType === 'system') {
    return (
      <div className="flex justify-center py-1">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sun-100 px-3 py-1 text-xs font-semibold text-sun-600">
          <Info className="size-3.5" /> {msg.content}
        </span>
      </div>
    )
  }
  const mine = viewer === 'patient' ? msg.senderType === 'patient' : msg.senderType === 'staff'
  const rtl = isRtl(msg.content)
  const label = msg.senderType === 'ai' ? 'AI receptionist' : msg.senderType === 'staff' ? `${msg.senderName ?? 'Clinic staff'} · Staff` : viewer === 'staff' ? 'Patient' : null

  return (
    <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className={cn('flex gap-2.5', mine ? 'justify-end' : 'justify-start')}>
      {!mine && (
        <span
          className={cn(
            'mt-5 flex size-7 shrink-0 items-center justify-center rounded-full',
            msg.senderType === 'ai' ? 'bg-ink-950 text-sun-400' : msg.senderType === 'staff' ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-600',
          )}
        >
          {msg.senderType === 'ai' ? <Bot className="size-4" /> : <UserRound className="size-4" />}
        </span>
      )}
      <div className={cn('flex max-w-[82%] flex-col sm:max-w-[70%]', mine && 'items-end')}>
        {label && !mine && <span className="mb-1 px-1 text-[11px] font-semibold text-ink-500">{label}</span>}
        <div
          dir={rtl ? 'rtl' : 'ltr'}
          lang={rtl ? 'ur' : undefined}
          className={cn(
            'rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed',
            msg.senderType === 'patient' && 'whitespace-pre-wrap',
            mine
              ? 'rounded-br-md bg-brand-600 text-white'
              : msg.senderType === 'staff'
                ? 'rounded-bl-md bg-brand-50 text-ink-900 ring-1 ring-brand-200'
                : 'rounded-bl-md bg-white text-ink-900 ring-1 ring-ink-200/70',
            pending && 'opacity-70',
          )}
        >
          {msg.senderType === 'patient' ? msg.content : <RichText text={msg.content} onDark={mine} />}
        </div>
        <span className="mt-1 px-1 text-[11px] text-ink-400">{pending ? 'Sending…' : fmt.time(msg.createdAt)}</span>
      </div>
    </m.div>
  )
}

export function TypingBubble() {
  return (
    <m.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex gap-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink-950 text-sun-400">
        <Bot className="size-4" />
      </span>
      <span className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 ring-1 ring-ink-200/70" aria-label="AI receptionist is typing">
        {[0, 1, 2].map(i => (
          <span key={i} className="size-1.5 animate-bounce rounded-full bg-ink-400" style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </span>
    </m.div>
  )
}
