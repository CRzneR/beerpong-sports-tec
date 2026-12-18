"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Link, usePathname } from "@/i18n/navigation";

/*
 * usePathname aus @/i18n/navigation liefert den internen Pfad OHNE Sprache
 * ("/produkte/pong-stats" auch unter /en/products/pong-stats) - die Aktiv-Erkennung bleibt
 * deshalb in beiden Sprachen gleich.
 */

const navItems = [
  { key: "home", href: "/" },
  { key: "playerStats", href: "/produkte/pong-stats" },
  { key: "news", href: "/news" },
  { key: "contact", href: "/kontakt" },
  { key: "about", href: "/about" },
] as const;

/* Startseite nur bei exakt "/", alle anderen auch bei Unterseiten (z. B. /news/mein-beitrag) */
function isActive(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/*
|--------------------------------------------------------------------------
| MOBILE MENÜ (Burger mit zwei Strichen)
|--------------------------------------------------------------------------
|
| Ab md steht die normale Leiste da. Darunter (Handy) gibt es nur Logo und
| den Burger-Knopf. Das Menü dahinter enthält:
|   - Direktzugänge zu Pong Stats und Pong League (die Anwendungen selbst)
|   - Login
|   - Sprache
|
| Es schließt per Klick auf einen Link, per Klick daneben, mit Escape und
| beim Seitenwechsel. Die Texte stehen hier, damit keine messages-Dateien
| angefasst werden müssen.
*/

const MENU_TEXT = {
  de: {
    open: "Menü öffnen",
    close: "Menü schließen",
    menuLabel: "Menü",
    apps: "Direkt zu den Anwendungen",
    statsHint: "Matches erfassen, Statistiken",
    leagueHint: "Turniere und Ligen",
    language: "Sprache",
  },
  en: {
    open: "Open menu",
    close: "Close menu",
    menuLabel: "Menu",
    apps: "Go straight to the apps",
    statsHint: "Track matches, statistics",
    leagueHint: "Tournaments and leagues",
    language: "Language",
  },
} as const;

export function Navbar() {
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations("Nav");
  const text = locale === "en" ? MENU_TEXT.en : MENU_TEXT.de;

  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  /* Beim Seiten- oder Sprachwechsel schließen. */
  useEffect(() => {
    setOpen(false);
  }, [pathname, locale]);

  /* Offen: Escape und Klick außerhalb schließen das Menü. */
  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <header
      ref={headerRef}
      className="fixed top-0 left-0 z-50 w-full border-b border-white/10 bg-black/60 backdrop-blur-xl"
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-400/10">
            <img
              src="/images/icons/LogoBST.png"
              alt={t("logoAlt")}
              className="h-full w-full object-contain"
            />
          </div>

          <div className="leading-none">
            <div className="text-sm font-black tracking-wider text-white">BEERPONG</div>

            <div className="mt-1 text-[10px] font-medium tracking-[0.25em] text-emerald-400">
              SPORTS TEC
            </div>
          </div>
        </Link>

        {/* Navigation (ab md) */}
        <nav aria-label={t("mainNavigation")} className="hidden items-center gap-8 md:flex">
          {navItems.map((item) => {
            const active = isActive(item.href, pathname);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`text-sm font-medium transition ${
                  active ? "text-emerald-400" : "text-white/60 hover:text-white"
                }`}
              >
                {t(item.key)}
              </Link>
            );
          })}
        </nav>

        {/* Actions (ab md) */}
        <div className="hidden items-center gap-3 md:flex">
          <LanguageSwitcher />

          <Link
            href="/login"
            className="rounded-full bg-emerald-400 px-5 py-2.5 text-sm font-bold text-black transition hover:bg-emerald-300"
          >
            {t("login")}
          </Link>
        </div>

        {/* Burger (nur Handy): zwei Striche, im offenen Zustand ein X */}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? text.close : text.open}
          className="relative flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white transition hover:bg-white/10 md:hidden"
        >
          <span
            aria-hidden="true"
            className={`absolute left-1/2 top-1/2 block h-0.5 w-5 -translate-x-1/2 rounded-full bg-current transition-transform duration-200 ease-out motion-reduce:transition-none ${
              open ? "translate-y-[-1px] rotate-45" : "-translate-y-[4px]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute left-1/2 top-1/2 block h-0.5 w-5 -translate-x-1/2 rounded-full bg-current transition-transform duration-200 ease-out motion-reduce:transition-none ${
              open ? "translate-y-[-1px] -rotate-45" : "translate-y-[2px]"
            }`}
          />
        </button>
      </div>

      {/* Menü (nur Handy) */}
      {open && (
        <div
          id="mobile-menu"
          role="dialog"
          aria-label={text.menuLabel}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) {
              setOpen(false);
            }
          }}
          className="absolute left-0 top-full max-h-[calc(100dvh-5rem)] w-full overflow-y-auto border-b border-white/10 bg-black/95 px-4 pb-6 pt-5 backdrop-blur-xl sm:px-6 md:hidden"
        >
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">
            {text.apps}
          </div>

          <div className="mt-3 grid gap-3">
            <Link
              href="/spieler"
              className="flex items-center justify-between gap-3 rounded-2xl border border-cyan-400/30 bg-cyan-400/[0.08] px-5 py-4 transition hover:bg-cyan-400/[0.14]"
            >
              <span>
                <span className="block text-base font-black uppercase tracking-wide text-cyan-300">
                  Pong Stats
                </span>
                <span className="mt-0.5 block text-xs font-semibold text-white/50">
                  {text.statsHint}
                </span>
              </span>

              <span aria-hidden="true" className="text-lg font-black text-cyan-300">
                →
              </span>
            </Link>

            <Link
              href="/turniere"
              className="flex items-center justify-between gap-3 rounded-2xl border border-yellow-400/30 bg-yellow-400/[0.08] px-5 py-4 transition hover:bg-yellow-400/[0.14]"
            >
              <span>
                <span className="block text-base font-black uppercase tracking-wide text-yellow-300">
                  Pong League
                </span>
                <span className="mt-0.5 block text-xs font-semibold text-white/50">
                  {text.leagueHint}
                </span>
              </span>

              <span aria-hidden="true" className="text-lg font-black text-yellow-300">
                →
              </span>
            </Link>
          </div>

          <Link
            href="/login"
            className="mt-5 block rounded-full bg-emerald-400 px-5 py-3.5 text-center text-sm font-bold text-black transition hover:bg-emerald-300"
          >
            {t("login")}
          </Link>

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/10 pt-5">
            <span className="text-xs font-bold uppercase tracking-[0.15em] text-white/40">
              {text.language}
            </span>

            <LanguageSwitcher />
          </div>
        </div>
      )}
    </header>
  );
}
