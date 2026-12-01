import { describe, expect, it } from 'vitest'
import { generateSlots, getAffectedAppointments, validateWindows } from '@/lib/scheduling'
import { addDays, clinicDate, clinicTimeToUtc, weekdayOf } from '@/lib/time'
import type { Appointment, ScheduleWindow, TimeOff } from '@/types'

const doctor = { id: 'd1', appointmentDuration: 20, active: true }
const windows: ScheduleWindow[] = [
  { id: 'w1', doctorId: 'd1', weekday: 1, start: '09:00', end: '13:00' },
  { id: 'w2', doctorId: 'd1', weekday: 1, start: '14:00', end: '17:00' },
]

/** A Monday comfortably inside the booking horizon. */
function nextMonday() {
  let d = addDays(clinicDate(), 7)
  while (weekdayOf(d) !== 1) d = addDays(d, 1)
  return d
}
const monday = nextMonday()
const longBefore = new Date(Date.parse(clinicTimeToUtc(monday, '00:00')) - 3 * 86400000)

function appt(start: string, status: Appointment['status'] = 'booked', id = 'a1'): Appointment {
  return {
    id,
    reference: 'X',
    patientId: 'p1',
    doctorId: 'd1',
    startsAt: clinicTimeToUtc(monday, start),
    endsAt: new Date(Date.parse(clinicTimeToUtc(monday, start)) + 20 * 60000).toISOString(),
    status,
    reason: 'test',
    source: 'patient_portal',
    calendarSync: 'disabled',
    createdAt: new Date().toISOString(),
  }
}

describe('time helpers', () => {
  it('converts Karachi local time to UTC (UTC+5)', () => {
    expect(clinicTimeToUtc('2026-12-07', '09:00')).toBe('2026-12-07T04:00:00.000Z')
  })
})

describe('generateSlots', () => {
  const base = { doctor, date: monday, windows, appointments: [], timeOff: [], now: longBefore }

  it('builds slots from working hours and visit length', () => {
    const slots = generateSlots(base)
    // 09:00–13:00 = 12 slots, 14:00–17:00 = 9 slots
    expect(slots).toHaveLength(21)
    expect(slots[0].startsAt).toBe(clinicTimeToUtc(monday, '09:00'))
  })

  it('respects the lunch break', () => {
    const starts = generateSlots(base).map(s => s.startsAt)
    expect(starts).not.toContain(clinicTimeToUtc(monday, '13:00'))
    expect(starts).not.toContain(clinicTimeToUtc(monday, '13:40'))
    expect(starts).toContain(clinicTimeToUtc(monday, '14:00'))
  })

  it('excludes booked slots but not cancelled ones', () => {
    const booked = generateSlots({ ...base, appointments: [appt('09:20')] }).map(s => s.startsAt)
    expect(booked).not.toContain(clinicTimeToUtc(monday, '09:20'))
    const cancelled = generateSlots({ ...base, appointments: [appt('09:20', 'cancelled')] }).map(s => s.startsAt)
    expect(cancelled).toContain(clinicTimeToUtc(monday, '09:20'))
  })

  it('lets a rescheduled booking ignore its own slot', () => {
    const starts = generateSlots({ ...base, appointments: [appt('09:20')], ignoreAppointmentId: 'a1' }).map(s => s.startsAt)
    expect(starts).toContain(clinicTimeToUtc(monday, '09:20'))
  })

  it('respects doctor time off and clinic holidays', () => {
    const leave: TimeOff = { id: 't', doctorId: 'd1', kind: 'leave', startsAt: clinicTimeToUtc(monday, '14:00'), endsAt: clinicTimeToUtc(monday, '17:00') }
    expect(generateSlots({ ...base, timeOff: [leave] })).toHaveLength(12)
    const holiday: TimeOff = { id: 'h', doctorId: null, kind: 'holiday', startsAt: clinicTimeToUtc(monday, '00:00'), endsAt: clinicTimeToUtc(addDays(monday, 1), '00:00') }
    expect(generateSlots({ ...base, timeOff: [holiday] })).toHaveLength(0)
  })

  it('excludes past slots and enforces the 60 minute lead time', () => {
    const now = new Date(clinicTimeToUtc(monday, '10:30'))
    const slots = generateSlots({ ...base, now })
    expect(slots[0].startsAt).toBe(clinicTimeToUtc(monday, '11:40'))
  })

  it('returns nothing beyond the booking horizon or for inactive doctors', () => {
    expect(generateSlots({ ...base, date: addDays(clinicDate(), 45), now: new Date() })).toHaveLength(0)
    expect(generateSlots({ ...base, doctor: { ...doctor, active: false } })).toHaveLength(0)
  })
})

describe('schedule changes', () => {
  it('detects appointments that fall outside new hours or inside new time off', () => {
    const appts = [appt('09:00', 'booked', 'morning'), appt('15:00', 'booked', 'afternoon')]
    const mornings = windows.filter(w => w.start === '09:00')
    const affected = getAffectedAppointments({ doctorId: 'd1', appointments: appts, proposedWindows: mornings, now: longBefore })
    expect(affected.map(a => a.id)).toEqual(['afternoon'])

    const off = [{ startsAt: clinicTimeToUtc(monday, '08:00'), endsAt: clinicTimeToUtc(monday, '10:00') }]
    expect(getAffectedAppointments({ doctorId: 'd1', appointments: appts, newTimeOff: off, now: longBefore }).map(a => a.id)).toEqual(['morning'])
  })

  it('validates windows', () => {
    expect(validateWindows([{ weekday: 1, start: '10:00', end: '09:00' }])).toHaveLength(1)
    expect(validateWindows([{ weekday: 1, start: '09:00', end: '12:00' }, { weekday: 1, start: '11:00', end: '13:00' }])).toHaveLength(1)
    expect(validateWindows(windows)).toHaveLength(0)
  })
})
