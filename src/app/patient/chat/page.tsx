'use client'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence } from 'motion/react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Bot, CheckCircle2, MessageSquarePlus, ShieldAlert, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { MessageBubble, TypingBubble } from '@/components/chat/message-bubble'
import { Composer } from '@/components/chat/composer'
import { Skeleton } from '@/components/ui/primitives'
import { mergeMessages, qk, useConversations, useFastPrompts, useMessages } from '@/hooks/queries'
import { useConversationLive } from '@/hooks/realtime'
import { PeopleTyping, PresenceLine } from '@/components/realtime/live'
import { chatApi } from '@/lib/api/services'
import { fmt } from '@/lib/time'
import { cn, uid } from '@/lib/utils'
import type { Message } from '@/types'

const fallbackSuggestions = ['What are your opening hours?', 'Book a cardiologist this week', 'Kya Sunday ko clinic khula hai?', 'I want to talk to a person']

function ChatView() {
  const params = useSearchParams()
  const router = useRouter()
  const qc = useQueryClient()
  const active = params.get('c')
  const conversations = useConversations()
  const prompts = useFastPrompts()
  const suggestions = prompts.data?.prompts.map(p => p.prompt) ?? fallbackSuggestions
  const demo = prompts.data?.mode === 'mock'
  const current = conversations.data?.find(c => c.id === active)
  const live = useConversationLive(active)
  // Live stream first; poll only if it isn't connected and staff may reply.
  const messages = useMessages(active, current?.status === 'needs_human' && !live.joined)
  const [pending, setPending] = useState<Message | null>(null)
  const [typing, setTyping] = useState(false)
  const baseline = useRef<Set<string>>(new Set())
  const scroller = useRef<HTMLDivElement>(null)
  const list = messages.data ?? []
  // Messages that arrived live while the send request is still running.
  const fresh = pending ? list.filter(m => !baseline.current.has(m.id)) : []
  const echoed = !!pending && fresh.some(m => m.senderType === 'patient' && m.content === pending.content)
  const answered = fresh.some(m => m.senderType !== 'patient')

  const select = (id: string | null) => router.replace(id ? `/patient/chat?c=${id}` : '/patient/chat?new=1', { scroll: false })

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [messages.data?.length, pending, typing, live.typers.length])

  async function send(text: string) {
    const optimistic: Message = { id: uid(), conversationId: active ?? 'new', senderType: 'patient', content: text, createdAt: new Date().toISOString() }
    baseline.current = new Set(list.map(m => m.id))
    setPending(optimistic)
    const inHandoff = current?.status === 'needs_human'
    const t = setTimeout(() => !inHandoff && setTyping(true), 250)
    try {
      const res = await chatApi.send(active, text)
      if (!active) select(res.conversationId)
      qc.setQueryData<Message[]>(qk.messages(res.conversationId), old => mergeMessages(old, res.messages))
      qc.invalidateQueries({ queryKey: qk.conversations })
      if (res.handoff) toast.success('Your request was sent to clinic staff')
      if (res.error) toast.error(res.error)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Message not sent. Check your connection and try again.')
    } finally {
      clearTimeout(t)
      setPending(null)
      setTyping(false)
    }
  }

  const showThread = !!active || params.get('new') === '1'

  return (
    <div className="-mx-4 grid h-[calc(100dvh-4rem-4.5rem)] overflow-hidden bg-white sm:mx-0 md:h-[calc(100dvh-4rem-3rem)] md:grid-cols-[300px_1fr] md:rounded-3xl md:ring-1 md:ring-ink-200/70">
      {/* Conversation list */}
      <aside className={cn('flex min-h-0 flex-col border-r border-ink-100', showThread && 'hidden md:flex')}>
        <div className="flex items-center justify-between p-4">
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink-950">Messages</h1>
          <button onClick={() => select(null)} className="flex items-center gap-1.5 rounded-full bg-ink-950 px-3 py-1.5 text-xs font-semibold text-white active:scale-95" aria-label="New conversation">
            <MessageSquarePlus className="size-4" /> New
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {conversations.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="mx-2 mb-2 h-16" />)
          ) : conversations.data?.length ? (
            conversations.data.map(c => (
              <button
                key={c.id}
                onClick={() => select(c.id)}
                className={cn('mb-1 flex w-full flex-col rounded-xl px-3 py-3 text-left transition', c.id === active ? 'bg-brand-50' : 'hover:bg-ink-50')}
              >
                <span className="flex w-full items-center gap-2">
                  <span className="truncate text-sm font-semibold text-ink-950">{c.title}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-ink-400">{fmt.relative(c.updatedAt)}</span>
                </span>
                <span className="mt-0.5 flex w-full items-center gap-2">
                  <span className="truncate text-xs text-ink-500">{c.lastMessage?.content}</span>
                  {c.status === 'needs_human' && <span className="ml-auto shrink-0 rounded-full bg-sun-100 px-2 py-0.5 text-[10px] font-bold text-sun-600">With staff</span>}
                </span>
              </button>
            ))
          ) : (
            <p className="p-4 text-sm text-ink-500">No conversations yet. Start one to ask the clinic anything.</p>
          )}
        </div>
      </aside>

      {/* Thread */}
      <section className={cn('flex min-h-0 flex-col bg-paper/60', !showThread && 'hidden md:flex')}>
        <header className="flex items-center gap-3 border-b border-ink-100 bg-white px-4 py-3">
          <button onClick={() => router.replace('/patient/chat')} className="-ml-1 rounded-full p-1.5 text-ink-600 hover:bg-ink-100 md:hidden" aria-label="Back to conversations">
            <ArrowLeft className="size-5" />
          </button>
          {current?.status === 'needs_human' ? (
            <span className="flex size-9 items-center justify-center rounded-full bg-brand-600 text-white">
              <UsersRound className="size-4" />
            </span>
          ) : (
            <span className="flex size-9 items-center justify-center rounded-full bg-ink-950 text-sun-400">
              <Bot className="size-5" />
            </span>
          )}
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate font-semibold text-ink-950">
              {current?.status === 'needs_human' ? 'Clinic front desk' : 'AI receptionist'}
              {demo && current?.status !== 'needs_human' && (
                <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-ink-500 uppercase" title="Replies come from a demo assistant until the AI service is connected">
                  Demo
                </span>
              )}
            </p>
            {live.present.some(p => p.kind === 'staff') ? (
              <PresenceLine present={live.present} viewer="patient" />
            ) : (
              <p className="text-xs text-ink-500">{current?.status === 'needs_human' ? 'A staff member will reply here' : 'Answers clinic questions and books appointments'}</p>
            )}
          </div>
        </header>

        {current?.status === 'needs_human' && (
          <div className="flex items-center gap-2 border-b border-sun-100 bg-sun-50 px-4 py-2 text-xs font-medium text-sun-600">
            <UsersRound className="size-4 shrink-0" /> This chat is with our clinic team now. The AI receptionist is paused and staff will reply here.
          </div>
        )}
        {current?.status === 'resolved' && (
          <div className="flex items-center gap-2 border-b border-brand-100 bg-brand-50 px-4 py-2 text-xs font-medium text-brand-700">
            <CheckCircle2 className="size-4 shrink-0" /> Marked as resolved by the clinic. Send a message to continue with the AI receptionist.
          </div>
        )}
        <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-4 py-6 sm:px-6">
          {!active && !pending && (
            <div className="mx-auto max-w-md pt-6 text-center">
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-ink-950 text-sun-400">
                <Bot className="size-7" />
              </span>
              <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-ink-950">How can we help?</h2>
              <p className="mt-1 text-sm text-ink-500">Ask in English, Urdu or Roman Urdu. For anything the AI can’t handle, it will bring in our staff.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {suggestions.map(s => (
                  <button key={s} onClick={() => send(s)} className="rounded-full bg-white px-3.5 py-2 text-sm font-medium text-ink-800 ring-1 ring-ink-200 transition hover:ring-brand-400 active:scale-95">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {active && messages.isLoading && <Skeleton className="h-20 w-2/3 rounded-2xl" />}
          {list.map(m => (
            <MessageBubble key={m.id} msg={m} viewer="patient" />
          ))}
          {pending && !echoed && <MessageBubble msg={pending} viewer="patient" pending />}
          <AnimatePresence>{typing && !answered && <TypingBubble />}</AnimatePresence>
          <PeopleTyping typers={live.typers} viewer="patient" />
        </div>

        <div className="border-t border-ink-100 bg-white p-3 sm:p-4">
          <Composer onSend={send} busy={!!pending} onTyping={active ? live.typing : undefined} placeholder={current?.status === 'needs_human' ? 'Write to the clinic team' : 'Ask about timings, fees or appointments'} />
          <p className="mt-2 flex items-center gap-1.5 px-1 text-[11px] text-ink-400">
            <ShieldAlert className="size-3.5" /> Not for emergencies or medical advice. In an emergency call 1122.
          </p>
        </div>
      </section>
    </div>
  )
}

export default function PatientChatPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[70dvh] rounded-3xl" />}>
      <ChatView />
    </Suspense>
  )
}
