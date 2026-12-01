'use client'
import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarCog, Crown, Headset, Info, LogIn } from 'lucide-react'
import { toast } from 'sonner'
import { AuthShell } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/primitives'
import { authApi } from '@/lib/api/services'
import { isLive } from '@/lib/api/client'
import { roleLabel, useSession } from '@/lib/auth/session'
import type { Session, StaffRole } from '@/types'

function StaffLogin() {
  const router = useRouter()
  const params = useSearchParams()
  const signIn = useSession(s => s.signIn)
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)
  const next = params.get('next')?.startsWith('/staff') ? params.get('next')! : '/staff/dashboard'

  const finish = (s: Session) => {
    qc.clear()
    signIn(s)
    toast.success(`Signed in as ${s.name}`)
    router.replace(next)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(undefined)
    setLoading(true)
    try {
      finish(await authApi.staffSignIn(email.trim(), password))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <p className="mb-3 inline-flex rounded-full bg-ink-950 px-3 py-1 text-xs font-semibold text-white">Staff portal</p>
      <h1 className="font-display text-3xl font-semibold tracking-tight text-ink-950">Sign in to the clinic workspace</h1>
      <p className="mt-2 text-ink-500">Authorised clinic staff only. All activity is logged.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <Field label="Work email" htmlFor="email">
          <Input id="email" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@clinic.com" autoFocus />
        </Field>
        <Field label="Password" htmlFor="password" error={error}>
          <Input id="password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} aria-invalid={!!error} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          {!loading && <LogIn />} Sign in
        </Button>
      </form>
      {isLive && (
        <button
          type="button"
          onClick={async () => {
            if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter your work email first, then choose “Forgot password”.')
            try {
              await authApi.sendStaffReset(email.trim())
              toast.success('If that email belongs to a staff account, a reset link is on its way.')
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Could not send the reset link')
            }
          }}
          className="mt-4 text-sm font-semibold text-brand-700 hover:underline"
        >
          Forgot password?
        </button>
      )}
      {!isLive && (
        <div className="mt-8 rounded-2xl bg-white p-4 ring-1 ring-ink-200/70">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-900">
            <Info className="size-4 text-brand-600" /> Demo mode — pick a role
          </p>
          <div className="mt-3 grid gap-2">
            {(
              [
                ['admin', Crown],
                ['receptionist', Headset],
                ['schedule_manager', CalendarCog],
              ] as [StaffRole, typeof Crown][]
            ).map(([role, Icon]) => (
              <button
                key={role}
                onClick={() => finish(authApi.demoStaff(role))}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-ink-800 ring-1 ring-ink-200 transition hover:bg-brand-50 hover:ring-brand-200 active:scale-[0.99]"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-ink-50 text-ink-600">
                  <Icon className="size-4" />
                </span>
                {roleLabel[role]}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

export default function StaffLoginPage() {
  return (
    <AuthShell staff>
      <Suspense>
        <StaffLogin />
      </Suspense>
    </AuthShell>
  )
}
