import 'server-only'
import { ApiError } from '@/lib/api/client'
import type { AppointmentView } from '@/lib/api/services'
import { generateSlots } from '@/lib/scheduling'
import { clinicDate, fmt } from '@/lib/time'
import { reference } from '@/lib/utils'
import type { AppointmentStatus } from '@/types'
import { audit, db, isFrontDesk, must, notify, notifyDoctor, notifyStaff, requireActor, requireStaff, toAppointment, toDoctor, type Actor } from '../core'
import type { Routes } from '../router'
import { loadDoctor, slotData } from './doctors'

const SELECT = '*, doctor:doctors(*), patient:patients(id, full_name, phone)'

/* eslint-disable @typescript-eslint/no-explicit-any */
function toView(r: any, withPatient: boolean): AppointmentView {
  return {
    ...toAppointment(r),
    doctor: toDoctor(r.doctor),
    patient: withPatient && r.patient ? { id: r.patient.id, fullName: r.patient.full_name, phone: r.patient.phone } : undefined,
  }
}

export async function appointmentViews(ids: string[], withPatient: boolean): Promise<AppointmentView[]> {
  if (!ids.length) return []
  return must(await db().from('appointments').select(SELECT).in('id', ids).order('starts_at')).map(r => toView(r, withPatient))
}

async function viewOne(id: string, withPatient: boolean) {
  return toView(must(await db().from('appointments').select(SELECT).eq('id', id).single()), withPatient)
}

/** Loads an appointment the caller may act on. Missing and foreign records get the same 404 (no enumeration). */
async function ownedAppointment(a: Actor, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError('Appointment not found.', 404)
  const row = must(await db().from('appointments').select('*').eq('id', id).maybeSingle())
  if (!row || (a.kind === 'patient' && row.patient_id !== a.patientId) || (a.kind === 'staff' && a.role === 'doctor' && row.doctor_id !== a.doctorId) || a.kind === 'user') throw new ApiError('Appointment not found.', 404)
  return toAppointment(row)
}

function requireBooker(a: Actor | null, verb: string) {
  const s = requireActor(a)
  if (s.kind === 'user') throw new ApiError('Please finish setting up your profile first.', 403)
  if (s.kind === 'staff' && !isFrontDesk(s.role)) throw new ApiError(`You do not have permission to ${verb}.`, 403)
  return s
}

/** Patient-side changes: tell the front desk and, if they have a login, the doctor. */
async function alertDesk(kind: 'booking' | 'cancellation' | 'reschedule', title: string, body: string, appointmentId: string, doctorId: string) {
  const href = `/staff/appointments?id=${appointmentId}`
  await Promise.all([notifyStaff({ kind, title, body, href }), notifyDoctor(doctorId, { kind, title, body, href: '/staff/appointments' })])
}

