// Clinic configuration. Sample values: replace with the clinic's verified details
// (later loaded from `clinics` / `clinic_settings`).

export const site = {
  name: 'Aster Health Clinic',
  shortName: 'Aster',
  tagline: 'Thoughtful care, without the waiting room stress.',
  description:
    'A modern multi-specialty clinic in Islamabad. Book appointments in seconds, chat with our 24/7 AI receptionist, and manage your visits online.',
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  timezone: 'Asia/Karachi',
  locale: 'en-PK',
  currency: 'PKR',
  phone: '+92 51 2345 678',
  phoneHref: 'tel:+92512345678',
  whatsapp: '+92 300 123 4567',
  email: 'hello@asterhealth.example',
  address: {
    line1: 'Plot 12, Street 5, Jinnah Super',
    line2: 'F-7 Markaz',
    city: 'Islamabad',
    country: 'Pakistan',
  },
  area: 'F-7 Markaz',
  // OpenStreetMap (free, no API key). Coordinates: F-7 Markaz, Islamabad.
  geo: { lat: 33.7206, lng: 73.0563 },
  hours: [
    { days: 'Monday – Friday', time: '9:00 AM – 9:00 PM' },
    { days: 'Saturday', time: '10:00 AM – 6:00 PM' },
    { days: 'Sunday', time: 'Closed (emergencies: call 1122)' },
  ],
  socials: [
    { name: 'Facebook', href: '#' },
    { name: 'Instagram', href: '#' },
    { name: 'LinkedIn', href: '#' },
    { name: 'YouTube', href: '#' },
    { name: 'WhatsApp', href: 'https://wa.me/923001234567' },
  ],
  booking: {
    leadTimeMinutes: 60,
    horizonDays: 30,
  },
  emergencyMessage:
    'If this is a medical emergency, please call 1115 (Aman) or 1122 (Rescue) immediately, or go to the nearest emergency department. Our AI receptionist cannot help with emergencies.',
} as const

export type Site = typeof site
