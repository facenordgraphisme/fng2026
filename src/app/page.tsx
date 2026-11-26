import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import EcrinsExperience, { type EcrinsChapter, type EcrinsCity, type EcrinsProject } from '@/components/ecrins/EcrinsExperience'
import { getHomepage, getProjects } from '@/sanity/lib/queries'
import { SERVICES } from '@/lib/services'

export async function generateMetadata(): Promise<Metadata> {
  const homepage = await getHomepage()
  const rawTitle = homepage.seoTitle || 'Création de site internet Hautes-Alpes'
  // Le modèle de titre du layout ne s'applique pas à la page racine (même segment) :
  // la marque est ajoutée ici. Google s'en sert pour le nom du site affiché dans les résultats.
  const title = {
    absolute: rawTitle.includes('Face Nord Graphisme') ? rawTitle : `Face Nord Graphisme | ${rawTitle}`,
  }
  const description =
    homepage.seoDescription ||
    'Expert en création de site web, e-commerce et SEO basé à Embrun dans les Hautes-Alpes. Accompagnement local sur Gap, Guillestre, Briançon et alentours.'

  return {
    title,
    description,
    alternates: {
      canonical: 'https://www.facenordgraphisme.fr/',
    },
    openGraph: {
      title: 'Face Nord Graphisme | Création de site internet Hautes-Alpes',
      description: 'Expert en création de site web et SEO basé à Embrun. Accompagnement local sur Gap, Briançon et Guillestre.',
      url: 'https://www.facenordgraphisme.fr',
      type: 'website',
      siteName: 'Face Nord Graphisme',
      locale: 'fr_FR',
      images: [{ url: '/assets/home_intro.png', width: 1200, height: 630, alt: 'Face Nord Graphisme - Création de site internet dans les Hautes-Alpes' }],
    },
  }
}

const titleClass = 'text-[clamp(2.7rem,4.9vw,4.9rem)] font-extrabold uppercase leading-[.95] tracking-[-.005em] [font-family:var(--font-ecrins-display)]!'
const heroTitleClass = 'text-[clamp(3.1rem,6.2vw,6.4rem)] font-extrabold uppercase leading-[.93] tracking-[-.005em] [font-family:var(--font-ecrins-display)]!'
const textClass = 'mt-5 text-base leading-relaxed text-[#eaf7f7] md:text-lg'
const buttonClass = 'inline-block rounded-full bg-[#19f7e0] px-7 py-3.5 text-sm font-semibold uppercase tracking-[.08em] text-[#03303a] transition-colors hover:bg-white'
const outlineClass = 'inline-block rounded-full border border-white/50 bg-[#03303a]/40 px-7 py-3.5 text-sm font-semibold uppercase tracking-[.08em] backdrop-blur transition-colors hover:border-[#19f7e0] hover:text-[#19f7e0]'

// Caps et distances depuis la Barre des Écrins : la boussole a besoin de vraies directions.
const CITY_BEARINGS: Record<string, { azimuth: number; km: number }> = {
  '/villes/gap-hautes-alpes': { azimuth: 208.6, km: 46 },
  '/villes/embrun-serre-poncon': { azimuth: 165, km: 41 },
  '/villes/briancon-hautes-alpes': { azimuth: 96.7, km: 22 },
}

interface SanityProject {
  title: string
  slug?: { current?: string }
  mainImage?: { url?: string } | string
}

function toPin(project: SanityProject): EcrinsProject {
  const image = typeof project.mainImage === 'string' ? project.mainImage : project.mainImage?.url
  return {
    title: project.title,
    href: project.slug?.current ? `/portfolio/${project.slug.current}` : '/portfolio',
    image: image || '/assets/about-img1.png',
  }
}

// Dans Sanity, le texte entre *astérisques* passe en couleur d'accent.
function renderAccent(text: string): ReactNode[] {
  return text.split(/(\*[^*]+\*)/g).map((part, index) =>
    part.startsWith('*') && part.endsWith('*') && part.length > 2 ? (
      <span key={index} className="text-[#19f7e0]">{part.slice(1, -1)}</span>
    ) : (
      part
    ),
  )
}

