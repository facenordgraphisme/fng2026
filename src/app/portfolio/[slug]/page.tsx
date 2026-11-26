import { getProjectBySlug, getProjects } from "@/sanity/lib/queries";
import BreadcrumbSchema from "@/components/BreadcrumbSchema";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { BrowserFrame, ButtonLink, CtaBand, PageHero, Section, delay, wrap } from "@/components/site/ui";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const resolvedParams = await params;
  let project: any = null;
  try {
    project = await getProjectBySlug(resolvedParams.slug);
  } catch (err) {}

  if (!project) return { title: "Projet non trouvé" };

  const rawTitle = project.seoTitle || `${project.title} | Réalisation web — Face Nord Graphisme`;
  const description = project.seoDescription || project.description || `Découvrez la réalisation du projet ${project.title} par Face Nord Graphisme (Embrun, Hautes-Alpes).`;
  const url = `https://www.facenordgraphisme.fr/portfolio/${resolvedParams.slug}`;
  const mainImage = project.mainImage?.url || "/assets/home_intro.png";

  // Avoid double "Face Nord Graphisme" suffix: the root layout title template
  // appends "| Face Nord Graphisme" to any title that isn't marked absolute.
  const title = { absolute: rawTitle.replace(/\s*\|\s*Face Nord Graphisme$/, "") };

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: rawTitle,
      description,
      url,
      siteName: "Face Nord Graphisme",
      locale: "fr_FR",
      type: "website",
      images: [{ url: mainImage, width: 1200, height: 630, alt: project.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: rawTitle,
      description,
      images: [mainImage],
    },
  };
}

