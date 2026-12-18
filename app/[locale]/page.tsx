import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { Navbar } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { PlatformSection } from "@/components/landing/PlatformSection";
import { RulesSection } from "@/components/landing/RulesSection";
import { CommunityStats } from "@/components/landing/CommunityStats";
import { NewsSection } from "@/components/landing/NewsSection";
import { Footer } from "@/components/landing/Footer";
import { routing, type Locale } from "@/i18n/routing";
import {
  BRAND_ALTERNATE_NAMES,
  HOME_META,
  SITE_NAME,
  SITE_URL,
  absoluteUrl,
  organizationJsonLd,
  pageAlternates,
  pageSocial,
} from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const { title, description } = HOME_META[locale as Locale];

  return {
    title: { absolute: title },
    description,
    alternates: pageAlternates(locale as Locale, "/"),
    ...pageSocial(locale as Locale, "/", title, description),
  };
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const { description } = HOME_META[locale as Locale];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      organizationJsonLd(true),
      {
        "@type": "WebSite",
        "@id": `${absoluteUrl(locale as Locale, "/")}#website`,
        url: absoluteUrl(locale as Locale, "/"),
        name: SITE_NAME,
        alternateName: BRAND_ALTERNATE_NAMES,
        description,
        inLanguage: locale === "de" ? "de-DE" : "en",
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        /* Die beiden Produkte: Google sieht so, dass die Seite aus zwei Anwendungen besteht. */
        "@type": "ItemList",
        "@id": `${absoluteUrl(locale as Locale, "/")}#products`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Pong Stats",
            url: absoluteUrl(locale as Locale, "/produkte/pong-stats"),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Pong League",
            url: absoluteUrl(locale as Locale, "/produkte/pong-league"),
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <Navbar />

      <main>
        <Hero />
        <PlatformSection />
        <RulesSection />
        <CommunityStats />
        <NewsSection />
      </main>

      <Footer />
    </>
  );
}
