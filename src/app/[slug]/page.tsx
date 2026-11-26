import { getServiceBySlug } from "@/sanity/lib/queries";
import BreadcrumbSchema from "@/components/BreadcrumbSchema";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { ButtonLink, CtaBand, PageHero, Section, wrap } from "@/components/site/ui";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const resolvedParams = await params;
  let service: any = null;
  try {
    service = await getServiceBySlug(resolvedParams.slug);
  } catch (err) {}
  
  if (!service) return { title: "Prestation non trouvée" };
  
  const title = service.seoTitle || `${service.title} | Hautes-Alpes (Embrun, Gap)`;
  const description = service.seoDescription || service.description || `Découvrez notre prestation ${service.title} dans les Hautes-Alpes (Embrun, Gap, Briançon).`;
  const url = `https://www.facenordgraphisme.fr/${resolvedParams.slug}`;
  const mainImage = service.mainImage?.url || "/assets/home_intro.png";

  return {
    title,
    description,
    alternates: {
      canonical: url,
    },
    openGraph: {
      title,
      description,
      url,
      siteName: 'Face Nord Graphisme',
      locale: 'fr_FR',
      type: 'website',
      images: [
        {
          url: mainImage,
          width: 1200,
          height: 630,
          alt: service.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [mainImage],
    },
  };
}

const renderBlock = (block: any, index: number) => {
  if (block._type === 'image') {
    if (!block.url) return null;
    return (
      <div key={index} data-reveal="clip" className="relative my-10 aspect-[16/10] w-full overflow-hidden rounded-2xl bg-card ring-1 ring-line">
        <Image src={block.url} alt={block.alt || 'Illustration de la prestation'} fill sizes="(max-width: 1200px) 100vw, 900px" className="object-cover" />
      </div>
    );
  }
  if (block._type !== 'block') return null;
  const text = block.children?.map((c: any) => c.text).join('') || '';
  switch (block.style) {
    case 'h2':
      return <h2 key={index}>{text}</h2>;
    case 'h3':
      return <h3 key={index}>{text}</h3>;
    case 'blockquote':
      return <blockquote key={index}>{text}</blockquote>;
    case 'normal':
    default:
      if (!text.trim()) return null;
      return <p key={index}>{text}</p>;
  }
};

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug;
  let service: any = null;
  
  try {
    service = await getServiceBySlug(slug);
  } catch (err) {
    console.error(err);
  }

  if (!service) {
    notFound();
  }


  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    "name": service.seoTitle || service.title,
    "description": service.seoDescription || service.description,
    "provider": {
      "@type": "LocalBusiness",
      "@id": "https://www.facenordgraphisme.fr/#localbusiness",
      "name": "Face Nord Graphisme"
    },
    "areaServed": {
      "@type": "State",
      "name": "Hautes-Alpes"
    }
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }} />
      <BreadcrumbSchema
        items={[
          { name: "Accueil", url: "https://www.facenordgraphisme.fr" },
          { name: "Prestations", url: "https://www.facenordgraphisme.fr/prestations" },
          { name: service.title, url: `https://www.facenordgraphisme.fr/${slug}` },
        ]}
      />

      <PageHero
        size="md"
        model="blocs"
        back={{ href: "/prestations", label: "Retour aux prestations" }}
        eyebrow="Prestation · Hautes-Alpes (05)"
        title={service.title}
        lead={service.description}
      >
        <ButtonLink href="/contact">Demander un devis gratuit</ButtonLink>
      </PageHero>

      {service.mainImage?.url && (
        <div className={`${wrap} py-12 md:py-16`}>
          <div data-reveal="clip" className="relative aspect-[16/8] overflow-hidden rounded-2xl bg-card ring-1 ring-line">
            <Image src={service.mainImage.url} alt={`Prestation ${service.title} par Face Nord Graphisme Embrun`} fill sizes="(max-width: 1400px) 100vw, 1300px" className="object-cover" priority />
          </div>
        </div>
      )}

      <Section label="En détail">
        <div className="fn-prose max-w-3xl [&>h2:first-child]:mt-0">
          {service.content && Array.isArray(service.content)
            ? service.content.map((block: any, i: number) => renderBlock(block, i))
            : <p>{service.description}</p>}
        </div>
        {service.secondaryImage?.url && (
          <div data-reveal="clip" className="relative mt-14 aspect-[16/9] max-w-4xl overflow-hidden rounded-2xl bg-card ring-1 ring-line">
            <Image src={service.secondaryImage.url} alt={`Détail de la prestation ${service.title} Hautes-Alpes`} fill sizes="(max-width: 1024px) 100vw, 900px" className="object-cover" />
          </div>
        )}
      </Section>

      <CtaBand
        title="Prêt à démarrer votre projet ?"
        text="Contactez-moi pour discuter de vos besoins et obtenir un devis personnalisé pour ce service spécifique."
        primary={{ href: "/contact", label: "Demander un devis gratuit" }}
        secondary={{ href: "/prestations", label: "Toutes les prestations" }}
      />
    </>
  );
}
