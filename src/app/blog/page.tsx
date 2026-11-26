import { getPosts } from "@/sanity/lib/queries";
import Link from "next/link";
import Image from "next/image";
import { Metadata } from "next";
import { PageHero, delay, wrap } from "@/components/site/ui";

export const metadata: Metadata = {
  title: "Blog Web & SEO | Astuces digitales Hautes-Alpes",
  description: "Actualités, conseils en création de site internet et référencement SEO pour développer votre visibilité locale dans les Hautes-Alpes (05).",
  alternates: { canonical: "https://www.facenordgraphisme.fr/blog" },
};

export default async function BlogPage() {
  const posts = await getPosts();

  return (
    <>
      <PageHero
        size="md"
        model="logo"
        eyebrow="Carnet de route"
        title="Le *blog*"
        lead="Conseils concrets sur la création de site internet et le référencement, pour les entreprises des Hautes-Alpes."
      />

      <div className={`${wrap} py-16 md:py-24`}>
        {posts.length === 0 ? (
          <p className="text-xl text-soft">Aucun article n&apos;a encore été publié. Revenez très bientôt !</p>
        ) : (
          <div className="grid gap-x-8 gap-y-14 md:grid-cols-2 xl:grid-cols-3">
            {posts.map((post: any, index: number) => {
              const href = post.slug?.current ? `/blog/${post.slug.current}` : "/blog";
              const imageUrl = post.mainImage?.url || post.mainImage;
              return (
                <Link href={href} key={index} data-reveal={["flip", "focus", "up"][index % 3]} style={delay((index % 3) * 110)} className="group block">
                  <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-card ring-1 ring-line transition-[box-shadow] duration-500 group-hover:ring-accent">
                    {imageUrl ? (
                      <Image
                        src={imageUrl}
                        alt={post.title}
                        fill
                        priority={index === 0}
                        sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                        className="object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-105"
                      />
                    ) : (
                      <div className="fn-contours absolute inset-[-30%] opacity-25" />
                    )}
                  </div>
                  <p className="fn-mono mt-5 flex items-center gap-3 text-[11px] uppercase tracking-[.16em] text-accent">
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <span className="h-px w-6 bg-current" />
                    {post.publishedAt ? new Date(post.publishedAt).toLocaleDateString("fr-FR") : "Récent"}
                  </p>
                  <h2 className="mt-3 text-xl font-semibold leading-snug text-ink transition-colors [font-family:var(--font-ecrins-body)]! group-hover:text-accent md:text-2xl">
                    {post.title}
                  </h2>
                  {post.excerpt && <p className="mt-3 line-clamp-3 text-[15px] leading-relaxed text-soft">{post.excerpt}</p>}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
