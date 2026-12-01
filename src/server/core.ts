import 'server-only'
// Server core for the /api/v1 routes: Supabase admin client, caller identity,
// permission guards, audit/notification helpers and row <-> type mappers.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { ApiError } from '@/lib/api/client'
import type {
  Appointment,
  AuditLog,
  Conversation,
  Doctor,
  Handoff,
  KnowledgeDocument,
  Message,
  Notification,
  StaffNotification,
  Patient,
  ScheduleWindow,
  StaffMember,
  StaffRole,
  SystemEvent,
  TimeOff,
  Weekday,
} from '@/types'

// ------------------------------------------------------------------ client

/* eslint-disable @typescript-eslint/no-explicit-any */
// Untyped schema: rows are mapped explicitly by the to* functions below.
type Db = SupabaseClient<any, 'public', 'public', any, any>
let admin: Db | null = null

/** Service-role client. Server only: never import this from client code. */
export function db(): Db {
  if (admin) return admin
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!url || !key) throw new ApiError('The server is not connected to Supabase yet.', 503, 'not_configured')
  admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return admin
}

/** Unwraps a Supabase result, turning database errors into API errors. */
// Rows are untyped here and typed by the to* mappers. `Data` lets one helper
// serve single-row and list queries.
type Data = Record<string, any>[] & Record<string, any>
export function must(res: { data: unknown; error: { message: string; code?: string } | null }, notFound?: string): Data {
  if (res.error) {
    if (res.error.code === '23P01') throw new ApiError('Sorry, that time was just taken. Please pick another slot.', 409, 'slot_taken')
    if (res.error.code === '23505') throw new ApiError('That record already exists.', 409, 'conflict')
    if (res.error.code === 'PGRST116' && notFound) throw new ApiError(notFound, 404)
    console.error('[api] database error', res.error)
    throw new ApiError('Something went wrong on our side. Please try again.', 500)
  }
  if (res.data === null && notFound) throw new ApiError(notFound, 404)
  return res.data as Data
}

// ------------------------------------------------------------------ identity

export type Actor =
  | { kind: 'patient'; userId: string; patientId: string; name: string; phone: string }
  | { kind: 'staff'; userId: string; staffId: string; name: string; email: string; role: StaffRole; doctorId?: string }
  | { kind: 'user'; userId: string; phone?: string; email?: string } // signed in, no profile yet

export async function getActor(req: Request): Promise<Actor | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await db().auth.getUser(token)
  if (error || !data.user) return null
  const user = data.user

  const staff = (await db().from('staff').select('*').eq('id', user.id).maybeSingle()).data
  if (staff) {
    if (!staff.active) throw new ApiError('This account has been deactivated. Contact a clinic administrator.', 403, 'inactive')
    return { kind: 'staff', userId: user.id, staffId: staff.id, name: staff.full_name, email: staff.email, role: staff.role, doctorId: staff.doctor_id ?? undefined }
  }

  let patient = (await db().from('patients').select('*').eq('user_id', user.id).maybeSingle()).data
  // Link a front-desk record to the account on first sign-in with the same phone.
  if (!patient && user.phone) {
    const phone = user.phone.startsWith('+') ? user.phone : `+${user.phone}`
    patient = (await db().from('patients').update({ user_id: user.id }).eq('phone', phone).is('user_id', null).select().maybeSingle()).data
  }
  if (patient) return { kind: 'patient', userId: user.id, patientId: patient.id, name: patient.full_name, phone: patient.phone }
  return { kind: 'user', userId: user.id, phone: user.phone ? (user.phone.startsWith('+') ? user.phone : `+${user.phone}`) : undefined, email: user.email }
}

export const isAdmin = (r: StaffRole) => r === 'admin'
export const isFrontDesk = (r: StaffRole) => r === 'admin' || r === 'receptionist'
export const isScheduler = (r: StaffRole) => r === 'admin' || r === 'schedule_manager'
export const notDoctor = (r: StaffRole) => r !== 'doctor'

