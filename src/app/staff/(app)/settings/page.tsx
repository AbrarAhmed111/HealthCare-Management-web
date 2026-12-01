'use client'
import { useState } from 'react'
import {
  Bot,
  CalendarX2,
  CircleAlert,
  Info,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import {
  Badge,
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@/components/ui/primitives'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { useAudit, useSystemEvents } from '@/hooks/queries'
import { dashboardApi } from '@/lib/api/services'
import { can, useSession } from '@/lib/auth/session'
import { site } from '@/config/site'
import { fmt } from '@/lib/time'

export default function SettingsPage() {
  const role = useSession(s => (s.session?.kind === 'staff' ? s.session.role : null))
  const events = useSystemEvents()
  const audit = useAudit()
  const qc = useQueryClient()
  const [retrying, setRetrying] = useState<string | null>(null)
  if (role && !can.viewSystem(role)) return <NoAccess />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & system"
        description="Clinic details, integrations and system health."
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>System events</CardTitle>
              <CardDescription>
                Failures that need attention. Nothing here affects saved appointments.
              </CardDescription>
            </div>
          </CardHeader>
          <CardBody>
            {events.isLoading ? (
              <Skeleton className="h-32" />
            ) : events.data?.length ? (
              <ul className="space-y-2">
                {events.data.map(e => (
                  <li
                    key={e.id}
                    className="bg-ink-50 flex items-start gap-3 rounded-xl p-3"
                  >
                    {e.level === 'error' ? (
                      <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
                    ) : e.level === 'warning' ? (
                      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    ) : (
                      <Info className="mt-0.5 size-4 shrink-0 text-sky-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-ink-900 text-sm">{e.message}</p>
                      <p className="text-ink-500 text-xs">
                        {e.source}, {fmt.relative(e.createdAt)}
                      </p>
                    </div>
                    {e.retryable && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={retrying === e.id}
                        onClick={async () => {
                          setRetrying(e.id)
                          await dashboardApi.retryEvent(e.id)
                          setRetrying(null)
                          toast.success('Retried successfully')
                          qc.invalidateQueries()
                        }}
                      >
                        {retrying !== e.id && <RefreshCw />} Retry
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-500 text-sm">All systems normal.</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Integrations</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            {[
              {
                icon: CalendarX2,
                name: 'Google Calendar',
                state: 'Per-doctor connection',
                tone: 'brand' as const,
              },
              {
                icon: Bot,
                name: 'AI receptionist service',
                state: 'Connected (LLM service)',
                tone: 'green' as const,
              },
              {
                icon: Info,
                name: 'Data source',
                state: 'Supabase',
                tone: 'green' as const,
              },
            ].map(i => (
              <div
                key={i.name}
                className="ring-ink-200/70 flex items-center gap-3 rounded-xl p-3 ring-1"
              >
                <i.icon className="text-ink-500 size-5" />
                <span className="text-ink-900 flex-1 text-sm font-semibold">
                  {i.name}
                </span>
                <Badge tone={i.tone}>{i.state}</Badge>
              </div>
            ))}
            <p className="text-ink-500 pt-2 text-xs">
              AI provider status, model settings and API key pools are managed by the AI
              service and will appear here once its status endpoint is available.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Clinic details</CardTitle>
          </CardHeader>
          <CardBody>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                ['Name', site.name],
                ['Timezone', site.timezone],
                ['Phone', site.phone],
                ['Email', site.email],
                [
                  'Address',
                  `${site.address.line1}, ${site.address.line2}, ${site.address.city}`,
                ],
                [
                  'Booking window',
                  `${site.booking.leadTimeMinutes} min lead time, ${site.booking.horizonDays} days ahead`,
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-ink-500 text-xs">{k}</dt>
                  <dd className="text-ink-900 font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audit log</CardTitle>
          </CardHeader>
          <CardBody>
            <ul className="max-h-80 space-y-3 overflow-y-auto">
              {audit.data?.map(l => (
                <li
                  key={l.id}
                  className="border-ink-100 grid grid-cols-[1fr_auto] gap-2 border-b pb-3 text-sm last:border-0"
                >
                  <span>
                    <b className="text-ink-900 font-semibold">{l.actorName}</b>{' '}
                    <span className="text-ink-600">{l.summary}</span>
                    <span className="text-ink-400 block font-mono text-[11px]">
                      {l.action}, {l.entity}
                    </span>
                  </span>
                  <span className="text-ink-400 text-xs">
                    {fmt.relative(l.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
