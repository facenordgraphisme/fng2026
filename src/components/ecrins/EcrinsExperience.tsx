'use client'

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import { useLenis } from 'lenis/react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import type { EcrinsScene, FrameState, Place } from './EcrinsScene'

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, ScrambleTextPlugin)

export interface EcrinsChapter {
  id: string
  stage: string
  altitude: number
  content: ReactNode
  /** Ajoute la boussole des villes à ce chapitre */
  compass?: boolean
}

export interface EcrinsProject {
  title: string
  href: string
  image: string
}

export interface EcrinsCity {
  name: string
  href: string
  desc?: string
  /** Cap depuis la Barre des Écrins, en degrés */
  azimuth: number
  km: number
}

// Sommets sur lesquels sont plantés les projets (indices dans terrain.json)
const PROJECT_PEAKS = [0, 4, 5]
// Le lieu que chaque service allume sur la carte, dans l'ordre de la liste des services
const SERVICE_PLACES: Place[] = [{ stage: 'ec' }, { peak: 11 }, { peak: 4 }, { peak: 0 }, { peak: 5 }, { peak: 9 }]
const PROJECTS_CHAPTER = 3
const ALT_MIN = 1874
const ALT_MAX = 4102

function releasePeak(active: RefObject<HTMLButtonElement | null>, scene: EcrinsScene | null) {
  active.current?.removeAttribute('data-active')
  active.current = null
  scene?.setPeakFocus(null)
}

function canRun3D() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  if (typeof DecompressionStream === 'undefined') return false
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

