import type { Metadata } from "next";
import { Big_Shoulders, IBM_Plex_Mono, Instrument_Sans, Nunito, Outfit, Plus_Jakarta_Sans, Playfair_Display } from "next/font/google";
import "./globals.css";
import LayoutWrapper from "@/components/LayoutWrapper";
import { ThemeProvider } from "@/components/ThemeProvider";
import SmoothScroll from "@/components/SmoothScroll";

const nunito = Nunito({ 
  subsets: ["latin"], 
  weight: ["300", "400", "600", "700"],
  variable: '--font-nunito'
});

const jakarta = Plus_Jakarta_Sans({ 
  subsets: ["latin"], 
  weight: ["400", "500", "600", "700", "800"],
  variable: '--font-jakarta'
});

// Les trois familles du nouveau design : affiche, repères, texte courant.
const display = Big_Shoulders({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-ecrins-display" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-ecrins-mono" });
const body = Instrument_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-ecrins-body" });

// La police des titres des pages.
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });

const playfair = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: '--font-playfair'
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.facenordgraphisme.fr"),
  applicationName: "Face Nord Graphisme",
  title: {
    template: "%s | Face Nord Graphisme",
    default: "Face Nord Graphisme | Création de site internet Hautes-Alpes"
  },
  description: "Création de site internet sur-mesure, E-commerce, UX-UI design et référencement SEO dans les Hautes-Alpes (Embrun, Gap, Guillestre, Briançon).",
  keywords: ["création site internet", "webdesign", "SEO", "Hautes-Alpes", "Embrun", "Gap", "Briançon", "E-commerce", "UX-UI Design"],
  authors: [{ name: "François-Xavier Pin" }],
  creator: "François-Xavier Pin",
  publisher: "Face Nord Graphisme",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Face Nord Graphisme | Création de site internet Hautes-Alpes",
    description: "Expert en création de site web et SEO basé à Embrun. Accompagnement local sur Gap, Briançon et Guillestre.",
    url: "https://www.facenordgraphisme.fr",
    siteName: "Face Nord Graphisme",
    locale: "fr_FR",
    type: "website",
    images: [
      {
        url: "/assets/home_intro.png",
        width: 1200,
        height: 630,
        alt: "Face Nord Graphisme - Création de site internet dans les Hautes-Alpes",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Face Nord Graphisme | Création de site internet Hautes-Alpes",
    description: "Expert en création de site web et SEO basé à Embrun. Accompagnement local sur Gap, Briançon et Guillestre.",
    images: ["/assets/home_intro.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  category: "technology",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className={`dark ${nunito.variable} ${jakarta.variable} ${display.variable} ${mono.variable} ${body.variable} ${outfit.variable}`} suppressHydrationWarning>
      <head>
        {/* Les apparitions au défilement ne cachent le contenu que si le script tourne. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
        {/* Le rideau d'accueil (ordinateur uniquement) n'est joué qu'une fois par session. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{var d=document.documentElement;if(sessionStorage.getItem('fn-curtain')){d.dataset.curtainSeen='1'}else{sessionStorage.setItem('fn-curtain','1');setTimeout(function(){d.dataset.curtainSeen='1'},1800)}}catch(e){}",
          }}
        />
        <meta name="geo.region" content="FR-05" />
        <meta name="geo.placename" content="Puy-Sanières" />
        <meta name="geo.position" content="44.5385;6.4328" />
        <meta name="ICBM" content="44.5385, 6.4328" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  "@id": "https://www.facenordgraphisme.fr/#organization",
                  "name": "Face Nord Graphisme",
                  "alternateName": "Face Nord",
                  "url": "https://www.facenordgraphisme.fr/",
                  "logo": {
                    "@type": "ImageObject",
                    "url": "https://www.facenordgraphisme.fr/assets/logo.png",
                    "width": "512",
                    "height": "512"
                  },
                  "contactPoint": {
                    "@type": "ContactPoint",
                    "email": "contact@facenordgraphisme.fr",
                    "contactType": "customer service",
                    "areaServed": "FR",
                    "availableLanguage": "French"
                  },
                  "sameAs": [
                    "https://www.linkedin.com/company/face-nord-graphisme"
                  ]
                },
                {
                  // Site name shown by Google above results: the WebSite entity on
                  // the home page, with url matching the home page canonical.
                  "@type": "WebSite",
                  "@id": "https://www.facenordgraphisme.fr/#website",
                  "url": "https://www.facenordgraphisme.fr/",
                  "name": "Face Nord Graphisme",
                  "alternateName": "Face Nord",
                  "publisher": {
                    "@id": "https://www.facenordgraphisme.fr/#organization"
                  },
                  "inLanguage": "fr-FR"
                },
                {
                  "@type": "ProfessionalService",
                  "@id": "https://www.facenordgraphisme.fr/#localbusiness",
                  "name": "Face Nord Graphisme",
                  "image": "https://www.facenordgraphisme.fr/assets/home_intro.png",
                  "url": "https://www.facenordgraphisme.fr",
                  "telephone": "+33651113928",
                  "email": "contact@facenordgraphisme.fr",
                  "areaServed": ["Embrun", "Gap", "Briançon", "Guillestre", "Hautes-Alpes"],
                  "address": {
                    "@type": "PostalAddress",
                    "streetAddress": "45 impasse du Serre",
                    "addressLocality": "Puy-Sanières",
                    "postalCode": "05200",
                    "addressRegion": "Hautes-Alpes",
                    "addressCountry": "FR"
                  },
                  "geo": {
                    "@type": "GeoCoordinates",
                    "latitude": 44.5385,
                    "longitude": 6.4328
                  },
                  "openingHoursSpecification": {
                    "@type": "OpeningHoursSpecification",
                    "dayOfWeek": [
                      "Monday",
                      "Tuesday",
                      "Wednesday",
                      "Thursday",
                      "Friday"
                    ],
                    "opens": "09:00",
                    "closes": "18:00"
                  },
                  "priceRange": "€€"
                }
              ]
            })
          }}
        />
      </head>
      <body className={`antialiased min-h-screen flex flex-col md:flex-row ${playfair.variable}`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <SmoothScroll>
            <LayoutWrapper>
              {children}
            </LayoutWrapper>
          </SmoothScroll>
        </ThemeProvider>
      </body>
    </html>
  );
}
