'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardBody, ErrorState, Field, Input, Skeleton } from '@/components/ui/primitives'
import { Switch } from '@/components/ui/overlay'
import { useMe, useUpdateMe } from '@/hooks/queries'
import { useSession } from '@/lib/auth/session'
import { fmt } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { Patient } from '@/types'

export default function ProfilePage() {
  const { data: me, isLoading, isError, refetch } = useMe()
  const update = useUpdateMe()
  const signOut = useSession(s => s.signOut)
  const router = useRouter()
  const [form, setForm] = useState<Pick<Patient, 'fullName' | 'email' | 'preferences'> | null>(null)
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (me && !form) setForm({ fullName: me.fullName, email: me.email ?? '', preferences: me.preferences })
  }, [me, form])

  if (isLoading || (!form && !isError)) return <Skeleton className="mx-auto h-[520px] max-w-2xl rounded-3xl" />
  if (isError || !me || !form) return <ErrorState onRetry={() => refetch()} />

  const dirty = form.fullName !== me.fullName || (form.email ?? '') !== (me.email ?? '') || JSON.stringify(form.preferences) !== JSON.stringify(me.preferences)

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    if (form.fullName.trim().length < 2) return setError('Please enter your full name.')
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) return setError('Enter a valid email or leave it empty.')
    setError(undefined)
    update.mutate({ fullName: form.fullName.trim(), email: form.email?.trim() || undefined, preferences: form.preferences })
  }

  const pref = (k: keyof Patient['preferences'], v: boolean | string) => setForm(f => (f ? { ...f, preferences: { ...f.preferences, [k]: v } } : f))

  return (
    <form onSubmit={save} className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl">Profile</h1>
        <p className="mt-1 text-ink-500">Patient since {fmt.shortDate(me.createdAt)}, {new Date(me.createdAt).getFullYear()}</p>
      </div>

      <Card>
        <CardBody className="space-y-5">
          <h2 className="font-semibold text-ink-950">Your details</h2>
          <Field label="Full name" htmlFor="fn" error={error}>
            <Input id="fn" value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} autoComplete="name" />
          </Field>
          <Field label="Mobile number" hint="Your mobile number is your sign-in. To change it, contact the front desk.">
            <Input value={me.phone} disabled />
          </Field>
          <Field label="Email (optional)" htmlFor="em">
            <Input id="em" type="email" value={form.email ?? ''} onChange={e => setForm({ ...form, email: e.target.value })} autoComplete="email" placeholder="you@example.com" />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-1">
          <h2 className="mb-3 font-semibold text-ink-950">How we contact you</h2>
          {(
            [
              ['sms', 'SMS reminders', 'Appointment reminders by text message'],
              ['whatsapp', 'WhatsApp', 'Confirmations and reminders on WhatsApp'],
              ['email', 'Email', 'Receipts and updates by email'],
            ] as const
          ).map(([k, t, d]) => (
            <label key={k} className="flex cursor-pointer items-center justify-between gap-4 rounded-xl px-1 py-3">
              <span>
                <span className="block text-sm font-semibold text-ink-900">{t}</span>
                <span className="block text-sm text-ink-500">{d}</span>
              </span>
              <Switch checked={form.preferences[k]} onCheckedChange={v => pref(k, v)} disabled={k === 'email' && !form.email} />
            </label>
          ))}
          <div className="pt-3">
            <p className="text-sm font-semibold text-ink-900">Preferred language</p>
            <div className="mt-2 inline-flex rounded-full bg-ink-100 p-1">
              {(
                [
                  ['en', 'English'],
                  ['ur', 'اردو'],
                ] as const
              ).map(([v, l]) => (
                <button
                  type="button"
                  key={v}
                  onClick={() => pref('language', v)}
                  className={cn('rounded-full px-4 py-1.5 text-sm font-semibold transition', form.preferences.language === v ? 'bg-white text-ink-950 shadow-soft' : 'text-ink-500')}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>

      <div className="sticky bottom-20 z-10 flex items-center justify-between gap-3 rounded-2xl bg-white/90 p-3 ring-1 ring-ink-200/70 backdrop-blur md:bottom-4">
        <Button
          type="button"
          variant="ghost"
          onClick={async () => {
            await signOut()
            router.replace('/')
          }}
        >
          <LogOut /> Sign out
        </Button>
        <Button type="submit" disabled={!dirty} loading={update.isPending}>
          Save changes
        </Button>
      </div>
    </form>
  )
}
