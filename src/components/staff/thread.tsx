'use client'
import { useEffect, useRef } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { MessageBubble } from '@/components/chat/message-bubble'
import { Composer } from '@/components/chat/composer'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/primitives'
import { useMessages, useResolveConversation, useStaffReply } from '@/hooks/queries'

/** Staff view of a patient conversation with reply box. */
export function StaffThread({ conversationId, resolved, header }: { conversationId: string; resolved?: boolean; header?: React.ReactNode }) {
  const { data, isLoading } = useMessages(conversationId, true)
  const reply = useStaffReply()
  const resolve = useResolveConversation()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' })
  }, [data?.length])

  return (
    <div className="flex h-full min-h-0 flex-col">
      {header}
      <div ref={ref} className="flex-1 space-y-4 overflow-y-auto bg-paper/60 px-5 py-6">
        {isLoading ? <Skeleton className="h-24 w-2/3 rounded-2xl" /> : data?.map(m => <MessageBubble key={m.id} msg={m} viewer="staff" />)}
      </div>
      <div className="space-y-2 border-t border-ink-100 bg-white p-4">
        <Composer
          busy={reply.isPending}
          placeholder="Reply to the patient. They’ll see it as a message from clinic staff."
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
