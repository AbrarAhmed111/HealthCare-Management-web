import 'server-only'
import { site } from '@/config/site'
import { ApiError } from '@/lib/api/client'
import { findNextAvailable, generateSlots, getAffectedAppointments, validateWindows } from '@/lib/scheduling'
import { addDays, clinicDate, clinicTimeToUtc, fmt } from '@/lib/time'
import type { Doctor, ScheduleWindow, TimeOff } from '@/types'
import { audit, db, isAdmin, must, notify, ownsDoctor, requireScheduleAccess, requireStaff, toAppointment, toDoctor, toTimeOff, toWindow } from '../core'
import type { Routes } from '../router'
import { appointmentViews } from './appointments'

// ------------------------------------------------------------------ data helpers

export async function loadDoctor(id: string): Promise<Doctor> {
  return toDoctor(must(await db().from('doctors').select('*').eq('id', id).maybeSingle(), 'Doctor not found.'))
}

/** Everything slot generation needs for one doctor between two clinic dates. */
export async function slotData(doctorId: string, from: string, to: string) {
  doctorId = safeId(doctorId)
  const start = clinicTimeToUtc(from, '00:00')
  const end = clinicTimeToUtc(addDays(to, 1), '00:00')
  const [w, a, t] = await Promise.all([
    db().from('schedule_windows').select('*').eq('doctor_id', doctorId),
    db().from('appointments').select('id, doctor_id, starts_at, ends_at, status').eq('doctor_id', doctorId).eq('status', 'booked').lt('starts_at', end).gt('ends_at', start),
    db().from('time_off').select('*').or(`doctor_id.eq.${doctorId},doctor_id.is.null`).lt('starts_at', end).gt('ends_at', start),
  ])
  return {
    windows: must(w).map(toWindow),
    appointments: must(a).map(r => ({ id: r.id, doctorId: r.doctor_id, startsAt: new Date(r.starts_at).toISOString(), endsAt: new Date(r.ends_at).toISOString(), status: r.status })),
    timeOff: must(t).map(toTimeOff),
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Doctor ids are interpolated into PostgREST `or` filters, so allow only safe characters. */
function safeId(id: string) {
  if (!/^[\w-]{1,64}$/.test(id)) throw new ApiError('Doctor not found.', 404)
  return id
}

// ------------------------------------------------------------------ doctor profiles

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const accents = ['from-brand-400 to-brand-700', 'from-sky-400 to-indigo-600', 'from-amber-400 to-orange-600', 'from-fuchsia-400 to-rose-600', 'from-emerald-400 to-teal-700', 'from-violet-400 to-purple-700']

type DoctorBody = Partial<Pick<Doctor, 'name' | 'title' | 'specialty' | 'bio' | 'consultationFee' | 'appointmentDuration' | 'experienceYears' | 'languages' | 'serviceIds' | 'education' | 'photo' | 'active' | 'calendarConnected'>>

function validateDoctor(d: DoctorBody) {
  if (!d.name || d.name.trim().length < 3) throw new ApiError('Enter the doctor’s full name.')
  if (!d.specialty?.trim()) throw new ApiError('Choose a specialty.')
  if (!(Number(d.consultationFee) >= 0)) throw new ApiError('Enter a valid fee.')
  if (![15, 20, 30, 45, 60].includes(Number(d.appointmentDuration))) throw new ApiError('Choose a visit length.')
}

/** Uploaded photos arrive as data URLs; store them in the public bucket. */
async function storePhoto(doctorId: string, photo: string | undefined | null): Promise<string | null | undefined> {
  if (photo === undefined) return undefined
  if (!photo) return null
  if (!photo.startsWith('data:')) return photo
  const m = /^data:(image\/(webp|png|jpeg));base64,(.+)$/.exec(photo)
  if (!m) throw new ApiError('Photo must be a WebP, PNG or JPEG image.')
  const bytes = Buffer.from(m[3], 'base64')
  if (bytes.length > 2 * 1024 * 1024) throw new ApiError('Photo must be 2 MB or smaller.')
  const path = `${doctorId}/${Date.now()}.${m[2] === 'jpeg' ? 'jpg' : m[2]}`
  const up = await db().storage.from('doctor-photos').upload(path, bytes, { contentType: m[1], upsert: true })
  if (up.error) throw new ApiError('Could not upload the photo. Please try again.', 500)
  return db().storage.from('doctor-photos').getPublicUrl(path).data.publicUrl
}

function columns(b: DoctorBody) {
  const c: Record<string, unknown> = {}
  if (b.name !== undefined) c.name = b.name.trim().startsWith('Dr') ? b.name.trim() : `Dr. ${b.name.trim()}`
  if (b.title !== undefined) c.title = b.title.trim()
  if (b.specialty !== undefined) c.specialty = b.specialty
  if (b.bio !== undefined) c.bio = b.bio.trim()
  if (b.consultationFee !== undefined) c.consultation_fee = Math.round(Number(b.consultationFee))
  if (b.appointmentDuration !== undefined) c.appointment_duration = Number(b.appointmentDuration)
  if (b.experienceYears !== undefined) c.experience_years = Math.max(0, Math.round(Number(b.experienceYears)))
  if (b.languages !== undefined) c.languages = b.languages
  if (b.serviceIds !== undefined) c.service_ids = b.serviceIds
  if (b.education !== undefined) c.education = b.education
  if (b.active !== undefined) c.active = !!b.active
  if (b.calendarConnected !== undefined) c.calendar_connected = !!b.calendarConnected
  return c
}

export const doctorRoutes: Routes = [
  ['GET', '/doctors', async () => must(await db().from('doctors').select('*').order('created_at').order('id')).map(toDoctor)],

  [
    'POST',
    '/doctors',
    async ({ actor, json }) => {
      const me = requireStaff(await actor(), isAdmin)
      const body = await json<DoctorBody>()
      validateDoctor(body)
      const cols = columns(body)
      let slug = slugify(String(cols.name))
      const taken = must(await db().from('doctors').select('id').eq('slug', slug).maybeSingle())
      if (taken) slug += '-' + Math.random().toString(36).slice(2, 5)
      const row = must(
        await db()
          .from('doctors')
          .insert({ ...cols, slug, rating: 5, reviews: 0, accent: accents[Math.floor(Math.random() * accents.length)] })
          .select()
          .single(),
      )
      const photo = await storePhoto(row.id, body.photo)
      if (photo) must(await db().from('doctors').update({ photo }).eq('id', row.id).select().single())
      await audit(me, 'doctor.create', row.name, 'Added doctor profile')
      return loadDoctor(row.id)
    },
  ],

  [
    'PATCH',
    '/doctors/:id',
    async ({ actor, json, params }) => {
      const me = requireStaff(await actor(), isAdmin)
      const current = await loadDoctor(params.id)
      const body = await json<DoctorBody>()
      validateDoctor({ ...current, ...body })
      const cols = columns(body)
      if ('photo' in body) {
        const photo = await storePhoto(current.id, body.photo)
        if (photo !== current.photo) {
          cols.photo = photo ?? null
          cols.cutout = null // a replaced or removed photo also retires the built-in cutout
        }
      }
      must(await db().from('doctors').update(cols).eq('id', current.id).select().single())
      const changed = Object.keys(body).filter(k => k !== 'photo' || cols.photo !== undefined)
      await audit(me, 'doctor.update', current.name, changed.length <= 3 ? `Changed ${changed.join(', ')}` : 'Edited doctor profile')
      return loadDoctor(current.id)
    },
  ],

  // ------------------------------------------------------------------ public availability

  ['GET', '/doctors/:id/hours', async ({ params }) => must(await db().from('schedule_windows').select('*').eq('doctor_id', params.id)).map(toWindow)],

  [
    'GET',
    '/doctors/:id/slots',
    async ({ params, query }) => {
      const date = query.get('date') ?? ''
      if (!DATE.test(date)) throw new ApiError('Pick a valid date.')
      const doctor = await loadDoctor(params.id)
      const data = await slotData(doctor.id, date, date)
      return generateSlots({ doctor, date, ...data, ignoreAppointmentId: query.get('ignore') ?? undefined })
    },
  ],

  [
    'GET',
    '/doctors/:id/availability',
    async ({ params, query }) => {
      const days = Math.min(31, Math.max(1, Number(query.get('days')) || 14))
      const doctor = await loadDoctor(params.id)
      const today = clinicDate()
      const data = await slotData(doctor.id, today, addDays(today, days - 1))
      return Array.from({ length: days }, (_, i) => {
        const date = addDays(today, i)
        return { date, count: generateSlots({ doctor, date, ...data }).length }
      })
    },
  ],

  [
    'GET',
    '/doctors/:id/next-available',
    async ({ params }) => {
      const doctor = await loadDoctor(params.id)
      const today = clinicDate()
      const data = await slotData(doctor.id, today, addDays(today, site.booking.horizonDays))
      return findNextAvailable({ doctor, ...data })
    },
  ],

  // ------------------------------------------------------------------ schedules (staff)

  [
    'GET',
    '/doctors/:id/schedule',
    async ({ actor, params }) => {
      const s = requireStaff(await actor())
      safeId(params.id)
      if (s.role === 'doctor' && !ownsDoctor(s, params.id)) throw new ApiError('You do not have permission to do that.', 403)
      const [w, t] = await Promise.all([
        db().from('schedule_windows').select('*').eq('doctor_id', params.id),
        db().from('time_off').select('*').or(`doctor_id.eq.${params.id},doctor_id.is.null`).order('starts_at'),
      ])
      return { windows: must(w).map(toWindow), timeOff: must(t).map(toTimeOff) }
    },
  ],

  [
    'POST',
    '/doctors/:id/schedule/preview',
    async ({ actor, params, json }) => {
      requireScheduleAccess(await actor(), params.id)
      const change = await json<{ windows?: ScheduleWindow[]; timeOff?: Pick<TimeOff, 'startsAt' | 'endsAt'>[] }>()
      const errors = change.windows ? validateWindows(change.windows) : []
      if (errors.length) throw new ApiError(errors[0])
      const upcoming = must(await db().from('appointments').select('*').eq('doctor_id', params.id).eq('status', 'booked').gt('starts_at', new Date().toISOString())).map(toAppointment)
      const affected = getAffectedAppointments({ doctorId: params.id, appointments: upcoming, proposedWindows: change.windows?.map(w => ({ ...w, doctorId: params.id })), newTimeOff: change.timeOff })
      return appointmentViews(affected.map(a => a.id), true)
    },
  ],

  [
    'PUT',
    '/doctors/:id/schedule',
    async ({ actor, params, json }) => {
      const me = requireScheduleAccess(await actor(), params.id)
      const doctor = await loadDoctor(params.id)
      const body = await json<{ windows: ScheduleWindow[]; cancelIds?: string[] }>()
      const windows = body.windows ?? []
      const errors = validateWindows(windows)
      if (errors.length) throw new ApiError(errors[0])
      const cancelled = must(
        await db().rpc('replace_schedule', {
          p_doctor_id: doctor.id,
          p_windows: windows.map(w => ({ weekday: w.weekday, start: w.start, end: w.end })),
          p_cancel_ids: body.cancelIds ?? [],
        }),
      ).map(toAppointment)
      await notifyRebook(cancelled, doctor.name)
      await audit(me, 'schedule.update', doctor.name, `Updated weekly hours (${windows.length} windows)${cancelled.length ? `, cancelled ${cancelled.length} affected` : ''}`)
    },
  ],

  [
    'POST',
    '/time-off',
    async ({ actor, json }) => {
      const t = await json<Omit<TimeOff, 'id'> & { cancelIds?: string[] }>()
      // A doctor adds time off only for themselves; clinic-wide holidays stay with schedulers.
      const me = requireScheduleAccess(await actor(), t.doctorId ?? null)
      if (!['leave', 'holiday', 'block'].includes(t.kind)) throw new ApiError('Choose a type of time off.')
      if (!(Date.parse(t.endsAt) > Date.parse(t.startsAt))) throw new ApiError('End must be after start.')
      const name = t.doctorId ? (await loadDoctor(t.doctorId)).name : 'All doctors'
      const cancelled = must(
        await db().rpc('add_time_off', {
          p_doctor_id: t.doctorId ?? null,
          p_kind: t.kind,
          p_starts_at: t.startsAt,
          p_ends_at: t.endsAt,
          p_reason: t.reason?.trim() || null,
          p_cancel_ids: t.cancelIds ?? [],
        }),
      ).map(toAppointment)
      await notifyRebook(cancelled, name)
      await audit(me, 'time_off.create', name, `Added ${t.kind}${t.reason ? ` (${t.reason})` : ''}: ${fmt.dateTime(t.startsAt)} → ${fmt.dateTime(t.endsAt)}`)
    },
  ],

  [
    'DELETE',
    '/time-off/:id',
    async ({ actor, params }) => {
      const current = must(await db().from('time_off').select('doctor_id').eq('id', params.id).maybeSingle(), 'Time off not found.')
      const me = requireScheduleAccess(await actor(), current.doctor_id)
      const row = must(await db().from('time_off').delete().eq('id', params.id).select().maybeSingle(), 'Time off not found.')
      const name = row.doctor_id ? (await loadDoctor(row.doctor_id)).name : 'All doctors'
      await audit(me, 'time_off.delete', name, `Removed ${row.kind}`)
    },
  ],
]

async function notifyRebook(cancelled: { patientId: string; doctorId: string; startsAt: string }[], doctorName: string) {
  await Promise.all(
    cancelled.map(a =>
      notify(a.patientId, {
        kind: 'schedule_change',
        title: 'Your appointment needs rebooking',
        body: `${doctorName} is unavailable on ${fmt.dateTime(a.startsAt)}. Please choose a new time.`,
        href: `/patient/book?doctor=${a.doctorId}`,
      }),
    ),
  )
}
