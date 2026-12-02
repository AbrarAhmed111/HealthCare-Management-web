import 'server-only'
// Dummy AI receptionist. Stands in for the LLM service until LLM_API_URL is set.
// It answers from real clinic data (doctors, live slots, the patient's own
// appointments) so the whole chat flow behaves like the finished product.
// Replace nothing here when the LLM arrives: `askAssistant` switches over.
import { site } from '@/config/site'
import { faqs, services } from '@/lib/data/catalog'
import { findNextAvailable, generateSlots } from '@/lib/scheduling'
import { addDays, clinicDate, fmt, weekdayOf } from '@/lib/time'
import { formatCurrency } from '@/lib/utils'
import type { Doctor, Message } from '@/types'
import { db, must, toAppointment, toDoctor } from '../core'
import { slotData } from '../routes/doctors'

type Lang = 'en' | 'roman' | 'ur'

export interface AssistantContext {
  patientId: string
  patientName?: string
}

// ------------------------------------------------------------------ language

const ROMAN = /\b(kya|hai|hain|mujhe|mein|main|aap|ap|karni|karna|kab|kitni|kitna|kahan|chahiye|nahi|haan|ji|koi|kal|aaj|batao|bataen|bataein|khula|band|wala|wali|ke|ki|ko|se|doctor sahab|shukriya|salam|theek)\b/i
const URDU_SCRIPT = /[؀-ۿ]/

function detectLang(text: string): Lang {
  if (URDU_SCRIPT.test(text)) return 'ur'
  const hits = text.toLowerCase().match(new RegExp(ROMAN.source, 'gi'))?.length ?? 0
  return hits >= 1 ? 'roman' : 'en'
}

const t = (lang: Lang, en: string, roman: string, ur?: string) => (lang === 'ur' ? (ur ?? roman) : lang === 'roman' ? roman : en)

// ------------------------------------------------------------------ intents

const SPECIALTY_WORDS: [RegExp, string][] = [
  [/cardio|heart|dil|دل/i, 'Cardiology'],
  [/pediatric|paediatric|child|kid|baby|bach|بچ/i, 'Pediatrics'],
  [/derma|skin|jild|acne|جلد/i, 'Dermatology'],
  [/gyn|women|pregnan|lady doctor|خواتین/i, "Women's Health"],
  [/ortho|bone|joint|haddi|back pain|ہڈی/i, 'Orthopedics'],
  [/dent|teeth|tooth|daant|دانت/i, 'Dental Care'],
  [/\bent\b|ear|nose|throat|kaan|naak|gala|کان|گلا/i, 'ENT'],
  [/general|gp|physician|fever|bukhar|flu|check.?up|بخار/i, 'General Medicine'],
]

const INTENTS = {
  greet: /^(hi|hello|hey|salam|assalam|aoa|good (morning|evening|afternoon)|السلام|سلام)\b/i,
  thanks: /(thank|shukriya|jazak|thx|شکریہ)/i,
  hours: /(hour|timing|open|close|khula|band|sunday|saturday|monday|friday|weekend|اوقات|کھلا)/i,
  location: /(where|address|location|direction|map|kahan|parking|پتہ|کہاں)/i,
  contact: /(phone|number|contact|call|whatsapp|email|رابطہ)/i,
  fees: /(fee|fees|price|cost|charges|kitni|kitna|paise|rupee|pkr|فیس)/i,
  insurance: /(insurance|panel|corporate)/i,
  myAppts: /(my appointment|appointments? (do i|i have)|meri appointment|upcoming|mera|میری)/i,
  cancel: /(cancel|reschedul|change (my )?appointment|postpone|منسوخ)/i,
  book: /(book|appointment|slot|available|availability|schedule|milna|dikhana|waqt|وقت|ملاقات)/i,
  doctors: /(doctor|doctors|specialist|dr\.?|daktar|ڈاکٹر)/i,
  services: /(service|treatment|lab|test|vaccin|what do you (do|offer))/i,
  medical: /(should i take|medicine|dose|dosage|prescri|diagnos|symptom|treat my|dawai|دوا)/i,
  bring: /(bring|documents|cnic|first visit|arrive)/i,
}

