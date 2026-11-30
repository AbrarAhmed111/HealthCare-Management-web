import { Suspense } from 'react'
import { AuthShell } from '@/components/auth/auth-shell'
import { PatientAuth } from '@/components/auth/patient-auth'

export const metadata = { title: 'Sign in' }

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense>
        <PatientAuth mode="login" />
      </Suspense>
    </AuthShell>
  )
}
