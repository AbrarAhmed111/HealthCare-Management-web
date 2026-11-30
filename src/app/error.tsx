'use client'
import { useEffect } from 'react'
import Link from 'next/link'
import { RotateCcw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <main id="main" className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center animate-page-in">
      <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-red-100">
        <TriangleAlert className="size-7" />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight text-ink-950">Something went wrong</h1>
      <p className="mt-2 max-w-md text-ink-500">An unexpected error occurred. Please try again — if it keeps happening, contact the clinic.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-ink-400">Ref: {error.digest}</p>}
      <div className="mt-7 flex gap-3">
        <Button onClick={reset}>
          <RotateCcw /> Try again
        </Button>
        <Button asChild variant="secondary">
          <Link href="/">Go home</Link>
        </Button>
      </div>
    </main>
  )
}
