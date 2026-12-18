"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import {
  GAME_MODES,
  STATS_RANGES,
  type GameMode,
  type StatsRange,
} from "@/app/[locale]/spieler/match/playerStats";

/*
 * --------------------------------------------------------------------------
 * | EIN FILTER-KNOPF FÜR ZEITRAUM UND SPIELART
 * --------------------------------------------------------------------------
 *
 * Ersetzt die beiden Leisten (Zeitraum, Spielmodus). Der Knopf sitzt neben
 * den Reitern und öffnet ein Panel mit beiden Gruppen:
 *   - Handy (unter md): Panel von unten mit abgedunkeltem Hintergrund und
 *     "Fertig"-Knopf
 *   - Desktop (ab md): kleines Dropdown unter dem Knopf, schließt per Klick
 *     daneben
 * Ist ein Filter aktiv, bekommt der Knopf einen Punkt, und StatsFilterChip
 * zeigt die Auswahl kurz an (mit ✕ zum Zurücksetzen).
 *
 * Reine kontrollierte Bauteile: Zeitraum und Modus liegen weiter in
 * SpielerPage. Die Texte der Optionen stammen aus den bestehenden
 * Namensräumen "Stats.StatsRangeFilter" und "Stats.ComebackStats"; nur
 * "Filter", "Zurücksetzen" und "Fertig" stehen direkt hier (DE/EN).
 *
 * Das Panel nutzt eigenes CSS statt Tailwind-Klassenwechsel, damit es bei
 * jedem Build gleich aussieht.
 * --------------------------------------------------------------------------
 */

const FILTER_CSS = `
.sf-wrap{position:relative}
.sf-overlay{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.6)}
.sf-panel{position:fixed;left:0;right:0;bottom:0;z-index:51;max-height:85dvh;overflow-y:auto;box-sizing:border-box;padding:20px 20px max(24px,env(safe-area-inset-bottom));border:1px solid rgba(255,255,255,.12);border-bottom:0;border-radius:24px 24px 0 0;background:#0c0f16;color:#fff}
.sf-done{display:block}
@media (min-width:768px){
  .sf-overlay{background:transparent}
  .sf-panel{position:absolute;left:auto;right:0;bottom:auto;top:calc(100% + 8px);width:330px;max-height:none;padding:16px;border:1px solid rgba(255,255,255,.12);border-radius:16px;box-shadow:0 20px 50px rgba(0,0,0,.55)}
  .sf-done{display:none}
}
`;

function SlidersIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M3 6h9M15 6h2M3 14h2M8 14h9" />
      <circle cx="13.5" cy="6" r="1.8" />
      <circle cx="6.5" cy="14" r="1.8" />
    </svg>
  );
}

function Option({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full px-3.5 py-2 text-xs font-bold transition ${
        active
          ? "bg-cyan-400 text-black"
          : "border border-white/[0.12] bg-white/[0.05] text-white/70 hover:bg-white/[0.1] hover:text-white"
      }`}
    >
      {label}
    </button>
  );
}

export function StatsFilterButton({
  range,
  mode,
  onRangeChange,
  onModeChange,
}: {
  range: StatsRange;
  mode: GameMode;
  onRangeChange: (range: StatsRange) => void;
  onModeChange: (mode: GameMode) => void;
}) {
  const de = useLocale() === "de";
  const tr = useTranslations("Stats.StatsRangeFilter");
  const tm = useTranslations("Stats.ComebackStats");

  const [open, setOpen] = useState(false);
  const active = range !== "all" || mode !== "all";

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const reset = () => {
    onRangeChange("all");
    onModeChange("all");
  };

  return (
    <div className="sf-wrap">
      <style>{FILTER_CSS}</style>

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={de ? "Filter" : "Filter"}
        className={`relative flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
          active
            ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-300"
            : "border-white/10 bg-white/[0.04] text-white/60 hover:text-white"
        }`}
      >
        <SlidersIcon />

        {active ? (
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-cyan-400 ring-2 ring-[#050708]" />
        ) : null}
      </button>

      {open ? (
        <>
          <div className="sf-overlay" onClick={() => setOpen(false)} aria-hidden="true" />

          <div role="dialog" aria-label="Filter" className="sf-panel">
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm font-black text-white">Filter</div>

              <button
                type="button"
                onClick={reset}
                disabled={!active}
                className="text-[10px] font-black uppercase tracking-wider text-white/50 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {de ? "Zurücksetzen" : "Reset"}
              </button>
            </div>

            <div className="mt-4 text-[10px] font-bold uppercase tracking-wider text-white/40">
              {tr("zeitraum")}
            </div>

            <div role="group" aria-label={tr("zeitraumDerStatistiken")} className="mt-2 flex flex-wrap gap-2">
              {STATS_RANGES.map((option) => (
                <Option
                  key={option.value}
                  label={tr(`range_${option.value}`)}
                  active={option.value === range}
                  onClick={() => onRangeChange(option.value)}
                />
              ))}
            </div>

            <div className="mt-4 text-[10px] font-bold uppercase tracking-wider text-white/40">
              {tm("spielmodus")}
            </div>

            <div role="group" aria-label={tm("spielmodus")} className="mt-2 flex flex-wrap gap-2">
              {GAME_MODES.map((option) => (
                <Option
                  key={option.value}
                  label={tm(`mode_${option.value}`)}
                  active={option.value === mode}
                  onClick={() => onModeChange(option.value)}
                />
              ))}
            </div>

            <div className="mt-3 text-[10px] font-semibold leading-relaxed text-white/30">
              {de ? "Gilt für Übersicht und Analyse." : "Applies to Overview and Analysis."}
              {active ? ` ${tr("ranglisteUndAchievementsZeigen")}` : ""}
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="sf-done mt-4 w-full rounded-xl bg-cyan-400 py-3 text-xs font-black text-black transition hover:bg-cyan-300"
            >
              {de ? "Fertig" : "Done"}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

/* Kleiner Chip mit der aktiven Auswahl; ✕ setzt beide Filter zurück. Ohne aktiven Filter nichts. */
export function StatsFilterChip({
  range,
  mode,
  onReset,
}: {
  range: StatsRange;
  mode: GameMode;
  onReset: () => void;
}) {
  const de = useLocale() === "de";
  const tr = useTranslations("Stats.StatsRangeFilter");
  const tm = useTranslations("Stats.ComebackStats");

  const parts: string[] = [];

  if (range !== "all") {
    parts.push(tr(`range_${range}`));
  }

  if (mode !== "all") {
    parts.push(tm(`mode_${mode}`));
  }

  if (parts.length === 0) {
    return null;
  }

  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/[0.07] py-1.5 pl-3 pr-2 text-[11px] font-bold text-cyan-200">
      <span className="truncate">{parts.join(" · ")}</span>

      <button
        type="button"
        onClick={onReset}
        aria-label={de ? "Filter zurücksetzen" : "Reset filter"}
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-cyan-200/70 transition hover:bg-cyan-400/20 hover:text-cyan-100"
      >
        <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="m3 3 6 6M9 3 3 9" />
        </svg>
      </button>
    </span>
  );
}
