'use client'
// Service layer used by every page. Each function has a live branch (this app's
// API under /api/v1, implemented in src/server) and a mock branch (in-browser DB).
// Business rules in the mock branch mirror the server routes.
import { site } from '@/config/site'
import { doctors as catalogDoctors, getDoctorById, services } from '@/lib/data/catalog'
import { read, write } from '@/lib/mock/db'
import { DEMO_PATIENT_ID } from '@/lib/mock/seed'
import { useSession } from '@/lib/auth/session'
import { generateSlots, findNextAvailable, getAffectedAppointments, validateWindows } from '@/lib/scheduling'
import { ruleReply } from '@/lib/chat-rules'
import { buildOverview, type Overview } from '@/lib/overview'
import { addDays, clinicDate, fmt } from '@/lib/time'
import { reference, uid } from '@/lib/utils'
import { ApiError, apiFetch, isLive, mockDelay } from './client'
import type {
  Appointment,
  AppointmentStatus,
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
  StaffRole,
  TimeOff,
} from '@/types'

// ---------------------------------------------------------------- helpers

function actor(): Session {
  const s = useSession.getState().session
  if (!s) throw new ApiError('Please sign in to continue.', 401)
  return s
}
function requirePatient() {
  const s = actor()
  if (s.kind !== 'patient') throw new ApiError('Patients only.', 403)
  return s
}
function requireStaff(check?: (r: StaffRole) => boolean) {
  const s = actor()
  if (s.kind !== 'staff') throw new ApiError('Staff only.', 403)
  if (check && !check(s.role)) throw new ApiError('You do not have permission to do that.', 403)
  return s
}
const isAdmin = (r: StaffRole) => r === 'admin'
const isFrontDesk = (r: StaffRole) => r === 'admin' || r === 'receptionist'
const isScheduler = (r: StaffRole) => r === 'admin' || r === 'schedule_manager'

function audit(action: string, entity: string, summary: string) {
  const s = useSession.getState().session
  write(db =>
    db.auditLogs.unshift({
      id: uid(),
      actorId: s?.userId ?? 'system',
      actorName: s?.name ?? 'System',
      action,
      entity,
      summary,
      createdAt: new Date().toISOString(),
    }),
  )
}

function notify(patientId: string, n: Pick<Notification, 'kind' | 'title' | 'body' | 'href'>) {
  write(db =>
    db.notifications.unshift({ id: uid(), patientId, read: false, createdAt: new Date().toISOString(), ...n }),
  )
}

export function effectiveDoctors(): Doctor[] {
  const db = read()
  const o = db.doctorOverrides
  return [...catalogDoctors, ...(db.customDoctors ?? [])].map(d => {
    const ov = o[d.id] ?? {}
    const merged = { ...d, ...ov }
    // A replaced or removed photo also retires the built-in cutout.
    if ('photo' in ov && ov.photo !== d.photo) merged.cutout = undefined
    return merged
  })
}

