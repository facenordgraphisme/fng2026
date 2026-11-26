import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import ContourField from './ContourField'
import Model3D from './Model3D'
import type { ModelKind } from './models'

// Les briques des pages intérieures. Les couleurs passent par les jetons du thème (ink, soft, accent,
// line, card, paper) : la page part du blanc et vire au turquoise à mesure qu'on la descend.
// Le mouvement se demande par attributs (data-reveal, data-count, data-tilt…), voir Motion.tsx.

export const wrap = 'mx-auto w-full max-w-[86rem] px-6 md:px-12 lg:px-16'

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/** Titre découpé mot par mot ; le texte entre *astérisques* passe en accent (couleur et graisse fine). */
export function Words({ text, start = 0 }: { text: string; start?: number }) {
  let index = start
  return (
    <>
      {text.split(/(\*[^*]+\*)/g).flatMap((part, p) => {
        const accent = part.startsWith('*') && part.endsWith('*') && part.length > 2
        return (accent ? part.slice(1, -1) : part)
          .split(/\s+/)
          .filter(Boolean)
          .flatMap((word, w) => [
            <span key={`${p}-${w}`} className="fn-word">
              <span style={{ '--i': index++ } as CSSProperties} className={accent ? 'fn-accent-word' : undefined}>
                {word}
              </span>
            </span>,
            ' ',
          ])
      })}
    </>
  )
}

export function Eyebrow({ index, children, className = '' }: { index?: string; children: ReactNode; className?: string }) {
  return (
    <p className={`fn-eyebrow ${className}`}>
      {index && <span>{index}</span>}
      <i aria-hidden="true" data-reveal="rule" />
      <span data-scramble>{children}</span>
    </p>
  )
}

export function ButtonLink({
  href,
  children,
  ghost = false,
  external = false,
  className = '',
}: {
  href: string
  children: ReactNode
  ghost?: boolean
  external?: boolean
  className?: string
}) {
  const classes = `${ghost ? 'fn-btn-ghost' : 'fn-btn'} ${className}`
  const content = (
    <>
      {children}
      <span aria-hidden="true">{external ? '↗' : '→'}</span>
    </>
  )
  if (external || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('#')) {
    return (
      <a href={href} className={classes} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {content}
      </a>
    )
  }
  return (
    <Link href={href} className={classes}>
      {content}
    </Link>
  )
}

/**
 * Tête de page : repère, grand titre, accroche, actions, décor de courbes de niveau.
 * `aside` occupe la colonne de droite sur ordinateur ; à défaut, `model` y pose un objet 3D.
 * `foot` s'aligne en bas (chiffres clés).
 */
export function PageHero({
  eyebrow,
  title,
  lead,
  children,
  aside,
  model,
  modelImage,
  foot,
  size = 'lg',
  back,
}: {
  eyebrow: ReactNode
  title: string
  lead?: ReactNode
  children?: ReactNode
  aside?: ReactNode
  model?: ModelKind
  modelImage?: string
  foot?: ReactNode
  size?: 'lg' | 'md'
  back?: { href: string; label: string }
}) {
  const scale = size === 'lg' ? '[--fs:clamp(3rem,7vw,7.4rem)]' : '[--fs:clamp(2.6rem,5.2vw,5.3rem)]'
  const split = Boolean(aside || model)
  return (
    <header className="relative isolate overflow-hidden border-b border-line">
      <ContourField />
      <div className={`${wrap} relative flex min-h-[min(46rem,84svh)] flex-col justify-end pb-12 pt-28 md:pt-32`}>
        {back && (
          <Link href={back.href} className="fn-mono group mb-8 inline-flex w-fit items-center gap-2 text-[11px] uppercase tracking-[.18em] text-soft transition-colors hover:text-accent">
            <span aria-hidden="true" className="transition-transform group-hover:-translate-x-1">←</span>
            {back.label}
          </Link>
        )}
        <div className={split ? 'grid items-center gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]' : ''}>
          <div>
            <Eyebrow className="mb-6 text-accent">{eyebrow}</Eyebrow>
            <h1 className={`fn-display fn-fs ${scale} ${split ? '' : 'max-w-[18ch]'}`}>
              <Words text={title} />
            </h1>
            {lead && (
              <div data-reveal="focus" style={delay(350)} className="mt-7 max-w-2xl text-lg leading-relaxed text-soft md:text-xl">
                {lead}
              </div>
            )}
            {children && (
              <div data-reveal style={delay(520)} className="mt-9 flex flex-wrap gap-3">
                {children}
              </div>
            )}
          </div>
          {aside ? (
            <div data-reveal="flip" style={delay(300)} className="max-lg:hidden">
              {aside}
            </div>
          ) : model ? (
            <Model3D kind={model} image={modelImage} className="aspect-square w-full max-lg:absolute max-lg:-right-10 max-lg:top-16 max-lg:w-48 max-lg:opacity-90" />
          ) : null}
        </div>
        {foot && <div className="mt-14">{foot}</div>}
      </div>
    </header>
  )
}

