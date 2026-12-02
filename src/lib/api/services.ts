'use client'
// Service layer used by every page: thin client for this app's API under /api/v1
// (implemented in src/server). Auth goes through Supabase.
import { ApiError, apiFetch } from './client'
import type { Overview } from '@/lib/overview'
import type {
  Appointment,
  AppointmentStatus,
  AuditLog,
  ChatSendResponse,
  Conversation,
  Doctor,
  Handoff,
  HandoffPriority,
  HandoffStatus,
  ISODate,
  KnowledgeDocument,
  Message,
  Notification,
  Patient,
  ScheduleWindow,
  Session,
  Slot,
  StaffMember,
  StaffNotification,
  StaffRole,
  SystemEvent,
  TimeOff,
} from '@/types'

const staffSession = (s: StaffMember): Session => ({
  kind: 'staff',
  userId: s.id,
  staffId: s.id,
  name: s.fullName,
  email: s.email,
  role: s.role,
  doctorId: s.doctorId,
})

export type DoctorInput = Pick<
  Doctor,
  | 'name'
  | 'title'
  | 'specialty'
  | 'bio'
  | 'consultationFee'
  | 'appointmentDuration'
  | 'experienceYears'
  | 'languages'
  | 'serviceIds'
> & {
  photo?: string
  education?: string[]
}

export type AppointmentView = Appointment & {
  doctor: Doctor
  patient?: Pick<Patient, 'id' | 'fullName' | 'phone'>
}

// ---------------------------------------------------------------- auth

