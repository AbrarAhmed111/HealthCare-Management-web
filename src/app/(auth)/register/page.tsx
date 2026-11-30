import { Suspense } from 'react'
import { AuthShell } from '@/components/auth/auth-shell'
import { PatientAuth } from '@/components/auth/patient-auth'

export const metadata = { title: 'Create account' }

export default function RegisterPage() {
  return (
    <AuthShell>
      <Suspense>
        <PatientAuth mode="register" />
      </Suspense>
    </AuthShell>
  )
}
