// Generates a realistic, time-relative sample database for mock mode.
// Runs in the browser only (relative to "now"), persisted in localStorage.
import { doctors, scheduleWindows } from '@/lib/data/catalog'
import { addDays, clinicDate, clinicTimeToUtc, fromMinutes, toMinutes, weekdayOf } from '@/lib/time'
import type {
  Appointment,
  Doctor,
  AuditLog,
  Conversation,
  Handoff,
  HandoffNote,
  KnowledgeDocument,
  Message,
  Notification,
  Patient,
  ScheduleWindow,
  StaffMember,
  SystemEvent,
  TimeOff,
} from '@/types'

export interface MockDB {
  version: number
  patients: Patient[]
  staff: StaffMember[]
  appointments: Appointment[]
  windows: ScheduleWindow[]
  timeOff: TimeOff[]
  conversations: Conversation[]
  messages: Message[]
  handoffs: Handoff[]
  handoffNotes: HandoffNote[]
  notifications: Notification[]
  documents: KnowledgeDocument[]
  auditLogs: AuditLog[]
  systemEvents: SystemEvent[]
  doctorOverrides: Record<string, Partial<Doctor>>
  customDoctors?: Doctor[]
  staffExtra?: { inactive: string[] }
}

export const DB_VERSION = 4
export const DEMO_PATIENT_ID = 'pat-demo'

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const firstNames = ['Hamza', 'Zainab', 'Omar', 'Maryam', 'Ali', 'Hira', 'Faisal', 'Sana', 'Danish', 'Mahnoor', 'Saad', 'Iqra', 'Rehan', 'Amna', 'Talha', 'Noor']
const lastNames = ['Ali', 'Sheikh', 'Baig', 'Farooq', 'Ansari', 'Chaudhry', 'Mirza', 'Rizvi', 'Abbasi', 'Hashmi', 'Zaidi', 'Butt']
const reasons = ['Follow-up visit', 'Routine check-up', 'Persistent cough', 'Skin rash', 'Knee pain after running', 'Blood pressure review', 'Child vaccination', 'Dental cleaning', 'Sinus congestion', 'Back pain', 'Prenatal visit', 'Annual physical']

