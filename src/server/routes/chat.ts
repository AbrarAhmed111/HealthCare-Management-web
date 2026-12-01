import 'server-only'
import { site } from '@/config/site'
import { ApiError } from '@/lib/api/client'
import { ruleReply } from '@/lib/chat-rules'
import type { ChatSendResponse, HandoffPriority, HandoffStatus, Message } from '@/types'
import { audit, db, isFrontDesk, must, notify, notifyStaff, requireActor, requirePatient, requireStaff, toConversation, toHandoff, toMessage } from '../core'
import type { Routes } from '../router'

const UUID = /^[0-9a-f-]{36}$/i
const PRIORITIES: HandoffPriority[] = ['low', 'normal', 'high', 'urgent']
const STATUSES: HandoffStatus[] = ['pending', 'assigned', 'in_progress', 'resolved', 'reopened']

// ------------------------------------------------------------------ AI (FastAPI LLM service)

/**
 * Calls the LLM service (HealthCare-Management LLM, POST /api/chat). It is
 * stateless, so the recent history is sent with every request.
 */
async function askAssistant(history: Message[]): Promise<string> {
  const base = process.env.LLM_API_URL?.trim()
  if (!base) throw new Error('LLM_API_URL is not set')
  const messages = history
    .filter(m => m.senderType !== 'system')
    .slice(-20)
    .map(m => ({ role: m.senderType === 'patient' ? 'user' : 'assistant', content: m.content }))
  const res = await fetch(`${base.replace(/\/$/, '')}/api/chat`, {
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

async function insertMessage(conversationId: string, senderType: Message['senderType'], content: string, senderName?: string) {
  return toMessage(must(await db().from('messages').insert({ conversation_id: conversationId, sender_type: senderType, content, sender_name: senderName ?? null }).select().single()))
}

const touch = (id: string, extra: Record<string, unknown> = {}) => db().from('conversations').update({ updated_at: new Date().toISOString(), ...extra }).eq('id', id)

/** Last message per conversation, in one query. */
async function lastMessages(ids: string[]) {
  if (!ids.length) return new Map<string, Message>()
  const rows = must(await db().from('messages').select('*').in('conversation_id', ids).order('created_at', { ascending: false }).limit(Math.max(200, ids.length * 5)))
  const out = new Map<string, Message>()
  for (const r of rows) if (!out.has(r.conversation_id)) out.set(r.conversation_id, toMessage(r))
  return out
}

export const chatRoutes: Routes = [
  [
    'GET',
    '/conversations/me',
    async ({ actor }) => {
      const a = requireActor(await actor())
      if (a.kind !== 'patient') return []
      const convs = must(await db().from('conversations').select('*').eq('patient_id', a.patientId).order('updated_at', { ascending: false })).map(toConversation)
      const last = await lastMessages(convs.map(c => c.id))
      return convs.map(c => ({ ...c, lastMessage: last.get(c.id) }))
    },
  ],

  [
    'GET',
    '/conversations/:id/messages',
    async ({ actor, params }) => {
      const a = requireActor(await actor())
      if (!UUID.test(params.id)) throw new ApiError('Conversation not found.', 404)
      const c = must(await db().from('conversations').select('patient_id').eq('id', params.id).maybeSingle())
      const allowed = c && ((a.kind === 'patient' && c.patient_id === a.patientId) || (a.kind === 'staff' && isFrontDesk(a.role)))
      if (!allowed) throw new ApiError('Conversation not found.', 404)
      return must(await db().from('messages').select('*').eq('conversation_id', params.id).order('created_at').limit(500)).map(toMessage)
    },
  ],

  /** Contract §12.1: store the patient message, apply safety rules, ask the AI unless staff have taken over, store the reply. */
  [
    'POST',
    '/chat/messages',
    async ({ actor, json }): Promise<ChatSendResponse> => {
      const s = requirePatient(await actor())
      const body = await json<{ conversationId: string | null; message: string }>()
      const text = String(body.message ?? '').trim().slice(0, 2000)
      if (!text) throw new ApiError('Message is empty.')

      let conv
      if (body.conversationId) {
        if (!UUID.test(body.conversationId)) throw new ApiError('Conversation not found.', 404)
        conv = must(await db().from('conversations').select('*').eq('id', body.conversationId).eq('patient_id', s.patientId).maybeSingle(), 'Conversation not found.')
      } else {
        conv = must(await db().from('conversations').insert({ patient_id: s.patientId, title: text.slice(0, 48) }).select().single())
      }
      const convId: string = conv.id
      const patientMsg = await insertMessage(convId, 'patient', text)

      // Staff have taken over: no AI reply.
      if (conv.status === 'needs_human') {
        await touch(convId)
        return { conversationId: convId, messages: [patientMsg], handoff: null, error: null }
      }

      const out: Message[] = [patientMsg]
      const rule = ruleReply(text, site.emergencyMessage)
      if (rule) {
        out.push(await insertMessage(convId, 'ai', rule.content))
        let handoff: ChatSendResponse['handoff'] = null
        if (rule.handoff) {
          const h = must(await db().from('handoffs').insert({ conversation_id: convId, patient_id: s.patientId, reason: rule.handoff.reason, priority: rule.handoff.priority }).select().single())
          out.push(await insertMessage(convId, 'system', 'Conversation handed to clinic staff.'))
          handoff = { id: h.id, status: h.status }
        }
        await touch(convId, rule.handoff ? { status: 'needs_human' } : {})
        return { conversationId: convId, messages: out, handoff, error: null }
      }

      try {
        const history = must(await db().from('messages').select('*').eq('conversation_id', convId).order('created_at', { ascending: false }).limit(20)).map(toMessage).reverse()
        out.push(await insertMessage(convId, 'ai', await askAssistant(history)))
        await touch(convId)
        return { conversationId: convId, messages: out, handoff: null, error: null }
      } catch (e) {
        console.error('[chat] assistant unavailable', e)
        await touch(convId)
        return {
          conversationId: convId,
          messages: out,
          handoff: null,
          error: 'The assistant is unavailable right now. Your message is saved. Ask for staff and the clinic team will reply here.',
        }
      }
    },
  ],

  // ------------------------------------------------------------------ staff inbox
  [
    'GET',
    '/conversations',
    async ({ actor }) => {
      requireStaff(await actor(), isFrontDesk)
      const rows = must(await db().from('conversations').select('*, patient:patients(full_name)').order('updated_at', { ascending: false }).limit(300))
      const ids = rows.map(r => r.id)
      const [last, handoffs] = await Promise.all([lastMessages(ids), ids.length ? db().from('handoffs').select('*').in('conversation_id', ids).neq('status', 'resolved') : Promise.resolve({ data: [], error: null })])
      const open = must(handoffs).map(toHandoff)
      return rows.map(r => ({ ...toConversation(r), patientName: r.patient?.full_name, lastMessage: last.get(r.id), handoff: open.find(h => h.conversationId === r.id) }))
    },
  ],

  [
    'POST',
    '/conversations/:id/replies',
    async ({ actor, params, json }) => {
      const s = requireStaff(await actor(), isFrontDesk)
      const content = String((await json<{ content: string }>()).content ?? '').trim().slice(0, 2000)
      if (!content) throw new ApiError('Reply is empty.')
      if (!UUID.test(params.id)) throw new ApiError('Conversation not found.', 404)
      const c = must(await db().from('conversations').select('*').eq('id', params.id).maybeSingle(), 'Conversation not found.')
      await insertMessage(c.id, 'staff', content, s.name)
      await touch(c.id, c.assigned_staff_id ? {} : { assigned_staff_id: s.staffId })
      const h = must(await db().from('handoffs').select('*').eq('conversation_id', c.id).in('status', ['pending', 'assigned', 'reopened']).maybeSingle())
      if (h) await db().from('handoffs').update({ status: 'in_progress', assigned_staff_id: h.assigned_staff_id ?? s.staffId, updated_at: new Date().toISOString() }).eq('id', h.id)
      await notify(c.patient_id, { kind: 'staff_reply', title: `New reply from ${s.name}`, body: content.slice(0, 90), href: `/patient/chat?c=${c.id}` })
    },
  ],

  [
    'POST',
    '/conversations/:id/resolve',
    async ({ actor, params }) => {
      const s = requireStaff(await actor(), isFrontDesk)
      if (!UUID.test(params.id)) throw new ApiError('Conversation not found.', 404)
      must(await db().from('conversations').update({ status: 'resolved', updated_at: new Date().toISOString() }).eq('id', params.id).select('id').maybeSingle(), 'Conversation not found.')
      await db().from('handoffs').update({ status: 'resolved', updated_at: new Date().toISOString() }).eq('conversation_id', params.id).neq('status', 'resolved')
      await audit(s, 'conversation.resolve', params.id.slice(0, 8), 'Resolved conversation')
    },
  ],

  // ------------------------------------------------------------------ handoffs
  [
    'GET',
    '/handoffs',
    async ({ actor }) => {
      requireStaff(await actor(), isFrontDesk)
      const rows = must(await db().from('handoffs').select('*, patient:patients(full_name, phone), assignee:staff(full_name), conversation:conversations(*)').order('created_at', { ascending: false }).limit(300))
      return rows.map(r => ({
        ...toHandoff(r),
        patientName: r.patient?.full_name ?? 'Unknown',
        patientPhone: r.patient?.phone ?? '',
        assigneeName: r.assignee?.full_name,
        conversation: r.conversation ? toConversation(r.conversation) : undefined,
      }))
    },
  ],

  [
    'GET',
    '/handoffs/:id/notes',
    async ({ actor, params }) => {
      requireStaff(await actor(), isFrontDesk)
      if (!UUID.test(params.id)) throw new ApiError('Handoff not found.', 404)
      const rows = must(await db().from('handoff_notes').select('*, staff(full_name)').eq('handoff_id', params.id).order('created_at'))
      return rows.map(r => ({ id: r.id, handoffId: r.handoff_id, staffId: r.staff_id, content: r.content, createdAt: new Date(r.created_at).toISOString(), staffName: r.staff?.full_name ?? 'Staff' }))
    },
  ],

  [
    'POST',
    '/handoffs/:id/notes',
    async ({ actor, params, json }) => {
      const s = requireStaff(await actor(), isFrontDesk)
      const content = String((await json<{ content: string }>()).content ?? '').trim().slice(0, 2000)
      if (!content) throw new ApiError('Note is empty.')
      if (!UUID.test(params.id)) throw new ApiError('Handoff not found.', 404)
      must(await db().from('handoff_notes').insert({ handoff_id: params.id, staff_id: s.staffId, content }).select().single())
    },
  ],

  [
    'PATCH',
    '/handoffs/:id',
    async ({ actor, params, json }) => {
      const s = requireStaff(await actor(), isFrontDesk)
      if (!UUID.test(params.id)) throw new ApiError('Handoff not found.', 404)
      const patch = await json<{ status?: HandoffStatus; assignedStaffId?: string; priority?: HandoffPriority }>()
      const current = toHandoff(must(await db().from('handoffs').select('*').eq('id', params.id).maybeSingle(), 'Handoff not found.'))
      const cols: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (patch.status !== undefined) {
        if (!STATUSES.includes(patch.status)) throw new ApiError('Invalid status.')
        cols.status = patch.status
      }
      if (patch.priority !== undefined) {
        if (!PRIORITIES.includes(patch.priority)) throw new ApiError('Invalid priority.')
        cols.priority = patch.priority
      }
      if (patch.assignedStaffId !== undefined) {
        must(await db().from('staff').select('id').eq('id', patch.assignedStaffId).eq('active', true).maybeSingle(), 'Staff member not found.')
        cols.assigned_staff_id = patch.assignedStaffId
        if ((cols.status ?? current.status) === 'pending') cols.status = 'assigned'
      }
      const h = toHandoff(must(await db().from('handoffs').update(cols).eq('id', current.id).select().single()))
      const conv: Record<string, unknown> = {}
      if (h.status === 'resolved') conv.status = 'resolved'
      if (h.status === 'reopened') conv.status = 'needs_human'
      if (patch.assignedStaffId) conv.assigned_staff_id = patch.assignedStaffId
      if (Object.keys(conv).length) await touch(h.conversationId, conv)
      const href = `/staff/handoffs?id=${h.id}`
      if (patch.assignedStaffId && patch.assignedStaffId !== current.assignedStaffId && patch.assignedStaffId !== s.staffId)
        await notifyStaff({ kind: 'handoff_assigned', title: `${s.name} assigned you a handoff`, body: h.reason, href, priority: h.priority }, { staffId: patch.assignedStaffId })
      if (h.status === 'reopened' && current.status !== 'reopened')
        await notifyStaff({ kind: 'handoff_reopened', title: 'Handoff reopened', body: h.reason, href, priority: h.priority }, { except: s.staffId })
      await audit(s, 'handoff.update', h.reason, Object.entries(patch).map(([k, v]) => `${k} → ${v}`).join(', '))
    },
  ],
]
