// Timezone helpers. All timestamps are stored in UTC; everything shown to
// users is rendered in the clinic timezone (default Asia/Karachi).
import { site } from '@/config/site'
import type { ISODate, ISODateTime, Weekday } from '@/types'

const TZ = site.timezone
const LOCALE = 'en-US'

const partsFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function zonedParts(date: Date) {
  const p: Record<string, number> = {}
  for (const { type, value } of partsFmt.formatToParts(date)) {
    if (type !== 'literal') p[type] = Number(value)
  }
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number }
}

/** Offset of the clinic timezone from UTC in minutes at the given instant. */
function tzOffsetMinutes(date: Date) {
  const p = zonedParts(date)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return Math.round((asUtc - date.getTime()) / 60000)
}

/** Convert a clinic-local date + time ("2026-12-01", "14:30") to a UTC ISO string. */
export function clinicTimeToUtc(date: ISODate, time: string): ISODateTime {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  const offset = tzOffsetMinutes(new Date(guess))
  return new Date(guess - offset * 60000).toISOString()
}

/** Clinic-local calendar date for an instant. */
export function clinicDate(at: Date | string = new Date()): ISODate {
  const p = zonedParts(typeof at === 'string' ? new Date(at) : at)
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

export function clinicMinutesOfDay(at: Date | string) {
  const p = zonedParts(typeof at === 'string' ? new Date(at) : at)
  return p.hour * 60 + p.minute
}

export function weekdayOf(date: ISODate): Weekday {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as Weekday
}

export function addDays(date: ISODate, days: number): ISODate {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

export function diffDays(a: ISODate, b: ISODate) {
  return Math.round((Date.parse(a) - Date.parse(b)) / 86400000)
}

export function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function fromMinutes(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

const timeFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, hour: 'numeric', minute: '2-digit' })
const dateFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  weekday: 'short',
  month: 'short',
  day: 'numeric',
})
const longDateFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TZ,
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
})
const shortDateFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, month: 'short', day: 'numeric' })

export const fmt = {
  time: (iso: string) => timeFmt.format(new Date(iso)),
  date: (iso: string) => dateFmt.format(new Date(iso)),
  longDate: (iso: string) => longDateFmt.format(new Date(iso)),
  shortDate: (iso: string) => shortDateFmt.format(new Date(iso)),
  dateTime: (iso: string) => `${dateFmt.format(new Date(iso))} · ${timeFmt.format(new Date(iso))}`,
  /** Format a clinic-local ISODate (no time) safely. */
  day: (d: ISODate) => dateFmt.format(new Date(clinicTimeToUtc(d, '12:00'))),
  hhmm: (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number)
    const suffix = h >= 12 ? 'PM' : 'AM'
    const h12 = h % 12 || 12
    return `${h12}:${String(m).padStart(2, '0')} ${suffix}`
  },
  relative: (iso: string, now = Date.now()) => {
    const diff = (new Date(iso).getTime() - now) / 1000
    const abs = Math.abs(diff)
    const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
    if (abs < 60) return 'just now'
    if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
    if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
    if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), 'day')
    return shortDateFmt.format(new Date(iso))
  },
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
