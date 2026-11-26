import { getCityPageBySlug, getAllCityPageSlugs } from "@/sanity/lib/queries";
import BreadcrumbSchema from "@/components/BreadcrumbSchema";
import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { SERVICES } from "@/lib/services";
import { ButtonLink, Check, CtaBand, FaqList, LinkRows, PageHero, Section, Stats } from "@/components/site/ui";

export async function generateStaticParams() {
  const slugs = await getAllCityPageSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getCityPageBySlug(slug);
  if (!page) return { title: "Page non trouvée" };
  const rawTitle = page.seoTitle || page.headline;
  const description = page.seoDescription || page.intro || "";
  const url = `https://www.facenordgraphisme.fr/villes/${slug}`;
  // Avoid double "Face Nord Graphisme" suffix: the root layout title template
  // appends "| Face Nord Graphisme" to any title that isn't marked absolute.
  const title = rawTitle.includes("Face Nord Graphisme") ? { absolute: rawTitle } : rawTitle;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: rawTitle, description, url, type: "website", siteName: "Face Nord Graphisme", locale: "fr_FR", images: [{ url: "/assets/home_intro.png", width: 1200, height: 630, alt: "Face Nord Graphisme - Création de site internet dans les Hautes-Alpes" }] },
    twitter: { card: "summary_large_image", title: rawTitle, description },
  };
}

// ── Inline block renderer (reused from blog, trimmed to needed styles) ────────

const renderInline = (block: any) => {
  if (!block.children?.length) return null;
  return block.children.map((child: any, i: number) => {
    const marks: string[] = child.marks || [];
    if (!marks.length) return <Fragment key={i}>{child.text}</Fragment>;
    const linkDef = block.markDefs?.find(
      (d: any) => marks.includes(d._key) && d._type === "link"
    );
    if (linkDef) {
      const isExternal = /^https?:\/\//.test(linkDef.href || "");
      return isExternal ? (
        <a
          key={i}
          href={linkDef.href}
          target="_blank"
          rel="noopener noreferrer"
          
        >
          {child.text}
        </a>
      ) : (
        <Link
          key={i}
          href={linkDef.href}
          
        >
          {child.text}
        </Link>
      );
    }
    let el: React.ReactNode = child.text;
    if (marks.includes("strong")) el = <strong key={i}>{el}</strong>;
    if (marks.includes("em")) el = <em key={i}>{el}</em>;
    return <Fragment key={i}>{el}</Fragment>;
  });
};

const renderBlock = (block: any, index: number) => {
  if (block._type === "spokeCard") {
    const card = (
      <>
        {block.badge && <span className="fn-mono mb-2 block text-[11px] uppercase tracking-[.16em] text-accent">{block.badge}</span>}
        {block.title && <span className="block text-xl font-semibold leading-snug text-ink transition-colors group-hover:text-accent md:text-2xl">{block.title}</span>}
        {block.description && <span className="mt-2 block text-[15px] leading-relaxed text-soft">{block.description}</span>}
        {block.linkUrl && (
          <span className="fn-mono mt-4 flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-accent">
            {block.linkText || "En savoir plus"} <span aria-hidden="true" className="transition-transform group-hover:translate-x-1.5">→</span>
          </span>
        )}
      </>
    );
    const classes = "group my-8 block rounded-2xl bg-card p-6 no-underline ring-1 ring-line transition-[box-shadow] duration-500 hover:ring-accent md:p-8";
    return block.linkUrl ? (
      <Link key={index} href={block.linkUrl} data-reveal className={classes} style={{ textDecoration: "none" }}>{card}</Link>
    ) : (
      <div key={index} data-reveal className={classes}>{card}</div>
    );
  }

  if (block._type === "faq") {
    const { title, items } = block;
    if (!items?.length) return null;
    return (
      <div key={index} className="my-12">
        {title && <h2>{title}</h2>}
        <FaqList items={items.map((item: any) => ({ q: item.question, a: item.answer }))} />
      </div>
    );
  }

  if (block._type !== "block") return null;
  const plainText = block.children?.map((c: any) => c.text).join("") || "";

  if (block.listItem === "bullet") return <Check key={index}>{renderInline(block)}</Check>;
  if (block.listItem === "number") return <li key={index} className="pl-2 leading-relaxed">{renderInline(block)}</li>;

  switch (block.style) {
    case "h2":
      return <h2 key={index} data-reveal>{renderInline(block)}</h2>;
    case "h3":
      return <h3 key={index}>{renderInline(block)}</h3>;
    case "blockquote":
      return <blockquote key={index}>{renderInline(block)}</blockquote>;
    case "capsule":
      return (
        <div key={index} className="my-8 rounded-2xl bg-card p-6 ring-1 ring-line [&]:text-soft">
          <p className="!mb-0 italic">{renderInline(block)}</p>
        </div>
      );
    case "normal":
    default:
      if (!plainText.trim()) return null;
      return <p key={index}>{renderInline(block)}</p>;
  }
};

