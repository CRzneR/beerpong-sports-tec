"use client";

import { useEffect, useState } from "react";

import { getOwnProfile } from "@/app/[locale]/spieler/match/playerProfiles";
import {
  getPlayerComebackStats,
  getPlayerCupPositionStats,
  getPlayerDetailStats,
  getPlayerMatchupStats,
  getPlayerOverallStats,
  type ComebackStats,
  type CupPositionStats,
  type GameMode,
  type MatchupRecord,
  type PlayerDetailStats,
  type PlayerMatchupStats,
  type PlayerOverallStats,
  type StatsRange,
} from "@/app/[locale]/spieler/match/playerStats";

/*
 * --------------------------------------------------------------------------
 * | KERNAUSSAGEN FÜR DIE STATISTIK-SEITE
 * --------------------------------------------------------------------------
 *
 * Lädt einmal pro Zeitraum/Modus die fertigen Auswertungen (dieselben
 * Funktionen wie die Karten selbst) und leitet daraus kurze Aussagen ab:
 * "Bestes Matchup", "Meiste Treffer", "Längste Serie" ... Die Seite ruft den
 * Hook einmal auf und reicht das Ergebnis an Übersicht und Analyse weiter,
 * beim Reiterwechsel wird also nichts neu geladen.
 *
 * Es wird nichts Neues berechnet oder gespeichert, nur vorhandene Werte
 * gelesen. Schlägt eine einzelne Auswertung fehl, fehlt nur ihre Aussage.
 * --------------------------------------------------------------------------
 */

export type StatsHighlightsData = {
  cup: CupPositionStats | null;
  matchups: PlayerMatchupStats | null;
  detail: PlayerDetailStats | null;
  comeback: ComebackStats | null;
  overall: PlayerOverallStats | null;
};