export default async function Home() {
  const [allProjects, homepage] = await Promise.all([getProjects() as Promise<SanityProject[]>, getHomepage()])
  const projects = allProjects.slice(0, 3).map(toPin)
  const cities: EcrinsCity[] = (homepage.cities ?? []).flatMap((city: { name: string; href: string; desc?: string }) => {
    const bearing = CITY_BEARINGS[city.href]
    return bearing ? [{ ...city, ...bearing }] : []
  })
  const points: { title: string; desc?: string }[] = homepage.aboutPoints ?? []
  const trustItems: string[] = homepage.heroTrustItems ?? []

  const chapters: EcrinsChapter[] = [
    {
      id: 'depart',
      stage: 'Pré de Madame Carle',
      altitude: 1874,
      content: (
        <>
          <h1 className={heroTitleClass}>{renderAccent(homepage.heroHeadline)}</h1>
          <p data-reveal className={`${textClass} max-w-2xl`}>{homepage.heroSubtext}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link data-reveal href="/contact" className={buttonClass}>{homepage.heroPrimaryCtaLabel}</Link>
            <Link data-reveal href="/portfolio" className={`${outlineClass} max-md:hidden`}>{homepage.heroSecondaryCtaLabel}</Link>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-white/90 [font-family:var(--font-ecrins-mono)] max-md:hidden">
            {trustItems.map((item) => (
              <li key={item} data-reveal>{item}</li>
            ))}
          </ul>
        </>
      ),
    },
    {
      id: 'approche',
      stage: 'Refuge du Glacier Blanc',
      altitude: 2542,
      content: (
        <>
          <h2 className={titleClass}>{renderAccent(homepage.aboutHeading)}</h2>
          <p data-reveal className={textClass}>{homepage.aboutParagraph1}</p>
          <ul className="mt-6 grid gap-x-7 gap-y-3 sm:grid-cols-2">
            {points.map((point) => (
              <li key={point.title} data-reveal>
                <p className="flex gap-2 font-semibold leading-snug"><span aria-hidden="true" className="text-[#19f7e0]">✓</span>{point.title}</p>
                {point.desc && <p className="mt-1 pl-5 text-sm leading-snug text-[#d4eeee] max-md:hidden">{point.desc}</p>}
              </li>
            ))}
          </ul>
          <Link data-reveal href="/a-propos" className={`${outlineClass} mt-7`}>{homepage.aboutCtaLabel}</Link>
        </>
      ),
    },
    {
      id: 'services',
      stage: 'Glacier Blanc',
      altitude: 2900,
      content: (
        <>
          <h2 className={titleClass}>{renderAccent(homepage.servicesHeading)}</h2>
          <p data-reveal className={`${textClass} max-md:hidden`}>{homepage.servicesParagraph}</p>
          <ul className="mt-4 w-full max-w-lg">
            {SERVICES.map((service, index) => (
              <li key={service.href} data-reveal className="border-b border-white/25">
                <Link href={service.href} data-beacon={index} className="group block py-2">
                  <span className="flex items-center justify-between text-lg font-medium transition-colors group-hover:text-[#19f7e0]">
                    {service.navLabel}
                    <span className="transition-transform group-hover:translate-x-1.5">→</span>
                  </span>
                  <span className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-400 group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr]">
                    <span className="overflow-hidden text-sm leading-relaxed text-[#d4eeee]">{service.problem}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ),
    },
    {
      id: 'realisations',
      stage: 'Refuge des Écrins',
      altitude: 3170,
      content: (
        <>
          <h2 className={titleClass}>{renderAccent(homepage.portfolioHeading)}</h2>
          {/* Sur ordinateur, les réalisations sont plantées sur les sommets. */}
          <ul className="mt-6 flex justify-between gap-3 md:hidden">
            {projects.map((project) => (
              <li key={project.href} data-reveal className="w-1/3">
                <Link href={project.href} className="block text-center text-xs font-semibold leading-tight">
                  <span className="relative mx-auto mb-2 block aspect-square w-full max-w-24 overflow-hidden rounded-full bg-[#03303a] ring-[3px] ring-[#19f7e0]">
                    <Image src={project.image} alt="" fill sizes="96px" className="object-cover" />
                  </span>
                  {project.title}
                </Link>
              </li>
            ))}
          </ul>
          <Link data-reveal href="/portfolio" className={`${buttonClass} mt-7`}>{homepage.portfolioCtaLabel}</Link>
        </>
      ),
    },
    {
      id: 'territoire',
      stage: 'Dôme de Neige',
      altitude: 4015,
      compass: true,
      content: (
        <>
          <p data-reveal className="mb-3 text-xs font-medium uppercase tracking-[.16em] text-[#19f7e0] [font-family:var(--font-ecrins-mono)]">{homepage.cityStripEyebrow}</p>
          <h2 className={titleClass}>{renderAccent(homepage.cityStripHeading)}</h2>
        </>
      ),
    },
    {
      id: 'sommet',
      stage: 'Barre des Écrins',
      altitude: 4102,
      content: (
        <>
          <h2 className={titleClass}>{renderAccent(homepage.finalCtaHeading)}</h2>
          <p data-reveal className={textClass}>{homepage.finalCtaParagraph}</p>
          <Link data-reveal data-ripple href="/contact" className={`${buttonClass} mt-7`}>{homepage.finalCtaLabel}</Link>
        </>
      ),
    },
  ]

  return <EcrinsExperience chapters={chapters} projects={projects} cities={cities} />
}
