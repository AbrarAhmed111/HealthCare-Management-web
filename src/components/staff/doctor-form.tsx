'use client'
import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/primitives'
import { Dialog, DialogContent } from '@/components/ui/overlay'
import { DoctorPhoto } from '@/components/shared/doctor-photo'
import { useSaveDoctor } from '@/hooks/queries'
import { services } from '@/lib/data/catalog'
import { resizeImage } from '@/lib/image'
import type { DoctorInput } from '@/lib/api/services'
import type { Doctor } from '@/types'

const empty: DoctorInput = {
  name: '',
  title: '',
  specialty: services[0].name,
  serviceIds: [services[0].id],
  bio: '',
  consultationFee: 3000,
  appointmentDuration: 20,
  experienceYears: 5,
  languages: ['English', 'Urdu'],
  photo: undefined,
  education: [],
}

export function DoctorFormDialog({ open, onOpenChange, doctor }: { open: boolean; onOpenChange: (o: boolean) => void; doctor?: Doctor | null }) {
  const save = useSaveDoctor()
  const [f, setF] = useState<DoctorInput>(empty)
  const [langText, setLangText] = useState('')
  const [eduText, setEduText] = useState('')
  const [err, setErr] = useState<string>()
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const base = doctor
      ? {
          name: doctor.name,
          title: doctor.title,
          specialty: doctor.specialty,
          serviceIds: doctor.serviceIds,
          bio: doctor.bio,
          consultationFee: doctor.consultationFee,
          appointmentDuration: doctor.appointmentDuration,
          experienceYears: doctor.experienceYears,
          languages: doctor.languages,
          photo: doctor.photo,
          education: doctor.education,
        }
      : empty
    setF(base)
    setLangText(base.languages.join(', '))
    setEduText((base.education ?? []).join('\n'))
    setErr(undefined)
  }, [open, doctor])

  const set = <K extends keyof DoctorInput>(k: K, v: DoctorInput[K]) => setF(x => ({ ...x, [k]: v }))

  async function pickPhoto(file?: File) {
    if (!file) return
    try {
      set('photo', await resizeImage(file))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not read image')
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (f.name.trim().length < 3) return setErr('Enter the doctor’s full name.')
    if (f.bio.trim().length < 20) return setErr('Add a short biography (at least 20 characters).')
    setErr(undefined)
    save.mutate(
      {
        id: doctor?.id,
        input: {
          ...f,
          languages: langText.split(',').map(s => s.trim()).filter(Boolean),
          education: eduText.split('\n').map(s => s.trim()).filter(Boolean),
        },
      },
      { onSuccess: () => onOpenChange(false) },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={doctor ? `Edit ${doctor.name}` : 'Add a doctor'} description="Shown on the public website and used for booking." size="lg">
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div className="flex items-center gap-5">
            <div className="relative h-32 w-26 shrink-0 overflow-hidden rounded-t-full bg-brand-100 ring-1 ring-ink-200">
              <DoctorPhoto key={f.photo ?? 'none'} src={f.photo} name={f.name || 'New doctor'} sizes="120px" />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-semibold text-ink-900">Profile photo</p>
              <p className="text-xs text-ink-500">Portrait, face near the top. Transparent PNG cutouts look best.</p>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
                  <ImagePlus /> {f.photo ? 'Replace' : 'Upload'}
                </Button>
                {f.photo && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => set('photo', undefined)}>
                    <Trash2 /> Remove
                  </Button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e => (pickPhoto(e.target.files?.[0]), (e.target.value = ''))} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="d-name">
              <Input id="d-name" value={f.name} onChange={e => set('name', e.target.value)} placeholder="Dr. Amina Yusuf" />
            </Field>
            <Field label="Qualifications" htmlFor="d-title">
              <Input id="d-title" value={f.title} onChange={e => set('title', e.target.value)} placeholder="MBBS, FCPS (Medicine)" />
            </Field>
            <Field label="Specialty" htmlFor="d-spec">
              <Select
                id="d-spec"
                value={f.serviceIds[0]}
                onChange={e => {
                  const s = services.find(x => x.id === e.target.value)!
                  setF(x => ({ ...x, serviceIds: [s.id], specialty: s.name }))
                }}
              >
                {services.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Years of experience" htmlFor="d-exp">
              <Input id="d-exp" type="number" min={0} max={60} value={f.experienceYears} onChange={e => set('experienceYears', Number(e.target.value))} />
            </Field>
            <Field label="Consultation fee (PKR)" htmlFor="d-fee">
              <Input id="d-fee" type="number" min={0} step={100} value={f.consultationFee} onChange={e => set('consultationFee', Number(e.target.value))} />
            </Field>
            <Field label="Visit length" htmlFor="d-dur">
              <Select id="d-dur" value={f.appointmentDuration} onChange={e => set('appointmentDuration', Number(e.target.value))}>
                {[15, 20, 30, 45, 60].map(m => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Languages" htmlFor="d-lang" hint="Separate with commas.">
            <Input id="d-lang" value={langText} onChange={e => setLangText(e.target.value)} />
          </Field>
          <Field label="Biography" htmlFor="d-bio">
            <Textarea id="d-bio" rows={4} value={f.bio} onChange={e => set('bio', e.target.value)} maxLength={600} placeholder="Two or three sentences patients will read on the profile." />
          </Field>
          <Field label="Education" htmlFor="d-edu" hint="One per line.">
            <Textarea id="d-edu" rows={2} value={eduText} onChange={e => setEduText(e.target.value)} />
          </Field>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              {doctor ? 'Save changes' : 'Add doctor'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
