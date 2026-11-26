'use client'

import { useCallback, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Info, Briefcase, Image as ImageIcon, FileText, Mail, HelpCircle } from 'lucide-react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { SERVICES } from '@/lib/services'
import MobileMenu from './site/MobileMenu'
import { useRidgeMenu, type MenuLink } from './site/ridgeMenu'

const LINKS: (MenuLink & { icon: React.ReactNode })[] = [
  { name: 'Accueil', path: '/', icon: <Home size={20} /> },
  { name: 'À propos', path: '/a-propos', icon: <Info size={20} /> },
  {
    name: 'Prestations',
    path: '/prestations',
    icon: <Briefcase size={20} />,
    sublinks: SERVICES.map((service) => ({ name: service.navLabel, path: service.href })),
  },
  { name: 'Portfolio', path: '/portfolio', icon: <ImageIcon size={20} /> },
  { name: 'Blog', path: '/blog', icon: <FileText size={20} /> },
  { name: 'FAQ', path: '/faq', icon: <HelpCircle size={20} /> },
  { name: 'Contact', path: '/contact', icon: <Mail size={20} /> },
]

const CITIES = [
  { name: 'Gap', path: '/villes/gap-hautes-alpes' },
  { name: 'Embrun', path: '/villes/embrun-serre-poncon' },
  { name: 'Briançon', path: '/villes/briancon-hautes-alpes' },
]

const eyebrow = 'fn-mono mb-4 text-[11px] font-medium uppercase tracking-[.2em] text-[#19f7e0]'

