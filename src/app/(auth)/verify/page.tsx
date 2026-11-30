import { redirect } from 'next/navigation'

// Phone verification happens inline on /login and /register (OTP step).
export default function VerifyPage() {
  redirect('/login')
}
