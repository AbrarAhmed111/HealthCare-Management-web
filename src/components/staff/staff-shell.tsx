'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Dialog as D } from 'radix-ui'
import { m } from 'motion/react'
import {
  BarChart3,
  BookOpenText,
  CalendarClock,
  CalendarDays,
  ChevronsUpDown,
  Headset,
  LayoutDashboard,
  LogOut,
  Menu,
  MessagesSquare,
  Search,
  Settings,
  ShieldUser,
  Stethoscope,
  UsersRound,
  X,
} from 'lucide-react'
import { Logo } from '@/components/shared/logo'
import { Avatar } from '@/components/ui/primitives'
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from '@/components/ui/overlay'
import { useHandoffs, useInbox } from '@/hooks/queries'
import { authApi } from '@/lib/api/services'
import { isLive } from '@/lib/api/client'
import { can, roleLabel, useSession } from '@/lib/auth/session'
import { cn } from '@/lib/utils'
import type { StaffRole } from '@/types'

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard; allow: (r: StaffRole) => boolean; badge?: 'handoffs' | 'inbox' }
const groups: { label: string; items: NavItem[] }[] = [
  {
    label: 'Clinic',
    items: [
      { href: '/staff/dashboard', label: 'Overview', icon: LayoutDashboard, allow: () => true },
      { href: '/staff/appointments', label: 'Appointments', icon: CalendarDays, allow: can.manageAppointments },
      { href: '/staff/schedules', label: 'Schedules', icon: CalendarClock, allow: can.manageSchedules },
      { href: '/staff/doctors', label: 'Doctors', icon: Stethoscope, allow: () => true },
      { href: '/staff/patients', label: 'Patients', icon: UsersRound, allow: can.managePatients },
    ],
  },
  {
    label: 'Patient contact',
    items: [
      { href: '/staff/handoffs', label: 'Handoffs', icon: Headset, allow: can.handleConversations, badge: 'handoffs' },
      { href: '/staff/conversations', label: 'Conversations', icon: MessagesSquare, allow: can.handleConversations, badge: 'inbox' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { href: '/staff/team', label: 'Team', icon: ShieldUser, allow: can.manageDoctors },
      { href: '/staff/knowledge-base', label: 'Knowledge base', icon: BookOpenText, allow: can.manageDocuments },
      { href: '/staff/analytics', label: 'Analytics', icon: BarChart3, allow: () => true },
      { href: '/staff/settings', label: 'Settings & system', icon: Settings, allow: can.viewSystem },
    ],
  },
]

export function StaffShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const session = useSession(s => s.session)
  const hydrated = useSession(s => s.hydrated)
  const signIn = useSession(s => s.signIn)
  const signOut = useSession(s => s.signOut)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const staff = session?.kind === 'staff' ? session : null
  const handoffs = useHandoffs()
  const inbox = useInbox()

  useEffect(() => {
    if (hydrated && !staff) router.replace(`/staff/login?next=${encodeURIComponent(pathname)}`)
  }, [hydrated, staff, router, pathname])
  useEffect(() => setMobileOpen(false), [pathname])
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(o => !o)
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  // Alert staff when a new handoff lands (polled every 15s).
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!handoffs.data || !staff || !can.handleConversations(staff.role)) return
    const open = handoffs.data.filter(h => h.status === 'pending' || h.status === 'reopened')
    if (seen.current) {
      for (const h of open) {
        if (!seen.current.has(h.id)) {
          toast.warning(`${h.patientName} needs a person`, {
            description: h.reason,
            duration: 10000,
            action: { label: 'Open', onClick: () => router.push(`/staff/handoffs?id=${h.id}`) },
          })
        }
      }
    }
    seen.current = new Set(open.map(h => h.id))
  }, [handoffs.data, staff, router])

  const visible = useMemo(() => (staff ? groups.map(g => ({ ...g, items: g.items.filter(i => i.allow(staff.role)) })).filter(g => g.items.length) : []), [staff])
  if (!hydrated || !staff) return <div className="min-h-dvh bg-paper" />

  const counts = {
    handoffs: handoffs.data?.filter(h => h.status === 'pending' || h.status === 'reopened').length ?? 0,
    inbox: inbox.data?.filter(c => c.status === 'needs_human').length ?? 0,
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Logo href="/staff/dashboard" />
      </div>
      <button
        onClick={() => setPaletteOpen(true)}
        className="mx-3 mb-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm text-ink-500 ring-1 ring-ink-200 transition hover:ring-ink-300"
      >
        <Search className="size-4" /> Jump to…
        <kbd className="ml-auto rounded-md bg-ink-50 px-1.5 text-[11px] font-semibold text-ink-500 ring-1 ring-ink-200">Ctrl K</kbd>
      </button>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4" aria-label="Staff">
        {visible.map(g => (
          <div key={g.label}>
            <p className="px-3 pb-1.5 text-xs font-semibold text-ink-400">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map(i => {
                const active = pathname.startsWith(i.href)
                const n = i.badge ? counts[i.badge] : 0
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      className={cn('relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors', active ? 'text-ink-950' : 'text-ink-600 hover:bg-white/70 hover:text-ink-950')}
                    >
                      {active && <m.span layoutId="staff-nav" className="absolute inset-0 rounded-xl bg-white shadow-soft ring-1 ring-ink-200/70" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                      <i.icon className={cn('relative size-[18px]', active ? 'text-brand-600' : 'text-ink-400')} />
                      <span className="relative">{i.label}</span>
                      {n > 0 && <span className="relative ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-sun-400 px-1.5 text-[11px] font-bold text-ink-950">{n}</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-ink-200/70 p-3">
        <Dropdown>
          <DropdownTrigger className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white">
            <Avatar name={staff.name} accent="from-ink-700 to-ink-950" size={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink-950">{staff.name}</span>
              <span className="block truncate text-xs text-ink-500">{roleLabel[staff.role]}</span>
            </span>
            <ChevronsUpDown className="size-4 text-ink-400" />
          </DropdownTrigger>
          <DropdownContent align="start" side="top" className="w-60">
            {!isLive && (
              <>
                <DropdownLabel>Demo: switch role</DropdownLabel>
                {(['admin', 'receptionist', 'schedule_manager'] as StaffRole[]).map(r => (
                  <DropdownItem key={r} onSelect={() => signIn(authApi.demoStaff(r))} disabled={r === staff.role}>
                    {roleLabel[r]}
                  </DropdownItem>
                ))}
                <DropdownSeparator />
              </>
            )}
            <DropdownItem
              destructive
              onSelect={async () => {
                await signOut()
                router.replace('/staff/login')
              }}
            >
              <LogOut /> Sign out
            </DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>
    </div>
  )

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r border-ink-200/70 bg-ink-50/80 lg:block">{sidebar}</aside>

      <D.Root open={mobileOpen} onOpenChange={setMobileOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-50 bg-ink-950/40 lg:hidden" />
          <D.Content className="fixed inset-y-0 left-0 z-50 w-72 bg-ink-50 shadow-lift outline-none data-[state=open]:animate-[fade-in_.15s] lg:hidden">
            <D.Title className="sr-only">Navigation</D.Title>
            <D.Description className="sr-only">Staff navigation</D.Description>
            <D.Close className="absolute top-4 right-3 z-10 rounded-full p-2 text-ink-500 hover:bg-ink-100" aria-label="Close menu">
              <X className="size-4" />
            </D.Close>
            {sidebar}
          </D.Content>
        </D.Portal>
      </D.Root>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-ink-200/70 bg-paper/85 px-4 backdrop-blur-xl lg:hidden">
          <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-ink-700 hover:bg-ink-100" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          <Logo href="/staff/dashboard" />
          <button onClick={() => setPaletteOpen(true)} className="ml-auto rounded-lg p-2 text-ink-700 hover:bg-ink-100" aria-label="Search">
            <Search className="size-5" />
          </button>
        </header>
        <main id="main" className="px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={visible.flatMap(g => g.items)} />
    </div>
  )
}

function CommandPalette({ open, onOpenChange, items }: { open: boolean; onOpenChange: (o: boolean) => void; items: NavItem[] }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const actions = [
    ...items.map(x => ({ label: x.label, hint: 'Go to page', href: x.href, icon: x.icon })),
    { label: 'Book an appointment for a patient', hint: 'Action', href: '/staff/appointments?new=1', icon: CalendarDays },
    { label: 'Add doctor leave', hint: 'Action', href: '/staff/schedules?timeoff=1', icon: CalendarClock },
  ]
  const filtered = actions.filter(a => a.label.toLowerCase().includes(q.toLowerCase()))
  useEffect(() => {
    setI(0)
  }, [q, open])
  const go = (href: string) => {
    onOpenChange(false)
    setQ('')
    router.push(href)
  }
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink-950/30 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_.12s]" />
        <D.Content className="fixed top-[15vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-2xl bg-white shadow-lift ring-1 ring-ink-200 outline-none data-[state=open]:animate-[pop-in_.14s_var(--ease-out-expo)]">
          <D.Title className="sr-only">Jump to</D.Title>
          <D.Description className="sr-only">Search pages and actions</D.Description>
          <div className="flex items-center gap-3 border-b border-ink-100 px-4">
            <Search className="size-4 text-ink-400" />
            <input
              autoFocus
              value={q}
              onChange={e => setQ(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') setI(x => Math.min(x + 1, filtered.length - 1))
                if (e.key === 'ArrowUp') setI(x => Math.max(x - 1, 0))
                if (e.key === 'Enter' && filtered[i]) go(filtered[i].href)
              }}
              placeholder="Search pages and actions"
              className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-400"
            />
          </div>
          <ul className="max-h-80 overflow-y-auto p-2">
            {filtered.map((a, idx) => (
              <li key={a.label}>
                <button
                  onMouseEnter={() => setI(idx)}
                  onClick={() => go(a.href)}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm', idx === i ? 'bg-brand-50 text-ink-950' : 'text-ink-700')}
                >
                  <a.icon className="size-4 text-ink-400" />
                  {a.label}
                  <span className="ml-auto text-xs text-ink-400">{a.hint}</span>
                </button>
              </li>
            ))}
            {!filtered.length && <li className="px-3 py-6 text-center text-sm text-ink-500">Nothing matches “{q}”.</li>}
          </ul>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-[1.75rem] leading-tight font-bold tracking-tight text-ink-950">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function NoAccess() {
  return (
    <div className="mx-auto max-w-md rounded-3xl bg-white p-10 text-center ring-1 ring-ink-200/70">
      <p className="font-semibold text-ink-950">You don’t have access to this page</p>
      <p className="mt-1 text-sm text-ink-500">Ask a clinic administrator to update your role.</p>
    </div>
  )
}