export function Sidebar({ overlay = false }: { /** Posée sur la carte 3D : fond translucide. */ overlay?: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  const pathname = usePathname()
  const root = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setIsOpen(false), [])
  const isActive = (link: MenuLink) => pathname === link.path || !!link.sublinks?.some((sub) => pathname === sub.path)

  useRidgeMenu({ root, isOpen, onClose: close, button, amplitude: 18 })

  // Les éléments de la barre arrivent l'un après l'autre au chargement.
  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      gsap.from('[data-rail-item]', { x: -18, autoAlpha: 0, duration: 0.7, stagger: 0.06, ease: 'expo.out', delay: 0.2 })
    },
    { scope: rail },
  )

  return (
    <>
      <MobileMenu links={LINKS} />

      <div ref={root} className="max-md:hidden">
        {/* La barre fine, toujours visible : logo, bouton du menu et raccourcis. */}
        <div
          ref={rail}
          className={`fixed inset-y-0 left-0 z-50 flex w-24 flex-col items-center border-r border-white/10 py-8 transition-colors duration-500 ${
            overlay && !isOpen ? 'bg-[#03303a]/75 backdrop-blur-md' : 'bg-[#032a33]'
          }`}
        >
          {/* L'entrée anime le conteneur, le survol anime le lien : les deux transformations ne se gênent pas. */}
          <div data-rail-item>
            <Link href="/" onClick={close} className="relative block h-12 w-16 transition-transform duration-300 hover:scale-105">
              <Image src="/assets/logo.png" fill sizes="80px" className="object-contain dark:invert" alt="Logo Face Nord Graphisme - Agence web Hautes-Alpes" priority />
            </Link>
          </div>

          <button
            ref={button}
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-expanded={isOpen}
            aria-controls="menu-ordinateur"
            aria-label={isOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            data-open={isOpen || undefined}
            data-rail-item
            className="group mt-10 flex flex-col items-center gap-2.5 text-white"
          >
            <span className="flex size-12 flex-col items-center justify-center gap-[6px] rounded-full border border-white/25 transition-colors duration-300 group-hover:border-[#19f7e0] group-data-[open]:border-[#19f7e0] group-data-[open]:bg-[#19f7e0] group-data-[open]:text-[#03303a]">
              <span className="h-0.5 w-5 rounded-full bg-current transition-transform duration-500 ease-[cubic-bezier(.7,0,.2,1)] group-data-[open]:translate-y-2 group-data-[open]:rotate-45" />
              <span className="h-0.5 w-3.5 rounded-full bg-current transition-[transform,opacity,width] duration-300 group-hover:w-5 group-data-[open]:scale-x-0 group-data-[open]:opacity-0" />
              <span className="h-0.5 w-5 rounded-full bg-current transition-transform duration-500 ease-[cubic-bezier(.7,0,.2,1)] group-data-[open]:-translate-y-2 group-data-[open]:-rotate-45" />
            </span>
            <span className="fn-mono text-[10px] uppercase tracking-[.2em] text-[#b9dcdc] transition-colors group-hover:text-[#19f7e0]">
              {isOpen ? 'Fermer' : 'Menu'}
            </span>
          </button>

          {/* Les raccourcis s'effacent quand le menu ouvert les montre en grand. */}
          <nav
            aria-label="Raccourcis"
            inert={isOpen}
            className={`my-auto flex flex-col gap-1.5 transition-opacity duration-300 ${isOpen ? 'opacity-0' : 'opacity-100'}`}
          >
            {LINKS.map((link) => {
              const active = isActive(link)
              return (
                <Link
                  key={link.path}
                  href={link.path}
                  data-rail-item
                  aria-label={link.name}
                  aria-current={pathname === link.path ? 'page' : undefined}
                  className={`group relative flex size-12 items-center justify-center rounded-full transition-colors duration-300 ${
                    active ? 'bg-[#19f7e0] text-[#03303a]' : 'text-[#b9dcdc] hover:bg-white/10 hover:text-[#19f7e0]'
                  }`}
                >
                  {link.icon}
                  <span className="pointer-events-none absolute left-full ml-4 -translate-x-2 whitespace-nowrap rounded-full bg-[#19f7e0] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[.12em] text-[#03303a] opacity-0 shadow-[0_6px_24px_rgba(3,48,58,.45)] transition-[opacity,transform] duration-300 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
                    {link.name}
                  </span>
                </Link>
              )
            })}
          </nav>

          <p data-rail-item aria-hidden="true" className="fn-mono rotate-180 text-[10px] uppercase tracking-[.2em] text-[#b9dcdc]/70 [writing-mode:vertical-rl]">
            Embrun · 05
          </p>
        </div>

        {/* La chaîne lointaine, plus claire, qui précède le panneau. */}
        <div data-menu-back aria-hidden="true" className="invisible fixed inset-0 z-40 bg-[#0b6670]" />

        <div
          id="menu-ordinateur"
          data-menu-panel
          inert={!isOpen}
          className="invisible fixed inset-0 z-40 overflow-y-auto bg-[#03303a] pl-24 text-[#f2fbfb]"
        >
          <div data-menu-contours aria-hidden="true" className="fn-contours pointer-events-none fixed inset-0 opacity-0 [--fn-accent:rgba(25,247,224,.12)]" />

          <div className="relative mx-auto grid min-h-full max-w-[1500px] grid-cols-12 content-center gap-x-10 px-[6vw] py-[8vh]">
            <p data-menu-foot className="fn-mono col-span-12 mb-[4vh] flex items-center gap-3 text-[11px] uppercase tracking-[.2em] text-[#b9dcdc]">
              <span className="h-px w-8 bg-current" />
              Échap pour fermer
            </p>

            <nav aria-label="Menu principal" className="group/nav col-span-7 self-center">
              <ul>
                {LINKS.map((link, index) => {
                  const active = isActive(link)
                  return (
                    <li key={link.path} className="relative overflow-hidden">
                      <span data-menu-rule aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px origin-left bg-white/15" />
                      <div data-menu-line>
                        <Link
                          href={link.path}
                          onClick={close}
                          aria-current={pathname === link.path ? 'page' : undefined}
                          className={`group flex items-baseline gap-6 py-[1.1vh] transition-[opacity,color] duration-300 group-hover/nav:opacity-35 hover:!opacity-100 focus-visible:!opacity-100 ${active ? 'text-[#19f7e0]' : ''}`}
                        >
                          <span className="fn-mono w-6 shrink-0 text-xs text-[#19f7e0]">{String(index + 1).padStart(2, '0')}</span>
                          <span className="fn-display text-[clamp(2.4rem,min(5.2vw,8vh),5.4rem)] uppercase leading-none transition-[transform,color] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] group-hover:translate-x-5 group-hover:text-[#19f7e0]">
                            {link.name}
                          </span>
                          <span aria-hidden="true" className="ml-auto -translate-x-6 self-center text-3xl text-[#19f7e0] opacity-0 transition-[opacity,transform] duration-500 group-hover:translate-x-0 group-hover:opacity-100">
                            →
                          </span>
                        </Link>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </nav>

            <div className="col-span-4 col-start-9 flex flex-col justify-center gap-10 self-center text-[#b9dcdc]">
              <nav aria-label="Prestations">
                <h2 data-menu-foot className={eyebrow}>Prestations</h2>
                <ul className="space-y-0.5">
                  {SERVICES.map((service, index) => (
                    <li key={service.href} data-menu-foot>
                      <Link
                        href={service.href}
                        onClick={close}
                        className={`group flex items-baseline gap-3 py-1 text-lg transition-colors hover:text-[#19f7e0] ${pathname === service.href ? 'text-[#19f7e0]' : 'text-[#f2fbfb]'}`}
                      >
                        <span className="fn-mono text-[10px] text-[#b9dcdc]/70">{String(index + 1).padStart(2, '0')}</span>
                        <span className="transition-transform duration-300 group-hover:translate-x-1.5">{service.navLabel}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>

              <nav aria-label="Zones d'intervention">
                <h2 data-menu-foot className={eyebrow}>Où je travaille</h2>
                <ul data-menu-foot className="flex flex-wrap gap-2">
                  {CITIES.map((city) => (
                    <li key={city.path}>
                      <Link
                        href={city.path}
                        onClick={close}
                        className="block rounded-full border border-white/25 px-4 py-2 text-sm text-[#f2fbfb] transition-colors hover:border-[#19f7e0] hover:bg-[#19f7e0] hover:text-[#03303a]"
                      >
                        {city.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="text-sm">
                <p data-menu-foot className="fn-mono mb-3 text-[11px] uppercase tracking-[.14em] text-[#19f7e0]">Embrun (05) · 44.56° N, 6.49° E</p>
                <p data-menu-foot>
                  <a href="mailto:contact@facenordgraphisme.fr" className="transition-colors hover:text-[#19f7e0]">contact@facenordgraphisme.fr</a>
                </p>
                <p data-menu-foot>
                  <a href="tel:+33651113928" className="transition-colors hover:text-[#19f7e0]">06 51 11 39 28</a>
                </p>
                <Link
                  data-menu-foot
                  href="/contact"
                  onClick={close}
                  className="mt-6 inline-block rounded-full bg-[#19f7e0] px-7 py-3.5 text-sm font-semibold uppercase tracking-[.08em] text-[#03303a] transition-colors hover:bg-white"
                >
                  Demander un devis
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