export const appointmentRoutes: Routes = [
  [
    'GET',
    '/appointments/me',
    async ({ actor }) => {
      const s = requireActor(await actor())
      if (s.kind !== 'patient') return []
      return must(await db().from('appointments').select(SELECT).eq('patient_id', s.patientId).order('starts_at', { ascending: false })).map(r => toView(r, false))
    },
  ],

  [
    'GET',
    '/appointments',
    async ({ actor, query }) => {
      const s = requireStaff(await actor())
      let q = db().from('appointments').select(SELECT).order('starts_at')
      // Doctors only ever see their own list.
      if (s.role === 'doctor') q = q.eq('doctor_id', s.doctorId ?? '')
      const from = query.get('from')
      const to = query.get('to')
      if (from) q = q.gte('starts_at', from)
      if (to) q = q.lt('starts_at', to)
      return must(await q.limit(5000)).map(r => toView(r, true))
    },
  ],

  [
    'GET',
    '/appointments/:id',
    async ({ actor, params }) => {
      const s = requireActor(await actor())
      const a = await ownedAppointment(s, params.id)
      return viewOne(a.id, s.kind === 'staff')
    },
  ],

  [
    'POST',
    '/appointments',
    async ({ actor, json }) => {
      const s = requireBooker(await actor(), 'book')
      const input = await json<{ doctorId: string; startsAt: string; reason: string; patientId?: string }>()
      const patientId = s.kind === 'patient' ? s.patientId : input.patientId
      if (!patientId) throw new ApiError('Choose a patient.')
      const reason = String(input.reason ?? '').trim()
      if (!reason) throw new ApiError('Please add a short reason for the visit.')
      if (s.kind === 'staff') must(await db().from('patients').select('id').eq('id', patientId).maybeSingle(), 'Patient not found.')
      const doctor = await loadDoctor(input.doctorId)
      const date = clinicDate(input.startsAt)
      // Server-side recheck: the slot must still be open under the current rules.
      const slot = generateSlots({ doctor, date, ...(await slotData(doctor.id, date, date)) }).find(x => x.startsAt === new Date(input.startsAt).toISOString())
      if (!slot) throw new ApiError('Sorry, that time was just taken. Please pick another slot.', 409, 'slot_taken')
      // The no_double_booking constraint is the final guard against races.
      const row = must(
        await db()
          .from('appointments')
          .insert({
            reference: reference(),
            patient_id: patientId,
            doctor_id: doctor.id,
            service_id: doctor.serviceIds[0] ?? null,
            starts_at: slot.startsAt,
            ends_at: slot.endsAt,
            reason: reason.slice(0, 200),
            source: s.kind === 'staff' ? 'staff' : 'patient_portal',
          })
          .select()
          .single(),
      )
      await notify(patientId, { kind: 'booking', title: 'Appointment confirmed', body: `${doctor.name} · ${fmt.dateTime(slot.startsAt)}`, href: `/patient/appointments/${row.id}` })
      if (s.kind === 'staff') await audit(s, 'appointment.create', row.reference, `Booked for patient with ${doctor.name}`)
      else await alertDesk('booking', 'New online booking', `${s.name} with ${doctor.name} · ${fmt.dateTime(slot.startsAt)}`, row.id, doctor.id)
      if (s.kind === 'staff') await notifyDoctor(doctor.id, { kind: 'booking', title: 'New booking', body: fmt.dateTime(slot.startsAt), href: '/staff/appointments' }, s.staffId)
      return viewOne(row.id, s.kind === 'staff')
    },
  ],

  [
    'POST',
    '/appointments/:id/cancel',
    async ({ actor, params }) => {
      const s = requireBooker(await actor(), 'cancel')
      const a = await ownedAppointment(s, params.id)
      if (a.status !== 'booked') throw new ApiError('Only upcoming appointments can be cancelled.')
      const row = must(await db().from('appointments').update({ status: 'cancelled', cancelled_at: new Date().toISOString() }).eq('id', a.id).eq('status', 'booked').select().maybeSingle())
      if (!row) throw new ApiError('Only upcoming appointments can be cancelled.')
      const doctor = await loadDoctor(a.doctorId)
      await notify(a.patientId, { kind: 'cancellation', title: 'Appointment cancelled', body: `${doctor.name} · ${fmt.dateTime(a.startsAt)}` })
      if (s.kind === 'staff') await audit(s, 'appointment.cancel', a.reference, `Cancelled appointment with ${doctor.name}`)
      else await alertDesk('cancellation', 'Patient cancelled', `${s.name} · ${doctor.name} · ${fmt.dateTime(a.startsAt)}`, a.id, doctor.id)
      return viewOne(a.id, s.kind === 'staff')
    },
  ],

  [
    'POST',
    '/appointments/:id/reschedule',
    async ({ actor, params, json }) => {
      const s = requireBooker(await actor(), 'reschedule')
      const old = await ownedAppointment(s, params.id)
      if (old.status !== 'booked') throw new ApiError('Only upcoming appointments can be rescheduled.')
      const { startsAt } = await json<{ startsAt: string }>()
      const doctor = await loadDoctor(old.doctorId)
      const date = clinicDate(startsAt)
      const slot = generateSlots({ doctor, date, ...(await slotData(doctor.id, date, date)), ignoreAppointmentId: old.id }).find(x => x.startsAt === new Date(startsAt).toISOString())
      if (!slot) throw new ApiError('That time is no longer available. Your original booking is unchanged.', 409, 'slot_taken')
      const res = await db().rpc('reschedule_appointment', { p_old_id: old.id, p_starts_at: slot.startsAt, p_ends_at: slot.endsAt, p_source: s.kind === 'staff' ? 'staff' : null }).single()
      if (res.error?.code === '23P01') throw new ApiError('That time is no longer available. Your original booking is unchanged.', 409, 'slot_taken')
      if (res.error?.code === 'P0001') throw new ApiError('Only upcoming appointments can be rescheduled.')
      const created = toAppointment(must(res))
      await notify(old.patientId, { kind: 'reschedule', title: 'Appointment rescheduled', body: `${doctor.name} · now ${fmt.dateTime(created.startsAt)}`, href: `/patient/appointments/${created.id}` })
      if (s.kind === 'staff') await audit(s, 'appointment.reschedule', created.reference, `Moved to ${fmt.dateTime(created.startsAt)}`)
      else await alertDesk('reschedule', 'Patient rescheduled', `${s.name} · ${doctor.name} · now ${fmt.dateTime(created.startsAt)}`, created.id, doctor.id)
      return viewOne(created.id, s.kind === 'staff')
    },
  ],

  [
    'POST',
    '/appointments/:id/status',
    async ({ actor, params, json }) => {
      // Front desk marks any visit; a doctor marks their own (ownedAppointment scopes it).
      const s = requireStaff(await actor(), r => isFrontDesk(r) || r === 'doctor')
      const { status } = await json<{ status: AppointmentStatus }>()
      if (status !== 'completed' && status !== 'no_show') throw new ApiError('Status must be completed or no_show.')
      const a = await ownedAppointment(s, params.id)
      if (a.status === 'cancelled') throw new ApiError('Cancelled appointments can’t be marked as attended.')
      must(await db().from('appointments').update({ status }).eq('id', a.id).select().single())
      await audit(s, `appointment.${status}`, a.reference, `Marked as ${status.replace('_', '-')}`)
      return viewOne(a.id, true)
    },
  ],

  [
    'POST',
    '/appointments/:id/calendar-sync',
    async ({ actor }) => {
      requireStaff(await actor())
      throw new ApiError('Calendar sync isn’t set up yet.', 501, 'not_implemented')
    },
  ],
]