function matchSpecialty(text: string) {
  for (const [re, name] of SPECIALTY_WORDS) if (re.test(text)) return name
  return null
}

function matchDoctor(text: string, doctors: Doctor[]) {
  const low = text.toLowerCase()
  return doctors.find(d => {
    const parts = d.name.replace(/^Dr\.?\s*/i, '').toLowerCase().split(/\s+/)
    return parts.some(p => p.length > 2 && new RegExp(`\\b${p}\\b`).test(low))
  })
}

/** "today", "tomorrow", weekday names → a clinic date within the booking horizon. */
function matchDate(text: string): string | null {
  const low = text.toLowerCase()
  const today = clinicDate()
  if (/\b(today|aaj)\b|آج/.test(low)) return today
  if (/\b(tomorrow|kal)\b|کل/.test(low)) return addDays(today, 1)
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  const i = days.findIndex(d => new RegExp(`\\b(${d}|${d.slice(0, 3)})\\b`).test(low))
  if (i < 0) return null
  for (let k = 0; k < 7; k++) {
    const d = addDays(today, k)
    if (weekdayOf(d) === i) return d
  }
  return null
}

// ------------------------------------------------------------------ data

async function activeDoctors() {
  return must(await db().from('doctors').select('*').eq('active', true).order('created_at')).map(toDoctor)
}

/** Open slots on the asked date; if that day is full, the next day with room. */
async function openSlots(doctor: Doctor, date: string | null) {
  const today = clinicDate()
  const data = await slotData(doctor.id, today, addDays(today, site.booking.horizonDays))
  if (date) {
    const slots = generateSlots({ doctor, date, ...data })
    if (slots.length) return { date, slots, moved: false }
  }
  const next = findNextAvailable({ doctor, ...data, now: date ? new Date(`${date}T23:59:00+05:00`) : undefined })
  if (!next) return { date: null, slots: [], moved: !!date }
  return { date: next.date, slots: generateSlots({ doctor, date: next.date, ...data }), moved: !!date }
}

const bookLink = (d: Doctor, date?: string, slot?: string) => `/patient/book?${new URLSearchParams({ doctor: d.id, ...(date && { date }), ...(slot && { slot }) })}`

// ------------------------------------------------------------------ replies

async function doctorAvailability(lang: Lang, doctors: Doctor[], date: string | null): Promise<string> {
  const lines: string[] = []
  for (const d of doctors.slice(0, 3)) {
    const { date: day, slots, moved } = await openSlots(d, date)
    if (!slots.length || !day) {
      lines.push(`- **${d.name}** (${d.specialty}): ${t(lang, 'no open slots in the next few weeks', 'agle kuch hafton mein koi slot khali nahi')}`)
      continue
    }
    const note = moved && date ? t(lang, ` (full on ${fmt.day(date)})`, ` (${fmt.day(date)} ko full)`) : ''
    const chips = slots
      .slice(0, 3)
      .map(s => `[${s.label}](${bookLink(d, day, s.startsAt)})`)
      .join(' · ')
    lines.push(`- **${d.name}** (${d.specialty}, ${formatCurrency(d.consultationFee)}) · ${fmt.day(day)}${note}: ${chips}`)
  }
  return [
    date
      ? t(lang, `Open times for ${fmt.day(date)}:`, `${fmt.day(date)} ke khali waqt:`, `${fmt.day(date)} کے دستیاب اوقات:`)
      : t(lang, 'Here are the earliest open times:', 'Yeh sab se pehle khali waqt hain:', 'یہ سب سے پہلے دستیاب اوقات ہیں:'),
    ...lines,
    '',
    t(lang, 'Tap a time to confirm the booking, or tell me another day.', 'Booking confirm karne ke liye waqt par tap karein, ya koi aur din batayein.', 'بکنگ کے لیے وقت پر ٹیپ کریں، یا کوئی اور دن بتائیں۔'),
  ].join('\n')
}

