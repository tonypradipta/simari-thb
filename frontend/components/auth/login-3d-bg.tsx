'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

/** Latar 3D halaman masuk. Three.js dimuat terpisah supaya form tetap langsung tampil. */
export function Login3DBackground() {
  const ref = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    let cancelled = false
    let unmount: (() => void) | undefined
    import('./login-scene')
      .then(({ mountLoginScene }) => {
        if (cancelled || !ref.current) return
        const avoided = [...document.querySelectorAll<HTMLElement>('[data-scene-avoid]')]
        unmount = mountLoginScene(ref.current, avoided, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        setShown(true)
      })
      .catch(() => {
        // Perangkat tanpa WebGL tetap melihat latar gradasi.
      })
    return () => {
      cancelled = true
      unmount?.()
    }
  }, [])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-linear-to-b from-[#08203c] to-[#12507f]" aria-hidden>
      <div ref={ref} className={cn('size-full transition-opacity duration-700', shown ? 'opacity-100' : 'opacity-0')} />
    </div>
  )
}
