'use client'

import { useCallback, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRidgeMenu, type MenuLink } from './ridgeMenu'

export default function MobileMenu({ links }: { links: MenuLink[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const [openSub, setOpenSub] = useState<string | null>(null)
  const pathname = usePathname()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  // Le sous-menu se replie avec le reste : il ne doit pas rester seul à l'écran pendant la fermeture.
  const close = useCallback(() => {
    setIsOpen(false)
    setOpenSub(null)
  }, [])

  useRidgeMenu({ root, isOpen, onClose: close, button })

  return (
    <div ref={root} className="md:hidden">
      <div className="fixed inset-x-0 top-0 z-50 flex h-20 items-center justify-center border-b border-white/10 bg-[#03303a] px-6">
        <Link href="/" onClick={close} className="relative h-10 w-32">
          <Image src="/assets/logo.png" fill sizes="150px" className="object-contain dark:invert" alt="Logo Face Nord Graphisme - Création de site web Embrun" priority />
        </Link>
        <button
          ref={button}
          type="button"
          onClick={() => (isOpen ? close() : setIsOpen(true))}
          aria-expanded={isOpen}
          aria-controls="menu-mobile"
          aria-label={isOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
          data-open={isOpen || undefined}
          className="group absolute right-4 flex size-12 flex-col items-center justify-center gap-[7px] rounded-full text-white transition-colors data-[open]:bg-[#19f7e0] data-[open]:text-[#03303a]"
        >
          <span className="h-0.5 w-6 rounded-full bg-current transition-transform duration-500 ease-[cubic-bezier(.7,0,.2,1)] group-data-[open]:translate-y-[9px] group-data-[open]:rotate-45" />
          <span className="h-0.5 w-6 rounded-full bg-current transition-[transform,opacity] duration-300 group-data-[open]:scale-x-0 group-data-[open]:opacity-0" />
          <span className="h-0.5 w-6 rounded-full bg-current transition-transform duration-500 ease-[cubic-bezier(.7,0,.2,1)] group-data-[open]:-translate-y-[9px] group-data-[open]:-rotate-45" />
        </button>
      </div>

      {/* La chaîne lointaine, plus claire, qui précède le panneau. */}
      <div data-menu-back aria-hidden="true" className="invisible fixed inset-0 z-40 bg-[#0b6670]" />

      <div
        id="menu-mobile"
        data-menu-panel
        inert={!isOpen}
        className="invisible fixed inset-0 z-40 flex flex-col overflow-y-auto bg-[#03303a] px-7 pb-8 pt-28 text-[#f2fbfb]"
      >
        <div data-menu-contours aria-hidden="true" className="fn-contours pointer-events-none absolute inset-0 opacity-0 [--fn-accent:rgba(25,247,224,.13)]" />

        <nav aria-label="Menu principal" className="relative flex-grow">
          <ul>
            {links.map((link, index) => {
              const isActive = pathname === link.path || !!link.sublinks?.some((sub) => pathname === sub.path)
              const subOpen = openSub === link.name
              return (
                <li key={link.path} className="relative">
                  <span data-menu-rule aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px origin-left bg-white/15" />
                  <div className="flex items-center overflow-hidden">
                    <div data-menu-line className="flex flex-grow items-center">
                      <Link
                        href={link.path}
                        onClick={close}
                        aria-current={pathname === link.path ? 'page' : undefined}
                        className={`flex flex-grow items-baseline gap-4 py-3 transition-colors active:text-[#19f7e0] ${isActive ? 'text-[#19f7e0]' : ''}`}
                      >
                        <span className="fn-mono w-5 text-[11px] text-[#19f7e0]">{String(index + 1).padStart(2, '0')}</span>
                        <span className="fn-display text-[clamp(2rem,10vw,2.9rem)] uppercase leading-none">{link.name}</span>
                      </Link>
                      {link.sublinks && (
                        <button
                          type="button"
                          onClick={() => setOpenSub(subOpen ? null : link.name)}
                          aria-expanded={subOpen}
                          aria-label={subOpen ? `Masquer les ${link.name.toLowerCase()}` : `Voir les ${link.name.toLowerCase()}`}
                          className="relative ml-3 size-10 shrink-0 rounded-full border border-white/25"
                        >
                          <span className="absolute left-1/2 top-1/2 h-px w-4 -translate-x-1/2 bg-current" />
                          <span className={`absolute left-1/2 top-1/2 h-px w-4 -translate-x-1/2 bg-current transition-transform duration-300 ${subOpen ? '' : 'rotate-90'}`} />
                        </button>
                      )}
                    </div>
                  </div>
                  {link.sublinks && (
                    <div className={`grid transition-[grid-template-rows] duration-500 ease-[cubic-bezier(.7,0,.2,1)] ${subOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                      <ul className="overflow-hidden pl-9">
                        {link.sublinks.map((sub) => (
                          <li key={sub.path}>
                            <Link
                              href={sub.path}
                              onClick={close}
                              tabIndex={subOpen ? undefined : -1}
                              className={`block py-2 text-base transition-colors active:text-[#19f7e0] ${pathname === sub.path ? 'text-[#19f7e0]' : 'text-[#b9dcdc]'}`}
                            >
                              {sub.name}
                            </Link>
                          </li>
                        ))}
                        <li aria-hidden="true" className="h-3" />
                      </ul>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="relative mt-10 space-y-1 text-sm text-[#b9dcdc]">
          <p data-menu-foot className="fn-mono mb-3 text-[11px] uppercase tracking-[.14em] text-[#19f7e0]">Embrun (05) · 44.56° N, 6.49° E</p>
          <p data-menu-foot>
            <a href="mailto:contact@facenordgraphisme.fr" className="transition-colors active:text-[#19f7e0]">contact@facenordgraphisme.fr</a>
          </p>
          <p data-menu-foot>
            <a href="tel:+33651113928" className="transition-colors active:text-[#19f7e0]">06 51 11 39 28</a>
          </p>
        </div>
      </div>
    </div>
  )
}
