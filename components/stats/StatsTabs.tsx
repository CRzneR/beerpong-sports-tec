"use client";

import { useLocale } from "next-intl";

/*
 * --------------------------------------------------------------------------
 * | REITER FÜR DIE PROFIL-STATISTIKEN
 * --------------------------------------------------------------------------
 *
 * Übersicht / Analyse / Spiele / Erfolge. Reines kontrolliertes Bauteil: Die
 * Seite hält den gewählten Reiter und bestimmt, welche Reiter es gibt (ein
 * Reiter ohne sichtbare Karte wird weggelassen, siehe "Dashboard anpassen").
 * Texte stehen direkt hier in Deutsch/Englisch.
 * --------------------------------------------------------------------------
 */

export type StatsTabId = "overview" | "analysis" | "games" | "achievements";

const LABELS: Record<StatsTabId, { de: string; en: string }> = {
  overview: { de: "Übersicht", en: "Overview" },
  analysis: { de: "Analyse", en: "Analysis" },
  games: { de: "Spiele", en: "Games" },
  achievements: { de: "Erfolge", en: "Achievements" },
};

export function statsTabLabel(tab: StatsTabId, locale: string): string {
  return locale === "de" ? LABELS[tab].de : LABELS[tab].en;
}

export function StatsTabs({
  value,
  tabs,
  onChange,
}: {
  value: StatsTabId;
  tabs: StatsTabId[];
  onChange: (tab: StatsTabId) => void;
}) {
  const locale = useLocale();

  return (
    <div
      role="tablist"
      className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.04] p-1 md:w-fit"
    >
      {tabs.map((tab) => {
        const active = tab === value;

        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab)}
            className={`flex-1 whitespace-nowrap rounded-xl px-3 py-2 text-[11px] font-black tracking-tight transition md:flex-none md:px-6 md:text-xs ${
              active
                ? "bg-cyan-400 text-black shadow-[0_0_14px_rgba(34,211,238,0.4)]"
                : "text-white/50 hover:text-white/80"
            }`}
          >
            {statsTabLabel(tab, locale)}
          </button>
        );
      })}
    </div>
  );
}
