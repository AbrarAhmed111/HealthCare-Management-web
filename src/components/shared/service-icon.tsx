import { Baby, Bone, Ear, Flower2, HeartPulse, Smile, Sparkles, Stethoscope, type LucideIcon } from 'lucide-react'

const map: Record<string, LucideIcon> = { Baby, Bone, Ear, Flower2, HeartPulse, Smile, Sparkles, Stethoscope }

export function ServiceIcon({ name, className }: { name: string; className?: string }) {
  const Icon = map[name] ?? Stethoscope
  return <Icon className={className} aria-hidden />
}
