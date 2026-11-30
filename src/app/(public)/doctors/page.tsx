import { Suspense } from 'react'
import type { Metadata } from 'next'
import { PageHero } from '@/components/public/section'
import { DoctorsBrowser } from '@/components/public/doctors-browser'
import { doctors } from '@/lib/data/catalog'

export const metadata: Metadata = {
  title: 'Our doctors',
  description: 'Meet our specialist doctors and see their live appointment availability.',
}

export default function DoctorsPage() {
  return (
    <>
      <PageHero
        crumb="Doctors"
        title="Find the right doctor for you"
        description="Every profile shows live availability. Pick a doctor, choose a time, and you’re booked."
      />
      <section className="container-page pb-24">
        <Suspense>
          <DoctorsBrowser doctors={doctors} />
        </Suspense>
      </section>
    </>
  )
}
