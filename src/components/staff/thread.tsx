'use client'
import { useEffect, useRef } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { MessageBubble } from '@/components/chat/message-bubble'
import { Composer } from '@/components/chat/composer'
import { PeopleTyping, PresenceLine } from '@/components/realtime/live'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/primitives'
import { isOptimistic, useMessages, useResolveConversation, useStaffReply } from '@/hooks/queries'
import { useConversationLive } from '@/hooks/realtime'
import { useRealtime } from '@/lib/realtime/store'

/** Staff view of a patient conversation with reply box. Messages, typing and presence update live. */
export function StaffThread({ conversationId, resolved, header }: { conversationId: string; resolved?: boolean; header?: React.ReactNode }) {
  const live = useConversationLive(conversationId)
  const { data, isLoading } = useMessages(conversationId, !live.joined)
  const reply = useStaffReply()
  const resolve = useResolveConversation()
  const markSeen = useRealtime(s => s.markSeen)
  const ref = useRef<HTMLDivElement>(null)
  const last = data?.at(-1)

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' })
  }, [data?.length, live.typers.length])
  // Everything up to the newest message counts as read for this staff member.
  useEffect(() => {
    if (last) markSeen(conversationId, new Date(last.createdAt).toISOString())
  }, [conversationId, last, markSeen])

  return (
    <div className="flex h-full min-h-0 flex-col">
      {header}
      <div ref={ref} className="flex-1 space-y-4 overflow-y-auto bg-paper/60 px-5 py-6">
        <div className="pointer-events-none sticky top-0 z-10 -mt-3 flex h-0 justify-center overflow-visible">
          <PresenceLine present={live.present} viewer="staff" pill />
        </div>
        {isLoading ? <Skeleton className="h-24 w-2/3 rounded-2xl" /> : data?.map(m => <MessageBubble key={m.id} msg={m} viewer="staff" pending={isOptimistic(m)} />)}
        <PeopleTyping typers={live.typers} viewer="staff" />
      </div>
      <div className="space-y-2 border-t border-ink-100 bg-white p-4">
        <Composer
          placeholder="Reply to the patient. They’ll see it as a message from clinic staff."
          onTyping={live.typing}
          onSend={content => reply.mutate({ conversationId, content })}
        />
        {!resolved && (
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" loading={resolve.isPending} onClick={() => resolve.mutate(conversationId)}>
              {!resolve.isPending && <CheckCircle2 />} Mark resolved
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
