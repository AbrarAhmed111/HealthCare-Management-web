'use client'
import { useEffect, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { Bot } from 'lucide-react'
import { cn } from '@/lib/utils'

const scripts = [
  {
    lang: 'English',
    msgs: [
      ['patient', 'What time do you open on Saturday?'],
      ['ai', 'On Saturdays we’re open 10:00 AM – 6:00 PM. Would you like to book a visit?'],
      ['patient', 'Yes, a dentist please'],
      ['ai', 'Dr. Hina Qureshi has openings at 11:00 AM and 12:30 PM. Which works for you?'],
    ],
  },
  {
    lang: 'اردو',
    rtl: true,
    msgs: [
      ['patient', 'کیا آج کوئی بچوں کا ڈاکٹر دستیاب ہے؟'],
      ['ai', 'جی ہاں، ڈاکٹر بلال حسین آج 3:20 بجے دستیاب ہیں۔ کیا میں بکنگ کر دوں؟'],
    ],
  },
  {
    lang: 'Roman Urdu',
    msgs: [
      ['patient', 'Mujhe apni appointment cancel karni hai'],
      ['ai', 'Zaroor. Aap ki Dr. Sara Khan ke saath Tuesday 5:30 PM wali appointment cancel kar doon?'],
      ['patient', 'Nahi, kisi insaan se baat karni hai'],
      ['ai', 'Main ne aap ki request clinic staff ko bhej di hai — woh isi chat mein jawab denge.'],
    ],
  },
] as const

export function AiChatDemo() {
  const [s, setS] = useState(0)
  const [n, setN] = useState(1)
  const script = scripts[s]

  useEffect(() => {
    const t = setTimeout(
      () => {
        if (n < script.msgs.length) setN(n + 1)
        else {
          setS((s + 1) % scripts.length)
          setN(1)
        }
      },
      n < script.msgs.length ? 1500 : 3200,
    )
    return () => clearTimeout(t)
  }, [n, s, script.msgs.length])

  const typing = n < script.msgs.length && script.msgs[n][0] === 'ai'

  return (
    <div className="relative rounded-[2rem] bg-white/[0.04] p-2 ring-1 ring-white/10 backdrop-blur">
      <div className="rounded-[1.6rem] bg-white shadow-lift">
        <div className="flex items-center gap-3 border-b border-ink-100 px-5 py-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-brand-600 text-white">
            <Bot className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink-950">AI Receptionist</p>
            <p className="text-xs text-emerald-600">Replies instantly · 24/7</p>
          </div>
          <div className="ml-auto flex gap-1 rounded-full bg-ink-50 p-1">
            {scripts.map((x, i) => (
              <button
                key={x.lang}
                onClick={() => {
                  setS(i)
                  setN(1)
                }}
                className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold transition', i === s ? 'bg-white text-ink-950 shadow-soft' : 'text-ink-500 hover:text-ink-900')}
              >
                {x.lang}
              </button>
            ))}
          </div>
        </div>
        <div className="flex h-[300px] flex-col justify-end gap-2.5 overflow-hidden px-5 py-5" dir={'rtl' in script && script.rtl ? 'rtl' : 'ltr'}>
          <AnimatePresence mode="popLayout" initial={false}>
            {script.msgs.slice(0, n).map(([who, text], i) => (
              <m.p
                key={`${s}-${i}`}
                layout
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                className={cn(
                  'max-w-[85%] rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed',
                  who === 'patient' ? 'self-end rounded-ee-md bg-brand-600 text-white' : 'self-start rounded-es-md bg-ink-50 text-ink-800',
                )}
              >
                {text}
              </m.p>
            ))}
            {typing && (
              <m.span key={`typing-${s}-${n}`} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex w-fit gap-1 self-start rounded-2xl bg-ink-50 px-4 py-3">
                {[0, 1, 2].map(i => (
                  <span key={i} className="size-1.5 animate-bounce rounded-full bg-ink-400" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </m.span>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
