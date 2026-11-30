import Link from 'next/link'
import { ArrowLeft, Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/shared/logo'

export const metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <main id="main" className="relative flex min-h-dvh flex-col overflow-hidden bg-paper">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
      <div className="container-page relative py-6">
        <Logo />
      </div>
      <div className="relative flex flex-1 flex-col items-center justify-center px-6 pb-24 text-center animate-page-in">
        <div className="mb-6 flex size-16 items-center justify-center rounded-3xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
          <Compass className="size-8" />
        </div>
        <p className="font-display text-7xl font-semibold tracking-tight text-ink-950 sm:text-8xl">404</p>
        <h1 className="mt-3 text-xl font-semibold text-ink-900">This page took a wrong turn</h1>
        <p className="mt-2 max-w-sm text-ink-500">The page you’re looking for doesn’t exist or has moved. Let’s get you back on track.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href="/">
              <ArrowLeft /> Back to home
            </Link>
          </Button>
          <Button asChild size="lg" variant="secondary">
            <Link href="/doctors">Find a doctor</Link>
          </Button>
        </div>
      </div>
    </main>
  )
}
