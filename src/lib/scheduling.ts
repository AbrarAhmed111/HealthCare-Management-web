// Deterministic scheduling rules (documents/web-plan.md §7).
// Mirrors what the FastAPI scheduling service must do. The UI uses this in
// mock mode; in live mode the backend is the source of truth.
import { site } from '@/config/site'
import { addDays, clinicDate, clinicTimeToUtc, fmt, fromMinutes, toMinutes, weekdayOf } from '@/lib/time'
import type { Appointment, Doctor, ISODate, ScheduleWindow, Slot, TimeOff, Weekday } from '@/types'

export interface SlotInput {
  doctor: Pick<Doctor, 'id' | 'appointmentDuration' | 'active'>
  date: ISODate
  windows: ScheduleWindow[]
  appointments: Pick<Appointment, 'doctorId' | 'startsAt' | 'endsAt' | 'status' | 'id'>[]
  timeOff: TimeOff[]
  busy?: { startsAt: string; endsAt: string }[] // Google Calendar busy intervals
  now?: Date
  ignoreAppointmentId?: string // when rescheduling, the old booking doesn't block
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  aStart < bEnd && bStart < aEnd

export function generateSlots(input: SlotInput): Slot[] {
  const { doctor, date, now = new Date() } = input
  if (!doctor.active) return []

  const today = clinicDate(now)
  const horizon = addDays(today, site.booking.horizonDays)
  if (date < today || date > horizon) return []

  const weekday = weekdayOf(date)
  const dayWindows = input.windows
    .filter(w => w.doctorId === doctor.id && w.weekday === weekday)
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))

  const earliest = now.getTime() + site.booking.leadTimeMinutes * 60000
  const blocked = [
    ...input.appointments
      .filter(a => a.doctorId === doctor.id && a.status === 'booked' && a.id !== input.ignoreAppointmentId)
      .map(a => [Date.parse(a.startsAt), Date.parse(a.endsAt)] as const),
    ...input.timeOff
      .filter(t => t.doctorId === doctor.id || t.doctorId === null)
      .map(t => [Date.parse(t.startsAt), Date.parse(t.endsAt)] as const),
    ...(input.busy ?? []).map(b => [Date.parse(b.startsAt), Date.parse(b.endsAt)] as const),
  ]

  const slots: Slot[] = []
  const step = doctor.appointmentDuration
  for (const w of dayWindows) {
    const endMin = toMinutes(w.end)
    for (let m = toMinutes(w.start); m + step <= endMin; m += step) {
      const startsAt = clinicTimeToUtc(date, fromMinutes(m))
      const endsAt = clinicTimeToUtc(date, fromMinutes(m + step))
      const s = Date.parse(startsAt)
      const e = Date.parse(endsAt)
      if (s < earliest) continue
      if (blocked.some(([bs, be]) => overlaps(s, e, bs, be))) continue
      slots.push({ startsAt, endsAt, label: fmt.time(startsAt) })
    }
  }
  return slots
}

/** Next N days (from today) where the doctor has at least one open slot. */
export function findNextAvailable(input: Omit<SlotInput, 'date'>, maxDays = site.booking.horizonDays) {
  const today = clinicDate(input.now ?? new Date())
  for (let i = 0; i <= maxDays; i++) {
    const date = addDays(today, i)
    const slots = generateSlots({ ...input, date })
    if (slots.length) return { date, slot: slots[0], count: slots.length }
  }
  return null
}

export function workingWeekdays(doctorId: string, windows: ScheduleWindow[]): Weekday[] {
  return [...new Set(windows.filter(w => w.doctorId === doctorId).map(w => w.weekday))].sort() as Weekday[]
}

/** Booked appointments that would fall outside a proposed weekly schedule or inside new time off. */
export function getAffectedAppointments(params: {
  doctorId: string
  appointments: Appointment[]
  proposedWindows?: ScheduleWindow[]
  newTimeOff?: Pick<TimeOff, 'startsAt' | 'endsAt'>[]
  now?: Date
}) {
  const now = (params.now ?? new Date()).getTime()
  return params.appointments.filter(a => {
    if (a.doctorId !== params.doctorId || a.status !== 'booked') return false
    const s = Date.parse(a.startsAt)
    const e = Date.parse(a.endsAt)
    if (s < now) return false

    if (params.newTimeOff?.some(t => overlaps(s, e, Date.parse(t.startsAt), Date.parse(t.endsAt)))) return true

    if (params.proposedWindows) {
      const date = clinicDate(a.startsAt)
      const wd = weekdayOf(date)
      const startMin = toMinutes(fmt24(a.startsAt))
      const endMin = startMin + Math.round((e - s) / 60000)
      const fits = params.proposedWindows.some(
        w => w.doctorId === params.doctorId && w.weekday === wd && toMinutes(w.start) <= startMin && endMin <= toMinutes(w.end),
      )
      if (!fits) return true
    }
    return false
  })
}

function fmt24(iso: string) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: site.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return f.format(new Date(iso))
}

export function validateWindows(windows: Pick<ScheduleWindow, 'weekday' | 'start' | 'end'>[]) {
  const errors: string[] = []
  const byDay = new Map<number, { s: number; e: number }[]>()
  for (const w of windows) {
    const s = toMinutes(w.start)
    const e = toMinutes(w.end)
    if (!(e > s)) errors.push(`End time must be after start time (${w.start}–${w.end}).`)
    const list = byDay.get(w.weekday) ?? []
    if (list.some(x => overlaps(s, e, x.s, x.e))) errors.push(`Working windows overlap on the same day.`)
    list.push({ s, e })
    byDay.set(w.weekday, list)
  }
  return [...new Set(errors)]
}
