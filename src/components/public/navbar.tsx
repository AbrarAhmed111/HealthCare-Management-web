'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AnimatePresence, m } from 'motion/react'
import { ArrowRight, Menu, MessageCircle, Phone, X } from 'lucide-react'
import { Logo } from '@/components/shared/logo'
import { Button } from '@/components/ui/button'
import { site } from '@/config/site'
import { useSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'

const links = [
  { href: '/doctors', label: 'Doctors' },
  { href: '/services', label: 'Services' },
  { href: '/about', label: 'About' },
  { href: '/faq', label: 'FAQ' },
  { href: '/contact', label: 'Contact' },
]

export function Navbar() {
  const pathname = usePathname()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const session = useSession(s => s.session)
  const hydrated = useSession(s => s.hydrated)
  const portalHref = session?.kind === 'staff' ? '/staff/dashboard' : '/patient/dashboard'

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
  }, [open])

  return (
    <header className="sticky top-0 z-40">
      <div
        className={cn(
          'transition-[background-color,box-shadow,backdrop-filter] duration-300',
          scrolled || open ? 'bg-paper/80 shadow-[0_1px_0_rgb(16_36_46/0.06)] backdrop-blur-xl' : 'bg-transparent',
        )}
      >
        <nav className="container-page flex h-16 items-center justify-between gap-6 lg:h-[72px]" aria-label="Main">
          <Logo />
          <ul className="hidden items-center gap-1 lg:flex">
            {links.map(l => {
              const active = pathname.startsWith(l.href)
              return (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className={cn(
                      'relative rounded-full px-4 py-2 text-[14px] font-medium transition-colors',
                      active ? 'text-ink-950' : 'text-ink-600 hover:text-ink-950',
                    )}
                  >
                    {active && <m.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-white shadow-soft ring-1 ring-ink-200/60" />}
                    {l.label}
                  </Link>
                </li>
              )
            })}
          </ul>
          <div className="flex items-center gap-2">
            <a href={site.phoneHref} className="hidden items-center gap-2 px-3 text-sm font-medium text-ink-700 hover:text-ink-950 xl:flex">
              <Phone className="size-4" /> {site.phone}
            </a>
            <div className={cn('hidden items-center gap-2 transition-opacity sm:flex', hydrated ? 'opacity-100' : 'opacity-0')}>
              {session ? (
                <Button asChild variant="secondary" size="md">
                  <Link href={portalHref}>My dashboard</Link>
                </Button>
              ) : (
                <Button asChild variant="ghost" size="md">
                  <Link href="/login">Sign in</Link>
                </Button>
              )}
            </div>
            <Button asChild size="md" className="hidden sm:inline-flex">
              <Link href="/book">
                Book visit <ArrowRight />
              </Link>
            </Button>
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label="Menu">
              {open ? <X className="size-5!" /> : <Menu className="size-5!" />}
            </Button>
          </div>
        </nav>
      </div>

      <AnimatePresence>
        {open && (
          <m.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-x-0 top-full h-[calc(100dvh-4rem)] overflow-y-auto bg-paper/95 backdrop-blur-xl lg:hidden"
          >
            <div className="container-page flex flex-col gap-1 py-6">
              {links.map((l, i) => (
                <m.div key={l.href} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}>
                  <Link href={l.href} className="flex items-center justify-between rounded-2xl px-4 py-4 text-lg font-semibold text-ink-900 hover:bg-white">
                    {l.label}
                    <ArrowRight className="size-4 text-ink-400" />
                  </Link>
                </m.div>
              ))}
              <div className="mt-6 grid gap-3">
                <Button asChild size="lg">
                  <Link href="/book">Book an appointment</Link>
                </Button>
                <Button asChild size="lg" variant="secondary">
                  <Link href="/patient/chat">
                    <MessageCircle /> Chat with AI receptionist
                  </Link>
                </Button>
                <Button asChild size="lg" variant="ghost">
                  <Link href={session ? portalHref : '/login'}>{session ? 'My dashboard' : 'Sign in'}</Link>
                </Button>
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </header>
  )
}
