import { LegalPage } from '@/components/public/legal'
import { site } from '@/config/site'

export const metadata = { title: 'Terms & conditions' }

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & conditions"
      updated="December 2026"
      sections={[
        { h: 'Using this website', p: [`This website lets you learn about ${site.name}, book and manage appointments, and contact the clinic.`] },
        { h: 'Not for emergencies', p: [site.emergencyMessage] },
        { h: 'No medical advice', p: ['Information on this website and from the AI receptionist is general clinic information, not medical advice. Always consult a doctor about your health.'] },
        { h: 'Appointments', p: ['Please cancel or reschedule at least 2 hours before your visit. Repeated missed appointments may limit online booking.'] },
        { h: 'Your account', p: ['Keep access to your mobile number secure. You are responsible for activity on your account.'] },
        { h: 'Changes', p: ['We may update these terms. Continued use of the website means you accept the updated terms.'] },
      ]}
    />
  )
}
