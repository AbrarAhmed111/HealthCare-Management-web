'use client'
// App-wide realtime: joins the signed-in user's topics once, keeps the query
// cache fresh from live events and raises alerts (toast, sound, tab badge).
// Per-screen streams (one chat thread, booking slots) live in hooks/realtime.ts.
import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'
import { qk, useNotifications, useStaffNotifications } from '@/hooks/queries'
import { can, roleLabel, useSession } from '@/lib/auth/session'
import { chime } from '@/lib/realtime/chime'
import { isQuiet, useRealtime } from '@/lib/realtime/store'
import { join, type RtPayload, type RtStatus } from '@/lib/realtime/transport'
import type { KnowledgeDocument, Notification, Session, StaffNotification } from '@/types'

function topicsFor(s: Session): string[] {
  const t = [`me:${s.userId}`]
  if (s.kind === 'staff') {
    t.push('staff:all')
    if (can.handleConversations(s.role)) t.push('staff:desk')
    if (s.role === 'admin') t.push('staff:admin')
  }
  return t
}

/** Collects cache invalidations for a moment so a burst of events causes one refetch. */
function batcher(qc: QueryClient) {
  const keys = new Map<string, QueryKey>()
  let t: ReturnType<typeof setTimeout> | undefined
  return {
    add(...list: QueryKey[]) {
      list.forEach(k => keys.set(JSON.stringify(k), k))
      clearTimeout(t)
      t = setTimeout(() => {
        keys.forEach(k => qc.invalidateQueries({ queryKey: k }))
        keys.clear()
      }, 150)
    },
    stop: () => clearTimeout(t),
  }
}

const APPOINTMENT_KEYS: QueryKey[] = [['appointments'], ['slots'], ['availability'], ['next-available'], qk.overview]

