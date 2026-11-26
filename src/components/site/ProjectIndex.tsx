'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

export interface IndexedProject {
  title: string
  href: string
  image?: string
  sector?: string
  tags: string[]
  year?: string | number
}

/**
 * L'index des réalisations : une ligne par projet, en grandes capitales.
 * Sur ordinateur, l'aperçu du projet survolé suit le curseur ; sur téléphone, chaque ligne porte sa vignette.
 */
export default function ProjectIndex({ projects }: { projects: IndexedProject[] }) {
  const [active, setActive] = useState<number | null>(null)
  const preview = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = preview.current
    if (!element) return
    let frame = 0
    let [x, y, targetX, targetY] = [0, 0, 0, 0]
    let started = false
    const update = () => {
      frame = 0
      x += (targetX - x) * 0.16
      y += (targetY - y) * 0.16
      // L'aperçu penche dans le sens du déplacement.
      element.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${Math.max(-6, Math.min(6, (targetX - x) * 0.05))}deg)`
      if (Math.abs(targetX - x) + Math.abs(targetY - y) > 0.3) frame = requestAnimationFrame(update)
    }
    const onPointer = (event: PointerEvent) => {
      targetX = event.clientX
      targetY = event.clientY
      if (!started) {
        started = true
        x = targetX
        y = targetY
      }
      if (!frame) frame = requestAnimationFrame(update)
    }
    window.addEventListener('pointermove', onPointer, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onPointer)
    }
  }, [])

  return (
    <div onPointerLeave={() => setActive(null)}>
      <div className="fn-mono mb-4 flex items-center justify-between text-[11px] uppercase tracking-[.16em] text-soft">
        <span className="max-md:hidden">Survolez un nom pour voir le projet</span>
        <span className="md:hidden">Touchez un projet pour l&apos;ouvrir</span>
        <span aria-hidden="true" className="tabular-nums text-accent">
          {String((active ?? 0) + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}
        </span>
      </div>

      <ol className="border-t border-line">
        {projects.map((project, index) => (
          <li key={project.href} data-reveal={index % 2 ? 'right' : 'left'} style={{ '--d': `${Math.min(index, 8) * 50}ms` } as React.CSSProperties} className="border-b border-line">
            <Link
              href={project.href}
              onPointerEnter={(event) => event.pointerType === 'mouse' && setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
              className={`group grid items-center gap-x-6 gap-y-3 py-5 outline-none transition-[color,opacity,padding] duration-300 md:grid-cols-[3rem_minmax(0,1fr)_auto] md:py-6 md:hover:pl-4 md:focus-visible:pl-4 ${
                active !== null && active !== index ? 'md:opacity-35' : ''
              } hover:text-accent focus-visible:text-accent`}
            >
              <span className="fn-mono text-xs text-accent max-md:hidden">{String(index + 1).padStart(2, '0')}</span>
              {project.image && (
                <span className="relative block aspect-[16/10] overflow-hidden rounded-xl bg-card ring-1 ring-line md:hidden">
                  <Image src={project.image} alt={`Réalisation web ${project.title} — Face Nord Graphisme Hautes-Alpes`} fill sizes="100vw" className="object-cover object-top" />
                </span>
              )}
              <div className="min-w-0">
                <h2 className="fn-display fn-fs [--fs:clamp(1.9rem,4.6vw,4.4rem)]">{project.title}</h2>
                {project.sector && <p className="fn-mono mt-1.5 text-[11px] uppercase tracking-[.14em] text-soft md:hidden">{project.sector}</p>}
              </div>
              <span className="fn-mono flex items-center gap-5 text-[11px] uppercase tracking-[.14em] text-soft max-md:hidden">
                <span className="text-right">
                  {project.sector && <span className="block">{project.sector}</span>}
                  {project.tags[0] && <span className="block text-accent/80">{project.tags.slice(0, 2).join(' · ')}</span>}
                </span>
                <span aria-hidden="true" className="text-2xl text-current transition-transform duration-300 group-hover:translate-x-1.5">→</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>

      {/* L'aperçu flottant, centré sur le curseur. */}
      <div ref={preview} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-30 max-md:hidden">
        <div
          className={`relative -ml-[13rem] -mt-[8.5rem] h-[17rem] w-[26rem] overflow-hidden rounded-2xl bg-card shadow-[0_40px_90px_rgba(0,0,0,.5)] ring-1 ring-accent/60 transition-[opacity,scale] duration-500 ease-[cubic-bezier(.16,1,.3,1)] ${
            active === null ? 'scale-75 opacity-0' : 'scale-100 opacity-100'
          }`}
        >
          {projects.map((project, index) =>
            project.image ? (
              <Image
                key={project.href}
                src={project.image}
                alt=""
                fill
                sizes="416px"
                className={`object-cover object-top transition-[opacity,scale] duration-500 ${active === index ? 'scale-100 opacity-100' : 'scale-110 opacity-0'}`}
              />
            ) : null,
          )}
        </div>
      </div>
    </div>
  )
}
