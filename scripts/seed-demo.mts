// Fills the linked Supabase project with realistic demo activity: patients,
// appointments (past and upcoming), AI chats, handoffs, notifications, contact
// messages, time off, knowledge documents, audit logs and system events.
//
// Run:   npm run db:demo            (refuses if patients already exist)
//        npm run db:demo -- --reset (deletes existing demo activity first)
//
// Doctors and weekly hours are read from the database (supabase/seed.sql).
// Demo staff accounts are created without passwords, so nobody can sign in as them.
import { createHash, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (run with --env-file=.env).')
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const reset = process.argv.includes('--reset')

// ------------------------------------------------------------------ helpers
let seed = 20261201
const r = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296)
const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]
const between = (a: number, b: number) => a + r() * (b - a)
const int = (a: number, b: number) => Math.floor(between(a, b + 1))
const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const NOW = Date.now()
const iso = (ms: number) => new Date(ms).toISOString()

// Clinic time is Asia/Karachi (UTC+5, no daylight saving).
const OFFSET = 5 * HOUR
const clinicDate = (ms: number) => new Date(ms + OFFSET).toISOString().slice(0, 10)
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)
const weekday = (d: string) => new Date(d + 'T00:00:00Z').getUTCDay()
const at = (d: string, minutes: number) => Date.parse(d + 'T00:00:00Z') - OFFSET + minutes * MIN
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const dayLabel = (ms: number) => new Date(ms + OFFSET).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
const timeLabel = (ms: number) => new Date(ms + OFFSET).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })

