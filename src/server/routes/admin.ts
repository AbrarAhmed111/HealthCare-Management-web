import 'server-only'
import { createHash } from 'node:crypto'
import { ApiError } from '@/lib/api/client'
import { buildOverview } from '@/lib/overview'
import { toE164 } from '@/lib/utils'
import { audit, db, isAdmin, must, notDoctor, notifyStaff, requireStaff, toAudit, toDocument, toSystemEvent } from '../core'
import type { Routes } from '../router'

const UUID = /^[0-9a-f-]{36}$/i
const MAX_PDF = 20 * 1024 * 1024

export const adminRoutes: Routes = [
  // ------------------------------------------------------------------ knowledge documents
  ['GET', '/documents', async ({ actor }) => (requireStaff(await actor(), isAdmin), must(await db().from('documents').select('*').order('created_at', { ascending: false })).map(toDocument))],

  [
    'POST',
    '/documents',
    async ({ actor, req }) => {
      const s = requireStaff(await actor(), isAdmin)
      const form = await req.formData().catch(() => null)
      const file = form?.get('file')
      if (!(file instanceof File)) throw new ApiError('Attach a PDF file.')
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) throw new ApiError('Only PDF files are supported.')
      if (file.size > MAX_PDF) throw new ApiError('Files must be 20 MB or smaller.')
      const bytes = Buffer.from(await file.arrayBuffer())
      if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new ApiError('This file is not a valid PDF.')
      // Hash on the server: never trust a client-supplied checksum.
      const sha256 = createHash('sha256').update(bytes).digest('hex')
      if (must(await db().from('documents').select('id').eq('sha256', sha256).maybeSingle())) throw new ApiError('This document has already been uploaded.', 409)
      const name = file.name.replace(/[^\w.\- ()]/g, '_').slice(0, 160)
      const path = `${sha256.slice(0, 16)}/${name}`
      const up = await db().storage.from('knowledge').upload(path, bytes, { contentType: 'application/pdf', upsert: false })
      if (up.error && !/exists/i.test(up.error.message)) throw new ApiError('Could not store the file. Please try again.', 500)
      const row = must(await db().from('documents').insert({ name, size_bytes: file.size, sha256, storage_path: path, uploaded_by: s.staffId }).select().single())
      await audit(s, 'document.upload', name, 'Uploaded knowledge document')
      return toDocument(row)
    },
  ],

  [
    'DELETE',
    '/documents/:id',
    async ({ actor, params }) => {
      const s = requireStaff(await actor(), isAdmin)
      if (!UUID.test(params.id)) throw new ApiError('Document not found.', 404)
      const row = must(await db().from('documents').delete().eq('id', params.id).select().maybeSingle(), 'Document not found.')
      await db().storage.from('knowledge').remove([row.storage_path])
      await audit(s, 'document.delete', row.name, 'Deleted knowledge document')
    },
  ],

  [
    'POST',
    '/documents/:id/reindex',
    async ({ actor, params }) => {
      const s = requireStaff(await actor(), isAdmin)
      if (!UUID.test(params.id)) throw new ApiError('Document not found.', 404)
      const row = must(await db().from('documents').update({ status: 'pending', error: null, updated_at: new Date().toISOString() }).eq('id', params.id).select().maybeSingle(), 'Document not found.')
      await audit(s, 'document.reindex', row.name, 'Queued for re-indexing')
    },
  ],

  // ------------------------------------------------------------------ public contact form
  [
    'POST',
    '/contact',
    async ({ json }) => {
      const b = await json<{ name: string; phone: string; topic?: string; message: string }>()
      const name = String(b.name ?? '').trim().slice(0, 120)
      const phone = toE164(String(b.phone ?? ''))
      const message = String(b.message ?? '').trim().slice(0, 2000)
      if (name.length < 2) throw new ApiError('Please enter your name.')
      if (!phone) throw new ApiError('Enter a valid phone number.')
      if (message.length < 10) throw new ApiError('Please tell us a little more (10+ characters).')
      // Basic flood guard: at most 3 messages per phone number per hour.
      const recent = await db().from('contact_messages').select('id', { count: 'exact', head: true }).eq('phone', phone).gt('created_at', new Date(Date.now() - 3600_000).toISOString())
      if ((recent.count ?? 0) >= 3) throw new ApiError('We’ve received your messages. The front desk will call you back soon.', 429)
      must(await db().from('contact_messages').insert({ name, phone, topic: String(b.topic ?? 'general').slice(0, 40), message }).select('id').single())
      await notifyStaff({ kind: 'contact', title: `Call back ${name}`, body: `${phone} · ${message.slice(0, 120)}` })
    },
  ],

  // ------------------------------------------------------------------ dashboard, audit, system
  [
    'GET',
    '/dashboard/overview',
    async ({ actor }) => {
      requireStaff(await actor(), notDoctor)
      const [a, d, p, h, c] = await Promise.all([
        db().from('appointments').select('doctor_id, status, starts_at, created_at, source').limit(20000),
        db().from('doctors').select('id, name, active'),
        db().from('patients').select('id', { count: 'exact', head: true }),
        db().from('handoffs').select('status').neq('status', 'resolved'),
        db().from('conversations').select('status').neq('status', 'resolved'),
      ])
      if (p.error) must(p)
      return buildOverview({
        appointments: must(a).map(r => ({ doctorId: r.doctor_id, status: r.status, startsAt: new Date(r.starts_at).toISOString(), createdAt: new Date(r.created_at).toISOString(), source: r.source })),
        doctors: must(d).map(r => ({ id: r.id, name: r.name, active: r.active })),
        patientCount: p.count ?? 0,
        handoffs: must(h).map(r => ({ status: r.status })),
        conversations: must(c).map(r => ({ status: r.status })),
      })
    },
  ],

  ['GET', '/audit-logs', async ({ actor }) => (requireStaff(await actor(), notDoctor), must(await db().from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300)).map(toAudit))],

  ['GET', '/system/events', async ({ actor }) => (requireStaff(await actor(), isAdmin), must(await db().from('system_events').select('*').order('created_at', { ascending: false }).limit(100)).map(toSystemEvent))],

  [
    'POST',
    '/system/events/:id/retry',
    async ({ actor }) => {
      requireStaff(await actor(), isAdmin)
      throw new ApiError('Retrying isn’t available for this event yet.', 501, 'not_implemented')
    },
  ],
]
