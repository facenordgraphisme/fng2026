import type { ComponentType } from "react";
import BreadcrumbSchema from "./BreadcrumbSchema";
import type { ModelKind } from "./site/models";
import { BrowserFrame, ButtonLink, Check, CtaBand, FaqList, LinkRows, PageHero, Section, Stats, delay } from "./site/ui";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ServiceStat   { value: string; label: string }
export interface ServiceFeature { icon: ComponentType<{ className?: string; strokeWidth?: number }>; title: string; desc: string; stat?: string }
export interface ServiceStep    { num: string; title: string; desc: string }
export interface ServiceRelated { href: string; label: string; badge: string; desc: string }
export interface ServiceExample {
  title: string
  /** Page portfolio */
  href: string
  /** Site en ligne */
  url?: string
  image: string
  desc: string
  points: string[]
}

export interface ServicePageData {
  badge: string
  headline: string
  /** Accroche affichée sous le H1 */
  tagline?: string
  intro: string
  path: string
  breadcrumbLabel: string
  stats: ServiceStat[]
  /** « C'est pour vous si… » — situations dans lesquelles le visiteur se reconnaît */
  forWho: string[]
  features: ServiceFeature[]
  example?: ServiceExample
  process: ServiceStep[]
  bodyBlocks: { heading?: string; paragraphs: string[] }[]
  pricingFrom: string
  pricingLabel: string
  pricingItems: string[]
  faqs: { q: string; a: string }[]
  related: ServiceRelated[]
  schema: Record<string, unknown>
}

