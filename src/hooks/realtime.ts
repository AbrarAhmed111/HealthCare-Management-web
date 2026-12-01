'use client'
// Per-screen realtime hooks. App-wide events (notifications, inbox, handoffs,
// appointments...) are handled once in components/realtime/realtime-bridge.tsx.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { mergeMessages, qk } from '@/hooks/queries'
import { useSession } from '@/lib/auth/session'
import { join, type PresenceMeta, type RtHandle } from '@/lib/realtime/transport'
import { useRealtime } from '@/lib/realtime/store'
import type { Message } from '@/types'

export type Typer = { key: string; kind: 'patient' | 'staff'; name: string }

const TYPING_TTL = 4_000
const TYPING_THROTTLE = 1_800

/**
 * Live chat thread: new messages land in the cache the moment they are stored,
 * plus typing indicators and who else has the conversation open.
 * `joined` is false until the server stream is connected (callers poll until then).
 */
export function useConversationLive(conversationId: string | null | undefined) {
  const qc = useQueryClient()
  const session = useSession(s => s.session)
  const setViewing = useRealtime(s => s.setViewing)
  const [joined, setJoined] = useState(false)
  const [typers, setTypers] = useState<Typer[]>([])
  const [present, setPresent] = useState<PresenceMeta[]>([])
  const typingChannel = useRef<RtHandle | null>(null)
  const lastSent = useRef(0)
  const expiry = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const me: PresenceMeta | null = session
    ? { key: `${session.kind}:${session.userId}`, kind: session.kind, name: session.kind === 'staff' ? session.name : session.name || 'Patient' }
    : null
  const meKey = me?.key
  const meName = me?.name
  const meKind = me?.kind

  useEffect(() => {
    if (!conversationId || conversationId === 'new' || !meKey || !meKind) return
    setViewing(conversationId)
    setJoined(false)
    setTypers([])
    setPresent([])
    const timers = expiry.current
    const stopTyping = (key: string) => {
      clearTimeout(timers.get(key))
      timers.delete(key)
      setTypers(t => t.filter(x => x.key !== key))
    }

    const messages = join(`conversation:${conversationId}`, {
      onStatus: s => setJoined(s === 'joined'),
      onEvent: (event, payload) => {
        if (event !== 'message') return
        const m = payload as Message
        qc.setQueryData<Message[]>(qk.messages(conversationId), old => mergeMessages(old, [m]))
        // A message from someone ends their typing indicator.
        const kind = m.senderType === 'staff' || m.senderType === 'patient' ? m.senderType : null
        if (kind) setTypers(t => t.filter(x => x.kind !== kind))
      },
    })

    const self: PresenceMeta = { key: meKey, kind: meKind, name: meName ?? '' }
    typingChannel.current = join(`typing:${conversationId}`, {
      presence: { me: self, onSync: setPresent },
      onEvent: (event, p) => {
        if (event !== 'typing' || p.key === meKey) return
        if (!p.typing) return stopTyping(p.key)
        setTypers(t => (t.some(x => x.key === p.key) ? t : [...t, { key: p.key, kind: p.kind, name: p.name }]))
        clearTimeout(timers.get(p.key))
        timers.set(p.key, setTimeout(() => stopTyping(p.key), TYPING_TTL))
      },
    })

    return () => {
      messages.leave()
      typingChannel.current?.send('typing', { key: meKey, typing: false })
      typingChannel.current?.leave()
      typingChannel.current = null
      timers.forEach(clearTimeout)
      timers.clear()
      if (useRealtime.getState().viewing === conversationId) setViewing(null)
    }
  }, [conversationId, meKey, meKind, meName, qc, setViewing])

  /** Call on every keystroke; sends at most one "typing" ping every ~2s. */
  const typing = useCallback(
    (active = true) => {
      const ch = typingChannel.current
      if (!ch || !meKey) return
      const now = Date.now()
      if (active && now - lastSent.current < TYPING_THROTTLE) return
      lastSent.current = active ? now : 0
      ch.send('typing', { key: meKey, kind: meKind, name: meName, typing: active })
    },
    [meKey, meKind, meName],
  )

  return { joined, typers, present, typing }
}

// One shared public channel, however many slot pickers are on screen.
type SlotsListener = (event: string, p: { doctorId?: string; startsAt?: string }) => void
const slotListeners = new Set<SlotsListener>()
let slotChannel: RtHandle | null = null

function listenSlots(fn: SlotsListener) {
  slotListeners.add(fn)
  slotChannel ??= join('availability', { public: true, onEvent: (event, p) => slotListeners.forEach(l => l(event, p)) })
  return () => {
    slotListeners.delete(fn)
    if (!slotListeners.size) {
      slotChannel?.leave()
      slotChannel = null
    }
  }
}

/**
 * Booking screens: refresh slots the moment someone books, cancels or the
 * clinic changes hours (public topic, no patient data).
 */
export function useAvailabilityLive(enabled = true) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!enabled) return
    let t: ReturnType<typeof setTimeout> | undefined
    const pending = new Set<string>()
    const stop = listenSlots((event, p) => {
      // doctorId '' = everything (schedule or doctor changes)
      pending.add(event === 'slots' && p.doctorId ? p.doctorId : '')
      clearTimeout(t)
      t = setTimeout(() => {
        const all = pending.has('')
        for (const key of ['slots', 'availability', 'next-available']) {
          if (all) qc.invalidateQueries({ queryKey: [key] })
          else pending.forEach(id => qc.invalidateQueries({ queryKey: [key, id] }))
        }
        if (all) {
          qc.invalidateQueries({ queryKey: ['hours'] })
          qc.invalidateQueries({ queryKey: qk.doctors })
        }
        pending.clear()
      }, 120)
    })
    return () => {
      clearTimeout(t)
      stop()
    }
  }, [qc, enabled])
}
