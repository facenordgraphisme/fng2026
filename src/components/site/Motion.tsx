'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

/**
 * Le moteur d'animations des pages intérieures. Les pages restent des composants serveur :
 * elles posent des attributs, ce composant leur donne vie.
 *
 *   data-reveal="…"   apparition au défilement (les variantes sont dans globals.css)
 *   data-reveal="chars"  le texte est découpé en lettres, qui tombent en place
 *   data-count        le nombre contenu dans le texte se compte depuis zéro
 *   data-scramble     le texte se décode, façon altimètre
 *   data-parallax="0.2"  l'élément glisse à une autre vitesse que la page
 *   data-fill         --f passe de 0 à 1 pendant que l'élément traverse l'écran
 *   data-tilt         l'élément s'incline vers le curseur, en perspective
 *   data-spot         --sx / --sy suivent le curseur (halo des cartes)
 *   .fn-btn           les boutons sont attirés par le curseur
 *
 * Il tient aussi --p (avancement du défilement), dont dépendent les couleurs de la page.
 */
export default function Motion() {
  const pathname = usePathname()

  useEffect(() => {
    const root = document.documentElement
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fine = window.matchMedia('(pointer: fine)').matches
    const cleanups: (() => void)[] = []

    // ── Lettres ────────────────────────────────────────────────────────────
    const splitChars = (element: Element) => {
      if (element.hasAttribute('data-split')) return
      element.setAttribute('data-split', '')
      const text = element.textContent ?? ''
      element.setAttribute('aria-label', text)
      element.textContent = ''
      let index = 0
      for (const word of text.split(/(\s+)/)) {
        if (!word.trim()) {
          element.append(' ')
          continue
        }
        const holder = document.createElement('span')
        holder.className = 'fn-charword'
        holder.setAttribute('aria-hidden', 'true')
        for (const char of word) {
          const span = document.createElement('span')
          span.className = 'fn-char'
          span.textContent = char
          span.style.setProperty('--i', String(index++))
          span.style.setProperty('--rx', (Math.random() - 0.5).toFixed(2))
          span.style.setProperty('--ry', (Math.random() - 0.2).toFixed(2))
          span.style.setProperty('--rr', (Math.random() - 0.5).toFixed(2))
          holder.append(span)
        }
        element.append(holder)
      }
    }

    // ── Nombres et textes qui se décodent ──────────────────────────────────
    const count = (element: HTMLElement) => {
      const text = element.textContent ?? ''
      const match = text.match(/\d+/)
      if (!match || calm) return
      const target = Number(match[0])
      const start = performance.now()
      const duration = 1300
      const tick = (now: number) => {
        const t = Math.min((now - start) / duration, 1)
        const eased = 1 - (1 - t) ** 4
        element.textContent = text.replace(match[0], String(Math.round(target * eased)).padStart(match[0].length > 1 && match[0].startsWith('0') ? match[0].length : 1, '0'))
        if (t < 1) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }
    const scramble = (element: HTMLElement) => {
      const text = element.textContent ?? ''
      if (calm || !text.trim()) return
      const glyphs = '0123456789—·/'
      const start = performance.now()
      const duration = 700 + text.length * 14
      const tick = (now: number) => {
        const t = Math.min((now - start) / duration, 1)
        const fixed = Math.floor(t * text.length)
        element.textContent = Array.from(text, (char, i) => (i < fixed || char === ' ' ? char : glyphs[Math.floor(Math.random() * glyphs.length)])).join('')
        if (t < 1) requestAnimationFrame(tick)
        else element.textContent = text
      }
      requestAnimationFrame(tick)
    }

    // ── Apparitions ────────────────────────────────────────────────────────
    // Un élément entièrement masqué par son rideau n'est jamais « vu » par le navigateur :
    // pour ceux-là, c'est leur parent qu'on surveille.
    const masked = new Map<Element, HTMLElement[]>()
    const enter = (element: HTMLElement) => {
      element.setAttribute('data-in', '')
      if (element.hasAttribute('data-count')) count(element)
      if (element.hasAttribute('data-scramble')) scramble(element)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          observer.unobserve(entry.target)
          const hidden = masked.get(entry.target)
          if (hidden) {
            masked.delete(entry.target)
            hidden.forEach(enter)
          } else enter(entry.target as HTMLElement)
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
    )
    const observe = (element: Element) => {
      const kind = element.getAttribute('data-reveal')
      const parent = element.parentElement
      if ((kind === 'clip' || kind === 'wipe' || kind === 'rule') && parent) {
        masked.set(parent, [...(masked.get(parent) ?? []), element as HTMLElement])
        observer.observe(parent)
      } else observer.observe(element)
    }
    const selector = '[data-reveal]:not([data-in]), [data-count]:not([data-in]), [data-scramble]:not([data-in])'
    const watch = (scope: ParentNode) => {
      scope.querySelectorAll('[data-reveal="chars"]').forEach(splitChars)
      scope.querySelectorAll(selector).forEach(observe)
    }
    watch(document)
    const tracked: ((node: Element) => void)[] = []
    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element) || node.classList.contains('fn-char') || node.classList.contains('fn-charword')) return
          if (node.matches(selector)) observe(node)
          watch(node)
          tracked.forEach((add) => add(node))
        })
      }
    })
    mutations.observe(document.body, { childList: true, subtree: true })
    cleanups.push(() => {
      observer.disconnect()
      mutations.disconnect()
    })

    // ── Défilement : couleur de la page, parallaxe, chiffres qui se remplissent ──
    // Seuls les éléments proches de l'écran sont suivis, et la teinte du fond n'avance que par paliers,
    // sur le seul élément de fond : rien d'autre n'est à recalculer pendant le défilement.
    let frame = 0
    let step = -1
    let max = 1
    const scope = document.querySelector<HTMLElement>('.fn-atmo') ?? root
    const bar = document.querySelector<HTMLElement>('.fn-progress')
    const near = new Set<HTMLElement>()
    const tracker = new IntersectionObserver(
      (entries) => entries.forEach((entry) => (entry.isIntersecting ? near.add(entry.target as HTMLElement) : near.delete(entry.target as HTMLElement))),
      { rootMargin: '200px 0px' },
    )
    const track = (node: ParentNode) => node.querySelectorAll<HTMLElement>('[data-parallax], [data-fill]').forEach((element) => tracker.observe(element))
    track(document)
    tracked.push(track)
    const measure = () => {
      max = Math.max(root.scrollHeight - window.innerHeight, 1)
    }
    const sizes = new ResizeObserver(measure)
    sizes.observe(document.body)
    measure()
    const onScroll = () => {
      frame = 0
      const progress = Math.min(window.scrollY / max, 1)
      if (bar) bar.style.transform = `scaleX(${progress.toFixed(4)})`
      const next = Math.round(progress * 16)
      if (next !== step) {
        step = next
        scope.style.setProperty('--p', (next / 16).toFixed(4))
      }
      if (calm || !near.size) return
      const height = window.innerHeight
      // Toutes les mesures d'abord, toutes les écritures ensuite.
      const moves: [HTMLElement, DOMRect][] = []
      near.forEach((element) => moves.push([element, element.getBoundingClientRect()]))
      for (const [element, box] of moves) {
        if (element.dataset.parallax !== undefined) {
          const own = Number(element.dataset.shift || 0)
          const offset = (box.top - own + box.height / 2 - height / 2) * -Number(element.dataset.parallax || 0.15)
          element.dataset.shift = offset.toFixed(1)
          element.style.translate = `0 ${offset.toFixed(1)}px`
        } else {
          element.style.setProperty('--f', Math.min(Math.max((height * 0.92 - box.top) / (height * 0.55), 0), 1).toFixed(2))
        }
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(onScroll)
    }
    onScroll()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    cleanups.push(() => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      tracker.disconnect()
      sizes.disconnect()
      scope.style.removeProperty('--p')
    })

    // ── Curseur : inclinaison, halo, boutons aimantés ──────────────────────
    if (fine && !calm) {
      let pulled: HTMLElement | null = null
      let tilted: HTMLElement | null = null
      const release = () => {
        if (pulled) {
          pulled.style.removeProperty('--tx')
          pulled.style.removeProperty('--ty')
          pulled = null
        }
      }
      const onPointer = (event: PointerEvent) => {
        const target = event.target as Element | null
        if (!target?.closest) return

        const button = target.closest<HTMLElement>('.fn-btn, .fn-btn-ghost')
        if (button !== pulled) release()
        if (button) {
          const box = button.getBoundingClientRect()
          pulled = button
          button.style.setProperty('--tx', `${((event.clientX - box.left - box.width / 2) * 0.28).toFixed(1)}px`)
          button.style.setProperty('--ty', `${((event.clientY - box.top - box.height / 2) * 0.4).toFixed(1)}px`)
        }

        const tilt = target.closest<HTMLElement>('[data-tilt]')
        if (tilted && tilted !== tilt) {
          tilted.style.transform = ''
          tilted = null
        }
        if (tilt) {
          const box = tilt.getBoundingClientRect()
          const x = (event.clientX - box.left) / box.width - 0.5
          const y = (event.clientY - box.top) / box.height - 0.5
          tilted = tilt
          tilt.style.transform = `perspective(1100px) rotateY(${(x * 13).toFixed(2)}deg) rotateX(${(-y * 11).toFixed(2)}deg) translateZ(12px)`
        }

        const spot = target.closest<HTMLElement>('[data-spot]')
        if (spot) {
          const box = spot.getBoundingClientRect()
          spot.style.setProperty('--sx', `${event.clientX - box.left}px`)
          spot.style.setProperty('--sy', `${event.clientY - box.top}px`)
        }
      }
      window.addEventListener('pointermove', onPointer, { passive: true })
      cleanups.push(() => {
        window.removeEventListener('pointermove', onPointer)
        release()
      })
    }

    return () => cleanups.forEach((cleanup) => cleanup())
  }, [pathname])

  return <div aria-hidden="true" className="fn-progress" />
}