async function myAppointments(lang: Lang, ctx: AssistantContext): Promise<string> {
  const rows = must(
    await db().from('appointments').select('*, doctor:doctors(name)').eq('patient_id', ctx.patientId).eq('status', 'booked').gte('starts_at', new Date().toISOString()).order('starts_at').limit(5),
  )
  if (!rows.length) return t(lang, 'You have no upcoming appointments. Would you like me to find you a time?', 'Aap ki koi aane wali appointment nahi hai. Kya main aap ke liye waqt dhoondun?', 'آپ کی کوئی آنے والی اپائنٹمنٹ نہیں ہے۔ کیا میں وقت تلاش کروں؟')
  const lines = rows.map(r => {
    const a = toAppointment(r)
    return `- **${r.doctor?.name ?? 'Doctor'}** · ${fmt.dateTime(a.startsAt)} · ref \`${a.reference}\` · [details](/patient/appointments/${a.id})`
  })
  return [t(lang, 'Your upcoming appointments:', 'Aap ki aane wali appointments:', 'آپ کی آنے والی اپائنٹمنٹس:'), ...lines].join('\n')
}

function hoursReply(lang: Lang, text: string) {
  const list = site.hours.map(h => `- **${h.days}:** ${h.time}`).join('\n')
  if (/sunday|itwar|اتوار/i.test(text))
    return t(lang, `We’re closed on Sundays. For emergencies, call 1122.\n\n${list}`, `Itwar ko clinic band hota hai. Emergency mein 1122 par call karein.\n\n${list}`, `اتوار کو کلینک بند ہوتا ہے۔ ایمرجنسی میں 1122 پر کال کریں۔\n\n${list}`)
  return t(lang, `Our opening hours:\n${list}`, `Hamare clinic ke auqaat:\n${list}`, `کلینک کے اوقات:\n${list}`)
}

