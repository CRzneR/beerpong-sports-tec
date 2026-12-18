"use client";

import type { ReactNode } from "react";

import { ChevronIcon } from "@/components/stats/statsIcons";

/*
 * --------------------------------------------------------------------------
 * | AUFKLAPPBARE KARTE FÜR DEN REITER "ANALYSE"
 * --------------------------------------------------------------------------
 *
 * Kopfzeile mit Icon, Titel und einer Kernaussage (z. B. "Bestes Matchup:
 * Max · 5 : 1"). Erst beim Aufklappen wird die eigentliche Karte (children)
 * eingehängt und lädt ihre Daten. Die bestehenden Karten bleiben unverändert.
 * --------------------------------------------------------------------------
 */

export function AnalysisCard({
  icon,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  icon: ReactNode;
  title: string;
  /** Kernaussage unter dem Titel; leer, solange sie noch lädt oder es keine Daten gibt. */
  summary?: string | null;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition sm:px-5 ${
          open
            ? "border-cyan-400/25 bg-white/[0.04]"
            : "border-white/[0.08] bg-white/[0.025] hover:border-white/[0.16] hover:bg-white/[0.04]"
        }`}
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-white/55">
          {icon}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block text-sm font-black tracking-tight text-white">{title}</span>

          {summary ? (
            <span className="mt-0.5 block truncate text-xs font-semibold text-white/45">{summary}</span>
          ) : null}
        </span>

        <span className="shrink-0 text-white/40">
          <ChevronIcon open={open} />
        </span>
      </button>

      {open ? <div className="mt-3">{children}</div> : null}
    </div>
  );
}