export default function EcrinsExperience({
  chapters,
  projects,
  cities,
}: {
  chapters: EcrinsChapter[]
  projects: EcrinsProject[]
  cities: EcrinsCity[]
}) {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const needle = useRef<HTMLDivElement>(null)
  const labels = useRef<(HTMLButtonElement | null)[]>([])
  const pins = useRef<(HTMLAnchorElement | null)[]>([])
  const arrows = useRef<(HTMLSpanElement | null)[]>([])
  const sceneRef = useRef<EcrinsScene | null>(null)
  const activePeak = useRef<HTMLButtonElement | null>(null)
  const hint = useRef<HTMLParagraphElement>(null)
  const beaconLabel = useRef<HTMLParagraphElement>(null)
  const projectImages = useRef(projects.map((project) => project.image))
  const [status, setStatus] = useState<'loading' | 'ready' | 'static'>('loading')
  const [peaks, setPeaks] = useState<EcrinsScene['peaks']>([])
  const lenis = useLenis()

  const activatePeak = (button: HTMLButtonElement, index: number, altitude: string) => {
    releasePeak(activePeak, sceneRef.current)
    activePeak.current = button
    button.setAttribute('data-active', '')
    sceneRef.current?.setPeakFocus(index)
    gsap.to(button.querySelector('[data-peak-alt]'), {
      duration: 0.55,
      scrambleText: { text: altitude, chars: '0123456789', speed: 0.8 },
      overwrite: true,
    })
  }

  useEffect(() => {
    if (!canRun3D()) {
      setStatus('static')
      return
    }

    let scene: EcrinsScene | undefined
    let trigger: ScrollTrigger | undefined
    let cancelled = false
    let lastAltitude = -1
    let lastOverLogo = false
    let lastChapter = -1

    // La hauteur vient de la mise en page : pendant le défilement, le texte est encore en mouvement.
    const measureTextZone = () => {
      const text = root.current?.querySelectorAll<HTMLElement>('[data-chapter-inner] > div')[lastChapter]
      if (!text || !scene) return
      // Les blocs prennent toute la largeur : seuls les mots et les paragraphes disent où s'arrête le texte.
      const rects = Array.from(text.querySelectorAll(':is(h1, h2) *, p, a, li')).map((element) => element.getBoundingClientRect())
      const left = Math.min(...rects.map((rect) => rect.left))
      const right = Math.max(...rects.map((rect) => rect.right))
      const screen = text.parentElement?.clientHeight ?? window.innerHeight
      const bottom = window.innerWidth < 768 ? screen - 32 : (screen + text.offsetHeight) / 2
      scene.setTextZone({ left, right, top: bottom - text.offsetHeight, bottom })
    }

    const onFrame = ({ altitude, labels: list, heading, chapter, overLogo, panels, beacon }: FrameState) => {
      if (chapter !== lastChapter) {
        lastChapter = chapter
        measureTextZone()
      }
      const rounded = Math.round(altitude)
      if (rounded !== lastAltitude) {
        lastAltitude = rounded
        if (readout.current) readout.current.textContent = rounded.toLocaleString('fr-FR')
        if (needle.current) needle.current.style.bottom = `${((altitude - ALT_MIN) / (ALT_MAX - ALT_MIN)) * 100}%`
      }
      const showProjects = chapter === PROJECTS_CHAPTER
      for (const label of list) {
        const element = labels.current[label.index]
        if (!element) continue
        const visible = label.visible && !showProjects
        element.style.opacity = visible ? '1' : '0'
        element.style.pointerEvents = visible ? 'auto' : 'none'
        if (visible) element.style.transform = `translate3d(${label.x}px, ${label.y}px, 0)`
      }
      // Chaque lien suit son écran dans la scène : c'est lui qui reçoit le survol et le clic.
      panels.forEach((panel, index) => {
        const pin = pins.current[index]
        if (!pin) return
        pin.style.visibility = panel.visible ? 'visible' : 'hidden'
        if (!panel.visible) return
        pin.style.width = `${panel.width}px`
        pin.style.height = `${panel.height}px`
        pin.style.transform = `translate3d(${panel.x - panel.width / 2}px, ${panel.y - panel.height / 2}px, 0)`
      })
      if (beaconLabel.current) {
        // Côté texte, le faisceau suffit : le nom du lieu passerait sous le titre.
        const named = beacon.visible && (window.innerWidth < 768 || beacon.x > window.innerWidth * 0.5)
        beaconLabel.current.style.opacity = named ? '1' : '0'
        if (named) beaconLabel.current.style.transform = `translate3d(${beacon.x}px, ${beacon.y}px, 0)`
      }
      arrows.current.forEach((arrow) => {
        if (arrow) arrow.style.transform = `rotate(${Number(arrow.dataset.azimuth) - heading}deg)`
      })
      if (overLogo !== lastOverLogo && root.current) {
        lastOverLogo = overLogo
        root.current.style.cursor = overLogo ? 'pointer' : ''
      }
    }

    const toPointer = (event: PointerEvent): [number, number] => [
      (event.clientX / window.innerWidth - 0.5) * 2,
      (event.clientY / window.innerHeight - 0.5) * 2,
    ]
    const onResize = () => {
      scene?.resize()
      measureTextZone()
    }
    // Glisser à la souris fait tourner la montagne ; au doigt, le geste reste réservé au défilement.
    let dragFrom: number | null = null
    let turning = false
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      scene?.setPointer(...toPointer(event))
      if (dragFrom === null) return
      const moved = event.clientX - dragFrom
      if (!turning && Math.abs(moved) < 6) return
      if (!turning && root.current) {
        turning = true
        root.current.style.cursor = 'grabbing'
        root.current.style.userSelect = 'none'
        if (hint.current) hint.current.style.opacity = '0'
      }
      scene?.drag(moved / window.innerWidth)
    }
    const onRelease = () => {
      if (dragFrom === null) return
      dragFrom = null
      scene?.release()
      if (turning && root.current) {
        root.current.style.cursor = ''
        root.current.style.userSelect = ''
      }
      turning = false
    }
    const onTap = (event: PointerEvent) => {
      const target = event.target as Element
      if (!target.closest('[data-peak]')) releasePeak(activePeak, sceneRef.current)
      if (target.closest('a, button')) return
      scene?.tap(...toPointer(event))
      if (event.pointerType === 'mouse' && event.button === 0 && root.current?.contains(target) && !target.closest('[data-chapter-inner] > div')) dragFrom = event.clientX
    }
    // Survoler un service allume un lieu de la carte ; son nom s'affiche au pied du faisceau.
    let beaconOn: Element | null = null
    const lightBeacon = (target: EventTarget | null) => {
      const service = (target as Element | null)?.closest?.('[data-beacon]') ?? null
      if (service === beaconOn) return
      beaconOn = service
      const name = scene?.setBeacon(service ? (SERVICE_PLACES[Number(service.getAttribute('data-beacon'))] ?? null) : null)
      const tag = beaconLabel.current?.firstElementChild
      if (name && tag) tag.textContent = name
    }
    const onHover = (event: PointerEvent) => {
      if ((event.target as Element).closest('[data-ripple]')) scene?.rippleFromRoute()
      lightBeacon(event.target)
    }
    const onFocusIn = (event: FocusEvent) => lightBeacon(event.target)
    const onFocusOut = () => lightBeacon(null)

    const start = async () => {
      try {
        const { EcrinsScene: Scene } = await import('./EcrinsScene')
        if (cancelled || !canvas.current) return
        const isLight =
          window.matchMedia('(max-width: 899px), (pointer: coarse)').matches ||
          (navigator.hardwareConcurrency || 8) <= 4
        const instance = await Scene.create(canvas.current, isLight, {
          onFrame,
          onFail: () => setStatus('static'),
        })
        if (cancelled) {
          instance.dispose()
          return
        }
        scene = instance
        sceneRef.current = instance
        setPeaks(instance.peaks)
        // Sur téléphone, les réalisations restent dans le texte : l'écran est trop étroit pour les planter sur les sommets.
        if (window.innerWidth >= 768) {
          instance.setProjects(
            projectImages.current.slice(0, PROJECT_PEAKS.length).map((image) => `/_next/image?url=${encodeURIComponent(image)}&w=828&q=75`),
            PROJECT_PEAKS,
          )
        }
        trigger = ScrollTrigger.create({
          trigger: root.current,
          start: 'top top',
          end: 'bottom bottom',
          onUpdate: (self) => instance.setProgress(self.progress),
        })
        instance.setProgress(trigger.progress)
        window.addEventListener('resize', onResize)
        window.addEventListener('pointermove', onPointer, { passive: true })
        window.addEventListener('pointerdown', onTap, { passive: true })
        window.addEventListener('pointerup', onRelease, { passive: true })
        window.addEventListener('pointercancel', onRelease, { passive: true })
        document.addEventListener('pointerover', onHover, { passive: true })
        document.addEventListener('focusin', onFocusIn)
        document.addEventListener('focusout', onFocusOut)
        setStatus('ready')
      } catch (error) {
        console.error('Carte 3D indisponible', error)
        setStatus('static')
      }
    }

    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200))
    idle(() => void start())

    return () => {
      cancelled = true
      trigger?.kill()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('pointerdown', onTap)
      window.removeEventListener('pointerup', onRelease)
      window.removeEventListener('pointercancel', onRelease)
      document.removeEventListener('pointerover', onHover)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      sceneRef.current = null
      scene?.dispose()
    }
  }, [])

  // Apparition des textes : chaque étape se décode, le titre monte lettre par lettre.
  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      // Sur téléphone, le texte est calé en bas de l'écran : il arrive plus tard dans le défilement.
      const startAt = window.innerWidth < 768 ? 'top 45%' : 'top 68%'
      gsap.utils.toArray<HTMLElement>('[data-chapter]').forEach((section, index) => {
        const inner = section.querySelector<HTMLElement>('[data-chapter-inner]')
        const title = section.querySelector<HTMLElement>('h1, h2')
        const rule = section.querySelector<HTMLElement>('[data-rule]')
        const stage = section.querySelector<HTMLElement>('[data-stage]')
        if (!inner || !title || !rule || !stage) return
        const stageText = stage.textContent ?? ''
        // « words » garde chaque mot entier au retour à la ligne.
        const split = new SplitText(title, { type: 'words,chars' })
        const rest = section.querySelectorAll('[data-reveal]')

        const timeline = gsap.timeline({ paused: true })
        timeline
          .set(inner, { autoAlpha: 1 })
          .fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: 0.55, ease: 'expo.out' }, 0)
          .fromTo(
            stage,
            { opacity: 0 },
            { opacity: 1, duration: 0.8, scrambleText: { text: stageText, chars: '0123456789—·', speed: 0.6 }, ease: 'none' },
            0.05,
          )
          .from(split.chars, { yPercent: 70, rotate: 8, autoAlpha: 0, duration: 0.8, stagger: 0.018, ease: 'expo.out' }, 0.12)
          .from(rest, { y: 26, autoAlpha: 0, duration: 0.7, stagger: 0.07, ease: 'power3.out' }, 0.5)

        const play = () => timeline.timeScale(1).play()
        const reverse = () => timeline.timeScale(2.2).reverse()
        gsap.set(inner, { autoAlpha: 0 })
        if (index === 0) play()
        ScrollTrigger.create({
          trigger: section,
          start: index === 0 ? 'top top-=1' : startAt,
          end: 'bottom 62%',
          onEnter: index === 0 ? undefined : play,
          onEnterBack: play,
          onLeave: reverse,
          onLeaveBack: index === 0 ? undefined : reverse,
        })
      })
    },
    { scope: root },
  )

  return (
    <div
      ref={root}
      data-status={status}
      className="ecrins relative w-full bg-[#053f4c] text-[#f2fbfb] [font-family:var(--font-ecrins-body)]"
    >
      <div className="sticky top-0 h-[100lvh] -mb-[100lvh] overflow-hidden bg-[#053f4c] bg-cover bg-center bg-[url(/terrain/poster-mobile.webp)] md:bg-[url(/terrain/poster.webp)]">
        <canvas
          ref={canvas}
          aria-hidden="true"
          className={`absolute inset-0 size-full transition-opacity duration-1000 ${status === 'ready' ? 'opacity-100' : 'opacity-0'}`}
        />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,42,70,.8)_0%,rgba(3,42,70,.5)_46%,transparent_72%)] max-md:bg-[linear-gradient(0deg,rgba(3,42,70,.86)_0%,rgba(3,42,70,.52)_48%,transparent_78%)]" />

        {status === 'ready' &&
          peaks.map((peak, index) => {
            const altitude = `${peak.alt.toLocaleString('fr-FR')} m`
            return (
              <button
                key={peak.nom}
                type="button"
                data-peak
                aria-label={`${peak.nom}, ${altitude}`}
                ref={(element) => {
                  labels.current[index] = element
                }}
                onPointerEnter={(event) => activatePeak(event.currentTarget, index, altitude)}
                onPointerLeave={(event) => {
                  if (event.pointerType !== 'touch') releasePeak(activePeak, sceneRef.current)
                }}
                onFocus={(event) => activatePeak(event.currentTarget, index, altitude)}
                onBlur={() => releasePeak(activePeak, sceneRef.current)}
                style={{ pointerEvents: 'none' }}
                className="group/peak absolute left-0 top-0 cursor-pointer opacity-0 outline-none transition-opacity duration-300 will-change-transform"
              >
                <span className="absolute bottom-0 left-0 h-7 w-px bg-white/70 transition-colors duration-300 group-data-[active]/peak:bg-[#19f7e0]" />
                <span className="absolute -bottom-1 -left-1 size-2 scale-0 rounded-full bg-[#19f7e0] transition-transform duration-300 group-data-[active]/peak:scale-100">
                  <span className="absolute inset-0 hidden animate-ping rounded-full bg-[#19f7e0] group-data-[active]/peak:block" />
                </span>
                <span className="absolute bottom-7 left-0 flex w-max -translate-x-1/2 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] uppercase tracking-[.14em] text-white transition-all duration-300 [font-family:var(--font-ecrins-mono)] [text-shadow:0_1px_6px_rgba(3,48,58,.9)] group-data-[active]/peak:bg-[#19f7e0] group-data-[active]/peak:font-medium group-data-[active]/peak:text-[#03303a] group-data-[active]/peak:[text-shadow:none]">
                  {peak.nom}
                  <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-300 group-data-[active]/peak:grid-cols-[1fr]">
                    <span data-peak-alt className="overflow-hidden pl-0 tabular-nums group-data-[active]/peak:pl-2">{altitude}</span>
                  </span>
                </span>
              </button>
            )
          })}

        {status === 'ready' &&
          projects.slice(0, PROJECT_PEAKS.length).map((project, index) => (
            <Link
              key={project.href}
              href={project.href}
              ref={(element) => {
                pins.current[index] = element
              }}
              onPointerEnter={() => sceneRef.current?.setProjectFocus(index)}
              onPointerLeave={() => sceneRef.current?.setProjectFocus(null)}
              onFocus={() => sceneRef.current?.setProjectFocus(index)}
              onBlur={() => sceneRef.current?.setProjectFocus(null)}
              style={{ visibility: 'hidden' }}
              className="group absolute left-0 top-0 z-10 rounded-[7%/11%] outline-none will-change-transform focus-visible:ring-2 focus-visible:ring-white max-md:hidden"
            >
              <span className="absolute left-1/2 top-full mt-2.5 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-[#19f7e0] px-3.5 py-1.5 text-xs font-semibold text-[#03303a] shadow-[0_6px_24px_rgba(3,48,58,.5)] transition-colors duration-300 group-hover:bg-white group-focus-visible:bg-white">
                {project.title}
                <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-300 group-hover:grid-cols-[1fr] group-focus-visible:grid-cols-[1fr]">
                  <span className="overflow-hidden text-[10px] uppercase tracking-[.12em] [font-family:var(--font-ecrins-mono)]">Voir le projet →</span>
                </span>
              </span>
            </Link>
          ))}

        <p
          ref={beaconLabel}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-10 opacity-0 transition-opacity duration-300 will-change-transform"
        >
          <span className="absolute left-3 top-2 whitespace-nowrap rounded-full bg-[#19f7e0] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[.14em] text-[#03303a] [font-family:var(--font-ecrins-mono)]" />
        </p>

        {status === 'ready' && (
          <p
            ref={hint}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2.5 whitespace-nowrap text-[10px] uppercase tracking-[.18em] text-white/75 transition-opacity duration-700 [font-family:var(--font-ecrins-mono)] [text-shadow:0_1px_8px_rgba(3,48,58,.9)] max-md:hidden"
          >
            <span className="inline-block animate-[pulse_2.4s_ease-in-out_infinite] text-sm leading-none">↔</span>
            Glissez pour tourner · cliquez pour une onde
          </p>
        )}

        {status === 'ready' && (
          <nav aria-label="Étapes de l'ascension" className="absolute right-6 top-1/2 z-10 flex h-[52vh] -translate-y-1/2 items-stretch gap-3 max-md:right-3 max-md:top-24 max-md:h-[18vh] max-md:translate-y-0 [font-family:var(--font-ecrins-mono)]">
            <div className="relative w-px bg-white/40">
              {chapters.map((chapter) => (
                <button
                  key={chapter.id}
                  type="button"
                  aria-label={`${chapter.stage}, ${chapter.altitude} mètres`}
                  onClick={() => lenis?.scrollTo(`#${chapter.id}`, { duration: 1.8 })}
                  className="group absolute -left-3 flex h-6 w-6 translate-y-1/2 items-center justify-center"
                  style={{ bottom: `${((chapter.altitude - ALT_MIN) / (ALT_MAX - ALT_MIN)) * 100}%` }}
                >
                  <span className="h-px w-2.5 bg-white/80 transition-all group-hover:w-5 group-hover:bg-[#19f7e0] group-focus-visible:w-5" />
                  <span className="pointer-events-none absolute right-8 whitespace-nowrap text-[11px] uppercase tracking-[.12em] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-md:hidden [text-shadow:0_1px_8px_rgba(3,48,58,.9)]">
                    {chapter.stage}
                  </span>
                </button>
              ))}
              <div ref={needle} aria-hidden="true" className="absolute -left-[5px] -mb-[5px] size-[11px] rounded-full bg-[#19f7e0] shadow-[0_0_14px_#19f7e0]" style={{ bottom: 0 }} />
            </div>
            <div aria-hidden="true" className="self-end text-right leading-none [text-shadow:0_1px_8px_rgba(3,48,58,.75)]">
              <span ref={readout} className="block text-2xl tabular-nums max-md:text-base">1 874</span>
              <span className="mt-1 block text-[10px] uppercase tracking-[.2em] text-white/80">mètres</span>
            </div>
          </nav>
        )}
      </div>

      {chapters.map((chapter, index) => (
        <section
          key={chapter.id}
          id={chapter.id}
          data-chapter
          className={`pointer-events-none relative px-6 md:pl-[calc(6rem+5vw)] md:pr-[7vw] ${index === chapters.length - 1 ? 'min-h-[100lvh]' : 'min-h-[150lvh]'}`}
        >
          {/* Centré sur ordinateur, calé en bas sur téléphone : les textes Sanity peuvent changer de longueur. */}
          <div data-chapter-inner className="sticky top-0 flex h-[100svh] flex-col justify-center max-md:justify-end max-md:pb-8">
          <div className={`pointer-events-auto ${index === 0 ? 'max-w-4xl' : 'max-w-2xl'}`}>
            <p className="mb-5 flex items-center gap-3 text-xs font-medium uppercase tracking-[.2em] text-white [font-family:var(--font-ecrins-mono)] [text-shadow:0_1px_10px_rgba(3,48,58,.85)]">
              <span>{String(index + 1).padStart(2, '0')}</span>
              <span data-rule className="h-px w-8 origin-left bg-current" />
              <span data-stage>{chapter.stage}</span>
              <span data-reveal className="max-md:hidden">· {chapter.altitude.toLocaleString('fr-FR')} m</span>
            </p>
            {chapter.content}
            {chapter.compass && (
              <ul className="mt-6 flex flex-wrap gap-2">
                {cities.map((city, cityIndex) => (
                  <li key={city.href} data-reveal>
                    <Link
                      href={city.href}
                      onPointerEnter={() => sceneRef.current?.setFocus(city.azimuth)}
                      onPointerLeave={() => sceneRef.current?.setFocus(null)}
                      onFocus={() => sceneRef.current?.setFocus(city.azimuth)}
                      onBlur={() => sceneRef.current?.setFocus(null)}
                      title={city.desc}
                      className="flex items-center gap-2.5 rounded-full border border-white/35 bg-[#03303a]/50 px-4 py-2.5 backdrop-blur transition-colors hover:border-[#19f7e0] hover:bg-[#19f7e0] hover:text-[#03303a]"
                    >
                      <span
                        aria-hidden="true"
                        data-azimuth={city.azimuth}
                        ref={(element) => {
                          arrows.current[cityIndex] = element
                        }}
                        className="inline-block text-lg leading-none"
                      >
                        ↑
                      </span>
                      <span className="font-semibold">{city.name}</span>
                      <span className="text-xs opacity-75 [font-family:var(--font-ecrins-mono)]">{city.km} km</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          </div>
        </section>
      ))}
    </div>
  )
}
