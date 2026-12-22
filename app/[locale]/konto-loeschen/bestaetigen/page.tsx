import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { DELETE_TEXTS } from "@/components/account/deleteAccountTexts";
import { DeleteConfirm } from "@/components/account/DeleteConfirm";
import { Footer } from "@/components/landing/Footer";
import { Navbar } from "@/components/landing/Navbar";
import { routing } from "@/i18n/routing";

/*
 * Route: /konto-loeschen/bestaetigen (Deutsch) und /en/delete-account/confirm (Englisch)
 * Datei: app/[locale]/konto-loeschen/bestaetigen/page.tsx
 *
 * Letzter Schritt nach dem Klick auf den Link aus der E-Mail. Persönlich und
 * ohne Suchwert, deshalb noindex.
 */

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/konto-loeschen/bestaetigen">): Promise<Metadata> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    return {};
  }

  return {
    title: { absolute: DELETE_TEXTS[locale === "en" ? "en" : "de"].confirm.metaTitle },
    robots: { index: false, follow: false },
  };
}

export default async function DeleteConfirmPage({
  params,
}: PageProps<"/[locale]/konto-loeschen/bestaetigen">) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  const t = DELETE_TEXTS[locale === "en" ? "en" : "de"].confirm;

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#050708] px-5 py-10 text-white sm:px-6 lg:px-8 lg:py-14">
        <div className="mx-auto max-w-lg">
          <div className="text-[9px] font-black uppercase tracking-[0.2em] text-red-400">{t.eyebrow}</div>
          <h1 className="mt-1 text-2xl font-black uppercase tracking-tight text-white sm:text-3xl">{t.title}</h1>

          <div className="mt-6">
            <DeleteConfirm />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
