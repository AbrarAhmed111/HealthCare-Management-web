'use client'
import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { m } from 'motion/react'
import { Bell, CalendarDays, Home, LogOut, MessageCircle, Plus, UserRound } from 'lucide-react'
import { Logo } from '@/components/shared/logo'
import { Avatar } from '@/components/ui/primitives'
import { Button } from '@/components/ui/button'
import { Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger } from '@/components/ui/overlay'
import { useNotifications } from '@/hooks/queries'
import { useSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'

const nav = [
  { href: '/patient/dashboard', label: 'Home', icon: Home },
  { href: '/patient/appointments', label: 'Appointments', icon: CalendarDays },
  { href: '/patient/chat', label: 'Messages', icon: MessageCircle },
  { href: '/patient/notifications', label: 'Updates', icon: Bell },
]

export function PatientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const session = useSession(s => s.session)
  const hydrated = useSession(s => s.hydrated)
  const signOut = useSession(s => s.signOut)
  const { data: notes } = useNotifications()
  const unread = notes?.filter(n => !n.read).length ?? 0

  useEffect(() => {
    if (hydrated && (!session || session.kind !== 'patient')) router.replace(`/login?next=${encodeURIComponent(pathname)}`)
  }, [hydrated, session, router, pathname])

  if (!hydrated || session?.kind !== 'patient') {
    return <div className="min-h-dvh bg-paper" />
  }

  const isChat = pathname.startsWith('/patient/chat')

  return (
    <div className="min-h-dvh bg-paper">
      <header className="sticky top-0 z-30 border-b border-ink-200/70 bg-paper/85 backdrop-blur-xl">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Logo href="/patient/dashboard" />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Patient">
            {nav.map(n => {
              const active = pathname.startsWith(n.href)
              return (
                <Link key={n.href} href={n.href} className={cn('relative flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors', active ? 'text-ink-950' : 'text-ink-500 hover:text-ink-950')}>
                  {active && <m.span layoutId="patient-nav" className="absolute inset-0 rounded-full bg-white shadow-soft ring-1 ring-ink-200/70" />}
                  <n.icon className="relative size-4" />
                  <span className="relative">{n.label}</span>
                  {n.href === '/patient/notifications' && unread > 0 && (
                    <m.span key={unread} initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="relative flex h-5 min-w-5 items-center justify-center rounded-full bg-sun-400 px-1.5 text-[11px] font-bold text-ink-950">
                      {unread}
                    </m.span>
                  )}
                </Link>
              )
            })}
          </nav>
          <div className="flex items-center gap-2">
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link href="/patient/book">
                <Plus /> Book
              </Link>
            </Button>
            <Dropdown>
              <DropdownTrigger className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-500" aria-label="Account menu">
                <Avatar name={session.name || 'Patient'} accent="from-brand-500 to-brand-800" size={36} />
              </DropdownTrigger>
              <DropdownContent>
                <div className="px-3 py-2">
                  <p className="text-sm font-semibold text-ink-950">{session.name}</p>
                  <p className="text-xs text-ink-500">{session.phone}</p>
                </div>
                <DropdownSeparator />
                <DropdownItem onSelect={() => router.push('/patient/profile')}>
                  <UserRound /> Profile & preferences
                </DropdownItem>
                <DropdownItem onSelect={() => router.push('/')}>
                  <Home /> Clinic website
                </DropdownItem>
                <DropdownSeparator />
                <DropdownItem
                  destructive
                  onSelect={async () => {
                    await signOut()
                    router.replace('/')
                  }}
                >
                  <LogOut /> Sign out
                </DropdownItem>
              </DropdownContent>
            </Dropdown>
          </div>
        </div>
      </header>

      <main id="main" className={cn('container-page', isChat ? 'py-0 md:py-6' : 'py-6 pb-28 sm:py-10 md:pb-12')}>
        {children}
      </main>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200/70 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label="Patient">
        <div className="grid grid-cols-5">
          {nav.slice(0, 2).map(n => (
            <TabLink key={n.href} {...n} active={pathname.startsWith(n.href)} />
          ))}
          <Link href="/patient/book" className="flex flex-col items-center justify-center py-2" aria-label="Book appointment">
            <span className="-mt-6 flex size-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-glow ring-4 ring-paper active:scale-95">
              <Plus className="size-6" />
            </span>
          </Link>
          {nav.slice(2).map(n => (
            <TabLink key={n.href} {...n} active={pathname.startsWith(n.href)} badge={n.href === '/patient/notifications' ? unread : 0} />
          ))}
        </div>
      </nav>
    </div>
  )
}

function TabLink({ href, label, icon: Icon, active, badge = 0 }: { href: string; label: string; icon: typeof Home; active: boolean; badge?: number }) {
  return (
    <Link href={href} className={cn('relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition-colors', active ? 'text-brand-700' : 'text-ink-500')}>
      <Icon className="size-5" />
      {label}
      {badge > 0 && (
        <m.span key={badge} initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="absolute top-1.5 left-1/2 ml-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-sun-400 px-1 text-[10px] font-bold text-ink-950">
          {badge}
        </m.span>
      )}
    </Link>
  )
}