type StaffActor = Extract<Actor, { kind: 'staff' }>
/** Doctor accounts only see and change rows for their own doctor profile. */
export const ownsDoctor = (s: StaffActor, doctorId: string | null | undefined) => s.role === 'doctor' && !!s.doctorId && s.doctorId === doctorId

/** Schedulers manage every doctor's schedule; a doctor manages only their own. */
export function requireScheduleAccess(a: Actor | null, doctorId: string | null | undefined) {
  const s = requireStaff(a)
  if (isScheduler(s.role) || ownsDoctor(s, doctorId)) return s
  throw new ApiError('You do not have permission to do that.', 403)
}

export function requireActor(a: Actor | null) {
  if (!a) throw new ApiError('Please sign in to continue.', 401)
  return a
}
export function requirePatient(a: Actor | null) {
  const s = requireActor(a)
  if (s.kind !== 'patient') throw new ApiError('Patients only.', 403)
  return s
}
export function requireStaff(a: Actor | null, check?: (r: StaffRole) => boolean) {
  const s = requireActor(a)
  if (s.kind !== 'staff') throw new ApiError('Staff only.', 403)
  if (check && !check(s.role)) throw new ApiError('You do not have permission to do that.', 403)
  return s
}

// ------------------------------------------------------------------ side effects

export async function audit(a: Actor | null, action: string, entity: string, summary: string) {
  const actor = a && a.kind === 'staff' ? a : null
  await db()
    .from('audit_logs')
    .insert({ actor_id: actor?.staffId ?? 'system', actor_name: actor?.name ?? 'System', action, entity, summary })
}

export async function notify(patientId: string, n: Pick<Notification, 'kind' | 'title' | 'body' | 'href'>) {
  await db().from('notifications').insert({ patient_id: patientId, kind: n.kind, title: n.title, body: n.body, href: n.href ?? null })
}

type StaffAlert = Pick<StaffNotification, 'kind' | 'title' | 'body' | 'href'> & { priority?: StaffNotification['priority'] }

/**
 * In-app alert for staff (database trigger pushes it live). Goes to every active
 * member with one of `roles`, or to one `staffId`; `except` skips whoever caused it.
 * Alerts are best effort: a failure is logged and never fails the request.
 */
export async function notifyStaff(n: StaffAlert, to: { roles?: StaffRole[]; staffId?: string; except?: string } = {}) {
  const { error } = await db().rpc('notify_staff', {
    p_kind: n.kind,
    p_title: n.title,
    p_body: n.body,
    p_href: n.href ?? null,
    p_priority: n.priority ?? 'normal',
    p_roles: to.roles ?? ['admin', 'receptionist'],
    p_staff_id: to.staffId ?? null,
    p_except: to.except ?? null,
  })
  if (error) console.error('[api] staff alert failed', error)
}

/** Staff alert for the doctor whose calendar changed (doctor logins only). */
export async function notifyDoctor(doctorId: string, n: StaffAlert, except?: string) {
  const { data } = await db().from('staff').select('id').eq('doctor_id', doctorId).eq('active', true).maybeSingle()
  if (data && data.id !== except) await notifyStaff(n, { staffId: data.id })
}

// ------------------------------------------------------------------ mappers

type Row = Record<string, any>
const opt = <T,>(v: T | null | undefined) => (v === null ? undefined : v)

export const toDoctor = (r: Row): Doctor => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  title: r.title,
  specialty: r.specialty,
  serviceIds: r.service_ids ?? [],
  bio: r.bio,
  education: r.education ?? [],
  languages: r.languages ?? [],
  experienceYears: r.experience_years,
  consultationFee: r.consultation_fee,
  appointmentDuration: r.appointment_duration,
  rating: Number(r.rating),
  reviews: r.reviews,
  active: r.active,
  accent: r.accent,
  photo: opt(r.photo),
  cutout: opt(r.cutout),
  calendarConnected: r.calendar_connected,
})

