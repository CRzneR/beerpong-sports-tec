import { getPathname } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

/*
|--------------------------------------------------------------------------
| SEO-HILFEN FÜR MEHRERE SPRACHEN
|--------------------------------------------------------------------------
|
| Datei: lib/seo.ts
|
| Liefert pro Seite die kanonische Adresse und die hreflang-Verweise auf
| alle Sprachfassungen. Google erkennt daran, dass /regeln und /en/rules
| dieselbe Seite in zwei Sprachen sind (statt doppelter Inhalte).
|
| x-default zeigt auf die deutsche Fassung.
|
| Verwendung in einer Seite:
|
|   export async function generateMetadata({ params }) {
|     const { locale } = await params;
|     return { alternates: pageAlternates(locale as Locale, "/regeln") };
|   }
|
| Wichtig: hreflang nur für Seiten angeben, die es wirklich in beiden
| Sprachen gibt. Eine Seite, die auf /en noch deutschen Text zeigt, bekommt
| KEINEN Verweis.
|
*/

/* Kanonische Adresse. Muss der Domain in der Search Console entsprechen (mit www). */
export const SITE_URL = "https://www.beerpongsportstec.de";

type PathKey = Parameters<typeof getPathname>[0]["href"];

/* Interner Schlüssel -> sichtbarer Pfad, z. B. ("en", "/regeln") -> "/en/rules". */
export function localizedPath(locale: Locale, href: PathKey): string {
  return getPathname({ locale, href });
}

export function absoluteUrl(locale: Locale, href: PathKey): string {
  const path = localizedPath(locale, href);

  return path === "/" ? SITE_URL : `${SITE_URL}${path}`;
}

/* Alle Sprachfassungen einer Seite (für <link rel="alternate" hreflang> und die Sitemap). */
export function languageUrls(href: PathKey): Record<string, string> {
  const languages: Record<string, string> = {};

  for (const locale of routing.locales) {
    languages[locale] = absoluteUrl(locale, href);
  }

  languages["x-default"] = absoluteUrl(routing.defaultLocale, href);

  return languages;
}

export function pageAlternates(locale: Locale, href: PathKey) {
  return {
    canonical: absoluteUrl(locale, href),
    languages: languageUrls(href),
  };
}

/* OpenGraph-Sprachkürzel */
export const OG_LOCALE: Record<Locale, string> = {
  de: "de_DE",
  en: "en_US",
};

/*
 * Vollständige Social-Media-Angaben (Open Graph + Twitter) für eine Seite.
 *
 * Wichtig: Next.js ersetzt "openGraph" einer Seite komplett (kein Zusammenführen
 * mit dem Layout). Wer nur { url } setzt, verliert Titel, Beschreibung UND Bild
 * in der Vorschau bei WhatsApp, Facebook, LinkedIn usw. Deshalb setzen Seiten
 * ohne eigenes Bild diese Funktion ein:
 *
 *   ...pageSocial(locale as Locale, "/regeln", t("rulesTitle"), t("rulesDescription"))
 */
export function pageSocial(
  locale: Locale,
  href: PathKey,
  title: string,
  description: string,
  image: { url: string; width: number; height: number } = {
    url: `${SITE_URL}/og-image.png`,
    width: 1200,
    height: 630,
  },
) {
  return {
    openGraph: {
      type: "website" as const,
      url: absoluteUrl(locale, href),
      siteName: "BeerPongSportsTec",
      title,
      description,
      locale: OG_LOCALE[locale],
      alternateLocale: routing.locales.filter((code) => code !== locale).map((code) => OG_LOCALE[code]),
      images: [image],
    },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description,
      images: [image.url],
    },
  };
}

/*
|--------------------------------------------------------------------------
| MARKE (Name, Schreibweisen, Profile)
|--------------------------------------------------------------------------
|
| Google soll "beerpongsportstec" als Markennamen erkennen und mit dieser
| Seite verbinden. Dafür gibt es hier EINE Stelle, die Startseite und
| Produktseiten gemeinsam nutzen (gleiche @id = gleiche Organisation).
|
| Neue Profile (Instagram, YouTube, LinkedIn ...) einfach in SOCIAL_PROFILES
| ergänzen. Nur Adressen eintragen, die es wirklich gibt.
*/
export const SITE_NAME = "BeerPongSportsTec";

/* Schreibweisen, unter denen Leute die Marke suchen oder tippen. */
export const BRAND_ALTERNATE_NAMES = ["BeerPong Sports Tec", "Beer Pong Sports Tec", "BeerPongSportsTec.de"];

export const SOCIAL_PROFILES: string[] = [
  "https://www.tiktok.com/@beerpongsportstec",
  // "https://www.instagram.com/…",
  // "https://www.youtube.com/@…",
  // "https://www.linkedin.com/company/…",
];

/* Titel und Beschreibung der Startseite: Markenname zuerst, dann die beiden Produkte. */
export const HOME_META: Record<Locale, { title: string; description: string }> = {
  de: {
    title: "BeerPongSportsTec – Pong Stats & Pong League für Beer Pong",
    description:
      "BeerPongSportsTec: Mit Pong Stats Beer-Pong-Matches live erfassen und Statistiken verfolgen, mit Pong League Turniere mit Gruppenphase und K.-o.-Phase organisieren.",
  },
  en: {
    title: "BeerPongSportsTec – Pong Stats & Pong League for Beer Pong",
    description:
      "BeerPongSportsTec: track beer pong matches live and follow your stats with Pong Stats, organize tournaments with group stage and knockout bracket with Pong League.",
  },
};

/* Organisation für die Strukturierten Daten (Startseite und Produktseiten). */
export function organizationJsonLd(includeAddress = false) {
  return {
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: BRAND_ALTERNATE_NAMES,
    url: SITE_URL,
    logo: `${SITE_URL}/images/icons/icon-512.png`,
    sameAs: SOCIAL_PROFILES,
    founder: {
      "@type": "Person",
      name: "Christoph Renz",
      url: "https://christophrenz.de",
    },
    ...(includeAddress
      ? {
          address: {
            "@type": "PostalAddress",
            addressLocality: "München",
            addressRegion: "Bayern",
            addressCountry: "DE",
          },
        }
      : {}),
  };
}
