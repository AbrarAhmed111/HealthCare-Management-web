'use client'
import * as React from 'react'
import { Dialog as D, DropdownMenu as DM, Tabs as T, Switch as S, Tooltip as TT } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

// ---------- Dialog (centered) & Sheet (side drawer / bottom sheet on mobile)
export const Dialog = D.Root
export const DialogTrigger = D.Trigger
export const DialogClose = D.Close

export function DialogContent({
  className,
  children,
  title,
  description,
  size = 'md',
  ...p
}: React.ComponentProps<typeof D.Content> & { title: string; description?: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-ink-950/40 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_.15s_ease-out] data-[state=closed]:animate-[fade-in_.12s_ease-in_reverse]" />
      <D.Content
        className={cn(
          'fixed z-50 flex max-h-[92dvh] w-full flex-col overflow-hidden bg-white shadow-lift outline-none',
          'inset-x-0 bottom-0 rounded-t-3xl data-[state=open]:animate-[sheet-up_.28s_var(--ease-out-expo)]',
          'sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:data-[state=open]:animate-[dialog-in_.2s_var(--ease-out-expo)]',
          size === 'sm' && 'sm:max-w-md',
          size === 'md' && 'sm:max-w-lg',
          size === 'lg' && 'sm:max-w-2xl',
          className,
        )}
        {...p}
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-6 pt-5 pb-4">
          <div>
            <D.Title className="text-lg font-semibold tracking-tight text-ink-950">{title}</D.Title>
            {description ? <D.Description className="mt-0.5 text-sm text-ink-500">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          </div>
          <D.Close className="-mr-2 rounded-full p-2 text-ink-500 transition hover:bg-ink-100 hover:text-ink-900" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </D.Content>
    </D.Portal>
  )
}

export function SheetContent({ className, children, title, description, ...p }: React.ComponentProps<typeof D.Content> & { title: string; description?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-ink-950/30 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_.15s_ease-out]" />
      <D.Content
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-white shadow-lift outline-none data-[state=open]:animate-[sheet-in_.3s_var(--ease-out-expo)]',
          className,
        )}
        {...p}
      >
        <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-6 py-4">
          <div className="min-w-0">
            <D.Title className="truncate text-lg font-semibold tracking-tight text-ink-950">{title}</D.Title>
            {description ? <D.Description className="mt-0.5 text-sm text-ink-500">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          </div>
          <D.Close className="-mr-2 rounded-full p-2 text-ink-500 transition hover:bg-ink-100 hover:text-ink-900" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </D.Content>
    </D.Portal>
  )
}

// ---------- Dropdown
export const Dropdown = DM.Root
export const DropdownTrigger = DM.Trigger
export function DropdownContent({ className, align = 'end', ...p }: React.ComponentProps<typeof DM.Content>) {
  return (
    <DM.Portal>
      <DM.Content
        align={align}
        sideOffset={8}
        className={cn(
          'z-50 min-w-48 overflow-hidden rounded-2xl bg-white p-1.5 shadow-lift ring-1 ring-ink-200/70 data-[state=open]:animate-[pop-in_.14s_var(--ease-out-expo)]',
          className,
        )}
        {...p}
      />
    </DM.Portal>
  )
}
export function DropdownItem({ className, destructive, ...p }: React.ComponentProps<typeof DM.Item> & { destructive?: boolean }) {
  return (
    <DM.Item
      className={cn(
        'flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-800 outline-none transition-colors data-[highlighted]:bg-ink-50 data-[disabled]:pointer-events-none data-[disabled]:opacity-40 [&_svg]:size-4 [&_svg]:text-ink-500',
        destructive && 'text-red-600 data-[highlighted]:bg-red-50 [&_svg]:text-red-500',
        className,
      )}
      {...p}
    />
  )
}
export const DropdownSeparator = () => <DM.Separator className="my-1 h-px bg-ink-100" />
export const DropdownLabel = ({ children }: { children: React.ReactNode }) => (
  <DM.Label className="px-3 pt-2 pb-1 text-xs font-medium text-ink-400">{children}</DM.Label>
)

// ---------- Tabs (segmented)
export const Tabs = T.Root
export function TabsList({ className, ...p }: React.ComponentProps<typeof T.List>) {
  return <T.List className={cn('inline-flex items-center gap-1 rounded-full bg-ink-100/80 p-1', className)} {...p} />
}
export function TabsTrigger({ className, ...p }: React.ComponentProps<typeof T.Trigger>) {
  return (
    <T.Trigger
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-ink-600 transition-all hover:text-ink-950 data-[state=active]:bg-white data-[state=active]:text-ink-950 data-[state=active]:shadow-soft',
        className,
      )}
      {...p}
    />
  )
}
export const TabsContent = T.Content

// ---------- Switch
export function Switch({ className, ...p }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-ink-200 transition-colors data-[state=checked]:bg-brand-600 disabled:opacity-50',
        className,
      )}
      {...p}
    >
      <S.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform duration-200 data-[state=checked]:translate-x-[22px]" />
    </S.Root>
  )
}

// ---------- Tooltip
export function Tooltip({ content, children }: { content: React.ReactNode; children: React.ReactNode }) {
  return (
    <TT.Root delayDuration={200}>
      <TT.Trigger asChild>{children}</TT.Trigger>
      <TT.Portal>
        <TT.Content sideOffset={6} className="z-50 rounded-lg bg-ink-950 px-2.5 py-1.5 text-xs font-medium text-white shadow-lift data-[state=delayed-open]:animate-[pop-in_.12s_ease-out]">
          {content}
        </TT.Content>
      </TT.Portal>
    </TT.Root>
  )
}
export const TooltipProvider = TT.Provider
