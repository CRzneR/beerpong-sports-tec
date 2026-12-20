"use client";

import type { ReactNode } from "react";

import type { KoMode, KoQualifier, KoSelect } from "./tournamentLogic";

/*
 * --------------------------------------------------------------------------
 * | K.-O.-VORSCHAU (aktueller Stand)
 * --------------------------------------------------------------------------
 *
 * Steht im Reiter "K.-o.-Phase", solange die K.-o.-Phase noch nicht gestartet
 * ist und das Turnier beim Erstellen einen K.-o.-Plan bekommen hat. Sie zeigt
 * für alle (Ersteller, Teilnehmer, Zuschauer), wer nach dem aktuellen Stand der
 * Gruppenphase dabei wäre:
 *   - Kopf: der Plan als Chips und der Fortschritt der Gruppenphase
 *   - Qualifikationsstand: die Teams in Setzreihenfolge, darunter die
 *     Qualifikationslinie und die nächsten Teams, die knapp draußen sind
 *   - mögliche Paarungen (kommen als fertiger Inhalt von der Turnierseite)
 *
 * Die Berechnung (Reihenfolge, Setzung) macht die Turnierseite mit den
 * bestehenden Funktionen aus tournamentLogic.ts; hier wird nur dargestellt.
 * --------------------------------------------------------------------------
 */

type Props = {
  locale: string;
  /* ALLE Teams in Setzreihenfolge (nicht nur die Qualifizierten). */
  ranking: KoQualifier[];
  qualifierCount: number;
  select: KoSelect;
  amount: number;
  mode: KoMode;
  groupDone: number;
  groupTotal: number;
  isOwner: boolean;
  tagOf: (teamId: string) => string | null;
  /* Inhalt der Paarungs-Karte (Turnierbaum bzw. Liste der Runde 1). */
  pairings: ReactNode;
  /* Im Modus "Mit Freilos" ist der Baum breit und bekommt die volle Breite. */
  widePairings: boolean;
};

/* Wie viele Teams unter der Qualifikationslinie noch gezeigt werden. */
const NEAR_MISS_ROWS = 3;

