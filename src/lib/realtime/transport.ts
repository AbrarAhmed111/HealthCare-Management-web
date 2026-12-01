'use client'
// Realtime transport: Supabase Realtime Broadcast + Presence on the topics the
// database triggers publish to (supabase/migrations/*_realtime.sql).
import type { RealtimeChannel } from '@supabase/supabase-js'

/* eslint-disable @typescript-eslint/no-explicit-any */
export type RtPayload = Record<string, any>
export type RtStatus = 'connecting' | 'joined' | 'error'
export type PresenceMeta = {
  key: string
  kind: 'patient' | 'staff'
  name: string
  at?: number
}

export interface JoinOptions {
  onEvent: (event: string, payload: RtPayload) => void
  onStatus?: (status: RtStatus) => void
  /** Public topics skip channel authorisation (only `availability`). */
  public?: boolean
  presence?: { me: PresenceMeta; onSync: (others: PresenceMeta[]) => void }
}

export interface RtHandle {
  send(event: string, payload: RtPayload): void
  leave(): void
}

export function join(topic: string, opts: JoinOptions): RtHandle {
  return joinLive(topic, opts)
}

// ------------------------------------------------------------------ live (Supabase)

function joinLive(topic: string, opts: JoinOptions): RtHandle {
  let channel: RealtimeChannel | null = null
  let left = false
  opts.onStatus?.('connecting')

  ;(async () => {
    const { getSupabaseBrowser } = await import('@/lib/supabase/client')
    const sb = getSupabaseBrowser()
    if (!sb || left) return opts.onStatus?.('error')
    // Private channels are authorised with the signed-in user's token.
    if (!opts.public) await sb.realtime.setAuth().catch(() => undefined)
    if (left) return
    channel = sb.channel(topic, {
      config: {
        private: !opts.public,
        broadcast: { self: false },
        ...(opts.presence && { presence: { key: opts.presence.me.key } }),
      },
    })
    channel.on('broadcast', { event: '*' }, msg =>
      opts.onEvent(msg.event, (msg.payload ?? {}) as RtPayload),
    )
    if (opts.presence) {
      const { me, onSync } = opts.presence
      channel.on('presence', { event: 'sync' }, () => {
        const state = channel!.presenceState<PresenceMeta>()
        onSync(
          Object.values(state)
            .flat()
            .filter(p => p.key !== me.key),
        )
      })
    }
    channel.subscribe((status, err) => {
      if (process.env.NODE_ENV === 'development' && status !== 'SUBSCRIBED')
        console.debug('[realtime]', topic, status, err?.message ?? '')
      if (status === 'SUBSCRIBED') {
        opts.onStatus?.('joined')
        if (opts.presence) channel!.track(opts.presence.me).catch(() => undefined)
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        opts.onStatus?.('error')
      }
    })
  })().catch(() => opts.onStatus?.('error'))

  return {
    send(event, payload) {
      channel?.send({ type: 'broadcast', event, payload }).catch(() => undefined)
    },
    leave() {
      left = true
      if (channel) {
        const ch = channel
        channel = null
        ch.unsubscribe().finally(() =>
          import('@/lib/supabase/client').then(m =>
            m.getSupabaseBrowser()?.removeChannel(ch),
          ),
        )
      }
    },
  }
}
