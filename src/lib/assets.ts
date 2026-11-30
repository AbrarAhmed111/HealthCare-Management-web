import 'server-only'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** Scene cutouts (transparent PNGs) placed in public/images/scenes. Checked at build/render on the server. */
export const scenes = {
  consultation: '/images/scenes/consultation.webp',
  nurseCare: '/images/scenes/nurse-care.webp',
  doctorPatient: '/images/scenes/doctor-patient.webp',
  pediatric: '/images/scenes/pediatric-care.png',
} as const

export function hasAsset(publicPath: string) {
  return existsSync(join(process.cwd(), 'public', publicPath))
}
