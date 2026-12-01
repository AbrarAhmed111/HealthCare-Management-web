'use client'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Avatar, Badge, ErrorState, Field, Input, Select, Skeleton } from '@/components/ui/primitives'
import { Dialog, DialogContent, Switch } from '@/components/ui/overlay'
import { NoAccess, PageHeader } from '@/components/staff/staff-shell'
import { teamApi } from '@/lib/api/services'
import { can, roleLabel, useSession } from '@/lib/auth/session'
import type { StaffRole } from '@/types'

const roles: StaffRole[] = ['admin', 'receptionist', 'schedule_manager']
const roleHelp: Record<StaffRole, string> = {
  admin: 'Everything, including staff, doctors and documents',
  receptionist: 'Appointments, patients, conversations and handoffs',
  schedule_manager: 'Doctor schedules and time off',
  doctor: 'Their own appointments, hours and time off',
}

export default function TeamPage() {
  const me = useSession(s => (s.session?.kind === 'staff' ? s.session : null))
  const qc = useQueryClient()
  const team = useQuery({ queryKey: ['team'], queryFn: teamApi.list, enabled: !!me && can.manageDoctors(me.role) })
  const onError = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Something went wrong')
  const done = (msg: string) => () => {
    toast.success(msg)
    qc.invalidateQueries({ queryKey: ['team'] })
    qc.invalidateQueries({ queryKey: ['staff'] })
  }
  const setRole = useMutation({ mutationFn: (v: { id: string; role: StaffRole }) => teamApi.setRole(v.id, v.role), onSuccess: done('Role updated'), onError })
  const setActive = useMutation({ mutationFn: (v: { id: string; active: boolean }) => teamApi.setActive(v.id, v.active), onSuccess: done('Access updated'), onError })
  const [inviting, setInviting] = useState(false)

  if (me && !can.manageDoctors(me.role)) return <NoAccess />

  return (
    <div>
      <PageHeader
        title="Team"
        description="Who can sign in to the staff workspace and what they can do."
        actions={
          <Button onClick={() => setInviting(true)}>
            <UserPlus /> Invite staff
          </Button>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {roles.map(r => (
          <div key={r} className="rounded-2xl bg-white p-4 ring-1 ring-ink-200/70">
            <p className="text-sm font-semibold text-ink-950">{roleLabel[r]}</p>
            <p className="mt-0.5 text-xs text-ink-500">{roleHelp[r]}</p>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-ink-200/70">
        {team.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : team.isError ? (
          <div className="p-4">
            <ErrorState onRetry={() => team.refetch()} />
          </div>
        ) : (
          <ul className="divide-y divide-ink-100">
            {team.data?.map(s => {
              const self = s.id === me?.staffId
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-4 p-4">
                  <Avatar name={s.fullName} accent="from-ink-500 to-ink-800" size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold text-ink-950">
                      {s.fullName} {self && <Badge tone="brand">You</Badge>}
                      {!s.active && <Badge tone="neutral">Deactivated</Badge>}
                    </p>
                    <p className="truncate text-sm text-ink-500">{s.email}</p>
                  </div>
                  {s.role === 'doctor' ? (
                    <Badge tone="neutral">{roleLabel.doctor}</Badge>
                  ) : (
                  <Select value={s.role} disabled={self || setRole.isPending} onChange={e => setRole.mutate({ id: s.id, role: e.target.value as StaffRole })} className="h-9 w-auto text-sm" aria-label={`Role for ${s.fullName}`}>
                    {roles.map(r => (
                      <option key={r} value={r}>
                        {roleLabel[r]}
                      </option>
                    ))}
                  </Select>
                  )}
                  <label className="flex items-center gap-2 text-sm text-ink-600">
                    <Switch checked={s.active} disabled={self || setActive.isPending} onCheckedChange={v => setActive.mutate({ id: s.id, active: v })} aria-label={`${s.fullName} can sign in`} />
                    Can sign in
                  </label>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <InviteDialog open={inviting} onOpenChange={setInviting} onDone={done('Invitation sent')} />
    </div>
  )
}

function InviteDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<StaffRole>('receptionist')
  const invite = useMutation({
    mutationFn: teamApi.invite,
    onSuccess: () => {
      onDone()
      onOpenChange(false)
      setName('')
      setEmail('')
    },
    onError: e => toast.error(e instanceof Error ? e.message : 'Could not invite'),
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Invite a staff member" description="They’ll get an email to set a password and sign in." size="sm">
        <form
          className="space-y-4"
          onSubmit={e => {
            e.preventDefault()
            invite.mutate({ fullName: name, email, role })
          }}
        >
          <Field label="Full name" htmlFor="i-name">
            <Input id="i-name" value={name} onChange={e => setName(e.target.value)} autoFocus />
          </Field>
          <Field label="Work email" htmlFor="i-email">
            <Input id="i-email" type="email" value={email} onChange={e => setEmail(e.target.value)} />
          </Field>
          <Field label="Role" htmlFor="i-role" hint={roleHelp[role]}>
            <Select id="i-role" value={role} onChange={e => setRole(e.target.value as StaffRole)}>
              {roles.map(r => (
                <option key={r} value={r}>
                  {roleLabel[r]}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={invite.isPending}>
              Send invitation
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