export const toWindow = (r: Row): ScheduleWindow => ({
  id: r.id,
  doctorId: r.doctor_id,
  weekday: r.weekday as Weekday,
  start: String(r.start_time).slice(0, 5),
  end: String(r.end_time).slice(0, 5),
})

export const toTimeOff = (r: Row): TimeOff => ({
  id: r.id,
  doctorId: r.doctor_id,
  kind: r.kind,
  startsAt: iso(r.starts_at),
  endsAt: iso(r.ends_at),
  reason: opt(r.reason),
})

export const toPatient = (r: Row): Patient => ({
  id: r.id,
  fullName: r.full_name,
  phone: r.phone,
  email: opt(r.email),
  createdAt: iso(r.created_at),
  preferences: r.preferences,
})

export const toAppointment = (r: Row): Appointment => ({
  id: r.id,
  reference: r.reference,
  patientId: r.patient_id,
  doctorId: r.doctor_id,
  serviceId: opt(r.service_id),
  startsAt: iso(r.starts_at),
  endsAt: iso(r.ends_at),
  status: r.status,
  reason: r.reason,
  source: r.source,
  calendarSync: r.calendar_sync,
  createdAt: iso(r.created_at),
  cancelledAt: r.cancelled_at ? iso(r.cancelled_at) : undefined,
  rescheduledFromId: opt(r.rescheduled_from_id),
})

export const toNotification = (r: Row): Notification => ({
  id: r.id,
  patientId: r.patient_id,
  kind: r.kind,
  title: r.title,
  body: r.body,
  href: opt(r.href),
  read: r.read,
  createdAt: iso(r.created_at),
})

export const toStaffNotification = (r: Row): StaffNotification => ({
  id: r.id,
  kind: r.kind,
  priority: r.priority,
  title: r.title,
  body: r.body,
  href: opt(r.href),
  read: r.read,
  createdAt: iso(r.created_at),
})

export const toConversation = (r: Row): Conversation => ({
  id: r.id,
  patientId: r.patient_id,
  title: r.title,
  status: r.status,
  assignedStaffId: opt(r.assigned_staff_id),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
})

export const toMessage = (r: Row): Message => ({
  id: r.id,
  conversationId: r.conversation_id,
  senderType: r.sender_type,
  senderName: opt(r.sender_name),
  content: r.content,
  createdAt: iso(r.created_at),
})

export const toHandoff = (r: Row): Handoff => ({
  id: r.id,
  conversationId: r.conversation_id,
  patientId: r.patient_id,
  reason: r.reason,
  priority: r.priority,
  status: r.status,
  assignedStaffId: opt(r.assigned_staff_id),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
})

export const toStaff = (r: Row): StaffMember & { active: boolean } => ({
  id: r.id,
  fullName: r.full_name,
  email: r.email,
  role: r.role,
  doctorId: opt(r.doctor_id),
  active: r.active,
})

export const toDocument = (r: Row): KnowledgeDocument => ({
  id: r.id,
  name: r.name,
  sizeBytes: Number(r.size_bytes),
  sha256: r.sha256,
  status: r.status,
  error: opt(r.error),
  uploadedBy: r.uploaded_by,
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
})

export const toAudit = (r: Row): AuditLog => ({
  id: r.id,
  actorId: r.actor_id,
  actorName: r.actor_name,
  action: r.action,
  entity: r.entity,
  summary: r.summary,
  createdAt: iso(r.created_at),
})

export const toSystemEvent = (r: Row): SystemEvent => ({
  id: r.id,
  level: r.level,
  source: r.source,
  message: r.message,
  retryable: r.retryable,
  createdAt: iso(r.created_at),
})

/** Postgres returns "2026-12-01 04:00:00+00"; the app uses ISO strings with Z. */
export function iso(v: string) {
  return new Date(v).toISOString()
}