function must<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`)
  return res.data
}
async function insert(table: string, rows: object[]) {
  for (let i = 0; i < rows.length; i += 400) must(await sb.from(table).insert(rows.slice(i, i + 400)), `insert ${table}`)
  console.log(`  ${table}: ${rows.length}`)
}

// ------------------------------------------------------------------ reset / guard
const DEMO_STAFF = [
  { fullName: 'Nadia Hassan', email: 'nadia@asterhealth.example', role: 'admin' },
  { fullName: 'Imran Shah', email: 'imran@asterhealth.example', role: 'receptionist' },
  { fullName: 'Kiran Aslam', email: 'kiran@asterhealth.example', role: 'receptionist' },
  { fullName: 'Waqas Ahmed', email: 'waqas@asterhealth.example', role: 'schedule_manager' },
] as const

const { count: existing } = await sb.from('patients').select('id', { count: 'exact', head: true })
if (existing && !reset) {
  console.error(`The database already has ${existing} patients. Re-run with --reset to replace the demo activity.`)
  process.exit(1)
}
if (reset) {
  console.log('Removing existing activity…')
  const all = (t: string, col = 'id') => sb.from(t).delete().not(col, 'is', null)
  for (const t of ['handoff_notes', 'handoffs', 'messages', 'conversations', 'notifications']) must(await all(t), `clear ${t}`)
  must(await sb.from('appointments').update({ rescheduled_from_id: null }).not('rescheduled_from_id', 'is', null), 'unlink reschedules')
  for (const t of ['appointments', 'patients', 'time_off', 'contact_messages', 'audit_logs', 'system_events']) must(await all(t), `clear ${t}`)
  const docs = must(await sb.from('documents').select('storage_path'), 'list documents')
  if (docs.length) await sb.storage.from('knowledge').remove(docs.map(d => d.storage_path))
  must(await all('documents'), 'clear documents')
}

// ------------------------------------------------------------------ staff
console.log('Staff…')
const { data: userList } = await sb.auth.admin.listUsers({ perPage: 1000 })
for (const s of DEMO_STAFF) {
  let user = userList.users.find(u => u.email === s.email)
  if (!user) {
    const { data, error } = await sb.auth.admin.createUser({ email: s.email, email_confirm: true, user_metadata: { full_name: s.fullName } })
    if (error) throw new Error(`create ${s.email}: ${error.message}`)
    user = data.user
  }
  must(await sb.from('staff').upsert({ id: user.id, full_name: s.fullName, email: s.email, role: s.role, created_at: iso(NOW - int(200, 400) * DAY) }), 'upsert staff')
}
const staff = must(await sb.from('staff').select('id, full_name, role'), 'load staff')
const byRole = (role: string) => staff.filter(s => s.role === role)
const frontDesk = [...byRole('receptionist'), ...byRole('admin')]
const nadia = staff.find(s => s.full_name === 'Nadia Hassan')!
const waqas = staff.find(s => s.full_name === 'Waqas Ahmed')!
const receptionists = byRole('receptionist')

// ------------------------------------------------------------------ doctors
const doctors = must(await sb.from('doctors').select('*').eq('active', true), 'load doctors') as {
  id: string; name: string; specialty: string; service_ids: string[]; appointment_duration: number; calendar_connected: boolean
}[]
const windows = must(await sb.from('schedule_windows').select('doctor_id, weekday, start_time, end_time'), 'load windows')
if (!doctors.length || !windows.length) throw new Error('No doctors or weekly hours found. Run supabase/seed.sql first.')
const short = (name: string) => name.replace(/^Dr\.?\s*/, '').split(' ')[0]

// ------------------------------------------------------------------ patients
console.log('Generating…')
const male = ['Hamza', 'Omar', 'Ali', 'Faisal', 'Danish', 'Saad', 'Rehan', 'Talha', 'Usman', 'Bilal', 'Asad', 'Junaid', 'Kashif', 'Adeel', 'Zeeshan', 'Fahad', 'Shoaib', 'Arslan', 'Haris', 'Waleed', 'Imtiaz', 'Naveed', 'Sohail', 'Tariq', 'Yasir', 'Moiz', 'Ahsan', 'Raza']
const female = ['Zainab', 'Maryam', 'Hira', 'Sana', 'Mahnoor', 'Iqra', 'Amna', 'Noor', 'Ayesha', 'Fatima', 'Rabia', 'Mehwish', 'Saba', 'Komal', 'Anum', 'Sidra', 'Areeba', 'Hafsa', 'Laiba', 'Nimra', 'Shazia', 'Bushra', 'Farah', 'Javeria', 'Aleena', 'Huma']
const last = ['Ali', 'Sheikh', 'Baig', 'Farooq', 'Ansari', 'Chaudhry', 'Mirza', 'Rizvi', 'Abbasi', 'Hashmi', 'Zaidi', 'Butt', 'Qureshi', 'Malik', 'Khan', 'Siddiqui', 'Awan', 'Bhatti', 'Raja', 'Gillani', 'Durrani', 'Naqvi', 'Javed', 'Iqbal', 'Aslam']

type P = { id: string; full_name: string; phone: string; email: string | null; preferences: object; created_at: string; weight: number; female: boolean }
const phones = new Set<string>()
const patients: P[] = Array.from({ length: 220 }, () => {
  const isF = r() < 0.55
  const first = pick(isF ? female : male)
  const lastName = pick(last)
  let phone: string
  do phone = `+923${int(0, 4)}${int(0, 9)}${String(int(1000000, 9999999))}`
  while (phones.has(phone))
  phones.add(phone)
  const urdu = r() < 0.3
  return {
    id: randomUUID(),
    full_name: `${first} ${lastName}`,
    phone,
    email: r() < 0.45 ? `${first}.${lastName}${int(1, 99)}@example.com`.toLowerCase() : null,
    preferences: { sms: r() > 0.1, email: r() > 0.6, whatsapp: r() > 0.45, language: urdu ? 'ur' : 'en' },
    // Older patients were registered earlier; growth is steeper in recent months.
    created_at: iso(NOW - Math.pow(r(), 1.6) * 420 * DAY),
    weight: Math.pow(r(), 3) * 6 + 0.3, // a few regulars, many occasional visitors
    female: isF,
  }
})
const totalWeight = patients.reduce((s, p) => s + p.weight, 0)
const pickPatient = (filter?: (p: P) => boolean) => {
  const pool = filter ? patients.filter(filter) : patients
  let x = r() * pool.reduce((s, p) => s + p.weight, 0)
  for (const p of pool) if ((x -= p.weight) <= 0) return p
  return pool[0]
}
void totalWeight

// ------------------------------------------------------------------ time off
const today = clinicDate(NOW)
const docBy = (kw: RegExp) => doctors.find(d => kw.test(d.specialty)) ?? pick(doctors)
const holidayDate = addDays(today, 16)
const leaveDoc = docBy(/derm/i)
const leaveStart = addDays(today, 6)
const pastLeaveDoc = docBy(/cardio/i)
const timeOff = [
  { id: randomUUID(), doctor_id: null, kind: 'holiday', starts_at: iso(at(holidayDate, 0)), ends_at: iso(at(holidayDate, 24 * 60)), reason: 'Public holiday' },
  { id: randomUUID(), doctor_id: leaveDoc.id, kind: 'leave', starts_at: iso(at(leaveStart, 0)), ends_at: iso(at(addDays(leaveStart, 2), 24 * 60)), reason: 'Medical conference' },
  { id: randomUUID(), doctor_id: pastLeaveDoc.id, kind: 'leave', starts_at: iso(at(addDays(today, -24), 0)), ends_at: iso(at(addDays(today, -22), 24 * 60)), reason: 'Annual leave' },
  { id: randomUUID(), doctor_id: docBy(/pedia/i).id, kind: 'block', starts_at: iso(at(addDays(today, 3), 17 * 60)), ends_at: iso(at(addDays(today, 3), 18 * 60)), reason: 'Vaccination drive at school' },
]
const offFor = (doctorId: string, start: number, end: number) =>
  timeOff.find(t => (t.doctor_id === null || t.doctor_id === doctorId) && Date.parse(t.starts_at) < end && Date.parse(t.ends_at) > start)

// ------------------------------------------------------------------ appointments
const reasonsBy: [RegExp, string[]][] = [
  [/cardio/i, ['Chest tightness on exertion', 'Blood pressure review', 'Palpitations', 'ECG follow-up', 'Cholesterol report review', 'Shortness of breath when climbing stairs']],
  [/derm/i, ['Acne treatment', 'Skin rash on arms', 'Hair fall', 'Eczema flare-up', 'Mole check', 'Pigmentation on face']],
  [/pedia|child/i, ['Child vaccination', 'Fever for two days', 'Growth check-up', 'Cough and runny nose', 'Ear pain', 'Newborn check-up']],
  [/gyn|obst|women/i, ['Prenatal visit', 'Irregular periods', 'Ultrasound review', 'PCOS follow-up', 'Postnatal check-up']],
  [/dent/i, ['Dental cleaning', 'Toothache', 'Filling', 'Bleeding gums', 'Braces consultation', 'Wisdom tooth pain']],
  [/ortho|bone/i, ['Knee pain after running', 'Lower back pain', 'Shoulder stiffness', 'Ankle sprain', 'Neck pain']],
  [/ent|ear/i, ['Sinus congestion', 'Ear blockage', 'Sore throat', 'Tonsillitis', 'Hearing check']],
]
const generalReasons = ['Fever and sore throat', 'Routine check-up', 'Persistent cough', 'Stomach pain', 'Diabetes follow-up', 'Annual physical', 'Fatigue and weakness', 'Headache for a week', 'Lab report review', 'Follow-up visit']
const reasonFor = (spec: string) => pick(reasonsBy.find(([k]) => k.test(spec))?.[1] ?? generalReasons)

type A = {
  id: string; reference: string; patient_id: string; doctor_id: string; service_id: string | null; starts_at: string; ends_at: string
  status: string; reason: string; source: string; calendar_sync: string; created_at: string; cancelled_at: string | null; rescheduled_from_id: string | null
}
const candidates: { doc: (typeof doctors)[number]; start: number; end: number; w: number; offset: number }[] = []
for (let offset = -75; offset <= 24; offset++) {
  const d = addDays(today, offset)
  for (const doc of doctors) {
    for (const w of windows.filter(x => x.doctor_id === doc.id && x.weekday === weekday(d))) {
      for (let m = toMin(w.start_time); m + doc.appointment_duration <= toMin(w.end_time); m += doc.appointment_duration) {
        const start = at(d, m)
        const end = start + doc.appointment_duration * MIN
        if (offFor(doc.id, start, end)) continue
        // Busier recently (the clinic is growing), mornings of upcoming days fill first.
        const weight = offset <= 0 ? 0.55 + 0.45 * (1 + offset / 75) : Math.max(0.12, 1 - offset / 18)
        candidates.push({ doc, start, end, w: weight, offset })
      }
    }
  }
}
const TARGET = 860
const sumW = candidates.reduce((s, c) => s + c.w, 0)
let refN = 0
const reference = () => 'AH-' + (0x2a3f1 + ++refN * 7919).toString(36).toUpperCase().slice(-6)
const appointments: A[] = []
for (const c of candidates) {
  if (r() > (TARGET * c.w) / sumW) continue
  const past = c.end < NOW
  const roll = r()
  const status = past ? (roll < 0.8 ? 'completed' : roll < 0.91 ? 'cancelled' : 'no_show') : roll < 0.07 ? 'cancelled' : 'booked'
  // AI share grows over time as more patients use the assistant.
  const aiShare = 0.22 + 0.25 * Math.min(1, (c.offset + 75) / 90)
  const sRoll = r()
  const source = sRoll < aiShare ? 'ai' : sRoll < aiShare + 0.4 ? 'patient_portal' : 'staff'
  let created = c.start - between(0.2, source === 'staff' ? 3 : 9) * DAY
  // Upcoming visits were booked over the past days, not all just now.
  if (created > NOW - 5 * MIN) created = NOW - Math.pow(r(), 1.4) * Math.min(12, Math.max(1, (c.start - NOW) / DAY + 3)) * DAY - int(5, 120) * MIN
  const p = pickPatient()
  if (Date.parse(p.created_at) > created) p.created_at = iso(created - between(0.01, 30) * DAY)
  appointments.push({
    id: randomUUID(),
    reference: reference(),
    patient_id: p.id,
    doctor_id: c.doc.id,
    service_id: c.doc.service_ids[0] ?? null,
    starts_at: iso(c.start),
    ends_at: iso(c.end),
    status,
    reason: reasonFor(c.doc.specialty),
    source,
    calendar_sync: c.doc.calendar_connected ? (r() < 0.93 ? 'synced' : r() < 0.6 ? 'failed' : 'pending') : 'disabled',
    created_at: iso(created),
    cancelled_at: status === 'cancelled' ? iso(Math.min(NOW - 10 * MIN, c.start - between(2, 40) * HOUR)) : null,
    rescheduled_from_id: null,
  })
}
// A few reschedules: the original slot a week earlier was cancelled and moved.
for (const a of appointments.filter(x => x.status !== 'cancelled' && r() < 0.035)) {
  const orig = Date.parse(a.starts_at) - 7 * DAY
  const old: A = {
    ...a,
    id: randomUUID(),
    starts_at: iso(orig),
    ends_at: iso(orig + (Date.parse(a.ends_at) - Date.parse(a.starts_at))),
    status: 'cancelled',
    created_at: iso(Date.parse(a.created_at) - between(3, 10) * DAY),
    cancelled_at: a.created_at,
  }
  a.rescheduled_from_id = old.id
  appointments.push(old)
}
// Bookings that were on the leave days were cancelled when the leave was added.
const leaveCancelled = appointments.filter(a => a.doctor_id === leaveDoc.id && a.status === 'booked' && Date.parse(a.starts_at) >= at(leaveStart, 0) && Date.parse(a.starts_at) < at(addDays(leaveStart, 3), 0))
const leaveAddedAt = NOW - 2 * DAY - 3 * HOUR

// ------------------------------------------------------------------ conversations
type Msg = { id: string; conversation_id: string; sender_type: string; sender_name: string | null; content: string; created_at: string }
type Conv = { id: string; patient_id: string; title: string; status: string; assigned_staff_id: string | null; created_at: string; updated_at: string }
type Ho = { id: string; conversation_id: string; patient_id: string; reason: string; priority: string; status: string; assigned_staff_id: string | null; created_at: string; updated_at: string }
const conversations: Conv[] = []
const messages: Msg[] = []
const handoffs: Ho[] = []
const notes: { id: string; handoff_id: string; staff_id: string; content: string; created_at: string }[] = []
type Turn = ['patient' | 'ai' | 'staff' | 'system', string]

function addConversation(p: P, title: string, start: number, turns: Turn[], opts: { status?: string; staff?: (typeof staff)[number] } = {}) {
  const id = randomUUID()
  let t = start
  for (const [who, content] of turns) {
    messages.push({ id: randomUUID(), conversation_id: id, sender_type: who, sender_name: who === 'staff' ? opts.staff?.full_name ?? 'Clinic staff' : null, content, created_at: iso(t) })
    t += who === 'ai' ? between(4, 20) * 1000 : who === 'staff' ? between(1, 30) * MIN : between(0.4, 4) * MIN
  }
  const updated = Math.min(t, NOW - 30_000)
  conversations.push({ id, patient_id: p.id, title, status: opts.status ?? 'resolved', assigned_staff_id: opts.staff?.id ?? null, created_at: iso(start), updated_at: iso(updated) })
  return { id, end: updated }
}

// 1) AI bookings: every recent AI-sourced appointment came from a chat.
const docById = new Map(doctors.map(d => [d.id, d]))
const patientById = new Map(patients.map(p => [p.id, p]))
for (const a of appointments.filter(x => x.source === 'ai' && Date.parse(x.created_at) > NOW - 40 * DAY && !x.rescheduled_from_id).slice(0, 95)) {
  const p = patientById.get(a.patient_id)!
  const doc = docById.get(a.doctor_id)!
  const s = Date.parse(a.starts_at)
  const urdu = (p.preferences as { language: string }).language === 'ur'
  const turns: Turn[] = urdu
    ? [
        ['patient', pick(['Assalam o alaikum', 'AoA, appointment chahiye', 'Salam, mujhe doctor se milna hai'])],
        ['ai', 'Walaikum assalam! Main Aster Health ki receptionist assistant hoon. Aap kis masle ke liye aana chahte hain?'],
        ['patient', `${a.reason.toLowerCase()} ke liye. ${doc.specialty} wale doctor available hain?`],
        ['ai', `Ji, ${doc.name} (${doc.specialty}) available hain. Sab se qareeb slots: ${dayLabel(s)} ko ${timeLabel(s)} aur ${timeLabel(s + doc.appointment_duration * MIN)}. Kaunsa theek rahega?`],
        ['patient', `${timeLabel(s)} theek hai`],
        ['ai', `Aapki appointment confirm ho gayi hai: ${doc.name}, ${dayLabel(s)}, ${timeLabel(s)}. Reference: ${a.reference}. Barah-e-karam 10 minute pehle tashreef layein.`],
        ['patient', pick(['Shukriya', 'JazakAllah', 'Theek hai, shukriya'])],
      ]
    : [
        ['patient', pick([`Hi, I need to see a doctor for ${a.reason.toLowerCase()}`, `Hello, can I book an appointment? ${a.reason}`, `I want an appointment with a ${doc.specialty.toLowerCase()} doctor`])],
        ['ai', `I can help with that. ${doc.name} (${doc.specialty}) has openings on ${dayLabel(s)}: ${timeLabel(s)} or ${timeLabel(s + doc.appointment_duration * MIN)}. Which works for you?`],
        ['patient', pick([`${timeLabel(s)} please`, `The ${timeLabel(s)} one`, `${timeLabel(s)} works`])],
        ['ai', `You're booked with ${doc.name} on ${dayLabel(s)} at ${timeLabel(s)}. Your reference is ${a.reference}. Please arrive 10 minutes early and bring any previous reports.`],
        ...(r() < 0.5 ? ([['patient', pick(['What is the fee?', 'Do I need to bring anything?', 'Is parking available?'])], ['ai', pick([`The consultation fee for ${doc.name} is listed on the profile page and is paid at reception. We accept cash, card and JazzCash.`, 'Please bring your CNIC and any previous prescriptions or lab reports.', 'Yes, there is free parking in front of the clinic building.'])]] as Turn[]) : []),
        ['patient', pick(['Thanks!', 'Great, thank you', 'Perfect 👍', 'ok thanks'])],
      ]
  const c = addConversation(p, a.reason, Date.parse(a.created_at) - between(2, 6) * MIN, turns)
  if (Date.parse(a.created_at) > NOW - 6 * HOUR) conversations.find(x => x.id === c.id)!.status = 'open'
}

