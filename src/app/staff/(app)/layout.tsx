import type { Metadata } from 'next'
import { StaffShell } from '@/components/staff/staff-shell'

export const metadata: Metadata = { title: { default: 'Staff', template: '%s · Staff' }, robots: { index: false } }

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell>{children}</StaffShell>
}
