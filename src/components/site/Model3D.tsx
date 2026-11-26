'use client'

import { useEffect, useRef } from 'react'
import type { ModelKind } from './models'

/**
 * Un objet 3D posé dans la page. three.js n'est chargé que lorsque le cadre approche de l'écran,
 * et le rendu s'arrête dès qu'il en sort.
 */
export default function Model3D({ kind, image, className = '' }: { kind: ModelKind; image?: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    let cancelled = false
    let handle: { dispose: () => void } | undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        import('./models')
          .then(({ mountModel }) => mountModel(element, kind, image))
          .then((mounted) => {
            if (cancelled) mounted.dispose()
            else {
              handle = mounted
              element.style.opacity = '1'
            }
          })
          .catch((error) => console.warn('Objet 3D indisponible', error))
      },
      { rootMargin: '300px' },
    )
    observer.observe(element)
    return () => {
      cancelled = true
      observer.disconnect()
      handle?.dispose()
    }
  }, [kind, image])

  return (
    <div aria-hidden="true" className={`pointer-events-none relative ${className}`}>
      {/* L'ombre qui pose l'objet sur la page */}
      <span className="absolute inset-x-[18%] bottom-[7%] h-[9%] rounded-[50%] bg-[#03303a]/25 blur-xl" />
      <canvas ref={canvas} className="absolute inset-0 size-full opacity-0 transition-opacity duration-700" />
    </div>
  )
}