export function RealtimeBridge() {
  const session = useSession(s => s.session)
  const hydrated = useSession(s => s.hydrated)
  const qc = useQueryClient()
  const router = useRouter()
  const routerRef = useRef(router)
  useEffect(() => {
    routerRef.current = router
  })

  const userId = session?.userId
  const kind = session?.kind
  const role = session?.kind === 'staff' ? session.role : undefined

  useEffect(() => {
    const s = useSession.getState().session
    if (!hydrated || !s || !s.userId) {
      useRealtime.getState().setStatus('offline')
      return
    }
    const inv = batcher(qc)
    const go = (href?: string) => href && routerRef.current.push(href)
    const statuses = new Map<string, RtStatus>()
    let wasLive = false

    const onStatus = (topic: string, st: RtStatus) => {
      statuses.set(topic, st)
      const all = [...statuses.values()]
      const next = all.some(x => x === 'error') ? 'offline' : all.length && all.every(x => x === 'joined') ? 'live' : 'connecting'
      const store = useRealtime.getState()
      if (next === store.status) return
      store.setStatus(next)
      // Back online after a gap: anything could have changed, so refresh what's on screen.
      if (next === 'live' && wasLive) qc.invalidateQueries({ refetchType: 'active' })
      if (next === 'live') wasLive = true
    }

    const handle = (event: string, p: RtPayload) => {
      const viewing = useRealtime.getState().viewing
      switch (event) {
        // ---------------------------------------------------------- personal
        case 'notification': {
          const n = p as Notification
          qc.setQueryData<Notification[]>(qk.notifications, l => (l?.some(x => x.id === n.id) ? l : [n, ...(l ?? [])]))
          inv.add(qk.notifications)
          if (isQuiet(n.kind)) return
          // A staff reply to the chat already on screen needs no toast.
          if (n.kind === 'staff_reply' && n.href?.includes(`c=${viewing}`)) return
          chime('soft')
          toast(n.title, { description: n.body, duration: 7000, action: n.href ? { label: 'View', onClick: () => go(n.href) } : undefined })
          return
        }
        case 'notifications_read':
          return inv.add(qk.notifications)
        case 'staff_notification': {
          const n = p as StaffNotification
          qc.setQueryData<StaffNotification[]>(qk.staffNotifications, l => (l?.some(x => x.id === n.id) ? l : [n, ...(l ?? [])]))
          inv.add(qk.staffNotifications)
          const loud = n.priority === 'urgent' || n.priority === 'high'
          chime(loud ? 'urgent' : 'soft')
          const show = loud ? toast.warning : toast
          show(n.title, { id: `sn-${n.id}`, description: n.body, duration: loud ? 15000 : 8000, action: n.href ? { label: 'Open', onClick: () => go(n.href) } : undefined })
          return
        }
        case 'staff_notifications_read':
          return inv.add(qk.staffNotifications)
        case 'account': {
          const cur = useSession.getState().session
          if (cur?.kind !== 'staff') return
          if (p.active === false) {
            toast.error('Your account was deactivated', { description: 'Contact a clinic administrator if this is a mistake.', duration: 10000 })
            useSession.getState().signOut().finally(() => routerRef.current.replace('/staff/login'))
          } else if (p.role && p.role !== cur.role) {
            useSession.getState().signIn({ ...cur, role: p.role })
            qc.invalidateQueries()
            toast.info(`Your role is now ${roleLabel[p.role as keyof typeof roleLabel] ?? p.role}`)
          }
          return
        }

        // ---------------------------------------------------------- chat
        case 'message': {
          const conv = String(p.conversationId)
          if (s.kind === 'patient') {
            inv.add(qk.conversations)
            if (conv !== viewing) inv.add(qk.messages(conv))
            return
          }
          inv.add(qk.inbox)
          if (conv !== viewing) inv.add(qk.messages(conv))
          // New words from a patient waiting for a person: nudge the desk.
          if (p.senderType === 'patient' && p.status === 'needs_human' && conv !== viewing) {
            chime('soft')
            toast(`${p.patientName ?? 'Patient'} sent a message`, {
              id: `msg-${conv}`,
              description: p.preview,
              duration: 8000,
              action: { label: 'Reply', onClick: () => go(`/staff/conversations?c=${conv}`) },
            })
          }
          return
        }
        case 'conversation':
          return s.kind === 'patient' ? inv.add(qk.conversations) : inv.add(qk.inbox, qk.handoffs, qk.overview)
        case 'handoff':
          return inv.add(qk.handoffs, qk.inbox, qk.overview)
        case 'handoff_note':
          return inv.add(qk.handoffNotes(String(p.handoffId)))

        // ---------------------------------------------------------- clinic data
        case 'appointment':
          return inv.add(...APPOINTMENT_KEYS)
        case 'schedule':
        case 'doctors':
          return inv.add(['schedule'], ['hours'], qk.doctors, ['slots'], ['availability'], ['next-available'], qk.overview)
        case 'patients':
          return inv.add(['patients'])
        case 'audit':
          return inv.add(qk.audit)
        case 'team':
          return inv.add(['team'], qk.staff)
        case 'system':
          return inv.add(qk.system)
        case 'document': {
          const d = p as Pick<KnowledgeDocument, 'id' | 'name' | 'status' | 'error'> & { op: string; oldStatus?: string }
          if (d.op === 'update') qc.setQueryData<KnowledgeDocument[]>(qk.documents, l => l?.map(x => (x.id === d.id ? { ...x, status: d.status, error: d.error ?? undefined } : x)))
          inv.add(qk.documents)
          if (d.op === 'update' && d.oldStatus !== d.status) {
            if (d.status === 'indexed') toast.success(`${d.name} is ready`, { description: 'The AI receptionist can now use it.' })
            if (d.status === 'failed') toast.error(`${d.name} could not be indexed`, { description: d.error ?? 'Try re-indexing it.' })
          }
          return
        }
      }
    }

    const handles = topicsFor(s).map(topic => join(topic, { onEvent: handle, onStatus: st => onStatus(topic, st) }))

    // The browser came back online: the socket reconnects, then catch-up runs via onStatus.
    const online = () => qc.invalidateQueries({ refetchType: 'active' })
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('online', online)
      handles.forEach(h => h.leave())
      inv.stop()
    }
  }, [hydrated, userId, kind, role, qc])

  if (!hydrated || !session) return null
  return session.kind === 'patient' ? <PatientTabBadge /> : <StaffTabBadge />
}

// ------------------------------------------------------------------ "(3) Page title" while there is unread news

function useTabBadge(count: number) {
  const pathname = usePathname()
  useEffect(() => {
    const apply = () => {
      const base = document.title.replace(/^\(\d+\+?\)\s/, '')
      document.title = count > 0 ? `(${count > 9 ? '9+' : count}) ${base}` : base
    }
    apply()
    // Next sets the title after navigation; re-apply once it has.
    const t = setTimeout(apply, 120)
    return () => clearTimeout(t)
  }, [count, pathname])
  useEffect(
    () => () => {
      document.title = document.title.replace(/^\(\d+\+?\)\s/, '')
    },
    [],
  )
}

function PatientTabBadge() {
  const { data } = useNotifications()
  useTabBadge(data?.filter(n => !n.read).length ?? 0)
  return null
}

function StaffTabBadge() {
  const { data } = useStaffNotifications()
  useTabBadge(data?.filter(n => !n.read).length ?? 0)
  return null
}
