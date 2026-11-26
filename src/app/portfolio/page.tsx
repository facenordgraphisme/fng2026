import { getProjects } from "@/sanity/lib/queries";
import { Metadata } from "next";
import BreadcrumbSchema from "@/components/BreadcrumbSchema";
import ProjectIndex, { type IndexedProject } from "@/components/site/ProjectIndex";
import { ButtonLink, CtaBand, PageHero, Section, Stats } from "@/components/site/ui";

export const metadata: Metadata = {
  title: "Portfolio : réalisations web Hautes-Alpes",
  description: "Sites internet, boutiques en ligne et applications web créés par Face Nord Graphisme pour des entreprises des Hautes-Alpes et du Verdon : guides de montagne, tourisme outdoor, restaurants, producteurs.",
  alternates: { canonical: "https://www.facenordgraphisme.fr/portfolio" },
  openGraph: {
    title: "Portfolio : réalisations web Hautes-Alpes",
    description: "Découvrez les sites internet créés par Face Nord Graphisme pour des entreprises locales des Hautes-Alpes et du Verdon : restaurants, outdoor, agriculture, événementiel.",
    url: "https://www.facenordgraphisme.fr/portfolio",
    siteName: "Face Nord Graphisme",
    locale: "fr_FR",
    type: "website",
  },
};

interface SanityProject {
  title: string;
  slug?: { current?: string };
  mainImage?: { url?: string } | string;
  tags?: string[];
  sector?: string;
  year?: string | number;
}

export default async function PortfolioPage() {
  const projects: SanityProject[] = await getProjects();
  const indexed: IndexedProject[] = projects.map((project) => ({
    title: project.title,
    href: project.slug?.current ? `/portfolio/${project.slug.current}` : "/portfolio",
    image: (typeof project.mainImage === "string" ? project.mainImage : project.mainImage?.url) || undefined,
    sector: project.sector,
    tags: project.tags || [],
    year: project.year,
  }));

  const portfolioSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Portfolio — Réalisations web",
    "description": "Réalisations web de Face Nord Graphisme pour des entreprises locales des Hautes-Alpes et du Verdon.",
    "url": "https://www.facenordgraphisme.fr/portfolio",
    "author": {
      "@type": "LocalBusiness",
      "@id": "https://www.facenordgraphisme.fr/#localbusiness",
      "name": "Face Nord Graphisme"
    }
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(portfolioSchema) }} />
      <BreadcrumbSchema
        items={[
          { name: "Accueil", url: "https://www.facenordgraphisme.fr" },
          { name: "Portfolio", url: "https://www.facenordgraphisme.fr/portfolio" },
        ]}
      />

      <PageHero
        eyebrow="Réalisations"
        model="ecran"
        modelImage={indexed[0]?.image ? `/_next/image?url=${encodeURIComponent(indexed[0].image)}&w=828&q=75` : undefined}
        title="Mon *portfolio*"
        lead="Sites web sur-mesure pour des entreprises locales des Hautes-Alpes et du Verdon — restaurants, prestataires outdoor, agriculture, événementiel."
        foot={
          <Stats
            items={[
              { value: `${projects.length}+`, label: "Projets livrés" },
              { value: "100 %", label: "Sur-mesure" },
              { value: "05 & 04", label: "Hautes-Alpes & Verdon" },
              { value: "1", label: "Seul interlocuteur" },
            ]}
          />
        }
      >
        <ButtonLink href="/contact">Démarrer un projet</ButtonLink>
        <ButtonLink href="/prestations" ghost>Mes prestations</ButtonLink>
      </PageHero>

      <Section label="Les projets" wide>
        <ProjectIndex projects={indexed} />
      </Section>

      <CtaBand
        title="Et si votre site était le prochain ?"
        text="Je crée des sites web sur-mesure pour les entreprises des Hautes-Alpes et du Verdon. Discutons de votre projet autour d'un café (ou en visio)."
        primary={{ href: "/contact", label: "Démarrer un projet" }}
        secondary={{ href: "/prestations", label: "Mes prestations" }}
      />
    </>
  );
}
