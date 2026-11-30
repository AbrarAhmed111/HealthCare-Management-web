'use client'
import * as React from 'react'
import { m, useInView, useMotionValue, useSpring, useTransform, type HTMLMotionProps } from 'motion/react'

const EASE = [0.16, 1, 0.3, 1] as const

/** Fades + rises into view once. Cheap: transform/opacity only. */
export function Reveal({ delay = 0, y = 18, className, children, ...p }: HTMLMotionProps<'div'> & { delay?: number; y?: number }) {
  return (
    <m.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.6, ease: EASE, delay }}
      className={className}
      {...p}
    >
      {children}
    </m.div>
  )
}

export function Stagger({ className, children, gap = 0.06 }: { className?: string; children: React.ReactNode; gap?: number }) {
  return (
    <m.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: '-60px' }}
      variants={{ hidden: {}, show: { transition: { staggerChildren: gap } } }}
    >
      {children}
    </m.div>
  )
}

export function StaggerItem({ className, children, ...p }: HTMLMotionProps<'div'>) {
  return (
    <m.div
      className={className}
      variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } } }}
      {...p}
    >
      {children}
    </m.div>
  )
}

/** Animated number counter that starts when visible. */
export function CountUp({ value, decimals = 0, suffix = '', className }: { value: number; decimals?: number; suffix?: string; className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const mv = useMotionValue(0)
  const spring = useSpring(mv, { stiffness: 60, damping: 20 })
  const text = useTransform(spring, v =>
    v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix,
  )
  React.useEffect(() => {
    if (inView) mv.set(value)
  }, [inView, value, mv])
  return (
    <m.span ref={ref} className={className}>
      {text}
    </m.span>
  )
}

/** Subtle 3D tilt on hover for cards (pointer devices only). */
export function Tilt({ children, className, max = 6 }: { children: React.ReactNode; className?: string; max?: number }) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rx = useSpring(useTransform(y, [-0.5, 0.5], [max, -max]), { stiffness: 250, damping: 25 })
  const ry = useSpring(useTransform(x, [-0.5, 0.5], [-max, max]), { stiffness: 250, damping: 25 })
  return (
    <m.div
      className={className}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onPointerMove={e => {
        if (e.pointerType !== 'mouse') return
        const r = e.currentTarget.getBoundingClientRect()
        x.set((e.clientX - r.left) / r.width - 0.5)
        y.set((e.clientY - r.top) / r.height - 0.5)
      }}
      onPointerLeave={() => {
        x.set(0)
        y.set(0)
      }}
    >
      {children}
    </m.div>
  )
}
