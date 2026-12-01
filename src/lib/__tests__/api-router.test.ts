import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/server/core', () => ({ getActor: async () => null }))

const { createRouter } = await import('@/server/router')
const { ApiError } = await import('@/lib/api/client')
const { ruleReply } = await import('@/lib/chat-rules')

const handle = createRouter([
  ['GET', '/doctors/:id/slots', async ({ params, query }) => ({ id: params.id, date: query.get('date') })],
  ['POST', '/things', async () => undefined],
  [
    'GET',
    '/secret',
    async () => {
      throw new ApiError('Staff only.', 403)
    },
  ],
  [
    'GET',
    '/boom',
    async () => {
      throw new Error('db exploded: password=hunter2')
    },
  ],
])
const req = (method: string, path: string) => new Request(`http://x/api/v1${path}`, { method })

describe('API router', () => {
  it('matches params and query', async () => {
    const res = await handle(req('GET', '/doctors/doc-ahmed/slots?date=2026-12-07'), '/doctors/doc-ahmed/slots')
    expect(await res.json()).toEqual({ id: 'doc-ahmed', date: '2026-12-07' })
  })
  it('returns 204, 404 and 405', async () => {
    expect((await handle(req('POST', '/things'), '/things')).status).toBe(204)
    expect((await handle(req('GET', '/nope'), '/nope')).status).toBe(404)
    expect((await handle(req('DELETE', '/things'), '/things')).status).toBe(405)
  })
  it('turns ApiError into its status and hides unexpected errors', async () => {
    const denied = await handle(req('GET', '/secret'), '/secret')
    expect(denied.status).toBe(403)
    expect((await denied.json()).detail).toBe('Staff only.')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const boom = await handle(req('GET', '/boom'), '/boom')
    expect(boom.status).toBe(500)
    expect(JSON.stringify(await boom.json())).not.toContain('hunter2')
  })
})

describe('chat safety rules', () => {
  it('answers emergencies with the fixed message and an urgent handoff', () => {
    const r = ruleReply('I have chest pain right now', 'CALL 1122')
    expect(r?.content).toBe('CALL 1122')
    expect(r?.handoff?.priority).toBe('urgent')
  })
  it('hands requests for staff to a person', () => {
    expect(ruleReply('can I talk to a real person', 'x')?.handoff?.priority).toBe('normal')
    expect(ruleReply('I want to complain', 'x')?.handoff?.priority).toBe('high')
  })
  it('lets normal questions through to the AI', () => {
    expect(ruleReply('what are your opening hours?', 'x')).toBeNull()
  })
})
