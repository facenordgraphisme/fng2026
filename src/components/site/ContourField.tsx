'use client'

import { useEffect, useRef } from 'react'

/**
 * Le décor des têtes de page : les courbes de niveau de la Barre des Écrins, en image.
 * Autour du curseur, un disque montre les mêmes courbes en plus vif. Tout passe par des déplacements
 * (rien à redessiner), et rien ne tourne quand le décor est hors de l'écran. Un masque fixe efface
 * les courbes derrière la colonne de texte : elles restent un décor de bord de page.
 */
export default function ContourField({ dim = false }: { dim?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const lens = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const frameBox = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = root.current
    const disc = lens.current
    const image = inner.current
    const sized = frameBox.current
    if (!element || !disc || !image || !sized) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.matchMedia('(pointer: fine)').matches) return
    let frame = 0
    let seen = false
    let [x, y, targetX, targetY] = [0, 0, 0, 0]
    let box = element.getBoundingClientRect()
    const update = () => {
      frame = 0
      x += (targetX - x) * 0.14
      y += (targetY - y) * 0.14
      // Le disque suit le curseur ; son image recule d'autant, pour rester calée sur celle du fond.
      disc.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      image.style.transform = `translate3d(${(-x).toFixed(1)}px, ${(-y).toFixed(1)}px, 0)`
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > 0.4) frame = requestAnimationFrame(update)
    }
    const onPointer = (event: PointerEvent) => {
      if (!seen) return
      box = element.getBoundingClientRect()
      if (event.clientY < box.top || event.clientY > box.bottom) return
      // Le repère du disque prend la taille du décor : les deux images se superposent exactement.
      sized.style.width = `${box.width}px`
      sized.style.height = `${box.height}px`
      targetX = event.clientX - box.left
      targetY = event.clientY - box.top
      disc.style.opacity = '1'
      if (!frame) frame = requestAnimationFrame(update)
    }
    const observer = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting
    })
    observer.observe(element)
    window.addEventListener('pointermove', onPointer, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('pointermove', onPointer)
    }
  }, [])

  const picture = 'absolute left-1/2 top-1/2 size-[max(120vw,120vh)] -translate-x-1/2 -translate-y-1/2 bg-[url(/terrain/courbes-teinte.svg)] bg-cover bg-center'

  return (
    <div ref={root} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden max-md:opacity-45 md:[mask-image:linear-gradient(90deg,#000,rgba(0,0,0,.1)_24%,rgba(0,0,0,.1)_56%,#000_84%)]">
      <div className={`${picture} ${dim ? 'opacity-[.16]' : 'opacity-[.2]'}`} />
      <div ref={lens} className="absolute left-0 top-0 size-0 opacity-0 transition-opacity duration-500 will-change-transform max-md:hidden">
        <div className="absolute -left-56 -top-56 size-[28rem] overflow-hidden rounded-full [mask-image:radial-gradient(closest-side,#000_35%,transparent)]">
          {/* Un repère de la taille du décor, décalé pour retrouver son origine */}
          <div ref={inner} className="absolute left-56 top-56 will-change-transform">
            <div ref={frameBox} className="absolute left-0 top-0">
              <div className={`${picture} opacity-90`} />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
