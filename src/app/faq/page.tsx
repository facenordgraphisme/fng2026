import { Metadata } from "next";
import { getFaqPage } from "@/sanity/lib/queries";
import { CtaBand, FaqList, PageHero, Section } from "@/components/site/ui";

export async function generateMetadata(): Promise<Metadata> {
  const faqPage = await getFaqPage();
  const rawTitle = faqPage.seoTitle || "Foire Aux Questions (FAQ) | Agence Web Embrun";
  const title = rawTitle.includes("Face Nord Graphisme") ? { absolute: rawTitle } : rawTitle;
  const description = faqPage.seoDescription || "Trouvez les réponses à vos questions sur la création de site internet, le SEO, les tarifs et la maintenance web avec Face Nord Graphisme dans les Hautes-Alpes.";

  return {
    title,
    description,
    alternates: { canonical: "https://www.facenordgraphisme.fr/faq" },
  };
}

export default async function FaqPage() {
  const faqPage = await getFaqPage();
  const faqs = faqPage.items || [];

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqs.map((faq: any) => ({
      "@type": "Question",
      "name": faq.question,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": faq.answer
      }
    }))
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      <PageHero eyebrow={faqPage.eyebrow} title={faqPage.heading} lead={faqPage.introParagraph} size="md" model="boussole" />
      <Section label={`${faqs.length} questions`}>
        <FaqList items={faqs.map((faq: any) => ({ q: faq.question, a: faq.answer }))} />
      </Section>
      <CtaBand title={faqPage.closingHeading} text={faqPage.closingParagraph} primary={{ href: "/contact", label: faqPage.closingCtaLabel }} />
    </>
  );
}
