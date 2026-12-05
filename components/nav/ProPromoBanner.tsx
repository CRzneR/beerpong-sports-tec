"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";

import { getProPromotionEnd, isProPromotionActive } from "@/lib/proPromotion";

/*
|--------------------------------------------------------------------------
| HINWEIS "PRO FÜR ALLE" (nur während der Aktion sichtbar)
|--------------------------------------------------------------------------
|
| Datei: components/nav/ProPromoBanner.tsx
|
| Schmale Leiste unter der Navigation von Pong Stats und Pong League.
| Wird erst im Browser angezeigt (das Datum hängt von der aktuellen
| Uhrzeit ab) und verschwindet nach dem letzten Aktionstag von selbst.
| Einstellung siehe lib/proPromotion.ts.
|
*/

export function ProPromoBanner({ app }: { app: "stats" | "league" }) {
  const locale = useLocale();
  const [end, setEnd] = useState<string | null>(null);

  useEffect(() => {
    setEnd(isProPromotionActive() ? getProPromotionEnd() : null);
  }, []);

  if (!end) {
    return null;
  }

  const english = locale === "en";

  const date = new Date(`${end}T12:00:00`).toLocaleDateString(english ? "en-GB" : "de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const accent = app === "league" ? "250, 204, 21" : "34, 211, 238";

  return (
    <div
      role="status"
      style={{
        padding: "9px 16px",
        textAlign: "center",
        fontSize: "12px",
        fontWeight: 700,
        letterSpacing: "0.02em",
        color: `rgb(${accent})`,
        background: `rgba(${accent}, 0.08)`,
        borderBottom: `1px solid rgba(${accent}, 0.2)`,
      }}
    >
      {english
        ? `All Pro features are free for signed-in users until ${date}.`
        : `Alle Pro-Funktionen sind für angemeldete Nutzer bis ${date} kostenlos.`}
    </div>
  );
}
