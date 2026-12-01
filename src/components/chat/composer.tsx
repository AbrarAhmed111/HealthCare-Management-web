'use client'
import { useRef, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { cn } from '@/lib/utils'

/** `onTyping` fires as the user types (true) and when they send or clear the box (false), for live typing indicators. */
export function Composer({
  onSend,
  disabled,
  placeholder = 'Type a message',
  busy,
  onTyping,
}: {
  onSend: (text: string) => void
  disabled?: boolean
  placeholder?: string
  busy?: boolean
  onTyping?: (active: boolean) => void
}) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  const send = () => {
    const t = text.trim()
    if (!t || disabled || busy) return
    onSend(t)
    onTyping?.(false)
    setText('')
    requestAnimationFrame(() => {
      if (ref.current) ref.current.style.height = 'auto'
    })
  }

  return (
    <div className="flex items-end gap-2 rounded-2xl bg-white p-2 ring-1 ring-ink-200 transition focus-within:ring-2 focus-within:ring-brand-500">
      <textarea
        ref={ref}
        value={text}
        rows={1}
        disabled={disabled}
        maxLength={2000}
        placeholder={placeholder}
        aria-label="Message"
        onChange={e => {
          setText(e.target.value)
          onTyping?.(e.target.value.trim().length > 0)
          e.target.style.height = 'auto'
          e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px'
        }}
        onBlur={() => text.trim() && onTyping?.(false)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
          }
        }}
        className="max-h-40 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] text-ink-950 placeholder:text-ink-400 focus:outline-none disabled:opacity-50"
      />
      <button
        onClick={send}
        disabled={!text.trim() || disabled || busy}
        aria-label="Send"
        className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl transition active:scale-90', text.trim() && !busy ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-ink-100 text-ink-400')}
      >
        <ArrowUp className="size-5" />
      </button>
    </div>
  )
}
