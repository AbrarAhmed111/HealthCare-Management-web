'use client'
import { useEffect, useRef, useState } from 'react'
import { Navigation } from 'lucide-react'
import { site } from '@/config/site'
import { cn } from '@/lib/utils'

/**
 * Clinic location map. Leaflet + CARTO "light" tiles from OpenStreetMap data:
 * free, no API key. Loaded only when the map scrolls into view.
 */
export function ClinicMap({ className, zoom = 15 }: { className?: string; zoom?: number }) {
  const el = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const { lat, lng } = site.geo
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`

  useEffect(() => {
    const node = el.current
    if (!node) return
    let map: import('leaflet').Map | undefined
    let cancelled = false

    const init = async () => {
      const L = (await import('leaflet')).default
      await import('leaflet/dist/leaflet.css')
      if (cancelled || !node) return
      map = L.map(node, { center: [lat, lng], zoom, zoomControl: false, scrollWheelZoom: false, attributionControl: true })
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        subdomains: 'abcd',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      }).addTo(map)
      L.control.zoom({ position: 'bottomright' }).addTo(map)
      const icon = L.divIcon({
        className: '',
        iconSize: [48, 56],
        iconAnchor: [24, 54],
        html: `<div class="clinic-pin"><span class="clinic-pin-ring"></span><svg viewBox="0 0 48 56" width="48" height="56"><path d="M24 54s18-15.6 18-30A18 18 0 0 0 6 24c0 14.4 18 30 18 30Z" fill="#0b6e69" stroke="#fff" stroke-width="3"/><path d="M21 14h6v7h7v6h-7v7h-6v-7h-7v-6h7z" fill="#f2b632"/></svg></div>`,
      })
      L.marker([lat, lng], { icon, title: site.name, keyboard: false }).addTo(map)
      setReady(true)
    }

    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          io.disconnect()
          init()
        }
      },
      { rootMargin: '200px' },
    )
    io.observe(node)
    return () => {
      cancelled = true
      io.disconnect()
      map?.remove()
    }
  }, [lat, lng, zoom])

  return (
    <div className={cn('relative isolate overflow-hidden rounded-3xl bg-ink-100 ring-1 ring-ink-200', className)}>
      <div ref={el} className="absolute inset-0 z-0" role="region" aria-label={`Map showing ${site.name} in ${site.area}, ${site.address.city}`} />
      {!ready && <div className="skeleton absolute inset-0" />}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-[500] flex items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-2xl bg-white/95 px-4 py-3 shadow-lift backdrop-blur">
          <p className="text-sm font-semibold text-ink-950">{site.name}</p>
          <p className="text-xs text-ink-500">
            {site.address.line1}, {site.address.line2}, {site.address.city}
          </p>
        </div>
        <a
          href={directions}
          target="_blank"
          rel="noreferrer"
          className="pointer-events-auto inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink-950 px-3.5 py-2 text-xs font-semibold text-white shadow-lift transition hover:bg-brand-700 active:scale-95"
        >
          <Navigation className="size-3.5" /> Directions
        </a>
      </div>
    </div>
  )
}