export function useStatsHighlights(range: StatsRange, mode: GameMode, enabled: boolean) {
  const [data, setData] = useState<StatsHighlightsData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);

      try {
        const profile = await getOwnProfile();

        if (!profile) {
          if (!cancelled) {
            setData(null);
          }

          return;
        }

        const quiet = <T,>(promise: Promise<T>): Promise<T | null> =>
          promise.catch((err) => {
            console.error("Fehler beim Laden einer Kernaussage:", err);

            return null;
          });

        const [cup, matchups, detail, comeback, overall] = await Promise.all([
          quiet(getPlayerCupPositionStats(profile.id, range, mode)),
          quiet(getPlayerMatchupStats(profile.id, range, mode)),
          quiet(getPlayerDetailStats(profile.id, range, mode)),
          quiet(getPlayerComebackStats(profile.id, range, mode)),
          quiet(getPlayerOverallStats(profile.id, range, mode)),
        ]);

        if (!cancelled) {
          setData({ cup, matchups, detail, comeback, overall });
        }
      } catch (err) {
        console.error("Fehler beim Laden der Kernaussagen:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [range, mode, enabled]);

  return { data, loading };
}

/*
 * --------------------------------------------------------------------------
 * | BECHER: WO SITZEN DIE MEISTEN TREFFER?
 * --------------------------------------------------------------------------
 *
 * Gleiche Platzreihenfolge wie die Karte "Treffer nach Becherposition"
 * (CupPositionStats): counts[i] gehört zu POSITIONS[Formation][i]. Statt einer
 * Becher-Nummer, die es im Spiel nicht gibt, wird die Lage beschrieben
 * ("hintere Reihe links").
 * --------------------------------------------------------------------------
 */

type Formation = "ten" | "six" | "three";

const POSITIONS: Record<Formation, { x: number; y: number }[]> = {
  ten: [
    { x: 12.5, y: 15 },
    { x: 37.5, y: 15 },
    { x: 62.5, y: 15 },
    { x: 87.5, y: 15 },
    { x: 25, y: 39 },
    { x: 50, y: 39 },
    { x: 75, y: 39 },
    { x: 37.5, y: 63 },
    { x: 62.5, y: 63 },
    { x: 50, y: 85 },
  ],
  six: [
    { x: 25, y: 15 },
    { x: 50, y: 15 },
    { x: 75, y: 15 },
    { x: 37.5, y: 50 },
    { x: 62.5, y: 50 },
    { x: 50, y: 85 },
  ],
  three: [
    { x: 37.5, y: 15 },
    { x: 62.5, y: 15 },
    { x: 50, y: 85 },
  ],
};

const FORMATIONS: Formation[] = ["ten", "six", "three"];

function cupLocation(formation: Formation, index: number, de: boolean): string {
  const slots = POSITIONS[formation];
  const slot = slots[index];

  if (slot.y >= 80) {
    return de ? "Spitze" : "tip";
  }

  const rows = Array.from(new Set(slots.filter((s) => s.y < 80).map((s) => s.y))).sort((a, b) => a - b);
  const rowIndex = rows.indexOf(slot.y);

  let row: string;

  if (rowIndex === 0) {
    row = de ? "hintere Reihe" : "back row";
  } else if (rowIndex === rows.length - 1) {
    row = de ? "vordere Reihe" : "front row";
  } else {
    row = de ? "mittlere Reihe" : "middle row";
  }

  const sameRow = slots.filter((s) => s.y === slot.y).sort((a, b) => a.x - b.x);
  const position = sameRow.findIndex((s) => s.x === slot.x);

  const sides: Record<number, { de: string; en: string }[]> = {
    2: [
      { de: "links", en: "left" },
      { de: "rechts", en: "right" },
    ],
    3: [
      { de: "links", en: "left" },
      { de: "Mitte", en: "centre" },
      { de: "rechts", en: "right" },
    ],
    4: [
      { de: "außen links", en: "far left" },
      { de: "links", en: "left" },
      { de: "rechts", en: "right" },
      { de: "außen rechts", en: "far right" },
    ],
  };

  const side = sides[sameRow.length]?.[position];

  return side ? `${row} ${de ? side.de : side.en}` : row;
}

export type BestCup = { formation: Formation; location: string; share: number };

/** Die Formation mit den meisten Treffern und darin der Becherplatz mit dem größten Anteil. */
export function getBestCup(cup: CupPositionStats | null | undefined, de: boolean): BestCup | null {
  if (!cup) {
    return null;
  }

  let best: Formation | null = null;

  for (const formation of FORMATIONS) {
    if (cup[formation].total > 0 && (best === null || cup[formation].total > cup[best].total)) {
      best = formation;
    }
  }

  if (!best) {
    return null;
  }

  const { counts, total } = cup[best];
  let index = 0;

  counts.forEach((count, i) => {
    if (count > counts[index]) {
      index = i;
    }
  });

  if (!POSITIONS[best][index] || counts[index] <= 0) {
    return null;
  }

  return {
    formation: best,
    location: cupLocation(best, index, de),
    share: Math.round((counts[index] / total) * 100),
  };
}

export function formationLabel(formation: Formation, de: boolean): string {
  const size = formation === "ten" ? 10 : formation === "six" ? 6 : 3;

  return de ? `${size}er` : `${size}-cup`;
}

/** Bester Gegner nach Siegquote (mindestens 2 gemeinsame Matches, mindestens ein Sieg). */
export function getBestMatchup(matchups: PlayerMatchupStats | null | undefined): MatchupRecord | null {
  const list = (matchups?.opponents ?? [])
    .filter((entry) => entry.matches >= 2 && entry.wins > 0)
    .sort((a, b) => b.winRate - a.winRate || b.wins - a.wins || b.matches - a.matches);

  return list[0] ?? null;
}

/* Kurzfassungen für die Kopfzeilen der aufklappbaren Karten. */

export function cupSummary(cup: CupPositionStats | null | undefined, de: boolean): string | null {
  const best = getBestCup(cup, de);

  if (!best) {
    return null;
  }

  return de
    ? `Meiste Treffer (${formationLabel(best.formation, de)}): ${best.location} · ${best.share} %`
    : `Most hits (${formationLabel(best.formation, de)}): ${best.location} · ${best.share}%`;
}

export function matchupSummary(matchups: PlayerMatchupStats | null | undefined, de: boolean): string | null {
  const best = getBestMatchup(matchups);

  if (!best) {
    return null;
  }

  return de
    ? `Bestes Matchup: ${best.name} · ${best.wins} : ${best.losses}`
    : `Best matchup: ${best.name} · ${best.wins} : ${best.losses}`;
}

export function comebackSummary(comeback: ComebackStats | null | undefined, de: boolean): string | null {
  if (!comeback) {
    return null;
  }

  if (comeback.behind === 0) {
    return de ? "Noch kein Rückstand erlebt" : "No deficit yet";
  }

  return de
    ? `${comeback.won} von ${comeback.behind} Rückständen gedreht`
    : `Turned ${comeback.won} of ${comeback.behind} deficits`;
}

export function detailSummary(overall: PlayerOverallStats | null | undefined, de: boolean): string | null {
  if (!overall || overall.hits === 0) {
    return null;
  }

  return de
    ? `Aufhüpfer ${overall.bounceHits} · Trickshots ${overall.trickshotHits}`
    : `Bounces ${overall.bounceHits} · Trickshots ${overall.trickshotHits}`;
}

export function moreSummary(overall: PlayerOverallStats | null | undefined, de: boolean): string | null {
  if (!overall || overall.throws === 0) {
    return null;
  }

  return de
    ? `Würfe ${overall.throws} · Treffer ${overall.hits} · Fehlwürfe ${overall.misses}`
    : `Throws ${overall.throws} · Hits ${overall.hits} · Misses ${overall.misses}`;
}
