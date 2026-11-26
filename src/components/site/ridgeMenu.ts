'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { useLenis } from 'lenis/react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

export interface MenuLink {
  name: string
  path: string
  sublinks?: { name: string; path: string }[]
}

// Profil de la crête, de gauche à droite : 1 = sommet, 0 = col.
const RIDGE = [0.35, 0.6, 0.42, 0.78, 0.55, 1, 0.7, 0.48, 0.82, 0.5, 0.64, 0.3]
const RIDGE_BACK = [0.6, 0.4, 0.86, 0.6, 0.95, 0.66, 0.5, 0.9, 0.58, 0.74, 0.45, 0.7]

/** Une chaîne de montagnes qui monte du bas de l'écran : 0 = sous l'écran, 1 = le couvre entièrement. */
function ridgeClip(profile: number[], progress: number, amplitude: number) {
  const base = (1 - progress) * (100 + amplitude)
  const points = profile.map((height, index) => `${(index / (profile.length - 1)) * 100}% ${base - height * amplitude}%`)
  return `polygon(${points.join(', ')}, 100% 100%, 0% 100%)`
}

/**
 * Le menu qui s'ouvre comme une montagne qui se lève, et se referme à l'envers.
 * Repères attendus dans `root` : [data-menu-back] et [data-menu-panel] (les deux chaînes),
 * puis, facultatifs, [data-menu-contours], [data-menu-rule], [data-menu-line] et [data-menu-foot].
 */
export function useRidgeMenu({
  root,
  isOpen,
  onClose,
  button,
  amplitude = 22,
}: {
  root: RefObject<HTMLElement | null>
  isOpen: boolean
  onClose: () => void
  button: RefObject<HTMLButtonElement | null>
  /** Hauteur des sommets, en % de l'écran */
  amplitude?: number
}) {
  const lenis = useLenis()
  const timeline = useRef<gsap.core.Timeline | null>(null)

  useGSAP(
    () => {
      const panel = root.current?.querySelector<HTMLElement>('[data-menu-panel]')
      const back = root.current?.querySelector<HTMLElement>('[data-menu-back]')
      if (!panel || !back) return
      const tl = gsap.timeline({ paused: true })
      tl.set([panel, back], { visibility: 'visible' }, 0)

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        tl.set(back, { autoAlpha: 0 }, 0).fromTo(panel, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 }, 0)
        timeline.current = tl
        return
      }

      // Deux chaînes l'une derrière l'autre : la plus claire part la première, comme un relief lointain.
      const rise = (element: HTMLElement, profile: number[], at: number) => {
        const state = { p: 0 }
        element.style.clipPath = ridgeClip(profile, 0, amplitude)
        tl.to(state, {
          p: 1,
          duration: 0.85,
          ease: 'power3.inOut',
          onUpdate: () => {
            element.style.clipPath = ridgeClip(profile, state.p, amplitude)
          },
        }, at)
      }
      rise(back, RIDGE_BACK, 0)
      rise(panel, RIDGE, 0.1)

      const all = (selector: string) => gsap.utils.toArray<HTMLElement>(root.current!.querySelectorAll(selector))
      const contours = all('[data-menu-contours]')
      const rules = all('[data-menu-rule]')
      const lines = all('[data-menu-line]')
      const foot = all('[data-menu-foot]')
      if (contours.length) tl.fromTo(contours, { scale: 1.25, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 1.4, ease: 'expo.out' }, 0.45)
      if (rules.length) tl.fromTo(rules, { scaleX: 0 }, { scaleX: 1, duration: 0.9, stagger: 0.055, ease: 'expo.inOut' }, 0.42)
      if (lines.length) tl.fromTo(lines, { yPercent: 115, rotate: 5 }, { yPercent: 0, rotate: 0, duration: 0.9, stagger: 0.055, ease: 'expo.out' }, 0.5)
      if (foot.length) tl.fromTo(foot, { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.05, ease: 'power3.out' }, 0.7)
      timeline.current = tl
    },
    { scope: root },
  )

  useEffect(() => {
    const tl = timeline.current
    if (!tl) return
    if (isOpen) {
      tl.timeScale(1).play()
      lenis?.stop()
      document.documentElement.style.overflow = 'hidden'
    } else if (tl.progress() > 0) {
      // À la fermeture, tout redescend plus vite qu'il n'est monté.
      tl.timeScale(1.7).reverse()
      lenis?.start()
      document.documentElement.style.overflow = ''
    }
  }, [isOpen, lenis])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      onClose()
      button.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose, button])
}