// 2) Questions the AI answers on its own.
const faqs: [string, Turn[]][] = [
  ['Clinic timings', [['patient', 'What are your timings on Sunday?'], ['ai', 'We are open Monday to Saturday, 9 AM to 9 PM. On Sundays the clinic is closed, but you can still book online or here for the coming week.'], ['patient', 'ok']]],
  ['Location', [['patient', 'Where is the clinic exactly?'], ['ai', 'We are on Main Boulevard, Gulberg III, Lahore, next to the pharmacy. There is free parking in front of the building. Would you like the Google Maps link?'], ['patient', 'Yes please'], ['ai', 'Here it is: https://maps.google.com/?q=Aster+Health+Clinic. Let me know if you need anything else.']]],
  ['Fees', [['patient', 'How much is the consultation fee for a skin specialist?'], ['ai', 'Dermatology consultations start from Rs 3,500. Follow-up visits within 14 days are charged at half the fee.'], ['patient', 'Ok and can I pay by card?'], ['ai', 'Yes, we accept cash, debit/credit cards, JazzCash and Easypaisa at reception.']]],
  ['Lab tests', [['patient', 'Do you do blood tests here?'], ['ai', 'Yes, our partner lab collects samples at the clinic from 8 AM to 2 PM, Monday to Saturday. Most reports are ready within 24 hours and can be shared on WhatsApp.'], ['patient', 'Do I need to fast?'], ['ai', 'For sugar and cholesterol tests, please fast for 10 to 12 hours (water is fine). For other tests no fasting is needed.']]],
  ['Insurance', [['patient', 'Is State Life insurance accepted?'], ['ai', 'We accept State Life, Jubilee, Adamjee and EFU health panels for consultations. Please bring your insurance card and CNIC. Lab tests may need prior approval from your insurer.'], ['patient', 'thanks']]],
  ['Sunday appointment', [['patient', 'Kya Sunday ko appointment mil sakti hai?'], ['ai', 'Maaf kijiye, clinic Sunday ko band hota hai. Monday se Saturday subah 9 se raat 9 baje tak appointment mil sakti hai. Kya main aapke liye Monday ka slot dekhoon?'], ['patient', 'Nahi abhi nahi, shukriya']]],
  ['Child vaccine', [['patient', 'My baby is 6 weeks old, which vaccines are due?'], ['ai', 'At 6 weeks the EPI schedule includes the first doses of the pentavalent, polio, pneumococcal and rotavirus vaccines. Our paediatrician can give them and record them in your child’s card. Would you like to book a vaccination visit?'], ['patient', 'Yes, next week'], ['ai', 'Sure. Please choose a day on the booking page or tell me which day suits you and I will check the openings.']]],
  ['Report collection', [['patient', 'How can I get my lab report?'], ['ai', 'Reports are sent on WhatsApp to the number you registered with, and you can also collect a printed copy from reception with your reference number.'], ['patient', 'Got it']]],
  ['Female doctor', [['patient', 'Is there a lady doctor available for a checkup?'], ['ai', 'Yes. Several of our doctors are women, including our gynaecologist and dermatologist. You can filter by specialty on the Doctors page. Would you like me to find the next available slot?'], ['patient', 'Not now, thanks']]],
  ['Walk-in', [['patient', 'Can I just walk in without an appointment?'], ['ai', 'Walk-ins are welcome when a doctor has a free slot, but booked patients are seen first. Booking ahead (even an hour before) usually saves you waiting time.']]],
  ['Prescription refill', [['patient', 'I need a refill of my BP medicine, do I need to come in?'], ['ai', 'For a new prescription the doctor needs to see you, but a short follow-up visit is enough. Your cardiologist has follow-up slots this week. Shall I check them?'], ['patient', 'Yes please check Thursday'], ['ai', 'Thursday has openings in the evening. Please confirm on the booking page or tell me the time you prefer.']]],
]
for (let i = 0; i < 70; i++) {
  const [title, turns] = pick(faqs)
  const start = NOW - Math.pow(r(), 1.3) * 45 * DAY
  const c = addConversation(pickPatient(), title, start, turns)
  if (start > NOW - 5 * HOUR) conversations.find(x => x.id === c.id)!.status = 'open'
}

