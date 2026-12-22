import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { DELETE_TEXTS } from "@/components/account/deleteAccountTexts";
import { DeleteRequestForm } from "@/components/account/DeleteRequestForm";
import { Footer } from "@/components/landing/Footer";
import { Navbar } from "@/components/landing/Navbar";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { pageAlternates, pageSocial } from "@/lib/seo";

/*
 * Route: /konto-loeschen (Deutsch) und /en/delete-account (Englisch)
 * Datei: app/[locale]/konto-loeschen/page.tsx
 *
 * Öffentliche Seite OHNE Login: Konto und Daten löschen. Diese Adresse
 * trägst du im Google Play Store ein (Play Console -> App-Inhalte ->
 * Datensicherheit -> "Link zum Löschen des Kontos").
 *
 * Texte: components/account/deleteAccountTexts.ts
 * Ablauf: E-Mail eingeben -> Bestätigungslink -> /konto-loeschen/bestaetigen
 */

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/konto-loeschen">): Promise<Metadata> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  const t = DELETE_TEXTS[locale === "en" ? "en" : "de"];

  return {
    title: { absolute: t.metaTitle },
    description: t.metaDescription,
    alternates: pageAlternates(locale as Locale, "/konto-loeschen"),
    ...pageSocial(locale as Locale, "/konto-loeschen", t.metaTitle, t.metaDescription),
  };
}

export default async function DeleteAccountPage({ params }: PageProps<"/[locale]/konto-loeschen">) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const t = DELETE_TEXTS[locale === "en" ? "en" : "de"];

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#050708] px-5 py-10 text-white sm:px-6 lg:px-8 lg:py-14">
        <div className="mx-auto max-w-3xl">
          <Link
            href="/"
            className="group mb-8 inline-flex items-center gap-2 text-xs font-semibold text-white/30 transition hover:text-white"
          >
            <span aria-hidden="true" className="transition-transform group-hover:-translate-x-1">
              ←
            </span>
            {t.back}
          </Link>

          <div className="text-[9px] font-black uppercase tracking-[0.2em] text-emerald-400">{t.eyebrow}</div>
          <h1 className="mt-1 text-2xl font-black uppercase tracking-tight text-white sm:text-3xl">{t.title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/60">{t.lead}</p>

          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {t.steps.map((step, index) => (
              <li key={step.title}>
                <div className="flex h-7 w-7 items-center justify-center rounded-full border border-emerald-400/40 bg-emerald-400/[0.12] text-xs font-black text-emerald-300">
                  {index + 1}
                </div>
                <div className="mt-3 text-sm font-bold text-white">{step.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-white/50">{step.text}</p>
              </li>
            ))}
          </ol>

          <div className="mt-8">
            <DeleteRequestForm />
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <section className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-5">
              <h2 className="text-xs font-black uppercase tracking-wider text-white">{t.deletedTitle}</h2>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-white/70">
                {t.deletedItems.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-400" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-5">
              <h2 className="text-xs font-black uppercase tracking-wider text-white">{t.keptTitle}</h2>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-white/70">
                {t.keptItems.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <p className="mt-6 text-xs leading-relaxed text-white/40">{t.guestNote}</p>

          <section className="mt-8 rounded-3xl border border-white/[0.08] bg-white/[0.02] p-5">
            <h2 className="text-xs font-black uppercase tracking-wider text-white">{t.helpTitle}</h2>
            <p className="mt-2 text-xs leading-relaxed text-white/60">{t.helpText}</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs font-bold text-emerald-300">
              <Link href="/kontakt" className="transition hover:text-emerald-200">
                {t.contact}
              </Link>
              <Link href="/datenschutz" className="transition hover:text-emerald-200">
                {t.privacy}
              </Link>
              <Link href="/impressum" className="transition hover:text-emerald-200">
                {t.legal}
              </Link>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
