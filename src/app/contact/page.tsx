import ContactForm from "@/components/ContactForm";
import { Metadata } from "next";
import { getContactPage } from "@/sanity/lib/queries";
import ContourField from "@/components/site/ContourField";
import Model3D from "@/components/site/Model3D";
import { Eyebrow, Words, delay, wrap } from "@/components/site/ui";

export async function generateMetadata(): Promise<Metadata> {
  const contact = await getContactPage();
  const rawTitle = contact.seoTitle || "Contactez une agence web dans les Hautes-Alpes | Embrun";
  const title = rawTitle.includes("Face Nord Graphisme") ? { absolute: rawTitle } : rawTitle;
  const description = contact.seoDescription || "Un projet de site web dans le 05 ? Contactez Face Nord Graphisme, basé à Embrun. Devis gratuit pour Gap, Briançon, Guillestre et alentours.";

  return {
    title,
    description,
    alternates: { canonical: "https://www.facenordgraphisme.fr/contact" },
  };
}

export default async function ContactPage() {
  const contact = await getContactPage();
  const rowLabel = "fn-mono mb-1.5 block text-[11px] uppercase tracking-[.18em] text-accent";
  const rowValue = "text-xl font-medium transition-colors hover:text-accent md:text-2xl";

  return (
    <div className="relative isolate overflow-hidden">
      <ContourField />
      <div className={`${wrap} grid min-h-screen gap-x-16 gap-y-14 pb-24 pt-32 md:pt-36 lg:grid-cols-[1fr_minmax(0,30rem)] xl:grid-cols-[1fr_minmax(0,34rem)]`}>
        <div className="relative">
          <Model3D kind="avion" className="absolute -top-20 right-0 size-52 max-md:-right-8 max-md:size-36 xl:size-64" />
          <Eyebrow className="mb-6 text-accent">{contact.eyebrow}</Eyebrow>
          <h1 className="fn-display fn-fs [--fs:clamp(2.9rem,6vw,6.2rem)]">
            <Words text={contact.heading} />
          </h1>
          <p data-reveal="focus" style={delay(350)} className="mt-7 max-w-xl text-lg leading-relaxed text-soft md:text-xl">
            {contact.introParagraph}
          </p>

          <dl className="mt-12 border-t border-line">
            <div data-reveal="left" style={delay(420)} className="border-b border-line py-6">
              <dt className={rowLabel}>{contact.phoneLabel}</dt>
              <dd><a href={contact.phoneHref} className={rowValue}>{contact.phoneNumber}</a></dd>
            </div>
            <div data-reveal="right" style={delay(490)} className="border-b border-line py-6">
              <dt className={rowLabel}>{contact.emailLabel}</dt>
              <dd><a href={`mailto:${contact.emailAddress}`} className={`${rowValue} break-all`}>{contact.emailAddress}</a></dd>
            </div>
            <div data-reveal="left" style={delay(560)} className="border-b border-line py-6">
              <dt className={rowLabel}>{contact.addressLabel}</dt>
              <dd className="text-lg leading-relaxed text-soft">
                {(contact.addressLines || []).map((line: string, i: number) => (
                  <span key={i} className="block">{line}</span>
                ))}
                <a href={contact.mapsUrl} target="_blank" rel="noopener noreferrer" className="fn-mono mt-3 inline-flex items-center gap-2 text-[11px] uppercase tracking-[.16em] text-accent hover:underline">
                  {contact.mapsLinkLabel} <span aria-hidden="true">↗</span>
                </a>
              </dd>
            </div>
          </dl>
        </div>

        <div data-reveal="flip" style={delay(300)} className="h-fit rounded-3xl bg-white p-7 shadow-[0_30px_80px_-30px_rgba(3,48,58,.35)] ring-1 ring-ink/10 md:p-10 lg:sticky lg:top-10">
          <p className="fn-mono mb-7 flex items-center justify-between text-[11px] uppercase tracking-[.18em] font-medium text-ink">
            Votre message
            <span className="text-accent">Réponse sous 48 h</span>
          </p>
          <ContactForm />
        </div>
      </div>
    </div>
  );
}
