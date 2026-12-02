import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { site } from '@/config/site'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function initials(name: string) {
  return name
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase() ?? '')
    .join('')
}

/** Best image for a small round doctor avatar: the transparent cutout, else the framed photo. */
export function doctorAvatarSrc(d: { cutout?: string; photo?: string }) {
  return d.cutout ?? d.photo
}

export function formatCurrency(amount: number) {
  return new Intl.NumberFormat(site.locale, {
    style: 'currency',
    currency: site.currency,
    maximumFractionDigits: 0,
  }).format(amount)
}

export function uid() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function reference() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = 'AH-'
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

/** Normalise a Pakistani / international phone number to E.164. Returns null if invalid. */
export function toE164(raw: string, defaultCountry = '92'): string | null {
  let digits = raw.replace(/[^\d+]/g, '')
  if (digits.startsWith('00')) digits = '+' + digits.slice(2)
  if (digits.startsWith('+')) {
    const d = digits.slice(1)
    return /^\d{8,15}$/.test(d) ? '+' + d : null
  }
  if (digits.startsWith('0')) digits = digits.slice(1)
  const full = defaultCountry + digits
  return /^\d{10,15}$/.test(full) ? '+' + full : null
}

export function maskPhone(phone: string) {
  if (phone.length < 6) return phone
  return phone.slice(0, 4) + ' ••• ' + phone.slice(-4)
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

export function pluralize(n: number, word: string, plural = word + 's') {
  return `${n} ${n === 1 ? word : plural}`
}

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Detects Urdu script so chat bubbles can switch to RTL. */
export function isRtl(text: string) {
  return /[؀-ۿ]/.test(text)
}