const renderBlock = (block: any, index: number) => {
  if (block._type === "image") {
    if (!block.url) return null;
    return (
      <div key={index} data-reveal="clip" className="relative my-10 aspect-[16/10] w-full overflow-hidden rounded-2xl bg-card ring-1 ring-line">
        <Image src={block.url} alt={block.alt || "Illustration du projet"} fill sizes="(max-width: 1200px) 100vw, 900px" className="object-cover" />
      </div>
    );
  }
  if (block._type !== "block") return null;
  const text = block.children?.map((c: any) => c.text).join("") || "";
  switch (block.style) {
    case "h2":
      return <h2 key={index}>{text}</h2>;
    case "h3":
      return <h3 key={index}>{text}</h3>;
    case "blockquote":
      return <blockquote key={index}>{text}</blockquote>;
    case "normal":
    default:
      if (!text.trim()) return null;
      return <p key={index}>{text}</p>;
  }
};

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug;
  let project: any = null;

  try {
    project = await getProjectBySlug(slug);
  } catch (err) {
    console.error(err);
  }

  if (!project) notFound();

  // Related projects: use relatedSlugs from data, fallback to other projects from the list
  const allProjects = await getProjects();
  const relatedSlugs: string[] = project.relatedSlugs || [];
  let relatedProjects: any[] = [];

  if (relatedSlugs.length > 0) {
    relatedProjects = allProjects
      .filter((p: any) => relatedSlugs.includes(p.slug?.current))
      .slice(0, 3);
  }

  // Fallback: pick any 3 projects that are not the current one
  if (relatedProjects.length < 3) {
    const others = allProjects.filter((p: any) => p.slug?.current !== slug && !relatedSlugs.includes(p.slug?.current));
    relatedProjects = [...relatedProjects, ...others].slice(0, 3);
  }

  const tags: string[] = project.tags || [];

  const creativeWorkSchema = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "name": project.seoTitle || project.title,
    "description": project.seoDescription || project.description,
    "image": project.mainImage?.url ? [project.mainImage.url] : [],
    "url": project.link && project.link !== "#" ? project.link : `https://www.facenordgraphisme.fr/portfolio/${slug}`,
    "author": {
      "@type": "LocalBusiness",
      "@id": "https://www.facenordgraphisme.fr/#localbusiness",
      "name": "Face Nord Graphisme",
    },
  };

  const liveUrl = project.link && project.link !== "#" ? project.link : undefined;
  const host = liveUrl?.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(creativeWorkSchema) }} />
      <BreadcrumbSchema
        items={[
          { name: "Accueil", url: "https://www.facenordgraphisme.fr" },
          { name: "Portfolio", url: "https://www.facenordgraphisme.fr/portfolio" },
          { name: project.title, url: `https://www.facenordgraphisme.fr/portfolio/${slug}` },
        ]}
      />

      <PageHero
        back={{ href: "/portfolio", label: "Retour au portfolio" }}
        eyebrow={project.sector || "Réalisation"}
        title={project.title}
        lead={project.description}
        foot={
          tags.length > 0 ? (
            <ul className="flex flex-wrap gap-2 border-t border-line pt-6">
              {tags.map((tag) => (
                <li key={tag} className="fn-mono rounded-full border border-line px-3.5 py-1.5 text-[11px] uppercase tracking-[.12em] text-soft">
                  {tag}
                </li>
              ))}
            </ul>
          ) : undefined
        }
      >
        {liveUrl && <ButtonLink href={liveUrl} external>Visiter le site</ButtonLink>}
        <ButtonLink href="/contact" ghost>Un projet similaire ?</ButtonLink>
      </PageHero>

      {project.mainImage?.url && (
        <div className={`${wrap} py-12 md:py-16`}>
          <div data-reveal="focus">
            <BrowserFrame src={project.mainImage.url} alt={`Réalisation web ${project.title} — Face Nord Graphisme Hautes-Alpes`} url={host} sizes="(max-width: 1400px) 92vw, 1280px" priority />
          </div>
        </div>
      )}

      {((project.content && Array.isArray(project.content)) || project.description) && (
        <Section index="01" label="Le projet">
          <div className="fn-prose max-w-3xl [&>h2:first-child]:mt-0">
            {project.content && Array.isArray(project.content)
              ? project.content.map((block: any, i: number) => renderBlock(block, i))
              : <p>{project.description}</p>}
          </div>
        </Section>
      )}

      {project.gallery && project.gallery.length > 0 && (
        <Section index="02" label="Aperçu du projet" wide>
          <div className="grid gap-5 md:grid-cols-2">
            {project.gallery.map((img: any, i: number) => {
              if (!img.url) return null;
              const isFirst = i === 0 && project.gallery.length % 2 !== 0;
              return (
                <div
                  key={i}
                  data-reveal={i % 2 ? "wipe" : "clip"}
                  style={delay((i % 2) * 120)}
                  className={`group relative overflow-hidden rounded-2xl bg-card ring-1 ring-line ${isFirst ? "aspect-[16/8] md:col-span-2" : "aspect-[16/11]"}`}
                >
                  <Image
                    src={img.url}
                    alt={`Aperçu ${project.title} — ${i + 1}`}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1400px) 50vw, 700px"
                    className="object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04]"
                  />
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {relatedProjects.length > 0 && (
        <Section label="À découvrir aussi" title="Autres réalisations" wide>
          <div className="grid gap-5 md:grid-cols-3">
            {relatedProjects.map((related: any, i: number) => {
              const href = related.slug?.current ? `/portfolio/${related.slug.current}` : "/portfolio";
              const relatedImage = related.mainImage?.url || related.mainImage;
              const relatedTags: string[] = related.tags || [];
              return (
                <Link key={i} href={href} data-reveal="flip" style={delay(i * 120)} className="group block">
                  <div className="relative aspect-[16/11] overflow-hidden rounded-2xl bg-card ring-1 ring-line transition-[box-shadow] duration-500 group-hover:ring-accent">
                    {relatedImage && (
                      <Image
                        src={relatedImage}
                        alt={`Réalisation ${related.title} — Face Nord Graphisme`}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover object-top transition-transform duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-105"
                      />
                    )}
                  </div>
                  <p className="fn-mono mt-4 text-[11px] uppercase tracking-[.14em] text-accent">{relatedTags[0] || "Réalisation"}</p>
                  <h3 className="fn-display mt-1.5 flex items-center justify-between gap-4 text-3xl transition-colors group-hover:text-accent">
                    {related.title}
                    <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1.5">→</span>
                  </h3>
                </Link>
              );
            })}
          </div>
          <p data-reveal className="mt-12">
            <ButtonLink href="/portfolio" ghost>Voir tous les projets</ButtonLink>
          </p>
        </Section>
      )}

      <CtaBand
        model="ecran"
        title="Un projet similaire en tête ?"
        text="Contactez-moi pour discuter de vos besoins. Nous construirons ensemble la solution idéale pour votre entreprise."
        primary={{ href: "/contact", label: "Démarrer un projet" }}
        secondary={{ href: "/prestations", label: "Mes prestations" }}
      />
    </>
  );
}