export function KoPreview({
  locale,
  ranking,
  qualifierCount,
  select,
  amount,
  mode,
  groupDone,
  groupTotal,
  isOwner,
  tagOf,
  pairings,
  widePairings,
}: Props) {
  const de = locale === "de";
  const anyPlayed = groupDone > 0;
  const groupsFinished = groupTotal > 0 && groupDone >= groupTotal;
  const percent = groupTotal > 0 ? Math.round((groupDone / groupTotal) * 100) : 0;

  const planChip =
    select === "group"
      ? de
        ? amount === 1
          ? "Der Beste jeder Gruppe"
          : `Die ${amount} Besten jeder Gruppe`
        : amount === 1
          ? "Top team of each group"
          : `Top ${amount} of each group`
      : de
        ? `Die besten ${amount} Teams`
        : `Top ${amount} teams`;

  const modeChip =
    mode === "reseed"
      ? de
        ? "Bester gegen Schlechtesten"
        : "Best vs. worst"
      : de
        ? "Mit Freilos"
        : "With byes";

  const qualified = ranking.slice(0, qualifierCount);
  const nearMiss = ranking.slice(qualifierCount, qualifierCount + NEAR_MISS_ROWS);

  const statusText = groupsFinished
    ? isOwner
      ? de
        ? "Gruppenphase abgeschlossen. So sieht die K.-o.-Phase aus, wenn du sie jetzt startest."
        : "Group stage finished. This is how the knockout stage looks if you start it now."
      : de
        ? "Gruppenphase abgeschlossen. Die K.-o.-Phase startet, sobald der Ersteller sie startet."
        : "Group stage finished. The knockout stage starts as soon as the organizer starts it."
    : de
      ? `Vorläufig: ${groupDone} von ${groupTotal} Gruppenspielen gespielt. Der Stand ändert sich mit jedem Ergebnis.`
      : `Preliminary: ${groupDone} of ${groupTotal} group matches played. The standings change with every result.`;

  const renderRow = (entry: KoQualifier, index: number, out: boolean) => {
    const { standing } = entry;
    const diff = standing.scoredTotal - standing.concededTotal;
    const diffText = `${diff > 0 ? "+" : diff < 0 ? "−" : "±"}${Math.abs(diff)}`;
    const record = de
      ? `${standing.wins} S ${standing.draws > 0 ? `${standing.draws} U ` : ""}${standing.losses} N`
      : `${standing.wins} W ${standing.draws > 0 ? `${standing.draws} D ` : ""}${standing.losses} L`;
    const leads = !out && index === 0 && anyPlayed;

    return (
      <li
        key={entry.team.id}
        className={`mt-2 flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5 ${out ? "opacity-50" : ""}`}
      >
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
            out ? "bg-white/[0.07] text-white/50" : "bg-yellow-400/15 text-yellow-400"
          }`}
        >
          {index + 1}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-black text-white">{entry.team.name}</span>

            {leads && (
              <span className="shrink-0 rounded-md bg-yellow-400 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-black">
                {de ? "führt" : "leading"}
              </span>
            )}
          </span>

          <span className="block truncate text-[11px] font-bold text-white/40">{tagOf(entry.team.id) ?? ""}</span>
        </span>

        <span className="shrink-0 text-right">
          <span className="block text-sm font-black text-white">
            {standing.points} {de ? "Pkt" : "pts"}
          </span>

          <span className="block text-[11px] font-bold text-white/45">
            {diffText} · {record}
          </span>
        </span>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-yellow-400/30 bg-gradient-to-br from-yellow-400/[0.06] to-white/[0.015] p-5">
        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-yellow-400">
          {de ? "Vorschau · aktueller Stand" : "Preview · current standings"}
        </div>

        <h2 className="mt-1.5 text-lg font-black text-white">
          {de ? "So wäre die K.-o.-Phase heute besetzt" : "This is who would be in the knockout stage today"}
        </h2>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {[planChip, de ? `${qualifierCount} Teams` : `${qualifierCount} teams`, modeChip].map((chip) => (
            <span
              key={chip}
              className="rounded-full border border-yellow-400/30 bg-yellow-400/[0.07] px-2.5 py-1 text-[11px] font-extrabold text-yellow-200"
            >
              {chip}
            </span>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3 text-[13px] font-bold text-white/65">
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-yellow-400 shadow-[0_0_10px_rgba(250,204,21,0.8)]"
          />
          <span>{statusText}</span>
        </div>

        <div
          className="mt-3 h-[7px] overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="h-full rounded-full bg-gradient-to-r from-yellow-400 to-yellow-200" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className={widePairings ? "space-y-4" : "grid gap-4 lg:grid-cols-[1.15fr_1fr] lg:items-start"}>
        <div className="rounded-3xl border border-white/10 bg-white/[0.025] p-5">
          <div className="text-[10px] font-black uppercase tracking-wider text-white/40">
            {de ? "Qualifikationsstand" : "Qualification standings"}
          </div>

          <ol>{qualified.map((entry, index) => renderRow(entry, index, false))}</ol>

          {nearMiss.length > 0 && (
            <>
              <div className="my-4 flex items-center gap-2.5 text-[10px] font-black uppercase tracking-[0.12em] text-yellow-400/80">
                <span className="flex-1 border-t-2 border-dashed border-yellow-400/45" />
                {de ? "Qualifikationslinie" : "Cut-off line"}
                <span className="flex-1 border-t-2 border-dashed border-yellow-400/45" />
              </div>

              <ol>{nearMiss.map((entry, index) => renderRow(entry, qualifierCount + index, true))}</ol>
            </>
          )}
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/[0.025] p-5">
          <div className="text-[10px] font-black uppercase tracking-wider text-white/40">
            {de ? "Mögliche Paarungen" : "Possible pairings"}
          </div>

          <div className="mt-3">{pairings}</div>

          <p className="mt-3 text-[11.5px] font-semibold leading-relaxed text-white/35">
            {de
              ? "Nach dem Start wird der Baum fest und die Paarungen sind verbindlich."
              : "Once started, the bracket is fixed and the pairings are final."}
          </p>
        </div>
      </div>
    </div>
  );
}
