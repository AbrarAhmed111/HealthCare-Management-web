'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search, UsersRound } from 'lucide-react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Avatar, EmptyState, ErrorState, Field, Input, Skeleton } from '@/components/ui/primitives'
import { Dialog, SheetContent } from '@/components/ui/overlay'
import { ScrollLoader, useScrollLoad } from '@/components/ui/scroll-loader'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { AppointmentStatusBadge } from '@/components/shared/status'
import { qk, usePatient, usePatients } from '@/hooks/queries'
import { patientsApi } from '@/lib/api/services'
import { can, useSession } from '@/lib/auth/session'
import { fmt } from '@/lib/time'
import { maskPhone } from '@/lib/utils'

export default function PatientsPage() {
  const role = useSession(s => (s.session?.kind === 'staff' ? s.session.role : null))
  const { data, isLoading, isError, refetch } = usePatients()
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/\s/g, '')
    return (data ?? [])
      .filter(p => !s || p.fullName.toLowerCase().replace(/\s/g, '').includes(s) || p.phone.includes(s.replace(/^0/, '')))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [data, q])
  const page = useScrollLoad(rows)

  if (role && !can.managePatients(role)) return <NoAccess />

  return (
    <div>
      <PageHeader title="Patients" description={`${data?.length ?? '–'} registered patients`} />
      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name or phone" className="h-10 pl-10" aria-label="Search patients" />
      </div>
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-ink-200/70">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-4">
            <ErrorState onRetry={() => refetch()} />
          </div>
        ) : rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-ink-100 bg-ink-50/60 text-xs text-ink-500">
                <tr>
                  {['Patient', 'Phone', 'Appointments', 'Last visit', 'Joined'].map(h => (
                    <th key={h} className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {page.visible.map(p => (
                  <tr key={p.id} onClick={() => setSelected(p.id)} className="cursor-pointer hover:bg-brand-50/40">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-3">
                        <Avatar name={p.fullName} accent="from-ink-400 to-ink-700" size={30} />
                        <span className="font-medium text-ink-900">{p.fullName}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-ink-600 tabular-nums">{maskPhone(p.phone)}</td>
                    <td className="px-4 py-3 text-ink-800 tabular-nums">{p.appointmentCount}</td>
                    <td className="px-4 py-3 text-ink-600">{p.lastVisit ? fmt.date(p.lastVisit) : '-'}</td>
                    <td className="px-4 py-3 text-ink-500">{fmt.shortDate(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ScrollLoader {...page} />
          </div>
        ) : (
          <EmptyState icon={<UsersRound />} title="No patients match" description="Check the spelling or search by phone number." />
        )}
      </div>
      <Dialog open={!!selected} onOpenChange={o => !o && setSelected(null)}>
        {selected && <PatientSheet id={selected} />}
      </Dialog>
    </div>
  )
}

function PatientSheet({ id }: { id: string }) {
  const { data, isLoading } = usePatient(id)
  const qc = useQueryClient()
  const [email, setEmail] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  return (
    <SheetContent title={data?.patient.fullName ?? 'Patient'} description={data ? `Patient since ${fmt.shortDate(data.patient.createdAt)}` : undefined}>
      {isLoading || !data ? (
        <div className="space-y-3 p-6">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="space-y-8 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone" hint="Sign-in number, changed only by the patient with verification.">
              <Input value={data.patient.phone} disabled />
            </Field>
            <Field label="Email">
              <div className="flex gap-2">
                <Input value={email ?? data.patient.email ?? ''} onChange={e => setEmail(e.target.value)} placeholder="Not provided" />
                {email !== null && email !== (data.patient.email ?? '') && (
                  <Button
                    size="sm"
                    className="h-11"
                    loading={saving}
                    onClick={async () => {
                      setSaving(true)
                      try {
                        await patientsApi.updateContact(id, { email: email || undefined })
                        toast.success('Contact details updated')
                        qc.invalidateQueries({ queryKey: qk.patient(id) })
                        setEmail(null)
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : 'Could not save')
                      } finally {
                        setSaving(false)
                      }
                    }}
                  >
                    Save
                  </Button>
                )}
              </div>
            </Field>
          </div>
          <section>
            <h3 className="mb-3 text-sm font-semibold text-ink-900">Appointments ({data.appointments.length})</h3>
            <ul className="divide-y divide-ink-100 rounded-xl ring-1 ring-ink-200/70">
              {data.appointments.slice(0, 12).map(a => (
                <li key={a.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <span className="w-28 shrink-0 text-ink-600">{fmt.date(a.startsAt)}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-900">{a.doctor.name}</span>
                  <AppointmentStatusBadge status={a.status} />
                </li>
              ))}
              {!data.appointments.length && <li className="px-4 py-4 text-sm text-ink-500">No appointments yet.</li>}
            </ul>
          </section>
          <section>
            <h3 className="mb-3 text-sm font-semibold text-ink-900">Conversations</h3>
            <ul className="space-y-2">
              {data.conversations.map(c => (
                <li key={c.id}>
                  <Link href={`/staff/conversations?c=${c.id}`} className="flex items-center justify-between rounded-xl px-4 py-3 text-sm ring-1 ring-ink-200/70 hover:ring-brand-300">
                    <span className="font-medium text-ink-900">{c.title}</span>
                    <span className="text-xs text-ink-500">{fmt.relative(c.updatedAt)}</span>
                  </Link>
                </li>
              ))}
              {!data.conversations.length && <li className="text-sm text-ink-500">No conversations.</li>}
            </ul>
          </section>
        </div>
      )}
    </SheetContent>
  )
}