// L'objet 3D qui accompagne chaque prestation
const MODELS: Record<string, ModelKind> = {
  "/creation-site-internet-hautes-alpes": "ecran",
  "/boutique-e-commerce-hautes-alpes": "sac",
  "/refonte-ai-friendly": "boussole",
  "/referencement-seo-hautes-alpes": "loupe",
  "/referencement-ia": "loupe",
  "/maintenance-site-internet-hautes-alpes": "bouclier",
  "/developpement-application-web": "blocs",
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function ServicePageLayout({ data }: { data: ServicePageData }) {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: data.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  const exampleHost = data.example?.url?.replace(/^https?:\/\//, "").replace(/\/$/, "");
  // Les sections se numérotent toutes seules : certaines pages n'ont ni exemple ni liens.
  let count = 0;
  const next = () => String(++count).padStart(2, "0");

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data.schema) }} />
      {data.faqs.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      )}
      <BreadcrumbSchema
        items={[
          { name: "Accueil", url: "https://www.facenordgraphisme.fr" },
          { name: "Prestations", url: "https://www.facenordgraphisme.fr/prestations" },
          { name: data.breadcrumbLabel, url: `https://www.facenordgraphisme.fr${data.path}` },
        ]}
      />

      <PageHero
        size="md"
        back={{ href: "/prestations", label: "Toutes les prestations" }}
        eyebrow={<>{data.badge} · Hautes-Alpes (05)</>}
        title={data.headline}
        lead={
          <>
            {data.tagline && <p className="mb-3 text-xl font-semibold leading-snug text-ink md:text-2xl">{data.tagline}</p>}
            <p>{data.intro}</p>
          </>
        }
        aside={
          <div className="relative mb-6">
            {data.example ? (
              <BrowserFrame src={data.example.image} alt={`Réalisation ${data.example.title} — ${data.breadcrumbLabel}`} url={exampleHost} priority />
            ) : (
              <div className="rounded-2xl bg-card p-8 pb-12 ring-1 ring-line">
                <p className="fn-mono mb-6 text-[11px] uppercase tracking-[.2em] text-accent">Inclus</p>
                <ul className="space-y-3.5 text-soft">
                  {data.pricingItems.slice(0, 5).map((item) => (
                    <Check key={item}>{item}</Check>
                  ))}
                </ul>
              </div>
            )}
            <div className="absolute -bottom-6 left-6 rounded-2xl bg-ink px-5 py-3.5 text-paper shadow-[0_20px_50px_rgba(0,0,0,.4)]">
              <p className="fn-display text-3xl">{data.pricingFrom}</p>
              <p className="mt-0.5 text-xs font-medium">{data.pricingLabel}</p>
            </div>
          </div>
        }
        foot={<Stats items={data.stats} />}
      >
        <ButtonLink href="/contact">Devis gratuit sous 48 h</ButtonLink>
        {data.example ? (
          <ButtonLink href={data.example.href} ghost>Voir un exemple</ButtonLink>
        ) : (
          <ButtonLink href="#tarif" ghost>Voir le tarif</ButtonLink>
        )}
      </PageHero>

      <Section index={next()} label="Pour qui" title="C'est pour vous si…" model={MODELS[data.path] ?? "relief"}>
        <ol className="border-t border-line">
          {data.forWho.map((item, index) => (
            <li key={item} data-reveal={index % 2 ? "right" : "left"} style={delay(index * 70)} className="group flex items-baseline gap-6 border-b border-line py-6 transition-colors hover:text-accent">
              <span className="fn-display text-4xl text-transparent transition-colors [-webkit-text-stroke:1px_var(--fn-line-strong)] group-hover:text-accent group-hover:[-webkit-text-stroke:0px]">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="text-xl font-medium leading-snug md:text-2xl">{item}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section index={next()} label="Le contenu" title="Ce que vous obtenez">
        <div className="grid gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line md:grid-cols-2">
          {data.features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} data-reveal="flip" data-spot style={delay((index % 2) * 120)} className="fn-spot group relative bg-card p-7 transition-colors duration-500 hover:bg-paper md:p-9">
                <div className="mb-6 flex items-center justify-between gap-4">
                  <Icon className="size-8 text-accent transition-transform duration-500 group-hover:-translate-y-1 group-hover:scale-110" strokeWidth={1.4} />
                  {feature.stat && <span className="fn-mono rounded-full border border-accent/40 px-3 py-1 text-[10px] uppercase tracking-[.12em] text-accent">{feature.stat}</span>}
                </div>
                <h3 className="mb-2 text-xl font-semibold text-ink [font-family:var(--font-ecrins-body)]!">{feature.title}</h3>
                <p className="leading-relaxed text-soft">{feature.desc}</p>
              </div>
            );
          })}
        </div>
      </Section>

      {data.example && (
        <Section index={next()} label="Exemple concret" title={data.example.title}>
          <div className="grid items-center gap-10 xl:grid-cols-[1.1fr_.9fr]">
            <div data-reveal="wipe">
              <BrowserFrame src={data.example.image} alt={`Aperçu du site ${data.example.title}`} url={exampleHost} />
            </div>
            <div data-reveal="right" style={delay(200)}>
              <p className="mb-6 text-lg leading-relaxed text-soft">{data.example.desc}</p>
              <ul className="mb-8 space-y-3 text-soft">
                {data.example.points.map((point) => (
                  <Check key={point}>{point}</Check>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3">
                <ButtonLink href={data.example.href}>Voir l&apos;étude de cas</ButtonLink>
                {data.example.url && <ButtonLink href={data.example.url} ghost external>Visiter le site</ButtonLink>}
              </div>
            </div>
          </div>
        </Section>
      )}

      <Section index={next()} label="La méthode" title="Comment ça se passe ?">
        <ol className="grid gap-x-8 gap-y-12 sm:grid-cols-2 xl:grid-cols-4">
          {data.process.map((step, index) => (
            <li key={step.num} data-reveal="pop" style={delay(index * 130)}>
              <span data-reveal="rule" style={delay(200 + index * 110)} className="mb-5 block h-px bg-accent" />
              <span data-fill className="fn-display fn-fill block text-7xl">{step.num}</span>
              <h3 className="mb-2 mt-4 text-xl font-semibold text-ink [font-family:var(--font-ecrins-body)]!">{step.title}</h3>
              <p className="text-[15px] leading-relaxed text-soft">{step.desc}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section index={next()} label="En détail">
        <div className="fn-prose max-w-3xl">
          {data.bodyBlocks.map((block, i) => (
            <div key={i} data-reveal="focus" className="[&:first-child>h2]:mt-0">
              {block.heading && <h2>{block.heading}</h2>}
              {block.paragraphs.map((paragraph, j) => (
                <p key={j}>{paragraph}</p>
              ))}
            </div>
          ))}
        </div>
      </Section>

      <Section id="tarif" index={next()} label="Tarif indicatif">
        <div data-reveal="clip" className="grid overflow-hidden rounded-3xl ring-1 ring-line lg:grid-cols-[.9fr_1.1fr]">
          <div className="flex flex-col justify-between gap-10 bg-ink p-8 text-paper md:p-12">
            <div>
              <p className="fn-mono text-[11px] font-medium uppercase tracking-[.2em]">Tarif indicatif</p>
              <p data-count className="fn-display fn-fs mt-3 [--fs:clamp(3.4rem,7vw,6.5rem)] tabular-nums">{data.pricingFrom}</p>
              <p className="mt-2 text-lg font-medium">{data.pricingLabel}</p>
            </div>
            <p className="fn-mono text-xs uppercase tracking-[.12em]">Devis gratuit sous 48 h · sans engagement</p>
          </div>
          <div className="bg-card p-8 md:p-12">
            <ul className="mb-9 space-y-3.5 text-soft">
              {data.pricingItems.map((item) => (
                <Check key={item}>{item}</Check>
              ))}
            </ul>
            <ButtonLink href="/contact">Obtenir mon devis personnalisé</ButtonLink>
          </div>
        </div>
      </Section>

      <Section index={next()} label="Questions fréquentes" title="Vos questions, mes réponses">
        <FaqList items={data.faqs} />
      </Section>

      {data.related.length > 0 && (
        <Section index={next()} label="Pour aller plus loin">
          <LinkRows items={data.related} />
        </Section>
      )}

      <CtaBand
        title="Prêt à démarrer ?"
        text="Décrivez votre projet en quelques lignes. Devis gratuit, réponse sous 48 h, sans engagement."
        secondary={{ href: "/prestations", label: "Toutes les prestations" }}
      />
    </>
  );
}
