'use client'
import dynamic from 'next/dynamic'
import { Card, CardBody, CardDescription, CardHeader, CardTitle, ErrorState, Skeleton } from '@/components/ui/primitives'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { useOverview } from '@/hooks/queries'
import { can, useSession } from '@/lib/auth/session'

const TrendChart = dynamic(() => import('@/components/staff/charts').then(m => m.TrendChart), { ssr: false, loading: () => <Skeleton className="h-56" /> })
const StatusDonut = dynamic(() => import('@/components/staff/charts').then(m => m.StatusDonut), { ssr: false, loading: () => <Skeleton className="h-56" /> })
const HBarChart = dynamic(() => import('@/components/staff/charts').then(m => m.HBarChart), { ssr: false, loading: () => <Skeleton className="h-56" /> })
const ColumnChart = dynamic(() => import('@/components/staff/charts').then(m => m.ColumnChart), { ssr: false, loading: () => <Skeleton className="h-56" /> })

export default function AnalyticsPage() {
  const role = useSession(s => (s.session?.kind === 'staff' ? s.session.role : null))
  if (!role) return null
  if (!can.viewClinicOverview(role)) return <NoAccess />
  return <Analytics />
}

function Analytics() {
  const { data, isLoading, isError, refetch } = useOverview()
  if (isError) return <ErrorState onRetry={() => refetch()} />
  const sourceTotals = data?.trend.reduce((s, d) => ({ ai: s.ai + d.ai, portal: s.portal + d.portal, staff: s.staff + d.staff }), { ai: 0, portal: 0, staff: 0 })
  const totalSrc = sourceTotals ? sourceTotals.ai + sourceTotals.portal + sourceTotals.staff : 0

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" description="Calculated from appointment records." />
      <div className="grid gap-3 sm:grid-cols-3">
        {sourceTotals &&
          (
            [
              ['Booked by patients online', sourceTotals.portal],
              ['Booked by the AI receptionist', sourceTotals.ai],
              ['Booked by staff', sourceTotals.staff],
            ] as const
          ).map(([l, v]) => (
            <div key={l} className="rounded-2xl bg-white p-5 ring-1 ring-ink-200/70">
              <p className="text-sm text-ink-500">{l}</p>
              <p className="mt-1 font-display text-3xl font-bold text-ink-950 tabular-nums">
                {totalSrc ? Math.round((v / totalSrc) * 100) : 0}%
              </p>
              <p className="text-xs text-ink-400">{v} bookings in 14 days</p>
            </div>
          ))}
        {isLoading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
      </div>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Daily bookings</CardTitle>
            <CardDescription>Last 14 days, by source</CardDescription>
          </div>
        </CardHeader>
        <CardBody>{data ? <TrendChart data={data.trend} /> : <Skeleton className="h-[260px]" />}</CardBody>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Appointments by doctor</CardTitle>
          </CardHeader>
          <CardBody>{data ? <HBarChart data={[...data.byDoctor].sort((a, b) => b.value - a.value)} /> : <Skeleton className="h-56" />}</CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Next 7 days</CardTitle>
            </CardHeader>
            <CardBody>{data ? <ColumnChart data={data.weekly} /> : <Skeleton className="h-48" />}</CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>By status</CardTitle>
            </CardHeader>
            <CardBody>{data ? <StatusDonut data={data.byStatus} /> : <Skeleton className="h-40" />}</CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}
