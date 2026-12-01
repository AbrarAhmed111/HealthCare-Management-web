'use client'

/**
 * Downscale an image file in the browser and return a compact data URL.
 * Keeps transparency (WebP). Used for doctor photos in mock mode; in live mode
 * the original file goes to Supabase Storage instead.
 */
export async function resizeImage(file: File, max = 800): Promise<string> {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error('Use a PNG, JPG or WebP image.')
  if (file.size > 8 * 1024 * 1024) throw new Error('Images must be 8 MB or smaller.')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return canvas.toDataURL('image/webp', 0.86)
}
