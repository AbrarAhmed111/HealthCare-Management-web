'use client'
// Client realtime state: connection status, what the user is looking at (to
// avoid alerting about things already on screen), sound preference and which
// conversations a staff member has seen.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type LiveStatus = 'connecting' | 'live' | 'offline'

interface RealtimeState {
  status: LiveStatus
  /** Conversation currently open on screen, if any. */
  viewing: string | null
  muted: boolean
  /** Staff: conversation id -> ISO time of the last message they saw. */
  seen: Record<string, string>
  setStatus: (s: LiveStatus) => void
  setViewing: (id: string | null) => void
  toggleMuted: () => void
  markSeen: (id: string, at?: string) => void
}

export const useRealtime = create<RealtimeState>()(
  persist(
    set => ({
      status: 'connecting',
      viewing: null,
      muted: false,
      seen: {},
      setStatus: status => set({ status }),
      setViewing: viewing => set({ viewing }),
      toggleMuted: () => set(s => ({ muted: !s.muted })),
      markSeen: (id, at = new Date().toISOString()) =>
        set(s => {
          if (s.seen[id] && s.seen[id] >= at) return s
          // Keep the map small: the 300 most recent entries are plenty.
          const entries = Object.entries({ ...s.seen, [id]: at })
            .sort((a, b) => b[1].localeCompare(a[1]))
            .slice(0, 300)
          return { seen: Object.fromEntries(entries) }
        }),
    }),
    { name: 'aster.realtime', partialize: s => ({ muted: s.muted, seen: s.seen }) },
  ),
)

/** Poll only while the live connection is down. */
export function useLivePoll(ms: number) {
  return useRealtime(s => (s.status === 'live' ? false : ms))
}

// ------------------------------------------------------------------ own-action echo suppression
// A booking made in this tab also produces a "booking confirmed" notification.
// The page already confirms it, so the live toast is skipped for a few seconds.
const quiet = new Map<string, number>()
export function quietFor(kind: string, ms = 8000) {
  quiet.set(kind, Date.now() + ms)
}
export function isQuiet(kind: string) {
  const until = quiet.get(kind)
  return !!until && until > Date.now()
}
