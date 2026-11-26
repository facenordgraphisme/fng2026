import Image from "next/image";
import { Metadata } from "next";
import { getAboutPage } from "@/sanity/lib/queries";
import { ButtonLink, Check, CtaBand, Eyebrow, PageHero, delay, wrap } from "@/components/site/ui";

export async function generateMetadata(): Promise<Metadata> {
  const about = await getAboutPage();
  const rawTitle = about.seoTitle || "À Propos | Développeur Web Hautes-Alpes (Embrun)";
  const title = rawTitle.includes("Face Nord Graphisme") ? { absolute: rawTitle } : rawTitle;
  const description = about.seoDescription || "Découvrez Face Nord Graphisme, votre partenaire local pour la création de sites internet dans les Hautes-Alpes. Basé à Embrun, j'accompagne les pros du 05.";

  return {
    title,
    description,
    alternates: { canonical: "https://www.facenordgraphisme.fr/a-propos" },
  };
}

export default async function AboutPage() {
  const about = await getAboutPage();

  const chapters: { label: string; heading: string; paragraphs: string[]; image: string; alt: string; checklist?: string[]; cta?: string }[] = [
    {
      label: "Ancrage local",
      heading: about.section1Heading,
      paragraphs: [about.section1Body],
      image: "/assets/face-nord-graphisme-a-propos.jpg",
      alt: "François-Xavier Pin — Face Nord Graphisme, agence web à Embrun (Hautes-Alpes)",
    },
    {
      label: "Webdesign",
      heading: about.section2Heading,
      paragraphs: [about.section2Body1, about.section2Body2],
      image: "/assets/about-webdesign.webp",
      alt: "Sites ÉvasionSki et Voyageurs des Alpes conçus par François-Xavier Pin",
    },
    {
      label: "Développement",
      heading: about.section3Heading,
      paragraphs: [about.section3Body],
      image: "/assets/about-dev.webp",
      alt: "Outplanners, plateforme de réservation développée par Face Nord Graphisme, sur ordinateur et mobile",
    },
    {
      label: "Pourquoi moi",
      heading: about.section4Heading,
      paragraphs: [about.section4Intro],
      image: "/assets/about-mobile.webp",
      alt: "Versions mobiles des sites La Montagne Guide, Voyageurs des Alpes et ÉvasionSki",
      checklist: about.section4Checklist || [],
      cta: about.section4CtaLabel,
    },
  ];

  return (
    <>
      <PageHero
        eyebrow="À propos · Embrun (05)"
        title={about.heroHeading}
        size="md"
        model="mousqueton"
        lead={
          <>
            <p className="mb-4 font-medium text-ink">{about.heroParagraph1}</p>
            <p className="text-lg">{about.heroParagraph2}</p>
          </>
        }
      >
        <ButtonLink href="/contact">Discutons de votre projet</ButtonLink>
        <ButtonLink href="/portfolio" ghost>Voir mes réalisations</ButtonLink>
      </PageHero>

      {chapters.map((chapter, index) => {
        const flipped = index % 2 === 1;
        return (
          <section key={chapter.label} className="border-b border-line py-20 md:py-28">
            <div className={`${wrap} grid items-center gap-x-16 gap-y-10 lg:grid-cols-2`}>
              <div data-reveal={flipped ? "wipe" : "clip"} className={`group relative aspect-[4/3] overflow-hidden rounded-2xl bg-card ring-1 ring-line ${flipped ? "lg:order-2" : ""}`}>
                <Image
                  src={chapter.image}
                  alt={chapter.alt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  data-parallax="0.08"
                  className="scale-[1.18] object-cover transition-transform duration-[1.4s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04]"
                />
              </div>
              <div>
                <Eyebrow index={String(index + 1).padStart(2, "0")} className="mb-6 text-accent">{chapter.label}</Eyebrow>
                <h2 data-reveal="chars" className="fn-display mb-6 fn-fs [--fs:clamp(2.1rem,3.8vw,3.6rem)]">{chapter.heading}</h2>
                {chapter.paragraphs.filter(Boolean).map((paragraph, i) => (
                  <p key={i} data-reveal={flipped ? "left" : "right"} style={delay(100 + i * 80)} className="mb-4 text-lg leading-relaxed text-soft">
                    {paragraph}
                  </p>
                ))}
                {chapter.checklist && (
                  <ul data-reveal style={delay(200)} className="mt-6 space-y-3 text-lg text-soft">
                    {chapter.checklist.map((item) => (
                      <Check key={item}>{item}</Check>
                    ))}
                  </ul>
                )}
                {chapter.cta && (
                  <p data-reveal style={delay(280)} className="mt-9">
                    <ButtonLink href="/contact">{chapter.cta}</ButtonLink>
                  </p>
                )}
              </div>
            </div>
          </section>
        );
      })}

      <CtaBand
        model="relief"
        title="Un projet dans les Hautes-Alpes ?"
        text="Un échange de 30 minutes suffit pour y voir clair. Devis gratuit sous 48 h, sans engagement."
        primary={{ href: "/contact", label: "Prendre contact" }}
        secondary={{ href: "/prestations", label: "Mes prestations" }}
      />
    </>
  );
}
