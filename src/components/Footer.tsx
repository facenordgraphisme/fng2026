import Link from 'next/link'
import { SERVICES } from '@/lib/services'
import { wrap } from './site/ui'

const services = [
  ...SERVICES.map((service) => ({ label: service.navLabel, href: service.href })),
  { label: 'Référencement IA (GEO)', href: '/referencement-ia' },
]

const cities = [
  { label: 'Agence web Gap', href: '/villes/gap-hautes-alpes' },
  { label: 'Agence web Briançon', href: '/villes/briancon-hautes-alpes' },
  { label: 'Agence web Embrun', href: '/villes/embrun-serre-poncon' },
]

const pages = [
  { label: 'Portfolio', href: '/portfolio' },
  { label: 'Blog', href: '/blog' },
  { label: 'À propos', href: '/a-propos' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Contact', href: '/contact' },
]

const PLACES = ['Embrun', 'Gap', 'Briançon', 'Guillestre', 'Serre-Ponçon', 'Queyras', 'Champsaur', 'Vallouise']

const linkClass = 'transition-colors hover:text-[#19f7e0]'
const headingClass = 'fn-mono mb-5 text-[11px] font-medium uppercase tracking-[.2em] text-[#19f7e0]'

export default function Footer() {
  return (
    <footer className="relative border-t border-white/15 bg-[#032a33] text-[#b9dcdc]">
      {/* Les vallées où je travaille défilent en bandeau. */}
      <div aria-hidden="true" className="overflow-hidden border-b border-white/15 py-5">
        <div className="fn-marquee fn-display text-[clamp(2rem,4.5vw,4rem)] text-[#f2fbfb]">
          {[...PLACES, ...PLACES].map((place, index) => (
            <span key={index} className="flex items-center whitespace-nowrap">
              <span className={`px-6 ${index % 2 ? 'font-extralight text-[#19f7e0]' : ''}`}>{place}</span>
              <span className="size-2 rounded-full bg-[#19f7e0]" />
            </span>
          ))}
        </div>
      </div>

      <div className={`${wrap} grid gap-x-10 gap-y-12 py-16 text-sm sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]`}>
        <div>
          <p className="fn-display text-3xl text-[#f2fbfb]">Face Nord Graphisme</p>
          <p className="mt-4 max-w-xs leading-relaxed">
            Création de sites internet, SEO et identité visuelle pour les artisans et PME des Hautes-Alpes.
          </p>
          <p className="fn-mono mt-6 text-[11px] uppercase tracking-[.14em] text-[#19f7e0]">Embrun (05) · 44.56° N, 6.49° E</p>
          <p className="mt-3">
            <a href="mailto:contact@facenordgraphisme.fr" className={linkClass}>contact@facenordgraphisme.fr</a>
          </p>
          <p>
            <a href="tel:+33651113928" className={linkClass}>06 51 11 39 28</a>
          </p>
        </div>

        <nav aria-label="Prestations">
          <h2 className={headingClass}>Prestations</h2>
          <ul className="space-y-2.5">
            {services.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={linkClass}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Zones d'intervention">
          <h2 className={headingClass}>Zones d&apos;intervention</h2>
          <ul className="space-y-2.5">
            {cities.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={linkClass}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Le site">
          <h2 className={headingClass}>Le site</h2>
          <ul className="space-y-2.5">
            {pages.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={linkClass}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className={`${wrap} flex flex-col gap-3 border-t border-white/15 py-7 text-xs md:flex-row md:items-center md:justify-between`}>
        <p>&copy; {new Date().getFullYear()} Face Nord Graphisme — Création de site internet Hautes-Alpes · TVA non applicable, article 293 B du CGI</p>
        <p className="flex flex-wrap gap-x-6 gap-y-1">
          <Link href="/mentions-legales" className={linkClass}>Mentions légales</Link>
          <Link href="/politique-de-confidentialite" className={linkClass}>Politique de confidentialité</Link>
        </p>
      </div>
      <p className={`${wrap} pb-8 text-[11px] leading-relaxed text-[#b9dcdc]/70`}>
        Relief RGE ALTI © IGN (licence ouverte Etalab 2.0). Forêts, lacs, routes, bâtiments et noms des sommets © contributeurs OpenStreetMap (ODbL).
      </p>
    </footer>
  )
}
