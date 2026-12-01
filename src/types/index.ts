// Shared domain types used by the UI and the /api/v1 routes. The database
// schema is in supabase/migrations; src/server/core.ts maps rows to these types.

export type UUID = string
export type ISODate = string // YYYY-MM-DD (clinic local date)
export type ISODateTime = string // UTC timestamp

export type AppointmentStatus = 'booked' | 'cancelled' | 'completed' | 'no_show'
export type BookingSource = 'ai' | 'patient_portal' | 'staff'
export type CalendarSyncStatus = 'synced' | 'pending' | 'failed' | 'disabled'
export type HandoffStatus = 'pending' | 'assigned' | 'in_progress' | 'resolved' | 'reopened'
export type HandoffPriority = 'low' | 'normal' | 'high' | 'urgent'
export type SenderType = 'patient' | 'ai' | 'staff' | 'system'
export type DocumentStatus = 'pending' | 'processing' | 'indexed' | 'failed'
export type StaffRole = 'admin' | 'receptionist' | 'schedule_manager' | 'doctor'
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0 = Sunday

export interface Service {
  id: UUID
  slug: string
  name: string
  summary: string
  description: string
  icon: string
  priceFrom?: number
  durationMin: number
  highlights: string[]
}

export interface Doctor {
  id: UUID
  slug: string
  name: string
  title: string
  specialty: string
  serviceIds: UUID[]
  bio: string
  education: string[]
  languages: string[]
  experienceYears: number
  consultationFee: number
  appointmentDuration: number // minutes
  rating: number
  reviews: number
  active: boolean
  accent: string // tailwind gradient classes for avatar
  photo?: string // framed portrait (jpg) or uploaded image (data URL)
  cutout?: string // transparent head-and-torso cutout, used on cards and profiles when present
  calendarConnected: boolean
}

export interface ScheduleWindow {
  id: UUID
  doctorId: UUID
  weekday: Weekday
  start: string // HH:mm clinic local
  end: string // HH:mm clinic local
}

export interface TimeOff {
  id: UUID
  doctorId: UUID | null // null = clinic-wide holiday
  kind: 'leave' | 'holiday' | 'block'
  startsAt: ISODateTime
  endsAt: ISODateTime
  reason?: string
}

export interface Patient {
  id: UUID
  fullName: string
  phone: string // E.164
  email?: string
  createdAt: ISODateTime
  preferences: { sms: boolean; email: boolean; whatsapp: boolean; language: 'en' | 'ur' }
}

export interface Appointment {
  id: UUID
  reference: string
  patientId: UUID
  doctorId: UUID
  serviceId?: UUID
  startsAt: ISODateTime
  endsAt: ISODateTime
  status: AppointmentStatus
  reason: string
  source: BookingSource
  calendarSync: CalendarSyncStatus
  createdAt: ISODateTime
  cancelledAt?: ISODateTime
  rescheduledFromId?: UUID
}

export interface Slot {
  startsAt: ISODateTime
  endsAt: ISODateTime
  label: string // e.g. "10:30 AM"
}

export interface Conversation {
  id: UUID
  patientId: UUID
  title: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
  status: 'open' | 'needs_human' | 'resolved'
  assignedStaffId?: UUID
}

export interface Message {
  id: UUID
  conversationId: UUID
  senderType: SenderType
  senderName?: string
  content: string
  createdAt: ISODateTime
}

export interface Handoff {
  id: UUID
  conversationId: UUID
  patientId: UUID
  reason: string
  priority: HandoffPriority
  status: HandoffStatus
  assignedStaffId?: UUID
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export interface HandoffNote {
  id: UUID
  handoffId: UUID
  staffId: UUID
  content: string
  createdAt: ISODateTime
}

export interface Notification {
  id: UUID
  patientId: UUID
  kind: 'booking' | 'cancellation' | 'reschedule' | 'schedule_change' | 'staff_reply' | 'admin'
  title: string
  body: string
  read: boolean
  createdAt: ISODateTime
  href?: string
}

/** In-app alert for one staff member (new handoff, online booking, contact message...). */
export interface StaffNotification {
  id: UUID
  kind: 'handoff' | 'handoff_assigned' | 'handoff_reopened' | 'booking' | 'cancellation' | 'reschedule' | 'contact' | 'system'
  priority: HandoffPriority
  title: string
  body: string
  href?: string
  read: boolean
  createdAt: ISODateTime
}

export interface KnowledgeDocument {
  id: UUID
  name: string
  sizeBytes: number
  sha256: string
  status: DocumentStatus
  error?: string
  uploadedBy: UUID
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export interface StaffMember {
  id: UUID
  fullName: string
  email: string
  role: StaffRole
  /** Set for doctor accounts: the doctor profile this login belongs to. */
  doctorId?: string
}

export interface AuditLog {
  id: UUID
  actorId: UUID
  actorName: string
  action: string
  entity: string
  summary: string
  createdAt: ISODateTime
}

export interface SystemEvent {
  id: UUID
  level: 'info' | 'warning' | 'error'
  source: 'calendar' | 'notifications' | 'api' | 'documents'
  message: string
  createdAt: ISODateTime
  retryable: boolean
}

export interface FAQ {
  id: UUID
  category: 'Appointments' | 'Visits' | 'Billing' | 'Services' | 'Account'
  question: string
  answer: string
}

export type Session =
  | { kind: 'patient'; userId: UUID; patientId: UUID; name: string; phone: string }
  | { kind: 'staff'; userId: UUID; staffId: UUID; name: string; email: string; role: StaffRole; doctorId?: string }

// Chat contract (documents/web-plan.md §12.1)
export interface ChatSendRequest {
  conversationId: UUID | null
  message: string
}
export interface ChatSendResponse {
  conversationId: UUID
  messages: Message[]
  handoff: { id: UUID; status: HandoffStatus } | null
  error: string | null
}
