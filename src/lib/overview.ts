// Dashboard numbers. Pure function shared by the server API and mock mode.
import { addDays, clinicDate, fmt } from '@/lib/time'
import type { Appointment, AppointmentStatus, Conversation, Doctor, Handoff } from '@/types'

export function buildOverview(input: {
  appointments: Pick<Appointment, 'doctorId' | 'status' | 'startsAt' | 'createdAt' | 'source'>[]
  doctors: Pick<Doctor, 'id' | 'name' | 'active'>[]
  patientCount: number
  handoffs: Pick<Handoff, 'status'>[]
  conversations: Pick<Conversation, 'status'>[]
}) {
  const appts = input.appointments
  const today = clinicDate()
  const now = Date.now()
  const count = (s: AppointmentStatus) => appts.filter(a => a.status === s).length
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13))
  const trend = days.map(d => {
    const list = appts.filter(a => clinicDate(a.createdAt) === d)
    return {
      date: d,
      label: fmt.day(d),
      booked: list.length,
      ai: list.filter(a => a.source === 'ai').length,
      portal: list.filter(a => a.source === 'patient_portal').length,
      staff: list.filter(a => a.source === 'staff').length,
    }
  })
  const byDoctor = input.doctors.map(d => ({
    name: d.name.replace('Dr. ', ''),
    value: appts.filter(a => a.doctorId === d.id && a.status !== 'cancelled').length,
  }))
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i)
    return { label: fmt.day(d).split(',')[0], value: appts.filter(a => a.status === 'booked' && clinicDate(a.startsAt) === d).length }
  })
  return {
    total: appts.length,
    today: appts.filter(a => clinicDate(a.startsAt) === today && a.status !== 'cancelled').length,
    upcoming: appts.filter(a => a.status === 'booked' && Date.parse(a.startsAt) > now).length,
    completed: count('completed'),
    cancelled: count('cancelled'),
    noShow: count('no_show'),
    patients: input.patientCount,
    activeDoctors: input.doctors.filter(d => d.active).length,
    pendingHandoffs: input.handoffs.filter(h => h.status !== 'resolved').length,
    unresolvedConversations: input.conversations.filter(c => c.status !== 'resolved').length,
    byStatus: [
      { name: 'Booked', key: 'booked', value: count('booked') },
      { name: 'Completed', key: 'completed', value: count('completed') },
      { name: 'Cancelled', key: 'cancelled', value: count('cancelled') },
      { name: 'No-show', key: 'no_show', value: count('no_show') },
    ],
    trend,
    byDoctor,
    weekly,
  }
}

export type Overview = ReturnType<typeof buildOverview>
