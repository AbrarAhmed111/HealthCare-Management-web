import type { Metadata } from 'next'
import { PatientShell } from '@/components/patient/patient-shell'

export const metadata: Metadata = { title: { default: 'My health', template: '%s · Patient portal' }, robots: { index: false } }

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return <PatientShell>{children}</PatientShell>
}
