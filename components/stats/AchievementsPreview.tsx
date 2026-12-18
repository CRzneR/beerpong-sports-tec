"use client";

import { useLocale } from "next-intl";

import { PanelTitle } from "@/components/stats/PanelCard";
import { useAchievements } from "@/components/stats/useAchievements";

/*
 * --------------------------------------------------------------------------
 * | ERFOLGE-VORSCHAU (REITER ÜBERSICHT)
 * --------------------------------------------------------------------------
 *
 * Nur der Fortschritt ("12 von 20") mit Balken. Das geheime Achievement
 * zählt erst, wenn es aufgedeckt ist. Die vollständige Liste liegt auf dem
 * Reiter "Erfolge".
 * --------------------------------------------------------------------------
 */

export function AchievementsPreview({ onOpenAll }: { onOpenAll: () => void }) {
  const de = useLocale() === "de";
  const { achievements, loading, loggedIn, error } = useAchievements();

  const visible = (achievements ?? []).filter((item) => !item.hidden);
  const done = visible.filter((item) => item.unlocked).length;
  const total = visible.length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  let body;

  if (loading) {
    body = <div className="py-8 text-center text-sm font-bold text-white/40">{de ? "Lade …" : "Loading …"}</div>;
  } else if (!loggedIn) {
    body = (
      <div className="py-8 text-center text-sm font-bold text-white/50">
        {de ? "Melde dich an, um deine Achievements zu sehen." : "Sign in to see your achievements."}
      </div>
    );
  } else if (error || !achievements) {
    body = (
      <div className="py-8 text-center text-sm font-bold text-red-400/80">
        {error ?? (de ? "Achievements konnten nicht geladen werden." : "Achievements could not be loaded.")}
      </div>
    );
  } else {
    body = (
      <div className="mt-6">
        <div className="flex items-end gap-2">
          <span className="text-4xl font-black leading-none text-white">{done}</span>
          <span className="pb-0.5 text-sm font-bold text-white/40">
            {de ? `von ${total} freigeschaltet` : `of ${total} unlocked`}
          </span>
        </div>

        <div
          className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
        >
          <div className="h-full rounded-full bg-cyan-400" style={{ width: `${percent}%` }} />
        </div>

        <div className="mt-2 text-[11px] font-semibold text-white/35">{percent} %</div>
      </div>
    );
  }

  return (
    <section className="flex h-full flex-col rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5 sm:p-7">
      <PanelTitle
        action={
          <button
            type="button"
            onClick={onOpenAll}
            className="shrink-0 text-[10px] font-black uppercase tracking-wider text-cyan-300 transition hover:text-cyan-200"
          >
            {de ? "Alle →" : "All →"}
          </button>
        }
      >
        {de ? "Erfolge" : "Achievements"}
      </PanelTitle>

      {body}
    </section>
  );
}
