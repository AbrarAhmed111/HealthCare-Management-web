import { LegalPage } from '@/components/public/legal'
import { site } from '@/config/site'

export const metadata = { title: 'Privacy policy' }

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="December 2026"
      sections={[
        { h: 'Information we collect', p: ['We collect the details you give us to book and manage appointments: your name, mobile number, optional email address, appointment history and messages you send to the clinic or our AI receptionist.', 'We do not ask for unnecessary medical information through the website.'] },
        { h: 'How we use it', p: ['To schedule and manage your appointments, send confirmations and reminders, answer your questions, and improve our services.'] },
        { h: 'Who can see it', p: [`Only you and authorised ${site.name} staff can view your records. Access is limited by role and recorded in audit logs.`] },
        { h: 'AI receptionist', p: ['Messages to the AI receptionist are stored with your conversation history so staff can help if you ask for a person. The AI does not provide medical advice.'] },
        { h: 'Retention & deletion', p: ['We keep records only as long as needed for care and legal requirements. You can ask us to delete your account at any time.'] },
        { h: 'Contact', p: [`Questions about privacy? Email ${site.email}.`] },
      ]}
    />
  )
}