// 3) Reschedules and cancellations through chat.
for (const a of appointments.filter(x => x.status === 'cancelled' && x.cancelled_at && Date.parse(x.cancelled_at) > NOW - 30 * DAY && x.source !== 'staff').slice(0, 28)) {
  const p = patientById.get(a.patient_id)!
  const doc = docById.get(a.doctor_id)!
  const s = Date.parse(a.starts_at)
  addConversation(p, 'Cancel appointment', Date.parse(a.cancelled_at!) - 3 * MIN, [
    ['patient', pick([`I can't make it to my appointment on ${dayLabel(s)}, please cancel`, 'Please cancel my appointment, something came up', `Mujhe ${dayLabel(s)} wali appointment cancel karni hai`])],
    ['ai', `I found your appointment with ${doc.name} on ${dayLabel(s)} at ${timeLabel(s)} (${a.reference}). Do you want me to cancel it?`],
    ['patient', 'Yes'],
    ['ai', 'Done, your appointment is cancelled. You can book again anytime here or on the website.'],
  ])
}

// 4) Conversations handed to staff.
type HT = { title: string; reason: string; priority: string; turns: Turn[]; reply: string; note: string }
const handoffTemplates: HT[] = [
  { title: 'Billing issue', reason: 'Billing dispute: patient reports duplicate charge', priority: 'high', turns: [['patient', 'I was charged twice for my last visit, both on my card'], ['ai', 'I’m sorry about that. Billing questions need our front desk, so I’ve forwarded your request. A staff member will reply here shortly.'], ['system', 'Conversation handed to clinic staff.']], reply: 'Hi, this is the front desk. I can see two transactions; the second one has been reversed and should show in your account within 3–5 working days. Sorry for the trouble.', note: 'Checked POS log, duplicate reversed. Ref sent to patient.' },
  { title: 'Reschedule problem', reason: 'Cannot find a reschedule slot this week', priority: 'normal', turns: [['patient', 'Mujhe apni appointment change karni hai lekin koi slot nahi mil raha'], ['ai', 'Main samajh gaya. Is hafte koi khali slot nahi hai. Kya aap chahenge ke staff aapse rabta kare?'], ['patient', 'Haan please'], ['system', 'Conversation handed to clinic staff.']], reply: 'Assalam o alaikum, doctor sahab ne Thursday shaam 6:40 par extra slot de diya hai. Kya ye theek rahega?', note: 'Asked doctor for an extra Thursday slot, approved.' },
  { title: 'Lab report question', reason: 'Patient requested a call back about lab report', priority: 'low', turns: [['patient', 'My HbA1c report came 7.9, is that bad? Can the doctor call me'], ['ai', 'I can’t interpret test results, but I’ve asked the clinic team to get back to you. If you feel unwell, please visit the clinic or emergency.'], ['system', 'Conversation handed to clinic staff.']], reply: 'Hello, the doctor has reviewed your report and would like to see you for a short follow-up. I’ve reserved a slot for you this week, please confirm.', note: 'Doctor wants follow-up within 7 days. Called patient, no answer, replied in chat.' },
  { title: 'Complaint', reason: 'Complaint about waiting time', priority: 'normal', turns: [['patient', 'I waited 50 minutes past my appointment time today. This is not acceptable'], ['ai', 'I’m sorry about the wait. I’ve shared your complaint with the clinic team so they can look into it.'], ['system', 'Conversation handed to clinic staff.']], reply: 'We’re sorry for the long wait today. The doctor was delayed by an emergency case. We’ve noted this and your next consultation will be at no charge.', note: 'Manager approved fee waiver for next visit.' },
  { title: 'Possible emergency', reason: 'Possible emergency mentioned', priority: 'urgent', turns: [['patient', 'My father has chest pain since morning and is sweating'], ['ai', 'This could be an emergency. Please call 1122 or go to the nearest emergency department right away. I’ve also alerted our clinic staff.'], ['system', 'Conversation handed to clinic staff.']], reply: 'Please take him to the emergency department immediately, or call 1122. We have informed our cardiologist. Let us know how he is doing.', note: 'Called the family, patient taken to emergency. Follow up tomorrow.' },
  { title: 'Talk to a person', reason: 'Patient asked to speak to staff', priority: 'normal', turns: [['patient', 'Can I talk to a real person please'], ['ai', 'Of course. I’ve forwarded your request to our clinic team. A staff member will reply in this chat as soon as possible.'], ['system', 'Conversation handed to clinic staff.']], reply: 'Hi, this is the front desk. How can I help you today?', note: 'Wanted to ask about a medical certificate for office. Explained process.' },
  { title: 'Medical certificate', reason: 'Request for a sick-leave certificate', priority: 'low', turns: [['patient', 'I need a medical certificate for my office for the 3 days I was sick'], ['ai', 'Medical certificates are issued by the doctor who saw you. I’ve passed your request to the clinic team.'], ['system', 'Conversation handed to clinic staff.']], reply: 'Your certificate is ready. You can collect it from reception or we can send a scanned copy on WhatsApp.', note: 'Doctor signed certificate, scanned copy sent.' },
  { title: 'Insurance claim', reason: 'Insurance claim paperwork needed', priority: 'normal', turns: [['patient', 'My insurance company is asking for an itemised bill and the doctor’s notes'], ['ai', 'I’ve forwarded this to our front desk, who handle insurance paperwork.'], ['system', 'Conversation handed to clinic staff.']], reply: 'We’ve prepared the itemised invoice and consultation summary. You can collect them from reception after 4 PM.', note: 'Docs prepared and stamped.' },
  { title: 'Wrong prescription', reason: 'Pharmacy could not read prescription', priority: 'high', turns: [['patient', 'The pharmacy says they can’t read one medicine name on my prescription'], ['ai', 'Thanks for letting us know. I’ve asked the clinic team to confirm with the doctor.'], ['system', 'Conversation handed to clinic staff.']], reply: 'The second medicine is Esomeprazole 40 mg, once daily before breakfast for 14 days. We’ve also sent a typed copy on WhatsApp.', note: 'Confirmed with doctor, typed copy sent.' },
]
const statusPlan = ['pending', 'pending', 'pending', 'assigned', 'assigned', 'in_progress', 'in_progress', 'reopened', ...Array(16).fill('resolved')]
statusPlan.forEach((status, i) => {
  const t = handoffTemplates[i % handoffTemplates.length]
  const p = pickPatient()
  const ageH = status === 'pending' ? between(0.1, 3) : status === 'assigned' ? between(1, 8) : status === 'in_progress' ? between(3, 30) : status === 'reopened' ? between(30, 80) : between(20, 40 * 24)
  const start = NOW - ageH * HOUR
  const who = pick(frontDesk)
  const replied = status !== 'pending' && status !== 'assigned'
  const turns: Turn[] = [...t.turns, ...(replied ? ([['staff', t.reply], ['patient', pick(['Thank you so much', 'Ok, thanks', 'JazakAllah', 'Alright'])]] as Turn[]) : [])]
  if (status === 'reopened') turns.push(['patient', 'Actually I still have not received it, can you check again?'], ['system', 'Conversation handed to clinic staff.'])
  const c = addConversation(p, t.title, start, turns, { status: status === 'resolved' ? 'resolved' : 'needs_human', staff: status === 'pending' ? undefined : who })
  const hid = randomUUID()
  handoffs.push({ id: hid, conversation_id: c.id, patient_id: p.id, reason: t.reason, priority: status === 'resolved' && t.priority === 'urgent' ? 'urgent' : t.priority, status, assigned_staff_id: status === 'pending' ? null : who.id, created_at: iso(start + 40_000), updated_at: iso(c.end) })
  if (status === 'in_progress' || status === 'resolved' || status === 'reopened') notes.push({ id: randomUUID(), handoff_id: hid, staff_id: who.id, content: t.note, created_at: iso(Math.min(c.end, NOW - MIN)) })
})

