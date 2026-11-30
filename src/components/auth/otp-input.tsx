'use client'
import { useRef } from 'react'
import { cn } from '@/lib/utils'

/** 6-box OTP input with paste support, auto-advance and SMS autofill (one-time-code). */
export function OtpInput({ value, onChange, onComplete, invalid, disabled }: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; invalid?: boolean; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '')

  const set = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, 6)
    onChange(clean)
    if (clean.length === 6) onComplete?.(clean)
    refs.current[Math.min(clean.length, 5)]?.focus()
  }

  return (
    <div className={cn('flex justify-between gap-2', invalid && 'animate-[shake_.35s_ease-in-out]')}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={el => {
            refs.current[i] = el
          }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          maxLength={i === 0 ? 6 : 1}
          onFocus={e => e.target.select()}
          onChange={e => {
            const v = e.target.value.replace(/\D/g, '')
            if (v.length > 1) return set(v) // paste or autofill
            set(value.slice(0, i) + v + value.slice(i + 1))
          }}
          onKeyDown={e => {
            if (e.key === 'Backspace' && !d && i > 0) {
              set(value.slice(0, i - 1) + value.slice(i))
              refs.current[i - 1]?.focus()
            }
            if (e.key === 'ArrowLeft') refs.current[i - 1]?.focus()
            if (e.key === 'ArrowRight') refs.current[i + 1]?.focus()
          }}
          onPaste={e => {
            e.preventDefault()
            set(e.clipboardData.getData('text'))
          }}
          className={cn(
            'h-14 w-full min-w-0 rounded-xl border bg-white text-center text-2xl font-semibold text-ink-950 transition focus:outline-none focus:ring-4',
            invalid ? 'border-red-400 focus:ring-red-500/15' : d ? 'border-brand-400 focus:border-brand-500 focus:ring-brand-500/15' : 'border-ink-200 focus:border-brand-500 focus:ring-brand-500/15',
          )}
        />
      ))}
    </div>
  )
}
