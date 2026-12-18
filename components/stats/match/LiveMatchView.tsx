"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";

import BeerPongTable from "@/components/stats/match/BeerPongTable";
import {
  getLastLiveSnapshot,
  subscribeLiveMatch,
  type LiveEvent,
  type LiveSnapshot,
  type LiveTeam,
} from "@/app/[locale]/spieler/match/matchLive";

/*
 * --------------------------------------------------------------------------
 * | LIVE-ANSICHT FÜR ZUSCHAUER
 * --------------------------------------------------------------------------
 *
 * Datei: components/stats/match/LiveMatchView.tsx
 *
 * Ersetzt auf allen Geräten, die NICHT das Match spielen, den alten
 * Warte-Bildschirm "Match läuft". Zeigt reine Ansicht ohne Bedienelemente:
 * Spielstand, wer am Zug ist, den Tisch mit den Bechern und die letzten
 * Würfe. Der Stand kommt vom Host-Gerät (siehe matchLive.ts).
 *
 * Texte stehen hier direkt in Deutsch und Englisch (useLocale), damit die
 * Sprachdateien unverändert bleiben.
 * --------------------------------------------------------------------------
 */

const TEXT = {
  de: {
    live: "Live",
    title: "Match läuft",
    connecting: "Verbinde mit dem Live-Stand …",
    waiting: "Warte auf das Spielgerät. Der Stand erscheint mit dem nächsten Wurf.",
    team: (team: LiveTeam) => `Team ${team}`,
    turn: (team: LiveTeam) => `Team ${team} am Zug`,
    throwOf: (current: number, total: number) => `Wurf ${current} von ${total}`,
    endphase: (team: LiveTeam) => `Endphase: Team ${team} wirft auf`,
    overtime: (count: number) => (count > 1 ? `Verlängerung ${count}` : "Verlängerung"),
    winner: (team: LiveTeam) => `Team ${team} gewinnt`,
    ticker: "Letzte Würfe",
    noEvents: "Noch keine Würfe.",
    watching: "Du schaust zu. Das Match wird auf einem anderen Gerät gespielt.",
    miss: "Daneben",
    shots: {
      single: "Treffer",
      bounce: "Aufhüpfer",
      trickshot: "Trickshot",
      extra: "Extra-Becher",
      penalty: "Strafbecher",
      knockover: "Umgeworfen",
    } as Record<string, string>,
    cups: (count: number) => (count === 1 ? "1 Becher" : `${count} Becher`),
  },
  en: {
    live: "Live",
    title: "Match in progress",
    connecting: "Connecting to the live score …",
    waiting: "Waiting for the playing device. The score appears with the next throw.",
    team: (team: LiveTeam) => `Team ${team}`,
    turn: (team: LiveTeam) => `Team ${team}'s turn`,
    throwOf: (current: number, total: number) => `Throw ${current} of ${total}`,
    endphase: (team: LiveTeam) => `Final phase: Team ${team} is throwing`,
    overtime: (count: number) => (count > 1 ? `Overtime ${count}` : "Overtime"),
    winner: (team: LiveTeam) => `Team ${team} wins`,
    ticker: "Latest throws",
    noEvents: "No throws yet.",
    watching: "You are watching. The match is played on another device.",
    miss: "Miss",
    shots: {
      single: "Hit",
      bounce: "Bounce",
      trickshot: "Trickshot",
      extra: "Bonus cup",
      penalty: "Penalty cup",
      knockover: "Knocked over",
    } as Record<string, string>,
    cups: (count: number) => (count === 1 ? "1 cup" : `${count} cups`),
  },
};

/* Nach so vielen Sekunden ohne Stand erscheint der Hinweis "Warte auf das Spielgerät". */
const WAITING_HINT_AFTER_MS = 8000;

/* Klassen stehen als volle Strings da, damit Tailwind sie beim Build nicht entfernt. */
const TEAM_TEXT: Record<LiveTeam, string> = { A: "text-blue-300", B: "text-red-300" };
const TEAM_BAR: Record<LiveTeam, string> = { A: "bg-blue-400", B: "bg-red-400" };