export type DoctorInput = Pick<Doctor, 'name' | 'title' | 'specialty' | 'bio' | 'consultationFee' | 'appointmentDuration' | 'experienceYears' | 'languages' | 'serviceIds'> & {
  photo?: string
  education?: string[]
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

function validateDoctor(input: DoctorInput) {
  if (input.name.trim().length < 3) throw new ApiError('Enter the doctor’s full name.')
  if (!input.specialty.trim()) throw new ApiError('Choose a specialty.')
  if (!(input.consultationFee >= 0)) throw new ApiError('Enter a valid fee.')
  if (![15, 20, 30, 45, 60].includes(input.appointmentDuration)) throw new ApiError('Choose a visit length.')
}

const accents = ['from-brand-400 to-brand-700', 'from-sky-400 to-indigo-600', 'from-amber-400 to-orange-600', 'from-fuchsia-400 to-rose-600', 'from-emerald-400 to-teal-700', 'from-violet-400 to-purple-700']
function doctorOrThrow(id: string) {
  const d = effectiveDoctors().find(x => x.id === id)
  if (!d) throw new ApiError('Doctor not found.', 404)
  return d
}

export type AppointmentView = Appointment & { doctor: Doctor; patient?: Pick<Patient, 'id' | 'fullName' | 'phone'> }
function view(a: Appointment, withPatient = false): AppointmentView {
  const db = read()
  const p = withPatient ? db.patients.find(x => x.id === a.patientId) : undefined
  return {
    ...a,
    doctor: effectiveDoctors().find(d => d.id === a.doctorId) ?? getDoctorById(a.doctorId)!,
    patient: p ? { id: p.id, fullName: p.fullName, phone: p.phone } : undefined,
  }
}

// ---------------------------------------------------------------- auth

export const authApi = {
  /** Step 1: send OTP to phone (E.164). */
  async requestOtp(phone: string) {
    if (isLive) {
      const { getSupabaseBrowser } = await import('@/lib/supabase/client')
      const sb = getSupabaseBrowser()
      if (!sb) throw new ApiError('Supabase is not configured yet.')
      const { error } = await sb.auth.signInWithOtp({ phone })
      if (error) throw new ApiError(error.message)
      return { sent: true }
    }
    await mockDelay(350)
    return { sent: true }
  },
  /** Step 2: verify OTP. Returns the session and whether the profile still needs a name. */
  async verifyOtp(phone: string, code: string, fullName?: string): Promise<{ session: Session; isNew: boolean }> {
    if (isLive) {
      const { getSupabaseBrowser } = await import('@/lib/supabase/client')
      const sb = getSupabaseBrowser()
      if (!sb) throw new ApiError('Supabase is not configured yet.')
      const { data, error } = await sb.auth.verifyOtp({ phone, token: code, type: 'sms' })
      if (error || !data.user) throw new ApiError(error?.message ?? 'Invalid code.')
      const me = await apiFetch<{ patient: Patient | null; staff: unknown }>('/auth/me')
      if (me.staff) {
        await sb.auth.signOut()
        throw new ApiError('This number belongs to a staff account. Use the staff sign-in.', 403)
      }
      let patient = me.patient
      if (!patient && fullName) patient = await apiFetch<Patient>('/patients/me', { method: 'POST', json: { fullName } })
      return {
        session: { kind: 'patient', userId: data.user.id, patientId: patient?.id ?? '', name: patient?.fullName ?? '', phone },
        isNew: !patient,
      }
    }
    await mockDelay(400)
    if (code !== '123456') throw new ApiError('That code is not correct. In demo mode use 123456.')
    const existing = write(db => {
      let p = db.patients.find(x => x.phone === phone)
      if (!p && fullName) {
        p = {
          id: uid(),
          fullName,
          phone,
          createdAt: new Date().toISOString(),
          preferences: { sms: true, email: false, whatsapp: false, language: 'en' },
        }
        db.patients.push(p)
        db.notifications.unshift({ id: uid(), patientId: p.id, kind: 'admin', title: `Welcome to ${site.shortName}`, body: 'Your patient account is ready.', read: false, createdAt: new Date().toISOString() })
      }
      return p
    })
    if (!existing) return { session: { kind: 'patient', userId: '', patientId: '', name: '', phone }, isNew: true }
    return {
      session: { kind: 'patient', userId: existing.id, patientId: existing.id, name: existing.fullName, phone },
      isNew: false,
    }
  },
  /** After OTP verification for a brand-new phone: create the patient profile. */
  async completeProfile(phone: string, code: string, fullName: string): Promise<Session> {
    if (isLive) {
      const { getSupabaseBrowser } = await import('@/lib/supabase/client')
      const user = (await getSupabaseBrowser()?.auth.getUser())?.data.user
      const p = await apiFetch<Patient>('/patients/me', { method: 'POST', json: { fullName } })
      return { kind: 'patient', userId: user?.id ?? p.id, patientId: p.id, name: p.fullName, phone }
    }
    return (await authApi.verifyOtp(phone, code, fullName)).session
  },
  demoPatient(): Session {
    const p = read().patients.find(x => x.id === DEMO_PATIENT_ID)!
    return { kind: 'patient', userId: p.id, patientId: p.id, name: p.fullName, phone: p.phone }
  },
  demoStaff(role: StaffRole): Session {
    const s = read().staff.find(x => x.role === role)!
    return { kind: 'staff', userId: s.id, staffId: s.id, name: s.fullName, email: s.email, role }
  },
  /** Live only: email a password-reset link that opens /staff/set-password. */
  async sendStaffReset(email: string) {
    if (!isLive) {
      await mockDelay(300)
      return
    }
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const sb = getSupabaseBrowser()
    if (!sb) throw new ApiError('Supabase is not configured yet.')
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/staff/set-password` })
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
    if (error || !data.user) throw new ApiError(error?.message ?? 'This link has expired. Ask an administrator to send a new one.')
    const me = await apiFetch<{ staff: StaffMember | null }>('/auth/me')
    if (!me.staff) throw new ApiError('This account does not have staff access.', 403)
    return { kind: 'staff', userId: me.staff.id, staffId: me.staff.id, name: me.staff.fullName, email: me.staff.email, role: me.staff.role }
  },
  async staffSignIn(email: string, password: string): Promise<Session> {
    if (isLive) {
      const { getSupabaseBrowser } = await import('@/lib/supabase/client')
      const sb = getSupabaseBrowser()
      if (!sb) throw new ApiError('Supabase is not configured yet.')
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw new ApiError(error.message)
      const me = await apiFetch<{ staff: StaffMember | null }>('/auth/me').catch(async e => {
        await sb.auth.signOut()
        throw e
      })
      if (!me.staff) {
        await sb.auth.signOut()
        throw new ApiError('This account does not have staff access.', 403)
      }
      return { kind: 'staff', userId: me.staff.id, staffId: me.staff.id, name: me.staff.fullName, email: me.staff.email, role: me.staff.role }
    }
    await mockDelay(400)
    const s = read().staff.find(x => x.email.toLowerCase() === email.toLowerCase())
    if (!s || password.length < 4) throw new ApiError('Email or password is incorrect.')
    if (read().staffExtra?.inactive.includes(s.id)) throw new ApiError('This account has been deactivated. Contact a clinic administrator.', 403)
    return { kind: 'staff', userId: s.id, staffId: s.id, name: s.fullName, email: s.email, role: s.role }
  },
}

// ---------------------------------------------------------------- doctors & availability

export const doctorsApi = {
  async list(): Promise<Doctor[]> {
    if (isLive) return apiFetch('/doctors')
    await mockDelay(60)
    return effectiveDoctors()
  },
  /** Public weekly hours for a doctor's profile page. */
  async hours(doctorId: string): Promise<ScheduleWindow[]> {
    if (isLive) return apiFetch(`/doctors/${doctorId}/hours`)
    await mockDelay(40)
    return read().windows.filter(w => w.doctorId === doctorId)
  },
  async slots(doctorId: string, date: ISODate, ignoreAppointmentId?: string): Promise<Slot[]> {
    if (isLive) return apiFetch(`/doctors/${doctorId}/slots?date=${date}${ignoreAppointmentId ? `&ignore=${ignoreAppointmentId}` : ''}`)
    await mockDelay(90)
    const db = read()
    return generateSlots({
      doctor: doctorOrThrow(doctorId),
      date,
      windows: db.windows,
      appointments: db.appointments,
      timeOff: db.timeOff,
      ignoreAppointmentId,
    })
  },
  /** Open-slot counts for the next N days: powers the date strip. */
  async availabilitySummary(doctorId: string, days = 14): Promise<{ date: ISODate; count: number }[]> {
    if (isLive) return apiFetch(`/doctors/${doctorId}/availability?days=${days}`)
    await mockDelay(80)
    const db = read()
    const doctor = doctorOrThrow(doctorId)
    const today = clinicDate()
    return Array.from({ length: days }, (_, i) => {
      const date = addDays(today, i)
      return {
        date,
        count: generateSlots({ doctor, date, windows: db.windows, appointments: db.appointments, timeOff: db.timeOff }).length,
      }
    })
  },
  async nextAvailable(doctorId: string) {
    if (isLive) return apiFetch<{ date: ISODate; slot: Slot; count: number } | null>(`/doctors/${doctorId}/next-available`)
    await mockDelay(60)
    const db = read()
    return findNextAvailable({ doctor: doctorOrThrow(doctorId), windows: db.windows, appointments: db.appointments, timeOff: db.timeOff })
  },
  async create(input: DoctorInput): Promise<Doctor> {
    if (isLive) return apiFetch('/doctors', { method: 'POST', json: input })
    requireStaff(isAdmin)
    validateDoctor(input)
    await mockDelay(200)
    const name = input.name.trim().startsWith('Dr') ? input.name.trim() : `Dr. ${input.name.trim()}`
    let slug = slugify(name)
    if (effectiveDoctors().some(d => d.slug === slug)) slug += '-' + Math.random().toString(36).slice(2, 5)
    const doctor: Doctor = {
      id: uid(),
      slug,
      name,
      title: input.title.trim(),
      specialty: input.specialty,
      serviceIds: input.serviceIds,
      bio: input.bio.trim(),
      education: input.education ?? [],
      languages: input.languages,
      experienceYears: input.experienceYears,
      consultationFee: input.consultationFee,
      appointmentDuration: input.appointmentDuration,
      rating: 5,
      reviews: 0,
      active: true,
      accent: accents[Math.floor(Math.random() * accents.length)],
      calendarConnected: false,
      photo: input.photo,
    }
    write(db => {
      db.customDoctors = [...(db.customDoctors ?? []), doctor]
    })
    audit('doctor.create', doctor.name, 'Added doctor profile')
    return doctor
  },
  async edit(doctorId: string, input: Partial<DoctorInput>) {
    if (isLive) return apiFetch(`/doctors/${doctorId}`, { method: 'PATCH', json: input })
    requireStaff(isAdmin)
    const current = doctorOrThrow(doctorId)
    validateDoctor({ ...current, ...input } as DoctorInput)
    // JSON drops undefined, so a removed photo is stored as an empty string.
    if ('photo' in input && !input.photo) input = { ...input, photo: '' }
    await mockDelay(180)
    write(db => {
      db.doctorOverrides[doctorId] = { ...(db.doctorOverrides[doctorId] ?? {}), ...input }
    })
    audit('doctor.update', current.name, 'Edited doctor profile')
    return doctorOrThrow(doctorId)
  },
  async update(doctorId: string, patch: { active?: boolean; appointmentDuration?: number; calendarConnected?: boolean }) {
    if (isLive) return apiFetch(`/doctors/${doctorId}`, { method: 'PATCH', json: patch })
    requireStaff(isAdmin)
    await mockDelay()
    write(db => {
      db.doctorOverrides[doctorId] = { ...(db.doctorOverrides[doctorId] ?? {}), ...patch }
    })
    const d = doctorOrThrow(doctorId)
    audit('doctor.update', d.name, Object.entries(patch).map(([k, v]) => `${k} → ${v}`).join(', '))
    return d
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
    if (isLive) return apiFetch('/appointments/me')
    const s = requirePatient()
    await mockDelay(80)
    return read()
      .appointments.filter(a => a.patientId === s.patientId)
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
      .map(a => view(a))
  },
  async get(id: string): Promise<AppointmentView> {
    if (isLive) return apiFetch(`/appointments/${id}`)
    const s = actor()
    await mockDelay(60)
    const a = read().appointments.find(x => x.id === id)
    // Ownership check: same "not found" response for missing and foreign records (no enumeration).
    if (!a || (s.kind === 'patient' && a.patientId !== s.patientId)) throw new ApiError('Appointment not found.', 404)
    return view(a, s.kind === 'staff')
  },
  async book(input: BookInput): Promise<AppointmentView> {
    if (isLive) return apiFetch('/appointments', { method: 'POST', json: input })
    const s = actor()
    if (s.kind === 'staff' && !isFrontDesk(s.role)) throw new ApiError('You do not have permission to book.', 403)
    const patientId = s.kind === 'patient' ? s.patientId : input.patientId
    if (!patientId) throw new ApiError('Choose a patient.')
    if (!input.reason.trim()) throw new ApiError('Please add a short reason for the visit.')
    await mockDelay(220)
    const doctor = doctorOrThrow(input.doctorId)
    const date = clinicDate(input.startsAt)
    const db = read()
    // Server-side recheck of availability (prevents stale-UI double bookings).
    const free = generateSlots({ doctor, date, windows: db.windows, appointments: db.appointments, timeOff: db.timeOff })
    const slot = free.find(x => x.startsAt === input.startsAt)
    if (!slot) throw new ApiError('Sorry, that time was just taken. Please pick another slot.', 409, 'slot_taken')
    const appt = write(db => {
      const a: Appointment = {
        id: uid(),
        reference: reference(),
        patientId,
        doctorId: doctor.id,
        serviceId: doctor.serviceIds[0],
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        status: 'booked',
        reason: input.reason.trim().slice(0, 200),
        source: s.kind === 'staff' ? 'staff' : 'patient_portal',
        calendarSync: doctor.calendarConnected ? 'synced' : 'disabled',
        createdAt: new Date().toISOString(),
      }
      db.appointments.push(a)
      return a
    })
    notify(patientId, {
      kind: 'booking',
      title: 'Appointment confirmed',
      body: `${doctor.name} · ${fmt.dateTime(appt.startsAt)}`,
      href: `/patient/appointments/${appt.id}`,
    })
    if (s.kind === 'staff') audit('appointment.create', appt.reference, `Booked for patient with ${doctor.name}`)
    return view(appt)
  },
  async cancel(id: string): Promise<AppointmentView> {
    if (isLive) return apiFetch(`/appointments/${id}/cancel`, { method: 'POST' })
    const s = actor()
    if (s.kind === 'staff' && !isFrontDesk(s.role)) throw new ApiError('You do not have permission to cancel.', 403)
    await mockDelay(180)
    const a = write(db => {
      const a = db.appointments.find(x => x.id === id)
      if (!a || (s.kind === 'patient' && a.patientId !== s.patientId)) throw new ApiError('Appointment not found.', 404)
      if (a.status !== 'booked') throw new ApiError('Only upcoming appointments can be cancelled.')
      a.status = 'cancelled'
      a.cancelledAt = new Date().toISOString()
      return a
    })
    const doctor = doctorOrThrow(a.doctorId)
    notify(a.patientId, { kind: 'cancellation', title: 'Appointment cancelled', body: `${doctor.name} · ${fmt.dateTime(a.startsAt)}` })
    if (s.kind === 'staff') audit('appointment.cancel', a.reference, `Cancelled appointment with ${doctor.name}`)
    return view(a)
  },
  /** Books the new slot first; cancels the old one only after success. */
  async reschedule(id: string, newStartsAt: string): Promise<AppointmentView> {
    if (isLive) return apiFetch(`/appointments/${id}/reschedule`, { method: 'POST', json: { startsAt: newStartsAt } })
    const s = actor()
    if (s.kind === 'staff' && !isFrontDesk(s.role)) throw new ApiError('You do not have permission to reschedule.', 403)
    await mockDelay(220)
    const db = read()
    const old = db.appointments.find(x => x.id === id)
    if (!old || (s.kind === 'patient' && old.patientId !== s.patientId)) throw new ApiError('Appointment not found.', 404)
    if (old.status !== 'booked') throw new ApiError('Only upcoming appointments can be rescheduled.')
    const doctor = doctorOrThrow(old.doctorId)
    const free = generateSlots({
      doctor,
      date: clinicDate(newStartsAt),
      windows: db.windows,
      appointments: db.appointments,
      timeOff: db.timeOff,
    })
    const slot = free.find(x => x.startsAt === newStartsAt)
    if (!slot) throw new ApiError('That time is no longer available. Your original booking is unchanged.', 409, 'slot_taken')
    const created = write(db => {
      const n: Appointment = {
        ...old,
        id: uid(),
        reference: old.reference,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        createdAt: new Date().toISOString(),
        rescheduledFromId: old.id,
        source: s.kind === 'staff' ? 'staff' : old.source,
      }
      db.appointments.push(n)
      const o = db.appointments.find(x => x.id === old.id)!
      o.status = 'cancelled'
      o.cancelledAt = new Date().toISOString()
      return n
    })
    notify(old.patientId, {
      kind: 'reschedule',
      title: 'Appointment rescheduled',
      body: `${doctor.name} · now ${fmt.dateTime(created.startsAt)}`,
      href: `/patient/appointments/${created.id}`,
    })
    if (s.kind === 'staff') audit('appointment.reschedule', created.reference, `Moved to ${fmt.dateTime(created.startsAt)}`)
    return view(created)
  },
  async setStatus(id: string, status: Extract<AppointmentStatus, 'completed' | 'no_show'>) {
    if (isLive) return apiFetch(`/appointments/${id}/status`, { method: 'POST', json: { status } })
    requireStaff(isFrontDesk)
    await mockDelay(120)
    const a = write(db => {
      const a = db.appointments.find(x => x.id === id)
      if (!a) throw new ApiError('Appointment not found.', 404)
      a.status = status
      return a
    })
    audit(`appointment.${status}`, a.reference, `Marked as ${status.replace('_', '-')}`)
    return view(a)
  },
  async all(): Promise<AppointmentView[]> {
    if (isLive) return apiFetch('/appointments')
    requireStaff()
    await mockDelay(100)
    return read()
      .appointments.slice()
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map(a => view(a, true))
  },
  async retrySync(id: string) {
    if (isLive) return apiFetch(`/appointments/${id}/calendar-sync`, { method: 'POST' })
    requireStaff()
    await mockDelay(400)
    write(db => {
      const a = db.appointments.find(x => x.id === id)
      if (a) a.calendarSync = 'synced'
    })
  },
}

// ---------------------------------------------------------------- patients

export const patientsApi = {
  async me(): Promise<Patient> {
    if (isLive) return apiFetch('/patients/me')
    const s = requirePatient()
    await mockDelay(60)
    const p = read().patients.find(x => x.id === s.patientId)
    if (!p) throw new ApiError('Profile not found.', 404)
    return p
  },
  async updateMe(patch: Partial<Pick<Patient, 'fullName' | 'email' | 'preferences'>>): Promise<Patient> {
    if (isLive) return apiFetch('/patients/me', { method: 'PATCH', json: patch })
    const s = requirePatient()
    await mockDelay(200)
    const p = write(db => {
      const p = db.patients.find(x => x.id === s.patientId)!
      Object.assign(p, patch)
      return p
    })
    useSession.getState().update({ name: p.fullName })
    return p
  },
  async list(): Promise<(Patient & { appointmentCount: number; lastVisit?: string })[]> {
    if (isLive) return apiFetch('/patients')
    requireStaff(isFrontDesk)
    await mockDelay(90)
    const db = read()
    return db.patients.map(p => {
      const appts = db.appointments.filter(a => a.patientId === p.id)
      const last = appts.filter(a => a.status === 'completed').sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0]
      return { ...p, appointmentCount: appts.length, lastVisit: last?.startsAt }
    })
  },
  async get(id: string) {
    if (isLive) return apiFetch<{ patient: Patient; appointments: AppointmentView[]; conversations: Conversation[] }>(`/patients/${id}`)
    requireStaff(isFrontDesk)
    await mockDelay(80)
    const db = read()
    const patient = db.patients.find(p => p.id === id)
    if (!patient) throw new ApiError('Patient not found.', 404)
    return {
      patient,
      appointments: db.appointments
        .filter(a => a.patientId === id)
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
        .map(a => view(a)),
      conversations: db.conversations.filter(c => c.patientId === id),
    }
  },
  /** Staff registers a walk-in / phone patient. Phone must be unique. */
  async create(input: { fullName: string; phone: string; email?: string }): Promise<Patient> {
    if (isLive) return apiFetch('/patients', { method: 'POST', json: input })
    requireStaff(isFrontDesk)
    if (input.fullName.trim().length < 2) throw new ApiError('Enter the patient’s name.')
    await mockDelay(150)
    const p = write(db => {
      if (db.patients.some(x => x.phone === input.phone)) throw new ApiError('A patient with this mobile number already exists. Search for them instead.', 409)
      const p: Patient = {
        id: uid(),
        fullName: input.fullName.trim(),
        phone: input.phone,
        email: input.email,
        createdAt: new Date().toISOString(),
        preferences: { sms: true, email: !!input.email, whatsapp: false, language: 'en' },
      }
      db.patients.push(p)
      return p
    })
    audit('patient.create', p.fullName, 'Registered patient at front desk')
    return p
  },
  async updateContact(id: string, patch: Partial<Pick<Patient, 'email' | 'fullName'>>) {
    if (isLive) return apiFetch(`/patients/${id}`, { method: 'PATCH', json: patch })
    requireStaff(isFrontDesk)
    await mockDelay(150)
    const p = write(db => {
      const p = db.patients.find(x => x.id === id)
      if (!p) throw new ApiError('Patient not found.', 404)
      Object.assign(p, patch)
      return p
    })
    audit('patient.update', p.fullName, 'Updated contact details')
    return p
  },
}

// ---------------------------------------------------------------- notifications

export const notificationsApi = {
  async mine(): Promise<Notification[]> {
    if (isLive) return apiFetch('/notifications/me')
    const s = requirePatient()
    await mockDelay(50)
    return read().notifications.filter(n => n.patientId === s.patientId)
  },
  async markRead(ids: string[] | 'all') {
    if (isLive) return apiFetch('/notifications/me/read', { method: 'POST', json: { ids } })
    const s = requirePatient()
    write(db =>
      db.notifications.forEach(n => {
        if (n.patientId === s.patientId && (ids === 'all' || ids.includes(n.id))) n.read = true
      }),
    )
  },
}

// ---------------------------------------------------------------- conversations & chat

export type ConversationView = Conversation & {
  patientName?: string
  lastMessage?: Message
  handoff?: Handoff
  unread?: number
}

function mockAiReply(text: string): { content: string; handoff?: { reason: string; priority: HandoffPriority } } {
  const t = text.toLowerCase()
  const rule = ruleReply(text, site.emergencyMessage)
  if (rule) return rule
  if (/(diagnos|medicine|dose|dosage|prescri|treat|should i take)/.test(t))
    return { content: 'I’m not able to give medical advice, diagnoses or medication guidance. I can book you a consultation with one of our doctors — would you like that?' }
  if (/(book|appointment|slot|available|reschedul|cancel)/.test(t))
    return { content: 'I can help with appointments. You can also book instantly here: choose a doctor, pick a time, and confirm. Which specialty are you looking for?' }
  if (/(hour|timing|open|close|sunday|time)/.test(t))
    return { content: `Our opening hours: ${site.hours.map(h => `${h.days}: ${h.time}`).join(' · ')}.` }
  if (/(where|address|location|parking|direction)/.test(t))
    return { content: `We’re at ${site.address.line1}, ${site.address.line2}, ${site.address.city}. Free parking is available in the basement.` }
  if (/(fee|price|cost|charge|insurance)/.test(t))
    return { content: 'Consultation fees are listed on each doctor’s profile (from PKR 2,500). For insurance panels, please contact the front desk.' }
  if (/(service|specialt|doctor)/.test(t))
    return { content: `We offer ${services.map(s => s.name).join(', ')}. Would you like to see available doctors?` }
  if (/^(hi|hello|salam|assalam|hey)/.test(t)) return { content: `Hello! I’m the ${site.shortName} AI receptionist. I can answer clinic questions and help with appointments. How can I help?` }
  return {
    content: 'Thanks for your message. (Demo mode: the AI receptionist is not connected yet, so I can only answer simple clinic questions.) Would you like to book an appointment or speak to staff?',
  }
}

export const chatApi = {
  async conversations(): Promise<ConversationView[]> {
    if (isLive) return apiFetch('/conversations/me')
    const s = requirePatient()
    await mockDelay(60)
    const db = read()
    return db.conversations
      .filter(c => c.patientId === s.patientId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(c => ({ ...c, lastMessage: db.messages.filter(m => m.conversationId === c.id).at(-1) }))
  },
  async messages(conversationId: string): Promise<Message[]> {
    if (isLive) return apiFetch(`/conversations/${conversationId}/messages`)
    const s = actor()
    await mockDelay(50)
    const db = read()
    const c = db.conversations.find(x => x.id === conversationId)
    if (!c || (s.kind === 'patient' && c.patientId !== s.patientId)) throw new ApiError('Conversation not found.', 404)
    return db.messages.filter(m => m.conversationId === conversationId).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  },
  /** Contract §12.1: persist patient message, call AI (unless in handoff), persist reply. */
  async send(conversationId: string | null, message: string): Promise<ChatSendResponse> {
    if (isLive) return apiFetch('/chat/messages', { method: 'POST', json: { conversationId, message } })
    const s = requirePatient()
    const text = message.trim().slice(0, 2000)
    if (!text) throw new ApiError('Message is empty.')
    const now = () => new Date().toISOString()
    let convId = conversationId
    const patientMsg = write(db => {
      if (!convId) {
        convId = uid()
        db.conversations.push({ id: convId, patientId: s.patientId, title: text.slice(0, 48), status: 'open', createdAt: now(), updatedAt: now() })
      }
      const m: Message = { id: uid(), conversationId: convId, senderType: 'patient', content: text, createdAt: now() }
      db.messages.push(m)
      return m
    })
    const conv = read().conversations.find(c => c.id === convId)!
    if (conv.status === 'needs_human') {
      write(db => {
        db.conversations.find(c => c.id === convId)!.updatedAt = now()
      })
      return { conversationId: convId!, messages: [patientMsg], handoff: null, error: null }
    }
    await mockDelay(650)
    const reply = mockAiReply(text)
    const out: Message[] = [patientMsg]
    let handoff: ChatSendResponse['handoff'] = null
    write(db => {
      const ai: Message = { id: uid(), conversationId: convId!, senderType: 'ai', content: reply.content, createdAt: now() }
      db.messages.push(ai)
      out.push(ai)
      const c = db.conversations.find(x => x.id === convId)!
      c.updatedAt = now()
      if (reply.handoff) {
        const h: Handoff = {
          id: uid(),
          conversationId: convId!,
          patientId: s.patientId,
          reason: reply.handoff.reason,
          priority: reply.handoff.priority,
          status: 'pending',
          createdAt: now(),
          updatedAt: now(),
        }
        db.handoffs.unshift(h)
        c.status = 'needs_human'
        const sys: Message = { id: uid(), conversationId: convId!, senderType: 'system', content: 'Conversation handed to clinic staff.', createdAt: now() }
        db.messages.push(sys)
        out.push(sys)
        handoff = { id: h.id, status: h.status }
      }
    })
    return { conversationId: convId!, messages: out, handoff, error: null }
  },
}

// ---------------------------------------------------------------- staff: conversations & handoffs

export type HandoffView = Handoff & { patientName: string; patientPhone: string; assigneeName?: string; conversation?: Conversation }

export const staffInboxApi = {
  async conversations(): Promise<ConversationView[]> {
    if (isLive) return apiFetch('/conversations')
    requireStaff(isFrontDesk)
    await mockDelay(80)
    const db = read()
    return db.conversations
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(c => ({
        ...c,
        patientName: db.patients.find(p => p.id === c.patientId)?.fullName,
        lastMessage: db.messages.filter(m => m.conversationId === c.id).at(-1),
        handoff: db.handoffs.find(h => h.conversationId === c.id && h.status !== 'resolved'),
      }))
  },
  async reply(conversationId: string, content: string) {
    if (isLive) return apiFetch(`/conversations/${conversationId}/replies`, { method: 'POST', json: { content } })
    const s = requireStaff(isFrontDesk)
    if (!content.trim()) throw new ApiError('Reply is empty.')
    await mockDelay(150)
    const c = write(db => {
      const c = db.conversations.find(x => x.id === conversationId)
      if (!c) throw new ApiError('Conversation not found.', 404)
      db.messages.push({ id: uid(), conversationId, senderType: 'staff', senderName: s.name, content: content.trim(), createdAt: new Date().toISOString() })
      c.updatedAt = new Date().toISOString()
      c.assignedStaffId ??= s.staffId
      const h = db.handoffs.find(x => x.conversationId === conversationId && x.status !== 'resolved')
      if (h && (h.status === 'pending' || h.status === 'assigned' || h.status === 'reopened')) {
        h.status = 'in_progress'
        h.assignedStaffId ??= s.staffId
        h.updatedAt = new Date().toISOString()
      }
      return c
    })
    notify(c.patientId, { kind: 'staff_reply', title: `New reply from ${s.name}`, body: content.trim().slice(0, 90), href: `/patient/chat?c=${conversationId}` })
  },
  async resolveConversation(conversationId: string) {
    if (isLive) return apiFetch(`/conversations/${conversationId}/resolve`, { method: 'POST' })
    requireStaff(isFrontDesk)
    await mockDelay(120)
    write(db => {
      const c = db.conversations.find(x => x.id === conversationId)
      if (c) c.status = 'resolved'
      db.handoffs
        .filter(h => h.conversationId === conversationId && h.status !== 'resolved')
        .forEach(h => {
          h.status = 'resolved'
          h.updatedAt = new Date().toISOString()
        })
    })
  },
  async handoffs(): Promise<HandoffView[]> {
    if (isLive) return apiFetch('/handoffs')
    requireStaff(isFrontDesk)
    await mockDelay(80)
    const db = read()
    return db.handoffs.map(h => {
      const p = db.patients.find(x => x.id === h.patientId)
      return {
        ...h,
        patientName: p?.fullName ?? 'Unknown',
        patientPhone: p?.phone ?? '',
        assigneeName: db.staff.find(x => x.id === h.assignedStaffId)?.fullName,
        conversation: db.conversations.find(c => c.id === h.conversationId),
      }
    })
  },
  async notes(handoffId: string) {
    if (isLive) return apiFetch<{ id: string; content: string; staffName: string; createdAt: string }[]>(`/handoffs/${handoffId}/notes`)
    requireStaff(isFrontDesk)
    await mockDelay(40)
    const db = read()
    return db.handoffNotes
      .filter(n => n.handoffId === handoffId)
      .map(n => ({ ...n, staffName: db.staff.find(s => s.id === n.staffId)?.fullName ?? 'Staff' }))
  },
  async addNote(handoffId: string, content: string) {
    if (isLive) return apiFetch(`/handoffs/${handoffId}/notes`, { method: 'POST', json: { content } })
    const s = requireStaff(isFrontDesk)
    await mockDelay(100)
    write(db => db.handoffNotes.push({ id: uid(), handoffId, staffId: s.staffId, content: content.trim(), createdAt: new Date().toISOString() }))
  },
  async updateHandoff(handoffId: string, patch: { status?: HandoffStatus; assignedStaffId?: string; priority?: HandoffPriority }) {
    if (isLive) return apiFetch(`/handoffs/${handoffId}`, { method: 'PATCH', json: patch })
    requireStaff(isFrontDesk)
    await mockDelay(120)
    const h = write(db => {
      const h = db.handoffs.find(x => x.id === handoffId)
      if (!h) throw new ApiError('Handoff not found.', 404)
      Object.assign(h, patch, { updatedAt: new Date().toISOString() })
      if (patch.assignedStaffId && h.status === 'pending') h.status = 'assigned'
      const c = db.conversations.find(x => x.id === h.conversationId)
      if (c) {
        if (h.status === 'resolved') c.status = 'resolved'
        if (h.status === 'reopened') c.status = 'needs_human'
        if (patch.assignedStaffId) c.assignedStaffId = patch.assignedStaffId
      }
      return h
    })
    audit('handoff.update', h.reason, Object.entries(patch).map(([k, v]) => `${k} → ${v}`).join(', '))
  },
  async staff() {
    if (isLive) return apiFetch<{ id: string; fullName: string; role: StaffRole }[]>('/staff')
    requireStaff()
    return read().staff
  },
}

// ---------------------------------------------------------------- team (staff accounts)

export type TeamMember = StaffMember & { active: boolean }

export const teamApi = {
  async list(): Promise<TeamMember[]> {
    if (isLive) return apiFetch('/staff?include_inactive=true')
    requireStaff(isAdmin)
    await mockDelay(60)
    const db = read()
    const inactive = db.staffExtra?.inactive ?? []
    return db.staff.map(s => ({ ...s, active: !inactive.includes(s.id) }))
  },
  async invite(input: { fullName: string; email: string; role: StaffRole }) {
    if (isLive) return apiFetch('/staff/invitations', { method: 'POST', json: input })
    requireStaff(isAdmin)
    if (input.fullName.trim().length < 2) throw new ApiError('Enter a name.')
    if (!/^\S+@\S+\.\S+$/.test(input.email)) throw new ApiError('Enter a valid work email.')
    await mockDelay(200)
    write(db => {
      if (db.staff.some(s => s.email.toLowerCase() === input.email.toLowerCase())) throw new ApiError('Someone with that email is already on the team.', 409)
      db.staff.push({ id: uid(), fullName: input.fullName.trim(), email: input.email.trim(), role: input.role })
    })
    audit('staff.invite', input.email, `Invited as ${input.role.replace('_', ' ')}`)
  },
  async setRole(id: string, role: StaffRole) {
    if (isLive) return apiFetch(`/staff/${id}`, { method: 'PATCH', json: { role } })
    const me = requireStaff(isAdmin)
    if (id === me.staffId) throw new ApiError('You can’t change your own role.')
    await mockDelay(120)
    const s = write(db => {
      const s = db.staff.find(x => x.id === id)
      if (!s) throw new ApiError('Staff member not found.', 404)
      s.role = role
      return s
    })
    audit('staff.role', s.fullName, `Role changed to ${role.replace('_', ' ')}`)
  },
  async setActive(id: string, active: boolean) {
    if (isLive) return apiFetch(`/staff/${id}`, { method: 'PATCH', json: { active } })
    const me = requireStaff(isAdmin)
    if (id === me.staffId) throw new ApiError('You can’t deactivate your own account.')
    await mockDelay(120)
    const s = write(db => {
      db.staffExtra ??= { inactive: [] }
      db.staffExtra.inactive = active ? db.staffExtra.inactive.filter(x => x !== id) : [...new Set([...db.staffExtra.inactive, id])]
      return db.staff.find(x => x.id === id)
    })
    audit(active ? 'staff.activate' : 'staff.deactivate', s?.fullName ?? id, active ? 'Reactivated account' : 'Deactivated account')
  },
}

// ---------------------------------------------------------------- schedules

export const schedulesApi = {
  async get(doctorId: string): Promise<{ windows: ScheduleWindow[]; timeOff: TimeOff[] }> {
    if (isLive) return apiFetch(`/doctors/${doctorId}/schedule`)
    requireStaff()
    await mockDelay(60)
    const db = read()
    return {
      windows: db.windows.filter(w => w.doctorId === doctorId),
      timeOff: db.timeOff.filter(t => t.doctorId === doctorId || t.doctorId === null).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    }
  },
  /** Dry run: which booked appointments would a change affect? */
  async preview(doctorId: string, change: { windows?: ScheduleWindow[]; timeOff?: Pick<TimeOff, 'startsAt' | 'endsAt'>[] }): Promise<AppointmentView[]> {
    if (isLive) return apiFetch(`/doctors/${doctorId}/schedule/preview`, { method: 'POST', json: change })
    requireStaff(isScheduler)
    await mockDelay(120)
    const errors = change.windows ? validateWindows(change.windows) : []
    if (errors.length) throw new ApiError(errors[0])
    return getAffectedAppointments({
      doctorId,
      appointments: read().appointments,
      proposedWindows: change.windows,
      newTimeOff: change.timeOff,
    }).map(a => view(a, true))
  },
  /** Apply a confirmed change. `cancelIds` are affected bookings staff chose to cancel; others are kept. */
  async saveWindows(doctorId: string, windows: ScheduleWindow[], decisions: { cancelIds: string[] }) {
    if (isLive) return apiFetch(`/doctors/${doctorId}/schedule`, { method: 'PUT', json: { windows, ...decisions } })
    requireStaff(isScheduler)
    const errors = validateWindows(windows)
    if (errors.length) throw new ApiError(errors[0])
    await mockDelay(220)
    write(db => {
      db.windows = [...db.windows.filter(w => w.doctorId !== doctorId), ...windows.map(w => ({ ...w, doctorId }))]
    })
    const doctor = doctorOrThrow(doctorId)
    cancelForSchedule(decisions.cancelIds, doctor.name)
    audit('schedule.update', doctor.name, `Updated weekly hours (${windows.length} windows)${decisions.cancelIds.length ? `, cancelled ${decisions.cancelIds.length} affected` : ''}`)
  },
  async addTimeOff(t: Omit<TimeOff, 'id'>, decisions: { cancelIds: string[] }) {
    if (isLive) return apiFetch('/time-off', { method: 'POST', json: { ...t, ...decisions } })
    requireStaff(isScheduler)
    if (Date.parse(t.endsAt) <= Date.parse(t.startsAt)) throw new ApiError('End must be after start.')
    await mockDelay(180)
    write(db => db.timeOff.push({ ...t, id: uid() }))
    const name = t.doctorId ? doctorOrThrow(t.doctorId).name : 'All doctors'
    cancelForSchedule(decisions.cancelIds, name)
    audit('time_off.create', name, `Added ${t.kind}${t.reason ? ` (${t.reason})` : ''}: ${fmt.dateTime(t.startsAt)} → ${fmt.dateTime(t.endsAt)}`)
  },
  async deleteTimeOff(id: string) {
    if (isLive) return apiFetch(`/time-off/${id}`, { method: 'DELETE' })
    requireStaff(isScheduler)
    await mockDelay(120)
    const t = write(db => {
      const t = db.timeOff.find(x => x.id === id)
      db.timeOff = db.timeOff.filter(x => x.id !== id)
      return t
    })
    if (t) audit('time_off.delete', t.doctorId ? doctorOrThrow(t.doctorId).name : 'All doctors', `Removed ${t.kind}`)
  },
}

function cancelForSchedule(ids: string[], doctorName: string) {
  if (!ids.length) return
  const cancelled = write(db =>
    db.appointments.filter(a => ids.includes(a.id) && a.status === 'booked').map(a => {
      a.status = 'cancelled'
      a.cancelledAt = new Date().toISOString()
      return a
    }),
  )
  cancelled.forEach(a =>
    notify(a.patientId, {
      kind: 'schedule_change',
      title: 'Your appointment needs rebooking',
      body: `${doctorName} is unavailable on ${fmt.dateTime(a.startsAt)}. Please choose a new time.`,
      href: `/patient/book?doctor=${a.doctorId}`,
    }),
  )
}

// ---------------------------------------------------------------- documents

export const documentsApi = {
  async list(): Promise<KnowledgeDocument[]> {
    if (isLive) return apiFetch('/documents')
    requireStaff(isAdmin)
    await mockDelay(60)
    return read().documents.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },
  async upload(file: File): Promise<KnowledgeDocument> {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) throw new ApiError('Only PDF files are supported.')
    if (file.size > 20 * 1024 * 1024) throw new ApiError('Files must be 20 MB or smaller.')
    const buf = await file.arrayBuffer()
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
    if (isLive) {
      const form = new FormData()
      form.append('file', file)
      form.append('sha256', hash)
      return apiFetch('/documents', { method: 'POST', body: form })
    }
    const s = requireStaff(isAdmin)
    if (read().documents.some(d => d.sha256 === hash)) throw new ApiError('This document has already been uploaded.', 409)
    await mockDelay(500)
    const doc = write(db => {
      const d: KnowledgeDocument = {
        id: uid(),
        name: file.name,
        sizeBytes: file.size,
        sha256: hash,
        status: 'pending',
        uploadedBy: s.staffId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      db.documents.unshift(d)
      return d
    })
    audit('document.upload', file.name, 'Uploaded knowledge document')
    simulateIndexing(doc.id)
    return doc
  },
  async remove(id: string) {
    if (isLive) return apiFetch(`/documents/${id}`, { method: 'DELETE' })
    requireStaff(isAdmin)
    await mockDelay(150)
    const d = write(db => {
      const d = db.documents.find(x => x.id === id)
      db.documents = db.documents.filter(x => x.id !== id)
      return d
    })
    if (d) audit('document.delete', d.name, 'Deleted knowledge document')
  },
  async reindex(id: string) {
    if (isLive) return apiFetch(`/documents/${id}/reindex`, { method: 'POST' })
    requireStaff(isAdmin)
    await mockDelay(100)
    write(db => {
      const d = db.documents.find(x => x.id === id)
      if (d) Object.assign(d, { status: 'pending', error: undefined, updatedAt: new Date().toISOString() })
    })
    simulateIndexing(id)
  },
}

/** Mock only: in live mode the AI worker moves documents through these states. */
function simulateIndexing(id: string) {
  setTimeout(() => write(db => { const d = db.documents.find(x => x.id === id); if (d) d.status = 'processing' }), 1200)
  setTimeout(() => write(db => { const d = db.documents.find(x => x.id === id); if (d) { d.status = 'indexed'; d.updatedAt = new Date().toISOString() } }), 4200)
}

// ---------------------------------------------------------------- dashboard & system

export const dashboardApi = {
  async overview() {
    if (isLive) return apiFetch<ReturnType<typeof computeOverview>>('/dashboard/overview')
    requireStaff()
    await mockDelay(90)
    return computeOverview()
  },
  async audit() {
    if (isLive) return apiFetch<ReturnType<typeof read>['auditLogs']>('/audit-logs')
    requireStaff()
    await mockDelay(60)
    return read().auditLogs
  },
  async systemEvents() {
    if (isLive) return apiFetch<ReturnType<typeof read>['systemEvents']>('/system/events')
    requireStaff(isAdmin)
    await mockDelay(60)
    return read().systemEvents
  },
  async retryEvent(id: string) {
    if (isLive) return apiFetch(`/system/events/${id}/retry`, { method: 'POST' })
    requireStaff(isAdmin)
    await mockDelay(600)
    write(db => {
      db.systemEvents = db.systemEvents.filter(e => e.id !== id)
      db.appointments.forEach(a => {
        if (a.calendarSync === 'failed') a.calendarSync = 'synced'
      })
    })
  },
}

function computeOverview(): Overview {
  const db = read()
  return buildOverview({
    appointments: db.appointments,
    doctors: effectiveDoctors(),
    patientCount: db.patients.length,
    handoffs: db.handoffs,
    conversations: db.conversations,
  })
}