// ------------------------------------------------------------------ notifications
const notifications: object[] = []
const note = (patient_id: string, kind: string, title: string, body: string, when: number, href?: string) =>
  notifications.push({ id: randomUUID(), patient_id, kind, title, body, href: href ?? null, read: when < NOW - 3 * DAY ? r() < 0.9 : r() < 0.3, created_at: iso(when) })
for (const a of appointments) {
  const doc = docById.get(a.doctor_id)!
  const s = Date.parse(a.starts_at)
  const created = Date.parse(a.created_at)
  if (created < NOW - 35 * DAY) continue
  note(a.patient_id, a.rescheduled_from_id ? 'reschedule' : 'booking', a.rescheduled_from_id ? 'Appointment moved' : 'Appointment confirmed', `Your visit with ${doc.name} is on ${dayLabel(s)} at ${timeLabel(s)}.`, created + 5000, `/patient/appointments/${a.id}`)
  if (a.status === 'cancelled' && a.cancelled_at && !a.rescheduled_from_id && !appointments.some(x => x.rescheduled_from_id === a.id)) note(a.patient_id, 'cancellation', 'Appointment cancelled', `Your visit with ${doc.name} on ${dayLabel(s)} was cancelled.`, Date.parse(a.cancelled_at) + 5000)
}
for (const a of leaveCancelled) {
  a.status = 'cancelled'
  a.cancelled_at = iso(leaveAddedAt)
  const doc = docById.get(a.doctor_id)!
  note(a.patient_id, 'schedule_change', 'Doctor unavailable', `${doc.name} is away on ${dayLabel(Date.parse(a.starts_at))}, so your visit was cancelled. Please choose a new time.`, leaveAddedAt + 60_000, '/patient/book')
}
for (const h of handoffs.filter(x => !['pending', 'assigned'].includes(x.status))) note(h.patient_id, 'staff_reply', 'New reply from the clinic', 'A staff member replied to your message.', Date.parse(h.updated_at) - 2 * MIN, '/patient/chat')
for (const p of patients.filter(() => r() < 0.6)) note(p.id, 'schedule_change', 'Clinic holiday', `The clinic will be closed on ${dayLabel(at(holidayDate, 600))} for a public holiday.`, NOW - 26 * HOUR)
for (const p of patients) note(p.id, 'admin', 'Welcome to Aster Health', 'Your patient account is ready. You can book, reschedule and chat with us anytime.', Date.parse(p.created_at) + MIN)