function Ticker({ events, copy }: { events: LiveEvent[]; copy: (typeof TEXT)["de"] }) {
  if (events.length === 0) {
    return <div className="text-xs font-semibold text-white/30">{copy.noEvents}</div>;
  }

  return (
    <ul className="space-y-1.5">
      {events.map((event, index) => {
        const label =
          event.kind === "miss" ? copy.miss : (copy.shots[event.shot ?? "single"] ?? copy.shots.single);

        return (
          <li
            key={event.id}
            className={`flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2 ${
              index === 0 ? "ring-1 ring-cyan-400/25" : ""
            }`}
          >
            <span
              className={`h-6 w-1 shrink-0 rounded-full ${
                event.kind === "hit" && event.team ? TEAM_BAR[event.team] : "bg-white/15"
              }`}
            />

            <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">{event.name}</span>

            <span
              className={`shrink-0 text-[11px] font-black uppercase tracking-wider ${
                event.kind === "hit" ? "text-emerald-300" : "text-white/40"
              }`}
            >
              {label}
              {event.kind === "hit" && event.cups > 0 ? ` · ${copy.cups(event.cups)}` : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export default function LiveMatchView({ lobbyId }: { lobbyId: string }) {
  const locale = useLocale();
  const copy = locale === "en" ? TEXT.en : TEXT.de;

  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(() => getLastLiveSnapshot(lobbyId));
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeLiveMatch(lobbyId, (next) => {
      setSnapshot(next);
      setSlow(false);
    });

    return unsubscribe;
  }, [lobbyId]);

  useEffect(() => {
    if (snapshot) {
      return;
    }

    const timer = setTimeout(() => setSlow(true), WAITING_HINT_AFTER_MS);

    return () => clearTimeout(timer);
  }, [snapshot]);

  const namesOf = (team: LiveTeam) =>
    snapshot?.players
      .filter((player) => player.team === team)
      .map((player) => player.name)
      .join(" · ") ?? "";

  return (
    <main className="min-h-screen bg-[#07090d] px-4 py-6 text-white">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-400">
            Pong Stats
          </div>

          <span className="flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-red-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400 motion-reduce:animate-none" />
            {copy.live}
          </span>
        </div>

        <h1 className="mt-3 text-lg font-black uppercase">{copy.title}</h1>

        {!snapshot ? (
          <p className="mt-3 text-sm text-white/40">{slow ? copy.waiting : copy.connecting}</p>
        ) : (
          <>
            {/* SPIELSTAND */}

            <section className="mt-4 rounded-2xl border border-white/[0.1] bg-gradient-to-r from-blue-600/20 via-[#080b16]/70 to-red-600/20 p-4">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
                <div className="min-w-0">
                  <div className={`text-[10px] font-black uppercase tracking-wider ${TEAM_TEXT.A}`}>
                    {copy.team("A")}
                  </div>
                  <div className="mt-1 text-4xl font-black">{snapshot.scoreA}</div>
                  <div className="mt-1 truncate text-[11px] font-semibold text-white/50">
                    {namesOf("A")}
                  </div>
                </div>

                <div className="text-2xl font-black text-white/40">:</div>

                <div className="min-w-0">
                  <div className={`text-[10px] font-black uppercase tracking-wider ${TEAM_TEXT.B}`}>
                    {copy.team("B")}
                  </div>
                  <div className="mt-1 text-4xl font-black">{snapshot.scoreB}</div>
                  <div className="mt-1 truncate text-[11px] font-semibold text-white/50">
                    {namesOf("B")}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-center">
                {snapshot.winner ? (
                  <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                    {copy.winner(snapshot.winner)}
                  </span>
                ) : snapshot.endphaseTeam ? (
                  <span className="rounded-full border border-yellow-400/40 bg-yellow-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-yellow-300">
                    {copy.endphase(snapshot.endphaseTeam)}
                    {snapshot.throwInfo
                      ? ` · ${copy.throwOf(snapshot.throwInfo.current, snapshot.throwInfo.total)}`
                      : ""}
                  </span>
                ) : snapshot.activeTeam ? (
                  <span
                    className={`rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wider ${
                      snapshot.activeTeam === "A"
                        ? "border-blue-400/40 bg-blue-500/15 text-blue-200"
                        : "border-red-400/40 bg-red-500/15 text-red-200"
                    }`}
                  >
                    {copy.turn(snapshot.activeTeam)}
                    {snapshot.throwInfo
                      ? ` · ${copy.throwOf(snapshot.throwInfo.current, snapshot.throwInfo.total)}`
                      : ""}
                  </span>
                ) : null}

                {snapshot.overtime > 0 && !snapshot.winner && (
                  <span className="rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white/60">
                    {copy.overtime(snapshot.overtime)}
                  </span>
                )}
              </div>
            </section>

            {/* TISCH (nur Ansicht) */}

            <section className="mx-auto mt-4 w-full max-w-[300px]">
              <BeerPongTable
                teamACups={snapshot.teamACups}
                teamBCups={snapshot.teamBCups}
                teamACupSlots={snapshot.slotsA}
                teamBCupSlots={snapshot.slotsB}
                selectable={false}
                narrow
                pendingCupIds={[...snapshot.pendingA, ...snapshot.pendingB]}
              />
            </section>

            {/* LIVE-TICKER */}

            <section className="mt-5">
              <div className="mb-2 text-[10px] font-black uppercase tracking-[0.18em] text-white/40">
                {copy.ticker}
              </div>

              <Ticker events={snapshot.events} copy={copy} />
            </section>
          </>
        )}

        <p className="mt-6 text-center text-[11px] font-semibold text-white/30">{copy.watching}</p>
      </div>
    </main>
  );
}
