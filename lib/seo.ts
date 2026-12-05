import { getPathname } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

/*
|--------------------------------------------------------------------------
| SEO-HILFEN FÜR MEHRERE SPRACHEN
|--------------------------------------------------------------------------

*/

export const SITE_URL = "https://www.beerpongsportstec.de";

type PathKey = Parameters<typeof getPathname>[0]["href"];

export function localizedPath(locale: Locale, href: PathKey): string {
  return getPathname({ locale, href });
}

export function absoluteUrl(locale: Locale, href: PathKey): string {
  const path = localizedPath(locale, href);

  return path === "/" ? SITE_URL : `${SITE_URL}${path}`;
}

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
      alternateLocale: routing.locales
        .filter((code) => code !== locale)
        .map((code) => OG_LOCALE[code]),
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
