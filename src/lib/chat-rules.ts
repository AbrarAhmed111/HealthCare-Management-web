// Safety rules applied before any message reaches the AI model. Used by the
// server chat route and by mock mode, so both behave the same.
import type { HandoffPriority } from '@/types'

export const EMERGENCY = /(chest pain|can'?t breathe|cannot breathe|unconscious|bleeding heavily|heart attack|stroke|suicid|overdose|emergency|seene mein dard|saans nahi)/i
export const HUMAN = /(human|real person|someone from the clinic|talk to (a )?(person|staff|someone)|call me|staff|insaan|kisi se baat|complain|complaint)/i

export const HANDOFF_REPLY = 'I’ve forwarded your request to our clinic team. A staff member will reply in this chat as soon as possible.'

/** Returns a fixed reply (and maybe a handoff) when the message must not go to the AI. */
export function ruleReply(text: string, emergencyMessage: string): { content: string; handoff?: { reason: string; priority: HandoffPriority } } | null {
  const t = text.toLowerCase()
  if (EMERGENCY.test(t)) return { content: emergencyMessage, handoff: { reason: 'Possible emergency mentioned', priority: 'urgent' } }
  if (HUMAN.test(t)) {
    const complaint = /complain/.test(t)
    return { content: HANDOFF_REPLY, handoff: { reason: complaint ? 'Patient complaint' : 'Patient asked to speak to staff', priority: complaint ? 'high' : 'normal' } }
  }
  return null
}
