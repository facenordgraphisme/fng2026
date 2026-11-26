import { getLegalBySlug } from "@/sanity/lib/queries";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHero, wrap } from "@/components/site/ui";

export async function generateMetadata(): Promise<Metadata> {
  const post = await getLegalBySlug('politique-de-confidentialite');
  return {
    title: post?.title || "Politique de Confidentialité",
    description: "Politique de confidentialité de Face Nord Graphisme : traitement des données personnelles, cookies et droits RGPD des visiteurs de facenordgraphisme.fr.",
    alternates: { canonical: "https://www.facenordgraphisme.fr/politique-de-confidentialite" },
  };
}

const renderBlock = (block: any, index: number) => {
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

export default async function PolitiqueConfidentialitePage() {
  let post: any = null;
  
  try {
    post = await getLegalBySlug('politique-de-confidentialite');
  } catch (err) {
    console.error(err);
  }

  if (!post) {
    notFound();
  }

  return (
    <>
      <PageHero size="md" model="logo" back={{ href: "/", label: "Retour à l'accueil" }} eyebrow="Informations légales" title={post.title} />
      {post.content && Array.isArray(post.content) && (
        <article className={`${wrap} py-16 md:py-24`}>
          <div className="fn-prose max-w-3xl [&>h2:first-child]:mt-0">{post.content.map((block: any, i: number) => renderBlock(block, i))}</div>
        </article>
      )}
    </>
  );
}
