'use client'
import { useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/overlay'
import { RealtimeBridge } from '@/components/realtime/realtime-bridge'

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 10 * 60_000,
            refetchOnWindowFocus: true,
            retry: (count, err) =>
              count < 2 &&
              !(err as { status?: number })?.status?.toString().startsWith('4'),
          },
        },
      }),
  )

  // If Supabase ends the session (expired, signed out in another tab),
  // drop the local session too so protected pages send the user to sign in.
  useEffect(() => {
    let unsub: (() => void) | undefined
    Promise.all([import('@/lib/supabase/client'), import('@/lib/auth/session')]).then(
      ([{ getSupabaseBrowser }, { useSession }]) => {
        const sb = getSupabaseBrowser()
        if (!sb) return
        let ending = false
        const { data } = sb.auth.onAuthStateChange(event => {
          if (event !== 'SIGNED_OUT' || ending || !useSession.getState().session) return
          ending = true
          client.clear()
          useSession
            .getState()
            .signOut()
            .finally(() => (ending = false))
        })
        unsub = () => data.subscription.unsubscribe()
      },
    )
    return () => unsub?.()
  }, [client])

  return (
    <QueryClientProvider client={client}>
      <LazyMotion features={domAnimation} strict>
        <MotionConfig
          reducedMotion="user"
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        >
          <TooltipProvider delayDuration={200}>
            {children}
            <RealtimeBridge />
          </TooltipProvider>
        </MotionConfig>
      </LazyMotion>
      <Toaster
        position="top-center"
        richColors
        closeButton
        toastOptions={{ classNames: { toast: 'rounded-2xl! font-sans! shadow-lift!' } }}
      />
    </QueryClientProvider>
  )
}