// ------------------------------------------------------------------ contact messages
const contactTexts: [string, string][] = [
  ['general', 'Do you have a physiotherapist at the clinic?'],
  ['appointments', 'I booked online but did not get an SMS confirmation. Please check.'],
  ['billing', 'Please send me the invoice for my visit last week for my company reimbursement.'],
  ['general', 'Are you open on Eid days?'],
  ['feedback', 'Dr. Sara was very kind and explained everything clearly. Thank you!'],
  ['appointments', 'Can I book for my mother who doesn’t use a smartphone?'],
  ['general', 'Do you offer home visits for elderly patients?'],
  ['feedback', 'Reception staff were very helpful today. Waiting area AC was not working though.'],
  ['billing', 'Is there a family package for regular check-ups?'],
  ['general', 'Which ultrasound machine do you use? My doctor asked for a 4D scan.'],
  ['appointments', 'My son missed his vaccination date, can we still come?'],
  ['general', 'Is there a pharmacy inside the clinic?'],
  ['feedback', 'Online booking was very easy, booked in 2 minutes.'],
  ['general', 'Do you need a referral to see the cardiologist?'],
  ['billing', 'Can I pay with Easypaisa?'],
  ['appointments', 'I want to change the doctor for my next visit.'],
  ['general', 'Are COVID and flu vaccines available?'],
]
const contacts = contactTexts.map(([topic, message], i) => {
  const p = pick(patients)
  const when = NOW - Math.pow(i / contactTexts.length, 1.2) * 30 * DAY - between(0.2, 6) * HOUR
  return { id: randomUUID(), name: p.full_name, phone: p.phone, topic, message, handled: when < NOW - 2 * DAY ? r() < 0.9 : r() < 0.3, created_at: iso(when) }
})