// ── Wrap consecutive bullet/number items in a list element ────────────────────

function renderBlocks(blocks: any[]) {
  const output: React.ReactNode[] = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b._type === "block" && b.listItem) {
      const listType = b.listItem;
      const Tag = listType === "bullet" ? "ul" : "ol";
      const listItems: React.ReactNode[] = [];
      while (i < blocks.length && blocks[i]._type === "block" && blocks[i].listItem === listType) {
        listItems.push(renderBlock(blocks[i], i));
        i++;
      }
      output.push(
        <Tag key={`list-${i}`} className={`mb-8 space-y-2.5 text-[1.0625rem] text-soft ${listType === "number" ? "ml-6 list-decimal marker:text-accent" : ""}`}>
          {listItems}
        </Tag>
      );
    } else {
      output.push(renderBlock(b, i));
      i++;
    }
  }
  return output;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function CityPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = await getCityPageBySlug(slug);
  if (!page) notFound();

  const faqItems =
    page.body
      ?.filter((b: any) => b._type === "faq")
      .flatMap((b: any) => b.items || []) || [];

  const localBusinessSchema = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: "Face Nord Graphisme",
    description: page.seoDescription || page.intro,
    url: `https://www.facenordgraphisme.fr/villes/${slug}`,
    telephone: "+33651113928",
    address: {
      "@type": "PostalAddress",
      streetAddress: "45 impasse du Serre",
      addressLocality: "Puy-Sanières",
      postalCode: "05200",
      addressCountry: "FR",
    },
    areaServed: page.city,
    priceRange: "€€",
    serviceType: "Création de site internet",
  };

  const faqSchema =
    faqItems.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqItems.map((item: any) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.answer },
          })),
        }
      : null;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }} />
      <BreadcrumbSchema
        items={[
          { name: "Accueil", url: "https://www.facenordgraphisme.fr" },
          { name: page.city, url: `https://www.facenordgraphisme.fr/villes/${slug}` },
        ]}
      />
      {faqSchema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />}

      <PageHero
        size="md"
        model="balise"
        eyebrow={<>{page.city} · Hautes-Alpes (05)</>}
        title={page.headline}
        lead={page.intro}
        foot={
          <Stats
            items={[
              { value: "10+", label: "Années d'expérience" },
              { value: "48 h", label: "Délai de réponse" },
              { value: "dès 500 €", label: "Tarif site vitrine" },
              { value: "100 %", label: "Propriété du code" },
            ]}
          />
        }
      >
        <ButtonLink href="/contact">Demander un devis gratuit</ButtonLink>
        <ButtonLink href="mailto:contact@facenordgraphisme.fr" ghost>contact@facenordgraphisme.fr</ButtonLink>
      </PageHero>

      <Section index="01" label="Prestations" title={`Mes prestations à ${page.city}`}>
        <LinkRows items={SERVICES.map((service) => ({ href: service.href, badge: service.pricingFrom, label: service.title, desc: service.problem }))} />
      </Section>

      <Section index="02" label={`Sur place, à ${page.city}`}>
        <article className="fn-prose max-w-3xl [&>h2:first-child]:mt-0">{renderBlocks(page.body || [])}</article>
      </Section>

      <CtaBand
        model="relief"
        title={`Votre projet à ${page.city} — devis gratuit sous 48 h`}
        text="Décrivez votre projet en quelques lignes : type de site, nombre de pages, délai souhaité. Je vous réponds avec une estimation claire, sans engagement."
        secondary={{ href: "/blog/prix-site-internet-artisan-pme-hautes-alpes", label: "Voir les tarifs détaillés" }}
      />
    </>
  );
}