export function createSeed(now = new Date()): MockDB {
  const r = rng(42)
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)]
  const iso = (msAgo: number) => new Date(now.getTime() - msAgo).toISOString()
  const DAY = 86400000

  const patients: Patient[] = [
    {
      id: DEMO_PATIENT_ID,
      fullName: 'Hamza Ali',
      phone: '+923001234567',
      email: 'hamza@example.com',
      createdAt: iso(DAY * 140),
      preferences: { sms: true, email: true, whatsapp: false, language: 'en' },
    },
  ]
  for (let i = 0; i < 23; i++) {
    const name = `${firstNames[(i + 1) % firstNames.length]} ${lastNames[i % lastNames.length]}`
    patients.push({
      id: `pat-${i}`,
      fullName: name,
      phone: `+92300${String(1000000 + Math.floor(r() * 8999999))}`,
      createdAt: iso(DAY * Math.floor(5 + r() * 300)),
      preferences: { sms: true, email: false, whatsapp: r() > 0.5, language: r() > 0.7 ? 'ur' : 'en' },
    })
  }

  const staff: StaffMember[] = [
    { id: 'staff-admin', fullName: 'Nadia Hassan', email: 'nadia@asterhealth.example', role: 'admin' },
    { id: 'staff-recep', fullName: 'Imran Shah', email: 'imran@asterhealth.example', role: 'receptionist' },
    { id: 'staff-recep2', fullName: 'Kiran Aslam', email: 'kiran@asterhealth.example', role: 'receptionist' },
    { id: 'staff-sched', fullName: 'Waqas Ahmed', email: 'waqas@asterhealth.example', role: 'schedule_manager' },
  ]

  const today = clinicDate(now)
  const appointments: Appointment[] = []
  const taken = new Set<string>()
  const add = (a: Omit<Appointment, 'id' | 'reference' | 'createdAt' | 'calendarSync'> & { createdAt?: string }) => {
    const key = `${a.doctorId}|${a.startsAt}`
    if (taken.has(key)) return null
    taken.add(key)
    const doc = doctors.find(d => d.id === a.doctorId)!
    const appt: Appointment = {
      id: `apt-${appointments.length}`,
      reference: `AH-${(100000 + appointments.length * 7919).toString(36).toUpperCase().slice(-6)}`,
      createdAt: a.createdAt ?? new Date(Date.parse(a.startsAt) - DAY * (1 + Math.floor(r() * 6))).toISOString(),
      calendarSync: doc.calendarConnected ? (r() > 0.92 ? 'failed' : 'synced') : 'disabled',
      ...a,
    }
    appointments.push(appt)
    return appt
  }

  // Walk 45 days back and 21 days forward placing appointments inside real windows.
  for (let offset = -45; offset <= 21; offset++) {
    const date = addDays(today, offset)
    const wd = weekdayOf(date)
    for (const doc of doctors) {
      const ws = scheduleWindows.filter(w => w.doctorId === doc.id && w.weekday === wd)
      for (const w of ws) {
        const slotsInWindow = Math.floor((toMinutes(w.end) - toMinutes(w.start)) / doc.appointmentDuration)
        const density = offset < 0 ? 0.45 : offset === 0 ? 0.55 : Math.max(0.08, 0.5 - offset * 0.025)
        for (let s = 0; s < slotsInWindow; s++) {
          if (r() > density) continue
          const startMin = toMinutes(w.start) + s * doc.appointmentDuration
          const startsAt = clinicTimeToUtc(date, fromMinutes(startMin))
          const endsAt = clinicTimeToUtc(date, fromMinutes(startMin + doc.appointmentDuration))
          const past = Date.parse(endsAt) < now.getTime()
          const roll = r()
          const status: Appointment['status'] = past
            ? roll < 0.78 ? 'completed' : roll < 0.9 ? 'cancelled' : 'no_show'
            : roll < 0.1 ? 'cancelled' : 'booked'
          const sourceRoll = r()
          add({
            patientId: pick(patients.slice(1)).id,
            doctorId: doc.id,
            serviceId: doc.serviceIds[0],
            startsAt,
            endsAt,
            status,
            reason: pick(reasons),
            source: sourceRoll < 0.38 ? 'ai' : sourceRoll < 0.78 ? 'patient_portal' : 'staff',
            cancelledAt: status === 'cancelled' ? new Date(Date.parse(startsAt) - DAY).toISOString() : undefined,
          })
        }
      }
    }
  }

  // Demo patient history
  const placeDemo = (doctorId: string, dayOffset: number, status: Appointment['status'], reason: string) => {
    for (let k = 0; k < 7; k++) {
      const date = addDays(today, dayOffset + k * (dayOffset < 0 ? -1 : 1))
      const doc = doctors.find(d => d.id === doctorId)!
      const w = scheduleWindows.find(x => x.doctorId === doctorId && x.weekday === weekdayOf(date))
      if (!w) continue
      for (let m = toMinutes(w.start) + doc.appointmentDuration * 2; m + doc.appointmentDuration <= toMinutes(w.end); m += doc.appointmentDuration) {
        const startsAt = clinicTimeToUtc(date, fromMinutes(m))
        if (status === 'booked' && Date.parse(startsAt) < now.getTime() + 3 * 3600000) continue
        // Remove any generated appointment occupying this slot
        const clash = appointments.find(a => a.doctorId === doctorId && a.startsAt === startsAt)
        if (clash) clash.status = 'cancelled'
        taken.delete(`${doctorId}|${startsAt}`)
        return add({
          patientId: DEMO_PATIENT_ID,
          doctorId,
          serviceId: doc.serviceIds[0],
          startsAt,
          endsAt: clinicTimeToUtc(date, fromMinutes(m + doc.appointmentDuration)),
          status,
          reason,
          source: 'patient_portal',
        })
      }
    }
    return null
  }
  const upcoming = placeDemo('doc-sara', 2, 'booked', 'Blood pressure review')
  placeDemo('doc-hina', 9, 'booked', 'Dental cleaning')
  placeDemo('doc-ahmed', -12, 'completed', 'Annual physical')
  placeDemo('doc-ayesha', -34, 'completed', 'Skin rash')
  placeDemo('doc-shahriyar', -20, 'cancelled', 'Fever and sore throat')
  if (upcoming) upcoming.source = 'ai'

  // Time off
  const timeOff: TimeOff[] = [
    {
      id: 'to-1',
      doctorId: 'doc-ayesha',
      kind: 'leave',
      startsAt: clinicTimeToUtc(addDays(today, 6), '00:00'),
      endsAt: clinicTimeToUtc(addDays(today, 9), '00:00'),
      reason: 'Conference',
    },
    {
      id: 'to-2',
      doctorId: null,
      kind: 'holiday',
      startsAt: clinicTimeToUtc(addDays(today, 16), '00:00'),
      endsAt: clinicTimeToUtc(addDays(today, 17), '00:00'),
      reason: 'Public holiday',
    },
  ]
  // Cancel generated bookings that collide with time off so data stays consistent.
  for (const a of appointments) {
    if (a.status !== 'booked') continue
    const s = Date.parse(a.startsAt)
    if (timeOff.some(t => (t.doctorId === null || t.doctorId === a.doctorId) && s >= Date.parse(t.startsAt) && s < Date.parse(t.endsAt))) {
      a.status = 'cancelled'
      a.cancelledAt = iso(DAY * 2)
    }
  }

  // Conversations
  const conversations: Conversation[] = []
  const messages: Message[] = []
  const convo = (
    id: string,
    patientId: string,
    title: string,
    status: Conversation['status'],
    agoMin: number,
    thread: [Message['senderType'], string, string?][],
    assignedStaffId?: string,
  ) => {
    const updated = iso(agoMin * 60000)
    conversations.push({ id, patientId, title, status, createdAt: iso(agoMin * 60000 + thread.length * 60000), updatedAt: updated, assignedStaffId })
    thread.forEach(([senderType, content, senderName], i) =>
      messages.push({
        id: `${id}-m${i}`,
        conversationId: id,
        senderType,
        senderName,
        content,
        createdAt: iso((agoMin + (thread.length - i)) * 60000),
      }),
    )
  }
  convo('conv-demo-1', DEMO_PATIENT_ID, 'Booking with Dr. Sara', 'resolved', 60 * 26, [
    ['patient', 'Hi, I need to see a cardiologist this week.'],
    ['ai', 'I can help with that. Dr. Sara Khan (Cardiology) has openings on Monday, Wednesday and Friday evenings. Which day works best for you?'],
    ['patient', 'Wednesday evening please'],
    ['ai', 'Wednesday has slots at 5:00 PM, 5:30 PM and 7:00 PM. Shall I book 5:30 PM for a blood pressure review?'],
    ['patient', 'Yes please'],
    ['ai', 'Done — your appointment is confirmed. You can see it under "My appointments".'],
  ])
  convo('conv-demo-2', DEMO_PATIENT_ID, 'Parking question', 'open', 60 * 3, [
    ['patient', 'Is there parking at the clinic?'],
    ['ai', 'Yes — free parking is available in the clinic basement and on the service lane.'],
  ])
  convo('conv-1', 'pat-2', 'Billing dispute', 'needs_human', 14, [
    ['patient', 'I was charged twice for my last visit. I want to talk to someone.'],
    ['ai', 'I’m sorry about that. I’ve forwarded your request to our front desk team. A staff member will reply here as soon as possible.'],
    ['system', 'Conversation handed to clinic staff.'],
  ])
  convo('conv-2', 'pat-5', 'Reschedule problem', 'needs_human', 42, [
    ['patient', 'Mujhe apni appointment change karni hai lekin koi slot nahi mil raha'],
    ['ai', 'Main samajh gaya. Dr. Shahriyar ke paas is hafte koi khali slot nahi hai. Kya aap chahenge ke staff aapse rabta kare?'],
    ['patient', 'Haan please'],
    ['system', 'Conversation handed to clinic staff.'],
  ], 'staff-recep')
  convo('conv-3', 'pat-8', 'Report collection', 'needs_human', 95, [
    ['patient', 'Can someone from the clinic call me about my lab report?'],
    ['ai', 'I’ve asked our team to call you back. They’ll contact you on your registered number.'],
    ['system', 'Conversation handed to clinic staff.'],
    ['staff', 'Hello! This is Kiran from the front desk. Your report is ready — we’ll call you within the hour.', 'Kiran Aslam'],
  ], 'staff-recep2')
  convo('conv-4', 'pat-11', 'Opening hours', 'resolved', 60 * 6, [
    ['patient', 'Are you open on Sunday?'],
    ['ai', 'We are closed on Sundays. For emergencies, please call 1122.'],
  ])
  convo('conv-5', 'pat-3', 'Complaint about wait time', 'resolved', 60 * 30, [
    ['patient', 'I waited 50 minutes yesterday. This is not acceptable.'],
    ['ai', 'I’m sorry for the long wait. I’ve shared your feedback with our clinic manager.'],
    ['system', 'Conversation handed to clinic staff.'],
    ['staff', 'We apologise — a doctor was delayed by an emergency. We’ve added a note to prioritise your next visit.', 'Nadia Hassan'],
  ])

  const handoffs: Handoff[] = [
    { id: 'ho-1', conversationId: 'conv-1', patientId: 'pat-2', reason: 'Billing dispute — patient reports duplicate charge', priority: 'high', status: 'pending', createdAt: iso(13 * 60000), updatedAt: iso(13 * 60000) },
    { id: 'ho-2', conversationId: 'conv-2', patientId: 'pat-5', reason: 'Cannot find reschedule slot with Dr. Shahriyar', priority: 'normal', status: 'assigned', assignedStaffId: 'staff-recep', createdAt: iso(40 * 60000), updatedAt: iso(30 * 60000) },
    { id: 'ho-3', conversationId: 'conv-3', patientId: 'pat-8', reason: 'Patient requested a call back about lab report', priority: 'low', status: 'in_progress', assignedStaffId: 'staff-recep2', createdAt: iso(93 * 60000), updatedAt: iso(20 * 60000) },
    { id: 'ho-4', conversationId: 'conv-5', patientId: 'pat-3', reason: 'Complaint about waiting time', priority: 'normal', status: 'resolved', assignedStaffId: 'staff-admin', createdAt: iso(DAY * 1.3), updatedAt: iso(DAY) },
  ]
  const handoffNotes: HandoffNote[] = [
    { id: 'hn-1', handoffId: 'ho-2', staffId: 'staff-recep', content: 'Checking if Dr. Shahriyar can add an extra slot on Thursday.', createdAt: iso(25 * 60000) },
  ]

  const notifications: Notification[] = [
    { id: 'n1', patientId: DEMO_PATIENT_ID, kind: 'booking', title: 'Appointment confirmed', body: 'Your visit with Dr. Sara Khan is booked.', read: false, createdAt: iso(60 * 60000 * 26), href: upcoming ? `/patient/appointments/${upcoming.id}` : undefined },
    { id: 'n2', patientId: DEMO_PATIENT_ID, kind: 'schedule_change', title: 'Clinic holiday', body: 'The clinic will be closed for a public holiday in about two weeks.', read: false, createdAt: iso(60 * 60000 * 5) },
    { id: 'n3', patientId: DEMO_PATIENT_ID, kind: 'cancellation', title: 'Appointment cancelled', body: 'Your visit with Dr. Shahriyar Ali was cancelled.', read: true, createdAt: iso(DAY * 21) },
    { id: 'n4', patientId: DEMO_PATIENT_ID, kind: 'admin', title: 'Welcome to Aster Health', body: 'Your patient account is ready. You can book, reschedule and chat with us anytime.', read: true, createdAt: iso(DAY * 140) },
  ]

  const documents: KnowledgeDocument[] = [
    { id: 'doc-1', name: 'Clinic policies 2026.pdf', sizeBytes: 482113, sha256: 'a1f3…9c2e', status: 'indexed', uploadedBy: 'staff-admin', createdAt: iso(DAY * 30), updatedAt: iso(DAY * 30) },
    { id: 'doc-2', name: 'Services & fee schedule.pdf', sizeBytes: 211903, sha256: 'b7d0…11af', status: 'indexed', uploadedBy: 'staff-admin', createdAt: iso(DAY * 22), updatedAt: iso(DAY * 22) },
    { id: 'doc-3', name: 'Insurance panels.pdf', sizeBytes: 98112, sha256: 'c912…73bd', status: 'processing', uploadedBy: 'staff-admin', createdAt: iso(3 * 60000), updatedAt: iso(60000) },
    { id: 'doc-4', name: 'Doctor profiles (scanned).pdf', sizeBytes: 3812044, sha256: 'd04e…8810', status: 'failed', error: 'No extractable text found. OCR fallback is not enabled.', uploadedBy: 'staff-admin', createdAt: iso(DAY * 2), updatedAt: iso(DAY * 2) },
    { id: 'doc-5', name: 'Appointment preparation guide.pdf', sizeBytes: 154220, sha256: 'e55a…0b19', status: 'indexed', uploadedBy: 'staff-admin', createdAt: iso(DAY * 9), updatedAt: iso(DAY * 9) },
  ]

  const auditLogs: AuditLog[] = [
    { id: 'al-1', actorId: 'staff-sched', actorName: 'Waqas Ahmed', action: 'time_off.create', entity: 'Dr. Ayesha Malik', summary: 'Added leave (Conference)', createdAt: iso(DAY * 3) },
    { id: 'al-2', actorId: 'staff-admin', actorName: 'Nadia Hassan', action: 'document.upload', entity: 'Insurance panels.pdf', summary: 'Uploaded knowledge document', createdAt: iso(3 * 60000) },
    { id: 'al-3', actorId: 'staff-recep', actorName: 'Imran Shah', action: 'appointment.reschedule', entity: 'AH-7Q2K9P', summary: 'Rescheduled appointment for patient', createdAt: iso(DAY * 1.2) },
    { id: 'al-4', actorId: 'staff-sched', actorName: 'Waqas Ahmed', action: 'schedule.update', entity: 'Dr. Kamran Javed', summary: 'Changed Friday hours to 4:00 PM – 8:00 PM', createdAt: iso(DAY * 6) },
  ]

  const systemEvents: SystemEvent[] = [
    { id: 'se-1', level: 'error', source: 'calendar', message: 'Google Calendar sync failed for 2 appointments (token expired for Dr. Sara Khan).', createdAt: iso(45 * 60000), retryable: true },
    { id: 'se-2', level: 'warning', source: 'notifications', message: 'SMS provider not configured — notifications delivered in-app only.', createdAt: iso(DAY), retryable: false },
    { id: 'se-3', level: 'error', source: 'documents', message: 'Indexing failed: Doctor profiles (scanned).pdf', createdAt: iso(DAY * 2), retryable: true },
  ]

  return {
    version: DB_VERSION,
    patients,
    staff,
    appointments,
    windows: scheduleWindows,
    timeOff,
    conversations,
    messages,
    handoffs,
    handoffNotes,
    notifications,
    documents,
    auditLogs,
    systemEvents,
    doctorOverrides: {},
  }
}
