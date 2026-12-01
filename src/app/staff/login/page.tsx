'use client'
import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { LogIn } from 'lucide-react'
import { toast } from 'sonner'
import { AuthShell } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/primitives'
import { authApi } from '@/lib/api/services'
import { staffHome, useSession } from '@/lib/auth/session'
import type { Session } from '@/types'

function StaffLogin() {
  const router = useRouter()
  const params = useSearchParams()
  const signIn = useSession(s => s.signIn)
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)
  const asked = params.get('next')?.startsWith('/staff') ? params.get('next') : null

  const finish = (s: Session) => {
    qc.clear()
    signIn(s)
    toast.success(`Signed in as ${s.name}`)
    router.replace(asked ?? (s.kind === 'staff' ? staffHome(s.role) : '/staff/dashboard'))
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
      <p className="bg-ink-950 mb-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold text-white">
        Staff portal
      </p>
      <h1 className="font-display text-ink-950 text-3xl font-semibold tracking-tight">
        Sign in to the clinic workspace
      </h1>
      <p className="text-ink-500 mt-2">
        Authorised clinic staff only. All activity is logged.
      </p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <Field label="Work email" htmlFor="email">
          <Input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="you@clinic.com"
            autoFocus
          />
        </Field>
        <Field label="Password" htmlFor="password" error={error}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            aria-invalid={!!error}
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          {!loading && <LogIn />} Sign in
        </Button>
      </form>
      <button
        type="button"
        onClick={async () => {
          if (!/^\S+@\S+\.\S+$/.test(email.trim()))
            return setError('Enter your work email first, then choose “Forgot password”.')
          try {
            await authApi.sendStaffReset(email.trim())
            toast.success(
              'If that email belongs to a staff account, a reset link is on its way.',
            )
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : 'Could not send the reset link',
            )
          }
        }}
        className="text-brand-700 mt-4 text-sm font-semibold hover:underline"
      >
        Forgot password?
      </button>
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
