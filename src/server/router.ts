import 'server-only'
import { ApiError } from '@/lib/api/client'
import { getActor, type Actor } from './core'

export interface Ctx {
  req: Request
  params: Record<string, string>
  query: URLSearchParams
  /** Lazily resolved caller (null when signed out). */
  actor: () => Promise<Actor | null>
  json: <T = Record<string, unknown>>() => Promise<T>
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
type Handler = (ctx: Ctx) => Promise<unknown>
export type Routes = [Method, string, Handler][]

/** Tiny path router: patterns like "/doctors/:id/slots". */
export function createRouter(routes: Routes) {
  const compiled = routes.map(([method, pattern, handler]) => {
    const keys: string[] = []
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$')
    return { method, re, keys, handler }
  })

  return async function handle(req: Request, path: string): Promise<Response> {
    const url = new URL(req.url)
    let matchedPath = false
    for (const r of compiled) {
      const m = r.re.exec(path)
      if (!m) continue
      matchedPath = true
      if (r.method !== req.method) continue
      const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]))
      let actorPromise: Promise<Actor | null> | null = null
      const ctx: Ctx = {
        req,
        params,
        query: url.searchParams,
        actor: () => (actorPromise ??= getActor(req)),
        json: async () => {
          try {
            return await req.json()
          } catch {
            throw new ApiError('Request body must be JSON.', 400)
          }
        },
      }
      try {
        const out = await r.handler(ctx)
        if (out === undefined) return new Response(null, { status: 204 })
        return Response.json(out, { headers: { 'Cache-Control': 'no-store' } })
      } catch (e) {
        if (e instanceof ApiError) return Response.json({ detail: e.message, code: e.code }, { status: e.status })
        console.error('[api] unhandled', req.method, path, e)
        return Response.json({ detail: 'Something went wrong on our side. Please try again.' }, { status: 500 })
      }
    }
    return Response.json({ detail: matchedPath ? 'Method not allowed.' : 'Not found.' }, { status: matchedPath ? 405 : 404 })
  }
}
