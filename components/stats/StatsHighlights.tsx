"use client";

import type { ReactNode } from "react";
import { useLocale } from "next-intl";

import { PanelTitle } from "@/components/stats/PanelCard";
import { TargetIcon, TrendIcon, UsersIcon } from "@/components/stats/statsIcons";
import {
  formationLabel,
  getBestCup,
  getBestMatchup,
  type StatsHighlightsData,
} from "@/components/stats/statsHighlights";

/*
 * --------------------------------------------------------------------------
 * | "AUF EINEN BLICK" (REITER ÜBERSICHT)
 * --------------------------------------------------------------------------
 *
 * Drei Kernaussagen und die Form der letzten Spiele. Alles stammt aus den
 * vorhandenen Auswertungen (siehe statsHighlights.ts), nichts wird neu
 * gespeichert. "Analyse" wechselt auf den gleichnamigen Reiter.
 * --------------------------------------------------------------------------
 */

function Row({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-white/55">
        {icon}
      </span>

      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-white/40">{label}</div>
        <div className="truncate text-sm font-black text-white">{value}</div>
      </div>

      {hint ? <div className="shrink-0 text-[11px] font-bold text-white/40">{hint}</div> : null}
    </div>
  );
}

export function StatsHighlights({
  data,
  loading,
  onOpenAnalysis,
}: {
  data: StatsHighlightsData | null;
  loading: boolean;
  onOpenAnalysis: () => void;
}) {
  const de = useLocale() === "de";

  const bestCup = getBestCup(data?.cup, de);
  const bestMatchup = getBestMatchup(data?.matchups);
  const detail = data?.detail ?? null;
  const form = (detail?.recentForm ?? []).slice(-5);

  const rows: ReactNode[] = [];

  if (bestCup) {
    rows.push(
      <Row
        key="cup"
        icon={<TargetIcon />}
        label={de ? "Meiste Treffer" : "Most hits"}
        value={`${bestCup.location} · ${bestCup.share} %`}
        hint={formationLabel(bestCup.formation, de)}
      />,
    );
  }

  if (bestMatchup) {
    rows.push(
      <Row
        key="matchup"
        icon={<UsersIcon />}
        label={de ? "Bestes Matchup" : "Best matchup"}
        value={de ? `gegen ${bestMatchup.name}` : `vs ${bestMatchup.name}`}
        hint={`${bestMatchup.wins} : ${bestMatchup.losses}`}
      />,
    );
  }

  if (detail && detail.longestHitStreak > 0) {
    rows.push(
      <Row
        key="streak"
        icon={<TrendIcon />}
        label={de ? "Längste Treffer-Serie" : "Longest hit streak"}
        value={de ? `${detail.longestHitStreak} Treffer in Folge` : `${detail.longestHitStreak} hits in a row`}
        hint={
          detail.longestWinStreak > 0
            ? de
              ? `${detail.longestWinStreak} Siege`
              : `${detail.longestWinStreak} wins`
            : undefined
        }
      />,
    );
  }

  let body: ReactNode;

  if (!data && loading) {
    body = <div className="py-8 text-center text-sm font-bold text-white/40">{de ? "Lade …" : "Loading …"}</div>;
  } else if (rows.length === 0 && form.length === 0) {
    body = (
      <div className="py-8 text-center text-sm font-bold text-white/40">
        {de ? "Noch zu wenige Spiele für Kernaussagen." : "Not enough matches for highlights yet."}
      </div>
    );
  } else {
    body = (
      <div className="mt-5 grid gap-2.5">
        {rows}

        {form.length > 0 ? (
          <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/40">
              {de ? "Form (letzte Spiele)" : "Form (recent matches)"}
            </div>

            <div className="flex gap-1.5">
              {form.map((result, index) => (
                <span
                  key={index}
                  className={`flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-black ${
                    result === "S"
                      ? "bg-emerald-400/15 text-emerald-300"
                      : "bg-red-400/15 text-red-300"
                  }`}
                >
                  {result === "S" ? (de ? "S" : "W") : de ? "N" : "L"}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <section className="flex h-full flex-col rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5 sm:p-7">
      <PanelTitle
        action={
          <button
            type="button"
            onClick={onOpenAnalysis}
            className="shrink-0 text-[10px] font-black uppercase tracking-wider text-cyan-300 transition hover:text-cyan-200"
          >
            {de ? "Analyse →" : "Analysis →"}
          </button>
        }
      >
        {de ? "Auf einen Blick" : "At a glance"}
      </PanelTitle>

      {body}
    </section>
  );
}
