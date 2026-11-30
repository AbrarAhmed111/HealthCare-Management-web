'use client'
// In-browser mock database for "mock" data mode. Persisted to localStorage so
// refreshing keeps bookings, messages and handoffs. Swap for the real API by
// setting NEXT_PUBLIC_DATA_MODE=live (see lib/api/client.ts).
import { createSeed, DB_VERSION, type MockDB } from './seed'

const KEY = 'aster.mockdb'
let db: MockDB | null = null
const listeners = new Set<() => void>()

function load(): MockDB {
  if (db) return db
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as MockDB
        if (parsed.version === DB_VERSION) {
          db = parsed
          return db
        }
      }
    } catch {
      // corrupted storage: fall through to reseed
    }
  }
  db = createSeed()
  persist()
  return db
}

let persistTimer: ReturnType<typeof setTimeout> | null = null
function persist() {
  if (typeof window === 'undefined') return
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(db))
    } catch {
      // storage full / private mode: keep in memory
    }
  }, 50)
}

export function read(): MockDB {
  return load()
}

/** Mutate the DB inside a function; changes are persisted and listeners notified. */
export function write<T>(fn: (db: MockDB) => T): T {
  const current = load()
  const result = fn(current)
  persist()
  listeners.forEach(l => l())
  return result
}

export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function resetMockDb() {
  db = createSeed()
  persist()
  listeners.forEach(l => l())
}

// Cross-tab sync: a booking in one tab shows up in another.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key === KEY && e.newValue) {
      try {
        db = JSON.parse(e.newValue)
        listeners.forEach(l => l())
      } catch {
        /* ignore */
      }
    }
  })
}