// ------------------------------------------------------------------ audit log
const audits: object[] = []
const log = (s: { id: string; full_name: string } | null, action: string, entity: string, summary: string, when: number) =>
  audits.push({ id: randomUUID(), actor_id: s?.id ?? 'system', actor_name: s?.full_name ?? 'System', action, entity, summary, created_at: iso(Math.min(when, NOW - 20_000)) })
for (const a of appointments) {
  const doc = docById.get(a.doctor_id)!
  const s = Date.parse(a.starts_at)
  if (s < NOW - 30 * DAY && Date.parse(a.created_at) < NOW - 30 * DAY) continue
  const desk = pick(receptionists.length ? receptionists : frontDesk)
  if (a.source === 'staff') log(desk, 'appointment.create', a.reference, `Booked for patient with ${doc.name}`, Date.parse(a.created_at))
  if (a.status === 'completed' || a.status === 'no_show') log(desk, `appointment.${a.status}`, a.reference, `Marked as ${a.status.replace('_', '-')}`, Date.parse(a.ends_at) + between(2, 50) * MIN)
  if (a.status === 'cancelled' && a.source === 'staff' && a.cancelled_at) log(desk, 'appointment.cancel', a.reference, `Cancelled appointment with ${doc.name}`, Date.parse(a.cancelled_at))
}
for (const a of appointments.filter(x => x.rescheduled_from_id && Date.parse(x.created_at) > NOW - 30 * DAY)) log(pick(frontDesk), 'appointment.reschedule', a.reference, `Moved to ${dayLabel(Date.parse(a.starts_at))}, ${timeLabel(Date.parse(a.starts_at))}`, Date.parse(a.created_at))
for (const h of handoffs.filter(x => x.assigned_staff_id)) {
  const s = staff.find(x => x.id === h.assigned_staff_id)!
  log(s, 'handoff.update', h.reason, `status → ${h.status === 'reopened' ? 'resolved' : h.status}, assigned → ${s.full_name}`, Date.parse(h.updated_at))
  if (h.status === 'resolved') log(s, 'conversation.resolve', h.conversation_id.slice(0, 8), 'Resolved conversation', Date.parse(h.updated_at) + MIN)
}
log(waqas, 'time_off.create', leaveDoc.name, `Added leave (Medical conference), cancelled ${leaveCancelled.length} affected`, leaveAddedAt)
log(nadia, 'time_off.create', 'Clinic', 'Added holiday (Public holiday)', NOW - 26 * HOUR - 5 * MIN)
log(waqas, 'time_off.create', pastLeaveDoc.name, 'Added leave (Annual leave)', NOW - 31 * DAY)
for (const [i, d] of doctors.slice(0, 4).entries()) log(waqas, 'schedule.update', d.name, `Updated weekly hours (${windows.filter(w => w.doctor_id === d.id).length} windows)`, NOW - (8 + i * 6) * DAY - int(1, 9) * HOUR)
log(nadia, 'doctor.update', doctors[1]?.name ?? doctors[0].name, 'Changed consultationFee', NOW - 19 * DAY)
log(nadia, 'doctor.update', doctors[2]?.name ?? doctors[0].name, 'Changed bio, languages', NOW - 11 * DAY)
log(nadia, 'staff.invite', 'Kiran Aslam', 'Invited as receptionist', NOW - 90 * DAY)

