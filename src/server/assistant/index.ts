import 'server-only'
import type { Message } from '@/types'
import { mockReply, type AssistantContext } from './mock'

export type { AssistantContext }

export interface FastPrompt {
  label: string
  prompt: string
  category: string
}

/**
 * Which assistant answers patients:
 * - `llm`: the FastAPI LLM service at LLM_API_URL (HealthCare-Management LLM).
 * - `mock`: the built-in dummy receptionist (src/server/assistant/mock.ts).
 * Mock is used when LLM_API_URL is empty, or when ASSISTANT_MODE=mock forces it.
 */
export function assistantMode(): 'llm' | 'mock' {
  if (process.env.ASSISTANT_MODE?.trim() === 'mock') return 'mock'
  return process.env.LLM_API_URL?.trim() ? 'llm' : 'mock'
}

const llmBase = () => process.env.LLM_API_URL!.trim().replace(/\/$/, '')

/**
 * Calls the LLM service (POST /api/chat). It is stateless, so the recent
 * history is sent with every request.
 */
async function askLlm(history: Message[]): Promise<string> {
  const messages = history
    .filter(m => m.senderType !== 'system')
    .slice(-20)
    .map(m => ({ role: m.senderType === 'patient' ? 'user' : 'assistant', content: m.content }))
  const res = await fetch(`${llmBase()}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ messages }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`LLM service returned ${res.status}`)
  const body = (await res.json()) as { reply?: string }
  if (!body.reply?.trim()) throw new Error('LLM service returned an empty reply')
  return body.reply.trim()
}

/** Returns the assistant's reply to the conversation so far. Throws when the assistant is unavailable. */
export async function askAssistant(history: Message[], ctx: AssistantContext): Promise<string> {
  if (assistantMode() === 'llm') return askLlm(history)
  // A short, natural delay so the typing indicator behaves as it will with the real model.
  const [reply] = await Promise.all([mockReply(history, ctx), new Promise(r => setTimeout(r, 500 + Math.random() * 700))])
  return reply
}

const DEFAULT_PROMPTS: FastPrompt[] = [
  { label: 'Opening hours', prompt: 'What are your opening hours?', category: 'Clinic' },
  { label: 'Book a cardiologist', prompt: 'Book a cardiologist this week', category: 'Appointments' },
  { label: 'My appointments', prompt: 'Show my upcoming appointments', category: 'Appointments' },
  { label: 'Consultation fees', prompt: 'What are your consultation fees?', category: 'Billing' },
  { label: 'Sunday (Roman Urdu)', prompt: 'Kya Sunday ko clinic khula hai?', category: 'Clinic' },
  { label: 'Talk to a person', prompt: 'I want to talk to a person', category: 'Support' },
]

/** Suggestion chips for the chat screen. Uses the LLM service's list when it answers, else ours. */
export async function fastPrompts(): Promise<{ mode: 'llm' | 'mock'; prompts: FastPrompt[] }> {
  const mode = assistantMode()
  if (mode === 'llm') {
    try {
      const res = await fetch(`${llmBase()}/api/chat/fast-prompts`, { signal: AbortSignal.timeout(5_000), next: { revalidate: 300 } })
      if (res.ok) {
        const body = (await res.json()) as { prompts?: FastPrompt[] }
        const prompts = (body.prompts ?? []).filter(p => p?.label && p?.prompt).slice(0, 8)
        if (prompts.length) return { mode, prompts }
      }
    } catch (e) {
      console.warn('[chat] fast prompts unavailable', e)
    }
  }
  return { mode, prompts: DEFAULT_PROMPTS }
}
