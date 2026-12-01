'use client'
import { useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { CheckCircle2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/primitives'
import { apiFetch } from '@/lib/api/client'
import { toE164 } from '@/lib/utils'

type Errors = Partial<Record<'name' | 'phone' | 'message', string>>

export function ContactForm() {
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Errors>({})

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const data = {
      name: String(f.get('name') ?? '').trim(),
      phone: String(f.get('phone') ?? '').trim(),
      topic: String(f.get('topic') ?? ''),
      message: String(f.get('message') ?? '').trim(),
    }
    const errs: Errors = {}
    if (data.name.length < 2) errs.name = 'Please enter your name.'
    if (!toE164(data.phone)) errs.phone = 'Enter a valid phone number, e.g. 0300 1234567.'
    if (data.message.length < 10)
      errs.message = 'Please tell us a little more (10+ characters).'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setLoading(true)
    try {
      await apiFetch('/contact', {
        method: 'POST',
        json: { ...data, phone: toE164(data.phone) },
      })
      setSent(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send message')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AnimatePresence mode="wait">
      {sent ? (
        <m.div
          key="ok"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center py-14 text-center"
        >
          <m.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', delay: 0.1 }}
            className="flex size-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
          >
            <CheckCircle2 className="size-8" />
          </m.span>
          <p className="text-ink-950 mt-5 text-xl font-semibold">Message sent</p>
          <p className="text-ink-500 mt-1 max-w-sm">
            Thanks for reaching out. Our team will get back to you within one working day.
          </p>
          <Button variant="secondary" className="mt-6" onClick={() => setSent(false)}>
            Send another
          </Button>
        </m.div>
      ) : (
        <m.form
          key="form"
          exit={{ opacity: 0 }}
          onSubmit={onSubmit}
          noValidate
          className="grid gap-5 sm:grid-cols-2"
        >
          <Field label="Full name" htmlFor="name" error={errors.name}>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              aria-invalid={!!errors.name}
            />
          </Field>
          <Field label="Phone number" htmlFor="phone" error={errors.phone}>
            <Input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="0300 1234567"
              aria-invalid={!!errors.phone}
            />
          </Field>
          <Field label="Topic" htmlFor="topic" className="sm:col-span-2">
            <Select id="topic" name="topic" defaultValue="general">
              <option value="general">General enquiry</option>
              <option value="appointments">Appointments</option>
              <option value="billing">Billing & insurance</option>
              <option value="feedback">Feedback</option>
            </Select>
          </Field>
          <Field
            label="Message"
            htmlFor="message"
            error={errors.message}
            hint="Please don’t include medical details. Our team will follow up privately."
            className="sm:col-span-2"
          >
            <Textarea
              id="message"
              name="message"
              rows={5}
              aria-invalid={!!errors.message}
            />
          </Field>
          <div className="sm:col-span-2">
            <Button
              type="submit"
              size="lg"
              loading={loading}
              className="w-full sm:w-auto"
            >
              {!loading && <Send />} Send message
            </Button>
          </div>
        </m.form>
      )}
    </AnimatePresence>
  )
}