// ------------------------------------------------------------------ system events
const failedSync = appointments.filter(a => a.calendar_sync === 'failed').slice(0, 4)
const events: object[] = [
  ...failedSync.map(a => ({ level: 'error', source: 'calendar', message: `Google Calendar sync failed for ${a.reference}: token expired for ${docById.get(a.doctor_id)!.name}`, retryable: true, created_at: a.created_at })),
  { level: 'warning', source: 'notifications', message: 'SMS gateway responded slowly (4.2s). 3 reminders queued for retry.', retryable: true, created_at: iso(NOW - 5 * HOUR) },
  { level: 'info', source: 'notifications', message: `Sent ${int(38, 60)} appointment reminders for tomorrow.`, retryable: false, created_at: iso(NOW - 14 * HOUR) },
  { level: 'info', source: 'notifications', message: `Sent ${int(38, 60)} appointment reminders for tomorrow.`, retryable: false, created_at: iso(NOW - 38 * HOUR) },
  { level: 'info', source: 'documents', message: 'Indexed “Clinic fees and payment policy 2026.pdf” (14 chunks).', retryable: false, created_at: iso(NOW - 6 * DAY) },
  { level: 'error', source: 'documents', message: 'Could not index “Scanned referral form.pdf”: no text layer found (scanned image).', retryable: true, created_at: iso(NOW - 3 * DAY) },
  { level: 'warning', source: 'api', message: 'AI receptionist response time above 8s for 2 requests.', retryable: false, created_at: iso(NOW - 20 * HOUR) },
  { level: 'info', source: 'api', message: 'Daily backup completed.', retryable: false, created_at: iso(NOW - 9 * HOUR) },
  { level: 'error', source: 'notifications', message: 'WhatsApp template “appointment_reminder” rejected: missing variable {{2}}.', retryable: true, created_at: iso(NOW - 4 * DAY) },
  { level: 'info', source: 'calendar', message: 'Calendar connection refreshed for 3 doctors.', retryable: false, created_at: iso(NOW - 2 * DAY) },
].map(e => ({ id: randomUUID(), ...e }))

// ------------------------------------------------------------------ documents (small real PDFs)
function pdf(title: string, lines: string[]) {
  const text = [title, '', ...lines].map((l, i) => `BT /F1 ${i ? 11 : 16} Tf 56 ${780 - i * 18} Td (${l.replace(/[()\\]/g, '')}) Tj ET`).join('\n')
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.4\n'
  const offs: number[] = []
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = Buffer.byteLength(out)
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out)
}
const docSpecs: [string, string, string | null, number, string[]][] = [
  ['Clinic fees and payment policy 2026.pdf', 'indexed', null, 34, ['Consultation fees by specialty are shown on each doctor profile.', 'Follow-up within 14 days: 50% of the consultation fee.', 'Payment: cash, debit/credit card, JazzCash, Easypaisa.', 'Refunds for cancelled prepaid visits within 5 working days.']],
  ['Visiting hours and holidays.pdf', 'indexed', null, 30, ['Monday to Saturday, 9:00 AM to 9:00 PM. Closed on Sundays.', 'Public holidays are announced in the app and by SMS.', 'Lab sample collection: 8:00 AM to 2:00 PM.']],
  ['Pre-visit instructions.pdf', 'indexed', null, 21, ['Arrive 10 minutes before your appointment.', 'Bring your CNIC, previous prescriptions and lab reports.', 'Fasting 10-12 hours for sugar and lipid tests.']],
  ['Insurance panels accepted.pdf', 'indexed', null, 12, ['State Life, Jubilee, Adamjee and EFU health panels.', 'Bring your insurance card. Lab tests may need prior approval.']],
  ['Vaccination schedule (EPI).pdf', 'processing', null, 0.3, ['Birth: BCG, OPV-0, Hep B.', '6, 10 and 14 weeks: Pentavalent, OPV, PCV, Rota.', '9 and 15 months: Measles/MR.']],
  ['Scanned referral form.pdf', 'failed', 'No text layer found (scanned image). Upload a text PDF or run OCR first.', 3, ['Referral form']],
]
const documents: object[] = []
for (const [name, status, error, daysAgo, lines] of docSpecs) {
  const bytes = pdf(name.replace(/\.pdf$/, ''), lines)
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const path = `${sha256.slice(0, 16)}/${name}`
  const up = await sb.storage.from('knowledge').upload(path, bytes, { contentType: 'application/pdf', upsert: true })
  if (up.error) throw new Error(`upload ${name}: ${up.error.message}`)
  const when = NOW - daysAgo * DAY
  documents.push({ id: randomUUID(), name, size_bytes: bytes.length, sha256, storage_path: path, status, error, uploaded_by: nadia.id, created_at: iso(when), updated_at: iso(when + 3 * MIN) })
  log(nadia, 'document.upload', name, 'Uploaded knowledge document', when)
}

// ------------------------------------------------------------------ write
console.log('Writing…')
await insert('patients', patients.map(({ weight, female, ...p }) => (void weight, void female, { ...p, user_id: null })))
await insert('time_off', timeOff)
const originals = appointments.filter(a => appointments.some(x => x.rescheduled_from_id === a.id))
await insert('appointments', [...originals, ...appointments.filter(a => !originals.includes(a))])
await insert('conversations', conversations)
await insert('messages', messages)
await insert('handoffs', handoffs)
await insert('handoff_notes', notes)
await insert('notifications', notifications)
await insert('contact_messages', contacts)
await insert('documents', documents)
await insert('audit_logs', audits)
await insert('system_events', events)
console.log('Done.')
