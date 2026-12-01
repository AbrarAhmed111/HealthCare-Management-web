import type { Metadata, Viewport } from 'next'
import { Bricolage_Grotesque, Figtree } from 'next/font/google'
import { Providers } from '@/components/providers'
import { site } from '@/config/site'
import './globals.css'

const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree', display: 'swap' })
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-bricolage', display: 'swap', axes: ['opsz', 'wdth'] })

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} · Book appointments online`, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  openGraph: { type: 'website', siteName: site.name, title: site.name, description: site.description, locale: 'en_PK' },
  twitter: { card: 'summary_large_image', title: site.name, description: site.description },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: '#eef4f2',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${figtree.variable} ${bricolage.variable}`} suppressHydrationWarning>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:shadow-lift">
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