/** Chiffres clés, en ligne sous un filet : chacun se compte depuis zéro. */
export function Stats({ items }: { items: { value: string; label: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-6 border-t border-line pt-6 md:grid-cols-4">
      {items.map((item, index) => (
        <div key={item.label} data-reveal="pop" style={delay(500 + index * 90)} className="flex flex-col-reverse">
          <dt className="fn-mono mt-1.5 text-[11px] uppercase tracking-[.14em] text-soft">{item.label}</dt>
          <dd data-count className="fn-display fn-fs [--fs:clamp(2rem,3.2vw,3.1rem)] tabular-nums text-ink">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Section numérotée : le repère reste accroché à gauche pendant que le contenu défile.
 * `model` pose un objet 3D sous le repère, dans cette colonne.
 */
export function Section({
  index,
  label,
  title,
  intro,
  children,
  id,
  wide = false,
  model,
}: {
  index?: string
  label: string
  title?: string
  intro?: ReactNode
  children: ReactNode
  id?: string
  wide?: boolean
  model?: ModelKind
}) {
  return (
    <section id={id} className="scroll-mt-10 border-b border-line py-20 md:py-28">
      <div className={`${wrap} grid gap-x-12 gap-y-10 ${wide ? '' : 'lg:grid-cols-[15rem_minmax(0,1fr)]'}`}>
        <div className={wide ? '' : 'lg:sticky lg:top-12 lg:self-start'}>
          <Eyebrow index={index} className="text-accent">{label}</Eyebrow>
          {model && !wide && <Model3D kind={model} className="-ml-6 mt-6 aspect-square w-[17rem] max-lg:hidden" />}
        </div>
        <div className="min-w-0">
          {title && (
            <h2 data-reveal="chars" className="fn-display fn-fs mb-8 max-w-[20ch] [--fs:clamp(2.3rem,4.6vw,4.5rem)]">
              {title}
            </h2>
          )}
          {intro && (
            <div data-reveal="focus" className="-mt-2 mb-12 max-w-2xl text-lg leading-relaxed text-soft">
              {intro}
            </div>
          )}
          {children}
        </div>
      </div>
    </section>
  )
}

/** Capture d'un site dans une fenêtre de navigateur, qui s'incline vers le curseur. */
export function BrowserFrame({
  src,
  alt,
  url,
  priority = false,
  className = '',
  sizes = '(max-width: 1024px) 100vw, 640px',
}: {
  src: string
  alt: string
  url?: string
  priority?: boolean
  className?: string
  /** Largeur affichée, pour que Next.js serve une image assez grande */
  sizes?: string
}) {
  return (
    <div
      data-tilt
      className={`group/frame overflow-hidden rounded-2xl bg-[#03303a] shadow-[0_40px_90px_rgba(3,48,58,.3)] ring-1 ring-[#03303a]/20 transition-transform duration-500 ease-out will-change-transform ${className}`}
    >
      <div className="flex h-9 items-center gap-1.5 px-3.5">
        <span className="size-2 rounded-full bg-[#19f7e0]" />
        <span className="size-2 rounded-full bg-white/30" />
        <span className="size-2 rounded-full bg-white/30" />
        {url && <span className="fn-mono ml-3 truncate text-[10px] tracking-[.08em] text-[#b9dcdc]">{url}</span>}
      </div>
      <div className="relative aspect-[16/10] overflow-hidden">
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover object-top transition-transform duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover/frame:scale-[1.04]"
        />
      </div>
    </div>
  )
}

/** Questions et réponses : les lignes arrivent tour à tour de la gauche et de la droite. */
export function FaqList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="border-t border-line">
      {items.map((item, index) => (
        <details key={item.q} data-reveal={index % 2 ? 'right' : 'left'} style={delay(Math.min(index, 6) * 60)} className="group border-b border-line [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer items-baseline gap-5 py-6 outline-none transition-[color,padding] duration-300 hover:pl-3 hover:text-accent focus-visible:text-accent group-open:text-accent">
            <span className="fn-mono text-xs text-soft">{String(index + 1).padStart(2, '0')}</span>
            <span className="flex-1 text-lg font-semibold leading-snug md:text-xl">{item.q}</span>
            <span aria-hidden="true" className="relative size-4 shrink-0 self-center transition-transform duration-500 group-open:rotate-180">
              <span className="absolute inset-x-0 top-1/2 h-px bg-current" />
              <span className="absolute inset-y-0 left-1/2 w-px bg-current transition-transform duration-300 group-open:scale-y-0" />
            </span>
          </summary>
          <p className="max-w-3xl pb-7 pl-[2.6rem] text-[1.0625rem] leading-relaxed text-soft">{item.a}</p>
        </details>
      ))}
    </div>
  )
}

/** Dernier écran d'une page : une phrase, deux portes, et un objet 3D. */
export function CtaBand({
  title,
  text,
  primary = { href: '/contact', label: 'Démarrer mon projet' },
  secondary,
  model = 'avion',
}: {
  title: string
  text?: ReactNode
  primary?: { href: string; label: string }
  secondary?: { href: string; label: string }
  model?: ModelKind
}) {
  return (
    <section className="relative isolate overflow-hidden">
      <ContourField dim />
      <div className={`${wrap} relative grid items-center gap-8 py-24 md:py-36 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,.7fr)]`}>
        <div>
          <Eyebrow className="mb-6 text-accent">Votre projet</Eyebrow>
          <h2 data-reveal="chars" className="fn-display fn-fs max-w-[16ch] [--fs:clamp(2.8rem,6.4vw,6.6rem)]">
            {title}
          </h2>
          {text && (
            <div data-reveal="focus" style={delay(150)} className="mt-6 max-w-xl text-lg leading-relaxed text-ink/80">
              {text}
            </div>
          )}
          <div data-reveal style={delay(260)} className="mt-9 flex flex-wrap gap-3">
            <ButtonLink href={primary.href}>{primary.label}</ButtonLink>
            {secondary && (
              <ButtonLink href={secondary.href} ghost>
                {secondary.label}
              </ButtonLink>
            )}
          </div>
        </div>
        <Model3D kind={model} className="aspect-square w-full max-lg:hidden" />
      </div>
    </section>
  )
}

/** Liste de liens en grandes lignes, qui se rabattent une à une. */
export function LinkRows({ items }: { items: { href: string; label: string; badge?: string; desc?: string }[] }) {
  return (
    <ul className="border-t border-line">
      {items.map((item, index) => (
        <li key={item.href} data-reveal="flip" style={delay(index * 80)} className="border-b border-line">
          <Link href={item.href} className="group grid items-baseline gap-x-8 gap-y-1 py-6 transition-[color,padding] duration-300 hover:pl-3 hover:text-accent md:grid-cols-[9rem_minmax(0,1fr)_auto]">
            <span className="fn-mono text-[11px] uppercase tracking-[.16em] text-accent">{item.badge}</span>
            <span>
              <span className="block text-xl font-semibold leading-snug md:text-2xl">{item.label}</span>
              {item.desc && <span className="mt-1 block text-sm leading-relaxed text-soft">{item.desc}</span>}
            </span>
            <span aria-hidden="true" className="text-2xl transition-transform duration-300 group-hover:translate-x-2 group-hover:-rotate-45 max-md:hidden">→</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function Check({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-3 leading-relaxed">
      <span aria-hidden="true" className="mt-[.15em] text-accent">✓</span>
      <span>{children}</span>
    </li>
  )
}

export { delay }
