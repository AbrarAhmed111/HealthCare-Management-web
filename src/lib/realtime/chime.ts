'use client'
// Short, soft alert tones made with Web Audio (no audio files to load).
import { useRealtime } from './store'

let ctx: AudioContext | null = null
let last = 0

export function chime(kind: 'soft' | 'urgent' = 'soft') {
  if (typeof window === 'undefined' || useRealtime.getState().muted) return
  const now = Date.now()
  if (now - last < 1500) return // never stack sounds
  last = now
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume().catch(() => undefined)
    const notes = kind === 'urgent' ? [880, 660, 880] : [660, 990]
    notes.forEach((freq, i) => {
      const t = ctx!.currentTime + i * 0.13
      const osc = ctx!.createOscillator()
      const gain = ctx!.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(kind === 'urgent' ? 0.12 : 0.07, t + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
      osc.connect(gain).connect(ctx!.destination)
      osc.start(t)
      osc.stop(t + 0.25)
    })
  } catch {
    // Audio blocked until the user interacts with the page: stay silent.
  }
}
