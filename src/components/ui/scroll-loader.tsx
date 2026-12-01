'use client'
import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'

/**
 * Progressive rendering for long lists: shows `pageSize` rows first and
 * reveals the next batch whenever the sentinel scrolls into view.
 * The count resets when `items` changes (new filter or search).
 */
export function useScrollLoad<T>(items: T[], pageSize = 50) {
  const [count, setCount] = useState(pageSize)
  const [prevItems, setPrevItems] = useState(items)
  if (prevItems !== items) {
    setPrevItems(items)
    setCount(pageSize)
  }

  const hasMore = count < items.length
  const sentinelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore) return
    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) setCount(c => Math.min(c + pageSize, items.length))
      },
      { rootMargin: '240px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, pageSize, items.length, count])

  return { visible: items.slice(0, count), hasMore, sentinelRef, shown: Math.min(count, items.length), total: items.length }
}

export function ScrollLoader({
  sentinelRef,
  hasMore,
  shown,
  total,
}: {
  sentinelRef: React.RefObject<HTMLDivElement | null>
  hasMore: boolean
  shown: number
  total: number
}) {
  if (!hasMore && total <= 20) return null
  return (
    <div ref={sentinelRef} className="flex items-center justify-center gap-2 border-t border-ink-100 p-3 text-xs text-ink-500" aria-live="polite">
      {hasMore ? (
        <>
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> Loading more ({shown} of {total})
        </>
      ) : (
        <>All {total} shown</>
      )}
    </div>
  )
}
