'use client'
// Client session store. In mock mode the session is a demo identity stored in
// localStorage plus a lightweight cookie that `proxy.ts` reads for optimistic
// route protection. In live mode Supabase Auth owns the session; the /api/v1
// routes verify the Supabase token on every request (never trust this cookie for data access).
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Session, StaffRole } from '@/types'

export const SESSION_COOKIE = 'aster_session'

function writeCookie(session: Session | null) {
  if (typeof document === 'undefined') return
  if (!session) {
    document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
    return
  }
  const value = session.kind === 'patient' ? 'patient' : `staff:${session.role}`
  document.cookie = `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${60 * 60 * 24 * 7}; SameSite=Lax`
}

interface SessionState {
  session: Session | null
  hydrated: boolean
  signIn: (s: Session) => void
  signOut: () => Promise<void>
  update: (patch: Partial<{ name: string; phone: string }>) => void
}

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      session: null,
      hydrated: false,
      signIn: session => {
        writeCookie(session)
        set({ session })
      },
      signOut: async () => {
        try {
          const { getSupabaseBrowser } = await import('@/lib/supabase/client')
          await getSupabaseBrowser()?.auth.signOut()
        } catch {
          /* ignore */
        }
        writeCookie(null)
        set({ session: null })
      },
      update: patch => {
        const s = get().session
        if (!s) return
        set({ session: { ...s, ...patch } as Session })
      },
    }),
    {
      name: 'aster.session',
      partialize: s => ({ session: s.session }),
      onRehydrateStorage: () => state => {
        if (state) {
          writeCookie(state.session)
          state.hydrated = true
        }
        useSession.setState({ hydrated: true })
      },
    },
  ),
)

export const can = {
  manageAppointments: (r: StaffRole) => r === 'admin' || r === 'receptionist',
  manageSchedules: (r: StaffRole) => r === 'admin' || r === 'schedule_manager',
  manageDoctors: (r: StaffRole) => r === 'admin',
  managePatients: (r: StaffRole) => r === 'admin' || r === 'receptionist',
  handleConversations: (r: StaffRole) => r === 'admin' || r === 'receptionist',
  manageDocuments: (r: StaffRole) => r === 'admin',
  viewSystem: (r: StaffRole) => r === 'admin',
}

export const roleLabel: Record<StaffRole, string> = {
  admin: 'Clinic Administrator',
  receptionist: 'Receptionist',
  schedule_manager: 'Schedule Manager',
}
