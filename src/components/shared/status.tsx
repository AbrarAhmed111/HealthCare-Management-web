import { Badge } from '@/components/ui/primitives'
import type { AppointmentStatus, BookingSource, CalendarSyncStatus, DocumentStatus, HandoffPriority, HandoffStatus } from '@/types'
import { Bot, CalendarCheck2, CalendarX2, CircleCheck, CircleDashed, Globe, Loader2, TriangleAlert, UserRound } from 'lucide-react'

const apptTone = { booked: 'blue', completed: 'green', cancelled: 'neutral', no_show: 'amber' } as const
const apptLabel = { booked: 'Upcoming', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' }
export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <Badge tone={apptTone[status]} dot>
      {apptLabel[status]}
    </Badge>
  )
}

export function SourceBadge({ source }: { source: BookingSource }) {
  if (source === 'ai')
    return (
      <Badge tone="violet">
        <Bot /> AI
      </Badge>
    )
  if (source === 'staff')
    return (
      <Badge tone="neutral">
        <UserRound /> Staff
      </Badge>
    )
  return (
    <Badge tone="brand">
      <Globe /> Portal
    </Badge>
  )
}

export function SyncBadge({ status }: { status: CalendarSyncStatus }) {
  if (status === 'synced')
    return (
      <Badge tone="green">
        <CalendarCheck2 /> Synced
      </Badge>
    )
  if (status === 'failed')
    return (
      <Badge tone="red">
        <CalendarX2 /> Failed
      </Badge>
    )
  if (status === 'pending') return <Badge tone="amber">Pending</Badge>
  return <Badge tone="neutral">Off</Badge>
}

const prTone = { low: 'neutral', normal: 'blue', high: 'amber', urgent: 'red' } as const
export function PriorityBadge({ priority }: { priority: HandoffPriority }) {
  return (
    <Badge tone={prTone[priority]} dot>
      {priority[0].toUpperCase() + priority.slice(1)}
    </Badge>
  )
}

const hsTone = { pending: 'sun', assigned: 'blue', in_progress: 'violet', resolved: 'green', reopened: 'amber' } as const
export function HandoffStatusBadge({ status }: { status: HandoffStatus }) {
  return <Badge tone={hsTone[status]}>{status.replace('_', ' ').replace(/^\w/, c => c.toUpperCase())}</Badge>
}

export function DocStatusBadge({ status }: { status: DocumentStatus }) {
  if (status === 'indexed')
    return (
      <Badge tone="green">
        <CircleCheck /> Indexed
      </Badge>
    )
  if (status === 'processing')
    return (
      <Badge tone="blue">
        <Loader2 className="animate-spin" /> Processing
      </Badge>
    )
  if (status === 'failed')
    return (
      <Badge tone="red">
        <TriangleAlert /> Failed
      </Badge>
    )
  return (
    <Badge tone="neutral">
      <CircleDashed /> Queued
    </Badge>
  )
}