export const authApi = {
  /** Step 1: send OTP to phone (E.164). */
  async requestOtp(phone: string) {
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const sb = getSupabaseBrowser()
    if (!sb) throw new ApiError('Supabase is not configured yet.')
    const { error } = await sb.auth.signInWithOtp({ phone })
    if (error) throw new ApiError(error.message)
    return { sent: true }
  },
  /** Step 2: verify OTP. Returns the session and whether the profile still needs a name. */
  async verifyOtp(
    phone: string,
    code: string,
    fullName?: string,
  ): Promise<{ session: Session; isNew: boolean }> {
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const sb = getSupabaseBrowser()
    if (!sb) throw new ApiError('Supabase is not configured yet.')
    const { data, error } = await sb.auth.verifyOtp({ phone, token: code, type: 'sms' })
    if (error || !data.user) throw new ApiError(error?.message ?? 'Invalid code.')
    const me = await apiFetch<{ patient: Patient | null; staff: unknown }>('/auth/me')
    if (me.staff) {
      await sb.auth.signOut()
      throw new ApiError(
        'This number belongs to a staff account. Use the staff sign-in.',
        403,
      )
    }
    let patient = me.patient
    if (!patient && fullName)
      patient = await apiFetch<Patient>('/patients/me', {
        method: 'POST',
        json: { fullName },
      })
    return {
      session: {
        kind: 'patient',
        userId: data.user.id,
        patientId: patient?.id ?? '',
        name: patient?.fullName ?? '',
        phone,
      },
      isNew: !patient,
    }
  },
  /** After OTP verification for a brand-new phone: create the patient profile. */
  async completeProfile(
    phone: string,
    _code: string,
    fullName: string,
  ): Promise<Session> {
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const user = (await getSupabaseBrowser()?.auth.getUser())?.data.user
    const p = await apiFetch<Patient>('/patients/me', {
      method: 'POST',
      json: { fullName },
    })
    return {
      kind: 'patient',
      userId: user?.id ?? p.id,
      patientId: p.id,
      name: p.fullName,
      phone,
    }
  },
  /** Live only: email a password-reset link that opens /staff/set-password. */
  async sendStaffReset(email: string) {
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const sb = getSupabaseBrowser()
    if (!sb) throw new ApiError('Supabase is not configured yet.')
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/staff/set-password`,
    })
    if (error) throw new ApiError(error.message)
  },
  /**
   * Live only: finish an invite or reset link. Reads the session the link carries,
   * sets the new password and returns the staff session.
   */
  async completeStaffPassword(password: string): Promise<Session> {
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const sb = getSupabaseBrowser()
    if (!sb) throw new ApiError('Supabase is not configured yet.')
    if (password.length < 8) throw new ApiError('Use at least 8 characters.')
    const { data, error } = await sb.auth.updateUser({ password })
    if (error || !data.user)
      throw new ApiError(
        error?.message ??
          'This link has expired. Ask an administrator to send a new one.',
      )
    const me = await apiFetch<{ staff: StaffMember | null }>('/auth/me')
    if (!me.staff) throw new ApiError('This account does not have staff access.', 403)
    return staffSession(me.staff)
  },
  async staffSignIn(email: string, password: string): Promise<Session> {
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const sb = getSupabaseBrowser()
    if (!sb) throw new ApiError('Supabase is not configured yet.')
    const { error } = await sb.auth.signInWithPassword({ email, password })
    if (error) throw new ApiError(error.message)
    const me = await apiFetch<{ staff: StaffMember | null }>('/auth/me').catch(
      async e => {
        await sb.auth.signOut()
        throw e
      },
    )
    if (!me.staff) {
      await sb.auth.signOut()
      throw new ApiError('This account does not have staff access.', 403)
    }
    return staffSession(me.staff)
  },
}

// ---------------------------------------------------------------- doctors & availability

export const doctorsApi = {
  async list(): Promise<Doctor[]> {
    return apiFetch('/doctors')
  },
  /** Public weekly hours for a doctor's profile page. */
  async hours(doctorId: string): Promise<ScheduleWindow[]> {
    return apiFetch(`/doctors/${doctorId}/hours`)
  },
  async slots(
    doctorId: string,
    date: ISODate,
    ignoreAppointmentId?: string,
  ): Promise<Slot[]> {
    return apiFetch(
      `/doctors/${doctorId}/slots?date=${date}${ignoreAppointmentId ? `&ignore=${ignoreAppointmentId}` : ''}`,
    )
  },
  /** Open-slot counts for the next N days: powers the date strip. */
  async availabilitySummary(
    doctorId: string,
    days = 14,
  ): Promise<{ date: ISODate; count: number }[]> {
    return apiFetch(`/doctors/${doctorId}/availability?days=${days}`)
  },
  async nextAvailable(doctorId: string) {
    return apiFetch<{ date: ISODate; slot: Slot; count: number } | null>(
      `/doctors/${doctorId}/next-available`,
    )
  },
  async create(input: DoctorInput): Promise<Doctor> {
    return apiFetch('/doctors', { method: 'POST', json: input })
  },
  async edit(doctorId: string, input: Partial<DoctorInput>) {
    return apiFetch(`/doctors/${doctorId}`, { method: 'PATCH', json: input })
  },
  async update(
    doctorId: string,
    patch: {
      active?: boolean
      appointmentDuration?: number
      calendarConnected?: boolean
    },
  ) {
    return apiFetch(`/doctors/${doctorId}`, { method: 'PATCH', json: patch })
  },
}

// ---------------------------------------------------------------- appointments

export interface BookInput {
  doctorId: string
  startsAt: string
  reason: string
  patientId?: string // staff booking on behalf of a patient
}

export const appointmentsApi = {
  async mine(): Promise<AppointmentView[]> {
    return apiFetch('/appointments/me')
  },
  async get(id: string): Promise<AppointmentView> {
    return apiFetch(`/appointments/${id}`)
  },
  async book(input: BookInput): Promise<AppointmentView> {
    return apiFetch('/appointments', { method: 'POST', json: input })
  },
  async cancel(id: string): Promise<AppointmentView> {
    return apiFetch(`/appointments/${id}/cancel`, { method: 'POST' })
  },
  /** Books the new slot first; cancels the old one only after success. */
  async reschedule(id: string, newStartsAt: string): Promise<AppointmentView> {
    return apiFetch(`/appointments/${id}/reschedule`, {
      method: 'POST',
      json: { startsAt: newStartsAt },
    })
  },
  async setStatus(
    id: string,
    status: Extract<AppointmentStatus, 'completed' | 'no_show'>,
  ) {
    return apiFetch(`/appointments/${id}/status`, { method: 'POST', json: { status } })
  },
  async all(): Promise<AppointmentView[]> {
    return apiFetch('/appointments')
  },
  async retrySync(id: string) {
    return apiFetch(`/appointments/${id}/calendar-sync`, { method: 'POST' })
  },
}

// ---------------------------------------------------------------- patients

export const patientsApi = {
  async me(): Promise<Patient> {
    return apiFetch('/patients/me')
  },
  async updateMe(
    patch: Partial<Pick<Patient, 'fullName' | 'email' | 'preferences'>>,
  ): Promise<Patient> {
    return apiFetch('/patients/me', { method: 'PATCH', json: patch })
  },
  async list(): Promise<(Patient & { appointmentCount: number; lastVisit?: string })[]> {
    return apiFetch('/patients')
  },
  async get(id: string) {
    return apiFetch<{
      patient: Patient
      appointments: AppointmentView[]
      conversations: Conversation[]
    }>(`/patients/${id}`)
  },
  /** Staff registers a walk-in / phone patient. Phone must be unique. */
  async create(input: {
    fullName: string
    phone: string
    email?: string
  }): Promise<Patient> {
    return apiFetch('/patients', { method: 'POST', json: input })
  },
  async updateContact(id: string, patch: Partial<Pick<Patient, 'email' | 'fullName'>>) {
    return apiFetch(`/patients/${id}`, { method: 'PATCH', json: patch })
  },
}

// ---------------------------------------------------------------- notifications

export const notificationsApi = {
  async mine(): Promise<Notification[]> {
    return apiFetch('/notifications/me')
  },
  async markRead(ids: string[] | 'all') {
    return apiFetch('/notifications/me/read', { method: 'POST', json: { ids } })
  },
}

// ---------------------------------------------------------------- conversations & chat

export type ConversationView = Conversation & {
  patientName?: string
  lastMessage?: Message
  handoff?: Handoff
  unread?: number
}

export const chatApi = {
  async conversations(): Promise<ConversationView[]> {
    return apiFetch('/conversations/me')
  },
  async messages(conversationId: string): Promise<Message[]> {
    return apiFetch(`/conversations/${conversationId}/messages`)
  },
  /** Contract §12.1: persist patient message, call AI (unless in handoff), persist reply. */
  async send(conversationId: string | null, message: string): Promise<ChatSendResponse> {
    return apiFetch('/chat/messages', {
      method: 'POST',
      json: { conversationId, message },
    })
  },
  /** Suggestion chips, and whether replies come from the LLM or the dummy assistant. */
  async fastPrompts(): Promise<FastPromptsResponse> {
    return apiFetch('/chat/fast-prompts')
  },
}

export interface FastPromptsResponse {
  mode: 'llm' | 'mock'
  prompts: { label: string; prompt: string; category: string }[]
}

// ---------------------------------------------------------------- staff: conversations & handoffs

export type HandoffView = Handoff & {
  patientName: string
  patientPhone: string
  assigneeName?: string
  conversation?: Conversation
}

export const staffInboxApi = {
  async conversations(): Promise<ConversationView[]> {
    return apiFetch('/conversations')
  },
  async reply(conversationId: string, content: string) {
    return apiFetch(`/conversations/${conversationId}/replies`, {
      method: 'POST',
      json: { content },
    })
  },
  async resolveConversation(conversationId: string) {
    return apiFetch(`/conversations/${conversationId}/resolve`, { method: 'POST' })
  },
  async handoffs(): Promise<HandoffView[]> {
    return apiFetch('/handoffs')
  },
  async notes(handoffId: string) {
    return apiFetch<
      { id: string; content: string; staffName: string; createdAt: string }[]
    >(`/handoffs/${handoffId}/notes`)
  },
  async addNote(handoffId: string, content: string) {
    return apiFetch(`/handoffs/${handoffId}/notes`, { method: 'POST', json: { content } })
  },
  async updateHandoff(
    handoffId: string,
    patch: {
      status?: HandoffStatus
      assignedStaffId?: string
      priority?: HandoffPriority
    },
  ) {
    return apiFetch(`/handoffs/${handoffId}`, { method: 'PATCH', json: patch })
  },
  async staff() {
    return apiFetch<{ id: string; fullName: string; role: StaffRole }[]>('/staff')
  },
}

// ---------------------------------------------------------------- staff notifications

export const staffNotificationsApi = {
  async mine(): Promise<StaffNotification[]> {
    return apiFetch('/staff-notifications/me')
  },
  async markRead(ids: string[] | 'all') {
    return apiFetch('/staff-notifications/me/read', { method: 'POST', json: { ids } })
  },
}

// ---------------------------------------------------------------- team (staff accounts)

export type TeamMember = StaffMember & { active: boolean }

export const teamApi = {
  async list(): Promise<TeamMember[]> {
    return apiFetch('/staff?include_inactive=true')
  },
  async invite(input: { fullName: string; email: string; role: StaffRole }) {
    return apiFetch('/staff/invitations', { method: 'POST', json: input })
  },
  async setRole(id: string, role: StaffRole) {
    return apiFetch(`/staff/${id}`, { method: 'PATCH', json: { role } })
  },
  async setActive(id: string, active: boolean) {
    return apiFetch(`/staff/${id}`, { method: 'PATCH', json: { active } })
  },
}

// ---------------------------------------------------------------- schedules

export const schedulesApi = {
  async get(
    doctorId: string,
  ): Promise<{ windows: ScheduleWindow[]; timeOff: TimeOff[] }> {
    return apiFetch(`/doctors/${doctorId}/schedule`)
  },
  /** Dry run: which booked appointments would a change affect? */
  async preview(
    doctorId: string,
    change: {
      windows?: ScheduleWindow[]
      timeOff?: Pick<TimeOff, 'startsAt' | 'endsAt'>[]
    },
  ): Promise<AppointmentView[]> {
    return apiFetch(`/doctors/${doctorId}/schedule/preview`, {
      method: 'POST',
      json: change,
    })
  },
  /** Apply a confirmed change. `cancelIds` are affected bookings staff chose to cancel; others are kept. */
  async saveWindows(
    doctorId: string,
    windows: ScheduleWindow[],
    decisions: { cancelIds: string[] },
  ) {
    return apiFetch(`/doctors/${doctorId}/schedule`, {
      method: 'PUT',
      json: { windows, ...decisions },
    })
  },
  async addTimeOff(t: Omit<TimeOff, 'id'>, decisions: { cancelIds: string[] }) {
    return apiFetch('/time-off', { method: 'POST', json: { ...t, ...decisions } })
  },
  async deleteTimeOff(id: string) {
    return apiFetch(`/time-off/${id}`, { method: 'DELETE' })
  },
}

// ---------------------------------------------------------------- documents

export const documentsApi = {
  async list(): Promise<KnowledgeDocument[]> {
    return apiFetch('/documents')
  },
  async upload(file: File): Promise<KnowledgeDocument> {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))
      throw new ApiError('Only PDF files are supported.')
    if (file.size > 20 * 1024 * 1024)
      throw new ApiError('Files must be 20 MB or smaller.')
    const buf = await file.arrayBuffer()
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
    const form = new FormData()
    form.append('file', file)
    form.append('sha256', hash)
    return apiFetch('/documents', { method: 'POST', body: form })
  },
  async remove(id: string) {
    return apiFetch(`/documents/${id}`, { method: 'DELETE' })
  },
  async reindex(id: string) {
    return apiFetch(`/documents/${id}/reindex`, { method: 'POST' })
  },
}

// ---------------------------------------------------------------- dashboard & system

export const dashboardApi = {
  async overview() {
    return apiFetch<Overview>('/dashboard/overview')
  },
  async audit() {
    return apiFetch<AuditLog[]>('/audit-logs')
  },
  async systemEvents() {
    return apiFetch<SystemEvent[]>('/system/events')
  },
  async retryEvent(id: string) {
    return apiFetch(`/system/events/${id}/retry`, { method: 'POST' })
  },
}
