'use client'
import { useState } from 'react'

/** Photo layer for <Avatar>: sits on the site's mint background; removes itself if the image fails so the initials show. */
export function AvatarImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      className="absolute inset-0 size-full bg-brand-100 object-cover object-[50%_12%]"
      onError={() => setFailed(true)}
    />
  )
}
