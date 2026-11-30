'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence, m } from 'motion/react'
import { ArrowLeft, ArrowRight, Info, Sparkles } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { OtpInput } from './otp-input'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/primitives'
import { authApi } from '@/lib/api/services'
import { isLive } from '@/lib/api/client'
import { useSession } from '@/lib/auth/session'
import { maskPhone, toE164 } from '@/lib/utils'

type Step = 'phone' | 'code' | 'name'

function safeNext(n: string | null) {
  return n && n.startsWith('/') && !n.startsWith('//') ? n : '/patient/dashboard'
}

export function PatientAuth({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter()
  const params = useSearchParams()
  const next = safeNext(params.get('next'))
  const signIn = useSession(s => s.signIn)
  const qc = useQueryClient()

  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const e164 = toE164(phone)

  useEffect(() => {
    if (!cooldown) return
    const t = setTimeout(() => setCooldown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const finish = (session: Parameters<typeof signIn>[0]) => {
    qc.clear()
    signIn(session)
    toast.success(`Welcome${session.name ? `, ${session.name.split(' ')[0]}` : ''}!`)
    router.replace(next)
  }

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault()
    setError(undefined)
    if (!e164) return setError('Enter a valid mobile number, e.g. 0300 1234567')
    if (mode === 'register' && name.trim().length < 2) return setError('Please enter your full name.')
    setLoading(true)
    try {
      await authApi.requestOtp(e164)
      setStep('code')
      setCooldown(30)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send code')
    } finally {
      setLoading(false)
    }
  }

  async function verify(c = code) {
    if (c.length !== 6 || !e164) return
    setError(undefined)
    setLoading(true)
    try {
      const res = await authApi.verifyOtp(e164, c, mode === 'register' ? name.trim() : undefined)
      if (res.isNew) setStep('name')
      else finish(res.session)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
      setCode('')
    } finally {
      setLoading(false)
    }
  }

  async function completeProfile(e: React.FormEvent) {
    e.preventDefault()
    if (name.trim().length < 2 || !e164) return setError('Please enter your full name.')
    setLoading(true)
    try {
      finish(await authApi.completeProfile(e164, code, name.trim()))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <AnimatePresence mode="wait" initial={false}>
        {step === 'phone' && (
          <m.form key="phone" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} onSubmit={sendCode} noValidate>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-ink-950">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
            <p className="mt-2 text-ink-500">{mode === 'login' ? 'Sign in with your mobile number. We’ll text you a code.' : 'Just your name and mobile number — no password needed.'}</p>
            <div className="mt-8 space-y-4">
              {mode === 'register' && (
                <Field label="Full name" htmlFor="name">
                  <Input id="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Ayesha Khan" autoFocus />
                </Field>
              )}
              <Field label="Mobile number" htmlFor="phone" error={error}>
                <div className="flex">
                  <span className="flex items-center rounded-l-xl border border-r-0 border-ink-200 bg-ink-50 px-3 text-sm font-medium text-ink-600">🇵🇰 +92</span>
                  <Input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    placeholder="300 1234567"
                    className="rounded-l-none"
                    aria-invalid={!!error}
                    autoFocus={mode === 'login'}
                  />
                </div>
              </Field>
              <Button type="submit" size="lg" className="w-full" loading={loading}>
                Send code {!loading && <ArrowRight />}
              </Button>
            </div>
            {!isLive && (
              <div className="mt-6 rounded-2xl bg-brand-50 p-4 text-sm text-brand-900 ring-1 ring-brand-100">
                <p className="flex items-center gap-2 font-semibold">
                  <Info className="size-4" /> Demo mode
                </p>
                <p className="mt-1 text-brand-800">Use any mobile number and the code <b>123456</b>, or jump straight in:</p>
                <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => finish(authApi.demoPatient())}>
                  <Sparkles /> Continue as demo patient
                </Button>
              </div>
            )}
            <p className="mt-8 text-center text-sm text-ink-500">
              {mode === 'login' ? (
                <>
                  New here?{' '}
                  <Link href={`/register${params.size ? `?${params}` : ''}`} className="font-semibold text-brand-700 hover:underline">
                    Create an account
                  </Link>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <Link href={`/login${params.size ? `?${params}` : ''}`} className="font-semibold text-brand-700 hover:underline">
                    Sign in
                  </Link>
                </>
              )}
            </p>
          </m.form>
        )}

        {step === 'code' && (
          <m.div key="code" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <button onClick={() => setStep('phone')} className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-950">
              <ArrowLeft className="size-4" /> Change number
            </button>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-ink-950">Enter the code</h1>
            <p className="mt-2 text-ink-500">
              We sent a 6-digit code to <span className="font-semibold text-ink-800">{e164 ? maskPhone(e164) : ''}</span>.
            </p>
            <div className="mt-8">
              <OtpInput value={code} onChange={setCode} onComplete={verify} invalid={!!error} disabled={loading} />
              {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            </div>
            <Button size="lg" className="mt-6 w-full" onClick={() => verify()} loading={loading} disabled={code.length !== 6}>
              Verify & continue
            </Button>
            <p className="mt-6 text-center text-sm text-ink-500">
              Didn’t get it?{' '}
              <button disabled={cooldown > 0} onClick={() => sendCode()} className="font-semibold text-brand-700 hover:underline disabled:text-ink-400 disabled:no-underline">
                {cooldown ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </p>
          </m.div>
        )}

        {step === 'name' && (
          <m.form key="name" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} onSubmit={completeProfile}>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-ink-950">One last thing</h1>
            <p className="mt-2 text-ink-500">What should we call you? This name appears on your appointments.</p>
            <div className="mt-8 space-y-4">
              <Field label="Full name" htmlFor="fullname" error={error}>
                <Input id="fullname" autoComplete="name" value={name} onChange={e => setName(e.target.value)} autoFocus />
              </Field>
              <Button type="submit" size="lg" className="w-full" loading={loading}>
                Create account
              </Button>
            </div>
          </m.form>
        )}
      </AnimatePresence>
    </div>
  )
}
