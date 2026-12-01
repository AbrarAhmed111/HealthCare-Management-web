import 'server-only'
import { site } from '@/config/site'
import { ApiError } from '@/lib/api/client'
import { toE164 } from '@/lib/utils'
import type { Patient, StaffRole } from '@/types'
import { audit, db, isAdmin, isFrontDesk, must, notDoctor, notify, requireActor, requirePatient, requireStaff, toConversation, toNotification, toPatient, toStaff, toStaffNotification } from '../core'
import type { Routes } from '../router'
import { appointmentViews } from './appointments'

const ROLES: StaffRole[] = ['admin', 'receptionist', 'schedule_manager']
const EMAIL = /^\S+@\S+\.\S+$/
const UUID = /^[0-9a-f-]{36}$/i

type PatientPatch = Partial<Pick<Patient, 'fullName' | 'email' | 'preferences'>>

function patientColumns(p: PatientPatch) {
  const c: Record<string, unknown> = {}
  if (p.fullName !== undefined) {
    if (p.fullName.trim().length < 2) throw new ApiError('Enter your full name.')
    c.full_name = p.fullName.trim().slice(0, 120)
  }
  if (p.email !== undefined) {
    if (p.email && !EMAIL.test(p.email)) throw new ApiError('Enter a valid email address.')
    c.email = p.email?.trim() || null
  }
  if (p.preferences !== undefined) {
    const { sms, email, whatsapp, language } = p.preferences
    c.preferences = { sms: !!sms, email: !!email, whatsapp: !!whatsapp, language: language === 'ur' ? 'ur' : 'en' }
  }
  return c
}

