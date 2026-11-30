import { Suspense } from 'react'
import type { Metadata } from 'next'
import { BookingWizard } from '@/components/booking/booking-wizard'
import { Skeleton } from '@/components/ui/primitives'

export const metadata: Metadata = { title: 'Book an appointment', description: 'Choose a doctor, pick an open time, and confirm in under a minute.' }

export default function BookPage() {
  return (
    <section className="container-page pt-8 pb-16 sm:pt-12">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">Book an appointment</h1>
      <p className="mt-2 mb-10 text-ink-500">Real-time availability. Confirmation in seconds.</p>
      <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}>
        <BookingWizard />
      </Suspense>
    </section>
  )
}
