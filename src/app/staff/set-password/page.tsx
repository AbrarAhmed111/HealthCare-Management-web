'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { AuthShell } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'
import { Field, Input, Skeleton } from '@/components/ui/primitives'
import { authApi } from '@/lib/api/services'
import { useSession } from '@/lib/auth/session'

type LinkState = 'checking' | 'ready' | 'invalid'

/** Landing page for staff invite and password-reset emails. */
export default function SetPasswordPage() {
  const router = useRouter()
  const qc = useQueryClient()
  const signIn = useSession(s => s.signIn)
  const [state, setState] = useState<LinkState>('checking')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)

  // Turn the link's tokens (hash or ?code=) into a session.
  useEffect(() => {
    ;(async () => {
      const { getSupabaseBrowser } = await import('@/lib/supabase/client')
      const sb = getSupabaseBrowser()
      if (!sb) return setState('invalid')
      const hash = new URLSearchParams(location.hash.slice(1))
      const code = new URLSearchParams(location.search).get('code')
      if (hash.get('access_token') && hash.get('refresh_token')) {
        const { error } = await sb.auth.setSession({
          access_token: hash.get('access_token')!,
          refresh_token: hash.get('refresh_token')!,
        })
        history.replaceState(null, '', location.pathname)
        return setState(error ? 'invalid' : 'ready')
      }
      if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code)
        history.replaceState(null, '', location.pathname)
        return setState(error ? 'invalid' : 'ready')
      }
      const { data } = await sb.auth.getSession()
      setState(data.session ? 'ready' : 'invalid')
    })()
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(undefined)
    if (password.length < 8) return setError('Use at least 8 characters.')
    if (password !== confirm) return setError('The two passwords don’t match.')
    setLoading(true)
    try {
      const s = await authApi.completeStaffPassword(password)
      qc.clear()
      signIn(s)
      toast.success('Password saved. Welcome to the clinic workspace.')
      router.replace('/staff/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell staff>
      <p className="bg-ink-950 mb-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold text-white">
        Staff portal
      </p>
      <h1 className="font-display text-ink-950 text-3xl font-semibold tracking-tight">
        Set your password
      </h1>
      {state === 'checking' && <Skeleton className="mt-8 h-48 rounded-2xl" />}
      {state === 'invalid' && (
        <div className="mt-6">
          <p className="text-ink-600">
            This link is invalid or has expired. Ask a clinic administrator to send a new
            invitation, or request a reset link from the sign-in page.
          </p>
          <Button asChild className="mt-6">
            <Link href="/staff/login">Go to staff sign in</Link>
          </Button>
        </div>
      )}
      {state === 'ready' && (
        <>
          <p className="text-ink-500 mt-2">
            Choose a password with at least 8 characters. You’ll use it with your work
            email to sign in.
          </p>
          <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
            <Field label="New password" htmlFor="password">
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoFocus
              />
            </Field>
            <Field label="Confirm password" htmlFor="confirm" error={error}>
              <Input
                id="confirm"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                aria-invalid={!!error}
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={loading}>
              {!loading && <KeyRound />} Save password
            </Button>
          </form>
        </>
      )}
    </AuthShell>
  )
}
