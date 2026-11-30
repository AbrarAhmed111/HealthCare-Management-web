import { Suspense } from 'react'
import { BookingWizard } from '@/components/booking/booking-wizard'
import { Skeleton } from '@/components/ui/primitives'

export const metadata = { title: 'Book an appointment' }

export default function PatientBookPage() {
  return (
    <div>
      <h1 className="mb-8 font-display text-3xl font-bold tracking-tight text-ink-950 sm:text-4xl">Book an appointment</h1>
      <Suspense fallback={<Skeleton className="h-96 rounded-3xl" />}>
        <BookingWizard portal />
      </Suspense>
    </div>
  )
}
