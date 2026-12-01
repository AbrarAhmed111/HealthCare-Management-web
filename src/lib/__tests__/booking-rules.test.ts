import { beforeEach, describe, expect, it } from 'vitest'
import { appointmentsApi, authApi, doctorsApi } from '@/lib/api/services'
import { useSession } from '@/lib/auth/session'
import { resetMockDb } from '@/lib/mock/db'
import { addDays, clinicDate, weekdayOf } from '@/lib/time'

// Booking rules (documents/web-plan.md §7), also enforced by src/server/routes.
// Runs against the mock service layer.

function nextMonday() {
  let d = addDays(clinicDate(), 7)
  while (weekdayOf(d) !== 1) d = addDays(d, 1)
  return d
}

async function freeSlots() {
  const slots = await doctorsApi.slots('doc-ahmed', nextMonday())
  expect(slots.length).toBeGreaterThan(2)
  return slots
}

beforeEach(() => {
  resetMockDb()
  useSession.getState().signIn(authApi.demoPatient())
})

describe('booking', () => {
  it('books a free slot and removes it from availability', async () => {
    const [slot] = await freeSlots()
    const a = await appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: slot.startsAt, reason: 'Check-up' })
    expect(a.status).toBe('booked')
    expect((await freeSlots()).map(s => s.startsAt)).not.toContain(slot.startsAt)
  })

  it('prevents double booking the same slot', async () => {
    const [slot] = await freeSlots()
    await appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: slot.startsAt, reason: 'First' })
    await expect(appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: slot.startsAt, reason: 'Second' })).rejects.toMatchObject({ status: 409 })
  })

  it('requires a reason', async () => {
    const [slot] = await freeSlots()
    await expect(appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: slot.startsAt, reason: '  ' })).rejects.toThrow()
  })
})

describe('ownership', () => {
  it('lets the owner cancel and frees the slot', async () => {
    const [slot] = await freeSlots()
    const a = await appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: slot.startsAt, reason: 'Check-up' })
    await appointmentsApi.cancel(a.id)
    expect((await freeSlots()).map(s => s.startsAt)).toContain(slot.startsAt)
  })

  it('does not let another patient see or cancel the appointment', async () => {
    const [slot] = await freeSlots()
    const a = await appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: slot.startsAt, reason: 'Check-up' })
    useSession.getState().signIn({ kind: 'patient', userId: 'pat-3', patientId: 'pat-3', name: 'Other', phone: '+923000000000' })
    await expect(appointmentsApi.get(a.id)).rejects.toMatchObject({ status: 404 })
    await expect(appointmentsApi.cancel(a.id)).rejects.toMatchObject({ status: 404 })
  })

  it('blocks patients from staff-only actions', async () => {
    await expect(appointmentsApi.all()).rejects.toMatchObject({ status: 403 })
  })
})

describe('rescheduling', () => {
  it('moves the booking and cancels the original', async () => {
    const [a1, a2] = await freeSlots()
    const a = await appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: a1.startsAt, reason: 'Check-up' })
    const moved = await appointmentsApi.reschedule(a.id, a2.startsAt)
    expect(moved.startsAt).toBe(a2.startsAt)
    expect((await appointmentsApi.get(a.id)).status).toBe('cancelled')
  })

  it('keeps the original booking when the new slot is taken', async () => {
    const [s1, s2] = await freeSlots()
    const mine = await appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: s1.startsAt, reason: 'Mine' })
    await appointmentsApi.book({ doctorId: 'doc-ahmed', startsAt: s2.startsAt, reason: 'Blocker' })
    await expect(appointmentsApi.reschedule(mine.id, s2.startsAt)).rejects.toMatchObject({ status: 409 })
    expect((await appointmentsApi.get(mine.id)).status).toBe('booked')
  })
})
