"use client";

import { GAME_MODES, type GameMode } from "@/app/[locale]/spieler/match/playerStats";
import { useTranslations } from "next-intl";

/*
 * --------------------------------------------------------------------------
 * | SPIELMODUS-FILTER FÜR DIE STATISTIKEN
 * --------------------------------------------------------------------------
 *
 * Datei: components/stats/StatsModeFilter.tsx
 *
 * Drei Schalter (Alle Spiele / 1 gegen 1 / 2 gegen 2), gleiche Optik wie der
 * Zeitraum-Filter. Der gewählte Modus liegt in SpielerPage und wird an alle
 * Profil-Karten weitergereicht. Bewusst nur ein kontrolliertes Bauteil ohne
 * eigenen Zustand.
 *
 * Die Texte stammen aus dem bestehenden Namensraum "Stats.ComebackStats"
 * (mode_all, mode_solo, mode_team, spielmodus) - es braucht keine neuen
 * Einträge in den Sprachdateien.
 * --------------------------------------------------------------------------
 */

export function StatsModeFilter({
  value,
  onChange,
}: {
  value: GameMode;
  onChange: (mode: GameMode) => void;
}) {
  const t = useTranslations("Stats.ComebackStats");

  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/30">
        {t("spielmodus")}
      </div>

      <div
        role="group"
        aria-label={t("spielmodus")}
        className="mt-3 grid grid-cols-3 gap-1 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-1 md:inline-grid md:w-auto"
      >
        {GAME_MODES.map((option) => {
          const active = option.value === value;

          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={`whitespace-nowrap rounded-xl px-1 py-2.5 text-[10px] font-black uppercase tracking-wide transition md:px-5 md:tracking-wider ${
                active
                  ? "bg-cyan-400 text-black"
                  : "text-white/45 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              {t(`mode_${option.value}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
