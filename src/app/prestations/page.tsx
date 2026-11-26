import { Metadata } from "next";
import Link from "next/link";
import { SERVICES } from "@/lib/services";
import Model3D from "@/components/site/Model3D";
import type { ModelKind } from "@/components/site/models";
import { BrowserFrame, ButtonLink, Check, CtaBand, LinkRows, PageHero, Section, Stats, delay, wrap } from "@/components/site/ui";

export const metadata: Metadata = {
  title: { absolute: "Prestations web Hautes-Alpes : site, e-commerce, SEO" },
  description: "Site vitrine, boutique en ligne, refonte, référencement Google & IA, maintenance et application web sur-mesure. Développeur web à Embrun pour les entreprises des Hautes-Alpes. Devis gratuit.",
  alternates: { canonical: "https://www.facenordgraphisme.fr/prestations" },
  openGraph: { title: "Prestations Web & SEO Hautes-Alpes | Face Nord Graphisme", description: "6 prestations web pour développer votre présence en ligne dans les Hautes-Alpes. Devis gratuit sous 48 h.", siteName: "Face Nord Graphisme", locale: "fr_FR", images: [{ url: "/assets/home_intro.png", width: 1200, height: 630, alt: "Face Nord Graphisme - Création de site internet dans les Hautes-Alpes" }] },
};

// L'objet 3D de chaque prestation, dans l'ordre de la liste
const MODELS: ModelKind[] = ["ecran", "sac", "boussole", "loupe", "bouclier", "blocs"];

const cities = [
  { badge: "Gap", label: "Agence web à Gap", href: "/villes/gap-hautes-alpes", desc: "Préfecture du 05. Accompagnement des commerces, artisans et professions libérales de la plus grande ville des Hautes-Alpes." },
  { badge: "Briançon", label: "Agence web à Briançon", href: "/villes/briancon-hautes-alpes", desc: "Double saisonnalité ski/été. Sites bilingues, réservation directe pour prestataires touristiques et activités de montagne." },
  { badge: "Embrun", label: "Agence web à Embrun & Serre-Ponçon", href: "/villes/embrun-serre-poncon", desc: "Capital touristique du lac. Producteurs locaux, hébergements, activités outdoor — vendre en direct sans intermédiaire." },
];

export default function PrestationsPage() {
  return (
    <>
      <PageHero
        eyebrow="Prestations · Hautes-Alpes (05)"
        title="Prestations web *pour les entreprises des Hautes-Alpes*"
        model="relief"
        lead="Créer votre site, vendre en ligne, moderniser un site vieillissant, être trouvé sur Google et par les IA, ou développer l'outil métier qui vous manque. Choisissez votre situation — je vous réponds sous 48 h, sans engagement."
        foot={
          <Stats
            items={[
              { value: String(SERVICES.length), label: "Prestations, un seul interlocuteur" },
              { value: "48 h", label: "Pour recevoir votre devis" },
              { value: "dès 400 €", label: "Refonte d'un site existant" },
              { value: "100 %", label: "Le site vous appartient" },
            ]}
          />
        }
      >
        <ButtonLink href="/contact">Devis gratuit sous 48 h</ButtonLink>
        <ButtonLink href="#prestations" ghost>Voir les prestations</ButtonLink>
      </PageHero>

      {/* Sommaire : une ligne par prestation, pour aller droit à sa situation. */}
      <nav aria-label="Sommaire des prestations" className="border-b border-line">
        <ol className={`${wrap} flex flex-wrap gap-x-8 gap-y-2 py-5`}>
          {SERVICES.map((service, index) => (
            <li key={service.href}>
              <a href={`#prestation-${index + 1}`} className="fn-mono group flex items-baseline gap-2 text-[11px] uppercase tracking-[.14em] text-soft transition-colors hover:text-accent">
                <span className="text-accent">{String(index + 1).padStart(2, "0")}</span>
                {service.navLabel}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div id="prestations" className="scroll-mt-10">
        {SERVICES.map((service, index) => {
          const flipped = index % 2 === 1;
          return (
            <section key={service.href} id={`prestation-${index + 1}`} className="scroll-mt-10 border-b border-line py-20 md:py-28">
              <div className={`${wrap} grid items-center gap-x-16 gap-y-12 lg:grid-cols-2`}>
                <div className={flipped ? "lg:order-2" : ""}>
                  <div className="flex items-end gap-2">
                    <p data-fill className="fn-display fn-fill fn-fs [--fs:clamp(4.5rem,9vw,8.5rem)] leading-[.8]">
                      {String(index + 1).padStart(2, "0")}
                    </p>
                    <Model3D kind={MODELS[index]} className="-mb-4 size-28 md:size-36" />
                  </div>
                  <h2 data-reveal="chars" style={delay(80)} className="fn-display mt-5 fn-fs [--fs:clamp(2.2rem,4vw,3.9rem)]">
                    {service.title}
                  </h2>
                  <p data-reveal={flipped ? "right" : "left"} style={delay(140)} className="mt-6 text-xl font-semibold leading-snug text-ink md:text-2xl">
                    {service.problem}
                  </p>
                  <p data-reveal="focus" style={delay(200)} className="mt-3 max-w-xl text-lg leading-relaxed text-soft">
                    {service.promise}
                  </p>
                  <ul data-reveal style={delay(260)} className="mt-6 space-y-2.5 text-soft">
                    {service.outcomes.map((outcome) => (
                      <Check key={outcome}>{outcome}</Check>
                    ))}
                  </ul>
                  <div data-reveal style={delay(320)} className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
                    <ButtonLink href={service.href}>Découvrir</ButtonLink>
                    <p>
                      <span className="fn-display text-3xl text-accent">{service.pricingFrom}</span>
                      {service.tech && <span className="fn-mono ml-4 text-[10px] uppercase tracking-[.14em] text-soft">{service.tech}</span>}
                    </p>
                  </div>
                </div>

                <div data-reveal={flipped ? "wipe" : "clip"} className={flipped ? "lg:order-1" : ""}>
                  {service.example ? (
                    <Link href={service.example.href} className="group block">
                      <BrowserFrame src={service.example.image} alt={`Exemple de réalisation : ${service.example.title}`} />
                      <p className="fn-mono mt-4 flex items-center gap-3 text-[11px] uppercase tracking-[.16em] text-soft transition-colors group-hover:text-accent">
                        <span className="h-px w-8 bg-current" />
                        Exemple : {service.example.title}
                        <span aria-hidden="true" className="transition-transform group-hover:translate-x-1.5">→</span>
                      </p>
                    </Link>
                  ) : (
                    <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-2xl bg-card ring-1 ring-line">
                      <div className="fn-contours absolute inset-[-30%] opacity-25" />
                      <Model3D kind={MODELS[index]} className="size-full" />
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <Section
        label="Sur le terrain"
        title="J'interviens dans tout le département 05"
        intro="Basé à Embrun, j'accompagne les entreprises de Gap à Briançon, de Serre-Ponçon à la vallée de l'Ubaye."
      >
        <LinkRows items={cities} />
      </Section>

      <CtaBand
        title="Pas sûr de ce dont vous avez besoin ?"
        text="Décrivez votre projet en quelques lignes. Je vous réponds en moins de 48 h avec une recommandation et un devis indicatif — sans engagement."
        secondary={{ href: "/blog", label: "Lire le blog" }}
      />
    </>
  );
}