export const peopleRoutes: Routes = [
  // ------------------------------------------------------------------ auth
  [
    'GET',
    '/auth/me',
    async ({ actor }) => {
      const a = requireActor(await actor())
      if (a.kind === 'staff') return { staff: { id: a.staffId, fullName: a.name, email: a.email, role: a.role, doctorId: a.doctorId }, patient: null }
      if (a.kind === 'patient') return { staff: null, patient: toPatient(must(await db().from('patients').select('*').eq('id', a.patientId).single())) }
      return { staff: null, patient: null }
    },
  ],

  // ------------------------------------------------------------------ patient self-service
  [
    'GET',
    '/patients/me',
    async ({ actor }) => {
      const s = requirePatient(await actor())
      return toPatient(must(await db().from('patients').select('*').eq('id', s.patientId).single()))
    },
  ],

  [
    'POST',
    '/patients/me',
    async ({ actor, json }) => {
      const a = requireActor(await actor())
      if (a.kind === 'patient') return toPatient(must(await db().from('patients').select('*').eq('id', a.patientId).single()))
      if (a.kind !== 'user' || !a.phone) throw new ApiError('Sign in with your mobile number first.', 403)
      const { fullName } = await json<{ fullName: string }>()
      const cols = patientColumns({ fullName })
      const row = must(await db().from('patients').insert({ ...cols, user_id: a.userId, phone: a.phone }).select().single())
      await notify(row.id, { kind: 'admin', title: `Welcome to ${site.shortName}`, body: 'Your patient account is ready.' })
      return toPatient(row)
    },
  ],

  [
    'PATCH',
    '/patients/me',
    async ({ actor, json }) => {
      const s = requirePatient(await actor())
      const cols = patientColumns(await json<PatientPatch>())
      return toPatient(must(await db().from('patients').update(cols).eq('id', s.patientId).select().single()))
    },
  ],

  // ------------------------------------------------------------------ patients (front desk)
  [
    'GET',
    '/patients',
    async ({ actor }) => {
      requireStaff(await actor(), isFrontDesk)
      const [p, a] = await Promise.all([db().from('patients').select('*').order('created_at', { ascending: false }).limit(5000), db().from('appointments').select('patient_id, status, starts_at')])
      const appts = must(a)
      return must(p).map(row => {
        const mine = appts.filter(x => x.patient_id === row.id)
        const last = mine.filter(x => x.status === 'completed').sort((x, y) => String(y.starts_at).localeCompare(String(x.starts_at)))[0]
        return { ...toPatient(row), appointmentCount: mine.length, lastVisit: last ? new Date(last.starts_at).toISOString() : undefined }
      })
    },
  ],

  [
    'POST',
    '/patients',
    async ({ actor, json }) => {
      const s = requireStaff(await actor(), isFrontDesk)
      const input = await json<{ fullName: string; phone: string; email?: string }>()
      const phone = toE164(input.phone ?? '')
      if (!phone) throw new ApiError('Enter a valid mobile number.')
      const cols = patientColumns({ fullName: input.fullName, email: input.email })
      const existing = must(await db().from('patients').select('id').eq('phone', phone).maybeSingle())
      if (existing) throw new ApiError('A patient with this mobile number already exists. Search for them instead.', 409)
      const row = must(
        await db()
          .from('patients')
          .insert({ ...cols, phone, preferences: { sms: true, email: !!input.email, whatsapp: false, language: 'en' } })
          .select()
          .single(),
      )
      await audit(s, 'patient.create', row.full_name, 'Registered patient at front desk')
      return toPatient(row)
    },
  ],

  [
    'GET',
    '/patients/:id',
    async ({ actor, params }) => {
      requireStaff(await actor(), isFrontDesk)
      if (!UUID.test(params.id)) throw new ApiError('Patient not found.', 404)
      const patient = toPatient(must(await db().from('patients').select('*').eq('id', params.id).maybeSingle(), 'Patient not found.'))
      const [a, c] = await Promise.all([db().from('appointments').select('id').eq('patient_id', patient.id), db().from('conversations').select('*').eq('patient_id', patient.id).order('updated_at', { ascending: false })])
      const appointments = (await appointmentViews(must(a).map(r => r.id), false)).sort((x, y) => y.startsAt.localeCompare(x.startsAt))
      return { patient, appointments, conversations: must(c).map(toConversation) }
    },
  ],

  [
    'PATCH',
    '/patients/:id',
    async ({ actor, params, json }) => {
      const s = requireStaff(await actor(), isFrontDesk)
      if (!UUID.test(params.id)) throw new ApiError('Patient not found.', 404)
      const body = await json<Pick<PatientPatch, 'fullName' | 'email'>>()
      const cols = patientColumns({ fullName: body.fullName, email: body.email })
      const row = must(await db().from('patients').update(cols).eq('id', params.id).select().maybeSingle(), 'Patient not found.')
      await audit(s, 'patient.update', row.full_name, 'Updated contact details')
      return toPatient(row)
    },
  ],

  // ------------------------------------------------------------------ notifications
  [
    'GET',
    '/notifications/me',
    async ({ actor }) => {
      const a = requireActor(await actor())
      if (a.kind !== 'patient') return []
      return must(await db().from('notifications').select('*').eq('patient_id', a.patientId).order('created_at', { ascending: false }).limit(100)).map(toNotification)
    },
  ],

  [
    'POST',
    '/notifications/me/read',
    async ({ actor, json }) => {
      const s = requirePatient(await actor())
      const { ids } = await json<{ ids: string[] | 'all' }>()
      let q = db().from('notifications').update({ read: true }).eq('patient_id', s.patientId)
      if (ids !== 'all') {
        if (!Array.isArray(ids) || !ids.every(id => UUID.test(id))) throw new ApiError('Invalid notification ids.')
        q = q.in('id', ids)
      }
      must(await q.select('id'))
    },
  ],

  // ------------------------------------------------------------------ staff notifications
  [
    'GET',
    '/staff-notifications/me',
    async ({ actor }) => {
      const s = requireStaff(await actor())
      return must(await db().from('staff_notifications').select('*').eq('staff_id', s.staffId).order('created_at', { ascending: false }).limit(60)).map(toStaffNotification)
    },
  ],

  [
    'POST',
    '/staff-notifications/me/read',
    async ({ actor, json }) => {
      const s = requireStaff(await actor())
      const { ids } = await json<{ ids: string[] | 'all' }>()
      let q = db().from('staff_notifications').update({ read: true }).eq('staff_id', s.staffId).eq('read', false)
      if (ids !== 'all') {
        if (!Array.isArray(ids) || !ids.every(id => UUID.test(id))) throw new ApiError('Invalid notification ids.')
        q = q.in('id', ids)
      }
      must(await q.select('id'))
    },
  ],

  // ------------------------------------------------------------------ staff accounts
  [
    'GET',
    '/staff',
    async ({ actor, query }) => {
      const me = requireStaff(await actor(), notDoctor)
      const all = query.get('include_inactive') === 'true'
      if (all && !isAdmin(me.role)) throw new ApiError('You do not have permission to do that.', 403)
      let q = db().from('staff').select('*').order('full_name')
      if (!all) q = q.eq('active', true)
      return must(await q).map(toStaff)
    },
  ],

  [
    'POST',
    '/staff/invitations',
    async ({ actor, json, req }) => {
      const me = requireStaff(await actor(), isAdmin)
      const input = await json<{ fullName: string; email: string; role: StaffRole }>()
      const fullName = String(input.fullName ?? '').trim()
      const email = String(input.email ?? '').trim().toLowerCase()
      if (fullName.length < 2) throw new ApiError('Enter a name.')
      if (!EMAIL.test(email)) throw new ApiError('Enter a valid work email.')
      if (!ROLES.includes(input.role)) throw new ApiError('Choose a role.')
      if (must(await db().from('staff').select('id').eq('email', email).maybeSingle())) throw new ApiError('Someone with that email is already on the team.', 409)
      const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim() || new URL(req.url).origin
      const invited = await db().auth.admin.inviteUserByEmail(email, { redirectTo: `${origin}/staff/set-password`, data: { full_name: fullName } })
      if (invited.error || !invited.data.user) {
        const exists = /already|registered/i.test(invited.error?.message ?? '')
        throw new ApiError(exists ? 'This email already has an account. Use a different work email.' : 'Could not send the invitation. Please try again.', exists ? 409 : 502)
      }
      must(await db().from('staff').insert({ id: invited.data.user.id, full_name: fullName, email, role: input.role }).select().single())
      await audit(me, 'staff.invite', email, `Invited as ${input.role.replace('_', ' ')}`)
    },
  ],

  [
    'PATCH',
    '/staff/:id',
    async ({ actor, params, json }) => {
      const me = requireStaff(await actor(), isAdmin)
      const body = await json<{ role?: StaffRole; active?: boolean }>()
      if (params.id === me.staffId) throw new ApiError(body.role ? 'You can’t change your own role.' : 'You can’t deactivate your own account.')
      if (!UUID.test(params.id)) throw new ApiError('Staff member not found.', 404)
      const cols: Record<string, unknown> = {}
      if (body.role !== undefined) {
        if (!ROLES.includes(body.role)) throw new ApiError('Choose a role.')
        cols.role = body.role
      }
      if (body.active !== undefined) cols.active = !!body.active
      const row = must(await db().from('staff').update(cols).eq('id', params.id).select().maybeSingle(), 'Staff member not found.')
      if (body.role) await audit(me, 'staff.role', row.full_name, `Role changed to ${body.role.replace('_', ' ')}`)
      if (body.active !== undefined) await audit(me, body.active ? 'staff.activate' : 'staff.deactivate', row.full_name, body.active ? 'Reactivated account' : 'Deactivated account')
      return toStaff(row)
    },
  ],
]