/** Picks the reply for the latest patient message. Pure data reads, never writes. */
export async function mockReply(history: Message[], ctx: AssistantContext): Promise<string> {
  const last = [...history].reverse().find(m => m.senderType === 'patient')
  const text = last?.content ?? ''
  const lang = detectLang(text)
  const low = text.toLowerCase()
  const firstName = ctx.patientName?.split(' ')[0]

  if (INTENTS.medical.test(low))
    return t(
      lang,
      'I can’t give medical advice, diagnoses or medicine doses. A doctor can help with that. Would you like me to find you the earliest consultation?',
      'Main medical mashwara ya dawai ki dose nahi bata sakta. Doctor is mein madad kar sakte hain. Kya main sab se pehli available appointment dhoondun?',
      'میں طبی مشورہ یا دوا کی خوراک نہیں بتا سکتا۔ کیا میں ڈاکٹر سے ملاقات کا وقت تلاش کروں؟',
    )

  const doctors = await activeDoctors()
  const named = matchDoctor(text, doctors)
  const specialty = matchSpecialty(text)
  const date = matchDate(text)

  if (INTENTS.cancel.test(low)) {
    const appts = await myAppointments(lang, ctx)
    return `${appts}\n\n${t(lang, 'Open an appointment to cancel or reschedule it. Changes are free up to 2 hours before the visit.', 'Cancel ya reschedule karne ke liye appointment kholen. Visit se 2 ghante pehle tak koi charge nahi.', 'منسوخ یا تبدیل کرنے کے لیے اپائنٹمنٹ کھولیں۔')}`
  }
  if (INTENTS.myAppts.test(low)) return myAppointments(lang, ctx)

  if (named && INTENTS.fees.test(low))
    return t(lang, `${named.name}’s consultation fee is **${formatCurrency(named.consultationFee)}**, paid at the clinic after your visit.`, `${named.name} ki consultation fee **${formatCurrency(named.consultationFee)}** hai, jo visit ke baad clinic par ada hoti hai.`)

  if (named || specialty || INTENTS.book.test(low)) {
    const pool = named ? [named] : specialty ? doctors.filter(d => d.specialty === specialty) : doctors
    if (!pool.length) return t(lang, `We don’t have a ${specialty} doctor available right now. Ask for staff and the front desk will help.`, `Abhi ${specialty} ka doctor available nahi. Staff se baat karne ke liye "staff" likhein.`)
    if (!named && !specialty && !date)
      return [
        t(lang, 'Sure. Which kind of doctor do you need?', 'Zaroor. Aap ko kis doctor ki zaroorat hai?', 'ضرور۔ آپ کو کس ڈاکٹر کی ضرورت ہے؟'),
        ...[...new Set(doctors.map(d => d.specialty))].map(s => `- ${s}`),
        '',
        t(lang, `Or pick yourself: [open booking](/patient/book).`, `Ya khud chunein: [booking kholen](/patient/book).`),
      ].join('\n')
    return doctorAvailability(lang, pool, date)
  }

  if (INTENTS.fees.test(low)) {
    const list = services.map(s => `- **${s.name}:** from ${formatCurrency(s.priceFrom ?? 0)}`).join('\n')
    return t(lang, `Consultation fees by specialty:\n${list}\n\nPayment is made at the clinic after your consultation.`, `Specialty ke hisaab se fees:\n${list}\n\nPayment visit ke baad clinic par hoti hai.`)
  }
  if (INTENTS.doctors.test(low)) {
    const list = doctors.map(d => `- **${d.name}** · ${d.specialty} · ${d.experienceYears} yrs · ${d.languages.join(', ')}`).join('\n')
    return t(lang, `Our doctors:\n${list}\n\nAsk me for any doctor’s next free time.`, `Hamare doctors:\n${list}\n\nKisi bhi doctor ka agla khali waqt poochein.`)
  }
  if (INTENTS.hours.test(low)) return hoursReply(lang, low)
  if (INTENTS.location.test(low)) {
    const a = site.address
    return t(lang, `We’re at **${a.line1}, ${a.line2}, ${a.city}**. Free parking is in the basement and on the service lane.`, `Hum **${a.line1}, ${a.line2}, ${a.city}** par hain. Basement aur service lane mein free parking hai.`, `ہمارا پتہ: **${a.line1}, ${a.line2}, ${a.city}**۔ پارکنگ مفت ہے۔`)
  }
  if (INTENTS.contact.test(low)) return t(lang, `Call **${site.phone}**, WhatsApp **${site.whatsapp}**, or email **${site.email}**.`, `Call karein **${site.phone}**, WhatsApp **${site.whatsapp}**, ya email **${site.email}**.`)
  if (INTENTS.insurance.test(low)) return faqs.find(f => f.id === 'f8')!.answer
  if (INTENTS.bring.test(low)) return `${faqs.find(f => f.id === 'f4')!.answer} ${faqs.find(f => f.id === 'f5')!.answer}`
  if (INTENTS.services.test(low)) return t(lang, `We offer:\n${services.map(s => `- **${s.name}:** ${s.summary}`).join('\n')}`, `Hamari services:\n${services.map(s => `- **${s.name}:** ${s.summary}`).join('\n')}`)
  if (INTENTS.thanks.test(low)) return t(lang, 'You’re welcome! Anything else I can help with?', 'Koi baat nahi! Aur kuch madad chahiye?', 'کوئی بات نہیں! اور کچھ مدد چاہیے؟')
  if (INTENTS.greet.test(low))
    return t(
      lang,
      `Hello${firstName ? ` ${firstName}` : ''}! I’m the ${site.shortName} receptionist. I can share clinic timings, fees and doctors, find open slots, and check your appointments.`,
      `Assalam o alaikum${firstName ? ` ${firstName}` : ''}! Main ${site.shortName} ka receptionist hoon. Timings, fees, doctors, khali slots aur aap ki appointments mein madad kar sakta hoon.`,
      `السلام علیکم! میں ${site.shortName} کا ریسپشنسٹ ہوں۔ اوقات، فیس، ڈاکٹرز اور اپائنٹمنٹس میں مدد کر سکتا ہوں۔`,
    )

  return t(
    lang,
    'I’m not sure I understood. I can help with timings, fees, doctors, booking and your appointments. To reach a person, type “talk to staff”.',
    'Main samajh nahi saka. Main timings, fees, doctors, booking aur appointments mein madad kar sakta hoon. Insaan se baat ke liye “staff” likhein.',
    'میں سمجھ نہیں سکا۔ میں اوقات، فیس، ڈاکٹرز اور بکنگ میں مدد کر سکتا ہوں۔ عملے سے بات کے لیے “staff” لکھیں۔',
  )
}
