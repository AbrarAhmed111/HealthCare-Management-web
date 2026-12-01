import type { Metadata } from 'next'
import { DoctorProfile } from '@/components/public/client-doctor-profile'
import { doctors, getDoctorBySlug, scheduleWindows } from '@/lib/data/catalog'

export function generateStaticParams() {
  return doctors.map(d => ({ slug: d.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = getDoctorBySlug((await params).slug)
  if (!d) return { title: 'Doctor profile' }
  return { title: `${d.name} · ${d.specialty}`, description: d.bio }
}

export default async function DoctorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const doctor = getDoctorBySlug(slug)
  // Catalog doctors render on the server first; staff edits and doctors added
  // later come from live data on the client.
  return (
    <DoctorProfile
      slug={slug}
      initialDoctors={doctor ? doctors : undefined}
      initialHours={doctor ? scheduleWindows.filter(w => w.doctorId === doctor.id) : undefined}
    />
  )
}
