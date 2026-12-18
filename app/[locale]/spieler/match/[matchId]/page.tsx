"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";

import { useRouter } from "@/i18n/navigation";

import { useScreenWakeLock } from "../useScreenWakeLock";

import BeerPongTable, {
  Cup,
  getFormationTier,
  useCupSlotAssignment,
} from "@/components/stats/match/BeerPongTable";

import PlayerCard, { MatchPlayer } from "@/components/stats/match/PlayerCard";

import PlayerSetup from "@/components/stats/match/PlayerSetup";

import HitOverlay, { ShotType } from "@/components/stats/match/HitOverlay";

import { getShooterViewSlot, isNonThrowHitType } from "../matchLogic";
import type { MatchAction, MatchState, RecordedFormation } from "../matchLogic";
import { getMatchStats } from "../matchStats";
import MatchResult from "@/components/stats/match/MatchResult";
import { saveMatch } from "../matchStorage";
import { finishMatchLobby, getMatchLobby } from "../matchLobby";
import { startLiveBroadcast, type LiveBroadcast, type LiveSnapshot } from "../matchLive";
import {
  clearMatchSession,
  loadMatchSession,
  pruneOldMatchSessions,
  saveMatchSession,
} from "../matchSession";
import { useTranslations } from "next-intl";
type MatchEvent =
  | {
      id: string;

      playerId: string;

      playerName: string;

      type: "miss";

      timestamp: string;

      timestampMs: number;
    }
  | {
      id: string;

      playerId: string;

      playerName: string;

      type: "hit";

      /*
       * Team des Werfers direkt am Event, statt es später über
       * players.find(playerId) nachzuschlagen. Extra-Treffer-Events
       * (siehe handleSaveExtraTreffer) haben playerId: "extra", die
       * zu keinem echten Spieler passt - ein Lookup würde dort immer
       * leer ausgehen und der Bonus-Becher in der Live-Punkteanzeige
       * (teamAScore/teamBScore) unsichtbar bleiben.
       */
      shooterTeam: "A" | "B";

      /*
       * "penalty" (Strafbecher) und "knockover" (Umgeworfen) sind Becher,
       * die dem Spieler gutgeschrieben werden, ohne dass er geworfen hat -
       * sie zählen nicht als Wurf der Runde (siehe isNonThrowHitType).
       */
      shotType: ShotType;

      cupIds: number[];

      /*
       * Formation und Platz des getroffenen Bechers im Moment des
       * Wurfs (aus Sicht des Werfers) - für die Positions-Statistik,
       * siehe matchLogic.ts (RecordedFormation). Extra-Treffer haben
       * das nicht (kein echter Wurf).
       */
      formation?: RecordedFormation;

      hitSlots?: number[];

      timestamp: string;

      timestampMs: number;
    };

/*
 * --------------------------------------------------------------------------
 * | RUNDEN-TREFFER (noch nicht vom Tisch entfernt)
 * --------------------------------------------------------------------------
 *
 * Ein Treffer entfernt den Becher NICHT mehr sofort. Stattdessen
 * wird er hier vorgemerkt, bis die ganze Runde (alle Spieler des
 * aktiven Teams) geworfen hat - genau wie beim echten Spiel am Tisch,
 * wo getroffene Becher erst nach der kompletten Runde weggeräumt
 * werden. Das macht es überhaupt erst möglich, dass zwei
 * Teamkolleg:innen in derselben Runde denselben, noch stehenden
 * Becher treffen (siehe calculateTotalCups oben).
 * --------------------------------------------------------------------------
 */

type RoundHit = {
  playerId: string;
  playerName: string;
  shooterTeam: "A" | "B";
  cupIds: number[];
  shotType: ShotType;
};

/*
 * --------------------------------------------------------------------------
 * | WIE VIELE BECHER ZÄHLT EINE RUNDE? (Regeln)
 * --------------------------------------------------------------------------
 *
 * - Einzeltreffer (und Trickshot) zählt 1 Becher
 * - Aufhüpfer zählt 2 Becher
 * - Treffen zwei Spieler derselben Runde denselben, noch stehenden
 *   Becher, kommt +1 Becher obendrauf
 *
 * Beispiele (Summe der Trefferwerte + 1 bei gleichem Becher):
 *   Einzel + Einzel, verschiedene Becher      = 1 + 1     = 2
 *   Einzel + Einzel, derselbe Becher          = 1 + 1 + 1 = 3
 *   Aufhüpfer + Einzel, derselbe Becher       = 2 + 1 + 1 = 4
 *   Aufhüpfer + Aufhüpfer, derselbe Becher    = 2 + 2 + 1 = 5
 * --------------------------------------------------------------------------
 */

function getHitValue(shotType: ShotType): number {
  return shotType === "bounce" ? 2 : 1;
}

function calculateTotalCups(hits: RoundHit[]): number {
  const totalValue = hits.reduce((sum, hit) => sum + getHitValue(hit.shotType), 0);

  const cupHitCount = new Map<number, number>();

  for (const hit of hits) {
    for (const cupId of hit.cupIds) {
      cupHitCount.set(cupId, (cupHitCount.get(cupId) ?? 0) + 1);
    }
  }

  let sharedCupBonus = 0;

  for (const count of cupHitCount.values()) {
    if (count > 1) {
      sharedCupBonus += 1;
    }
  }

  return totalValue + sharedCupBonus;
}

/*
 * --------------------------------------------------------------------------
 * | RUNDE ABRECHNEN: BIS ZUM RE-RACK, UMSTELLEN, REST FREI WÄHLEN
 * --------------------------------------------------------------------------
 *
 * Die Treffer einer Runde werden gezählt und vermerkt (Gesamtzahl siehe
 * calculateTotalCups). Beim Abrechnen werden die Becher dann EINZELN
 * der Reihe nach weggenommen - und sobald die Becherzahl eine
 * Umstell-Schwelle erreicht (7 auf 6, 4 auf 3, 2 auf 1), wird neu
 * aufgestellt. Alles, was danach noch zu entfernen ist, wird erst
 * jetzt aus der NEUEN Formation frei gewählt.
 *
 * Konkret:
 * - Bis zur letzten erreichten Schwelle werden zuerst die markierten
 *   Becher (in der Reihenfolge, wie sie markiert wurden) entfernt,
 *   fehlende bis dahin automatisch: die Formation wird an dieser
 *   Schwelle ohnehin komplett neu aufgestellt, welcher konkrete Becher
 *   der alten Anordnung dafür wegkommt, ist also egal.
 * - Der Rest (freePicks) wird nach dem Umstellen frei gewählt.
 * - Wird keine Schwelle erreicht, kommen alle markierten Becher weg,
 *   der Rest wird aus der aktuellen Anordnung gewählt.
 *
 * Die Schwellen kommen direkt aus getFormationTier (BeerPongTable):
 * Eine Schwelle ist jede Becherzahl, bei der sich die Formations-Stufe
 * ändert - so bleibt die Regel an genau einer Stelle definiert.
 * --------------------------------------------------------------------------
 */

function findLastRackCount(startCount: number, endCount: number): number | null {
  let lastRack: number | null = null;

  for (let count = startCount - 1; count >= Math.max(endCount, 1); count -= 1) {
    if (getFormationTier(count) !== getFormationTier(count + 1)) {
      lastRack = count;
    }
  }

  return lastRack;
}

function planRoundResolution(
  remainingIds: number[],
  markedIds: number[],
  totalOwed: number,
): { removeNow: number[]; freePicks: number } {
  const remainingCount = remainingIds.length;
  const owed = Math.min(totalOwed, remainingCount);

  /*
   * Es müssen ohnehin alle verbleibenden Becher weg - das Match ist
   * danach vorbei, nichts mehr zu wählen.
   */
  if (owed >= remainingCount) {
    return { removeNow: [...remainingIds], freePicks: 0 };
  }

  const lastRack = findLastRackCount(remainingCount, remainingCount - owed);
  const markedStillStanding = markedIds.filter((id) => remainingIds.includes(id));

  if (lastRack === null) {
    return {
      removeNow: markedStillStanding,
      freePicks: owed - markedStillStanding.length,
    };
  }

  const removedBeforeRack = remainingCount - lastRack;
  const fromMarked = markedStillStanding.slice(0, removedBeforeRack);
  const missing = removedBeforeRack - fromMarked.length;

  const filler =
    missing > 0 ? remainingIds.filter((id) => !fromMarked.includes(id)).slice(-missing) : [];

  return {
    removeNow: [...fromMarked, ...filler],
    freePicks: owed - removedBeforeRack,
  };
}

/*
 * --------------------------------------------------------------------------
 * | ENDPHASE ("LETZTE CHANCE") UND VERLÄNGERUNG
 * --------------------------------------------------------------------------
 *
 * Fällt der letzte Becher eines Teams, endet das Match NICHT sofort:
 * - Das Team ohne Becher wirft noch auf die restlichen Becher des
 *   anderen Teams (Endphase / "redemption").
 * - Hat das Gewinnerteam noch REDEMPTION_FULL_ROUND_MIN_CUPS oder mehr
 *   Becher, werfen alle Spieler, sonst nur ein Spieler (frei wählbar).
 * - Treffen alle Werfer der Runde, wird noch einmal geworfen (Anzahl
 *   Werfer dann neu nach den dann noch stehenden Bechern). Sonst ist
 *   das Match vorbei, das Gewinnerteam gewinnt - die Treffer der
 *   Endphase haben dessen Becher aber schon reduziert.
 * - Trifft das Verliererteam ALLE restlichen Becher: Verlängerung
 *   mit je OVERTIME_CUP_COUNT neuen Bechern pro Team.
 * --------------------------------------------------------------------------
 */

const OVERTIME_CUP_COUNT = 3;
const REDEMPTION_FULL_ROUND_MIN_CUPS = 3;

/*
 * --------------------------------------------------------------------------
 * | 1 GEGEN 1: ZWEI WÜRFE PRO RUNDE
 * --------------------------------------------------------------------------
 *
 * Eine Runde heißt "2 Bälle, 2 Würfe pro Team". Ein Team aus zwei
 * Spielern wirft also zweimal - ein einzelner Spieler (1 gegen 1) bekommt
 * deshalb beide Bälle und damit 2 Würfe pro Runde.
 *
 * Alles andere bleibt wie gehabt: Treffen alle Würfe der Runde, ist
 * dasselbe Team noch einmal dran; sonst wechselt das Team. Die Endphase
 * gilt entsprechend (ab REDEMPTION_FULL_ROUND_MIN_CUPS Bechern die volle
 * Runde, darunter nur ein Wurf).
 * --------------------------------------------------------------------------
 */

const SOLO_THROWS_PER_ROUND = 2;

type MatchPhase = { kind: "regular" } | { kind: "redemption"; winnerTeam: "A" | "B" };

type RedemptionThrow = { playerId: string; type: "hit" | "miss" };

type RoundCompletion = {
  activeTeam: "A" | "B";
  complete: boolean;
  /** Nur in der Endphase gesetzt: alle Würfe dieser Runde inkl. des aktuellen. */
  redemptionThrown: RedemptionThrow[] | null;
  allHit: boolean;
};

/*
 * 10 BECHER ERSTELLEN
 */

const createCups = (): Cup[] =>
  Array.from(
    {
      length: 10,
    },
    (_, index) => ({
      id: index + 1,

      hit: false,
    }),
  );

/*
 * Kleine Symbole für die Match-Statistik (nur Optik).
 */

function StatIcon({ kind }: { kind: "throws" | "hits" | "cups"; team?: "A" | "B" }) {
  const color = "text-blue-400";

  return (
    <svg
      viewBox="0 0 24 24"
      className={`mx-auto h-5 w-5 ${color} drop-shadow-[0_0_6px_rgba(59,130,246,0.8)]`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {kind === "throws" && (
        <>
          <path d="M12 21V8" />
          <path d="M7 12l5-5 5 5" />
        </>
      )}
      {kind === "hits" && (
        <>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="12" r="0.8" fill="currentColor" />
        </>
      )}
      {kind === "cups" && (
        <>
          <path d="M4.5 5h15l-1.8 14.2a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8z" />
          <path d="M5.2 10h13.6" />
        </>
      )}
    </svg>
  );
}

/*
 * Alles, was für die Wiederherstellung nach einem Neuladen gespeichert
 * wird (siehe matchSession.ts). Nur JSON-taugliche Werte.
 */

type PersistedMatch = {
  setupDone: boolean;
  players: MatchPlayer[];
  teamACups: Cup[];
  teamBCups: Cup[];
  events: MatchEvent[];
  roundHits: RoundHit[];
  extraOwed: number;
  extraTeam: "A" | "B" | null;
  extraPlayerName: string;
  selectedPlayer: MatchPlayer | null;
  showHitOverlay: boolean;
  specialPlayer: MatchPlayer | null;
  startingTeam: "A" | "B" | null;
  phase: MatchPhase;
  finalWinner: "A" | "B" | null;
  redemptionRound: RedemptionThrow[];
  pendingRedemptionOutcome: { allHit: boolean } | null;
  turnEpochStart: number;
  undoFloor: number;
  overtimeCount: number;
};

export default function MatchPage() {
  const t = useTranslations("Match.LivePage");

  /*
   * MATCH-ID AUS DER URL
   *
   * Diese Seite liegt unter /spieler/match/[matchId] – die id ist
   * gleichzeitig die id der zugehörigen Lobby.
   */

  const params = useParams();
  const lobbyId = params.matchId as string;
  const router = useRouter();

  /*
   * MATCH ABBRECHEN
   *
   * Beendet das Match ohne irgendetwas zu speichern: gespeichert wird
   * ausschließlich beim regulären Spielende (siehe useEffect mit
   * saveMatch weiter unten) - hier wird deshalb nichts in die
   * Statistik geschrieben, es geht einfach zurück ins Hauptmenü.
   *
   * Die Lobby wird trotzdem als beendet markiert: andere Geräte, die
   * über den QR-Code beigetreten sind, zeigen sonst dauerhaft "Match
   * läuft" an und kämen nie mehr raus.
   */

  /*
   * true, sobald der zwischengespeicherte Spielstand nicht mehr gebraucht
   * wird (Match gespeichert oder abgebrochen) - siehe matchSession.ts.
   */

  const sessionClosedRef = useRef(false);

  const [showAbortConfirm, setShowAbortConfirm] = useState(false);
  const [aborting, setAborting] = useState(false);

  const handleAbort = async () => {
    if (aborting) {
      return;
    }

    setAborting(true);

    sessionClosedRef.current = true;
    clearMatchSession(lobbyId);

    try {
      await finishMatchLobby(lobbyId);
    } catch (err) {
      console.error("Lobby konnte beim Abbrechen nicht beendet werden:", err);
    }

    router.push("/spieler");
  };

  const savedFinishedMatchRef = useRef(false);

  /*
   * SPIELER-SETUP ABGESCHLOSSEN?
   *
   * Wird true, sobald die Lobby auf status "live" wechselt
   * (siehe PlayerSetup).
   */

  const [setupDone, setSetupDone] = useState(false);

  /*
   * SPIELER
   */

  const [players, setPlayers] = useState<MatchPlayer[]>([]);

  /*
   * TEAM A BECHER
   */

  const [teamACups, setTeamACups] = useState<Cup[]>(createCups);

  /*
   * TEAM B BECHER
   */

  const [teamBCups, setTeamBCups] = useState<Cup[]>(createCups);

  /*
   * BECHER-SLOT-ZUORDNUNG (zentral, EINMAL pro Team)
   */

  const teamACupSlots = useCupSlotAssignment(teamACups);

  const teamBCupSlots = useCupSlotAssignment(teamBCups);

  /*
   * AKTIONEN
   */

  const [events, setEvents] = useState<MatchEvent[]>([]);

  /*
   * RUNDEN-TREFFER (noch nicht vom Tisch entfernt) - siehe RoundHit oben
   */

  const [roundHits, setRoundHits] = useState<RoundHit[]>([]);

  /*
   * OFFENE EXTRA-TREFFER-ANSPRÜCHE
   *
   * > 0, solange nach einer aufgelösten Runde noch Bonus-Becher
   * ausgewählt werden müssen. Das Extra-Treffer-Overlay bleibt offen,
   * bis extraOwed wieder 0 erreicht.
   */

  const [extraOwed, setExtraOwed] = useState(0);
  const [extraTeam, setExtraTeam] = useState<"A" | "B" | null>(null);
  const [extraPlayerName, setExtraPlayerName] = useState("");

  /*
   * AKTIVER SPIELER
   */

  const [selectedPlayer, setSelectedPlayer] = useState<MatchPlayer | null>(null);

  /*
   * OVERLAY
   */

  const [showHitOverlay, setShowHitOverlay] = useState(false);

  /*
   * SPECIAL (Umgeworfen / Strafbecher)
   *
   * Eigenes Overlay mit eigenem Spieler, unabhängig von selectedPlayer /
   * showHitOverlay (normaler Treffer) und davon, ob der Spieler in dieser
   * Runde schon geworfen hat - ein Becher kann jederzeit umfallen.
   */

  const [specialPlayer, setSpecialPlayer] = useState<MatchPlayer | null>(null);

  /*
   * WER BEGINNT?
   */

  const [startingTeam, setStartingTeam] = useState<"A" | "B" | null>(null);

  /*
   * SPIELPHASE (siehe Kommentar zu ENDPHASE oben)
   *
   * - phase: normales Spiel oder Endphase
   * - finalWinner: erst gesetzt, wenn das Match WIRKLICH vorbei ist
   *   (nicht schon, wenn ein Team keine Becher mehr hat)
   * - redemptionRound / pendingRedemptionOutcome: wer in der laufenden
   *   Endphasen-Runde schon geworfen hat bzw. wie sie ausging, solange
   *   die Becher dazu noch abgerechnet werden
   * - turnEpochStart: ab welchem Ereignis die Rundenlogik zählt (nach
   *   einer Verlängerung beginnt sie bei null)
   * - undoFloor: davor gibt es kein "Rückgängig" mehr
   * - overtimeCount: wie viele Verlängerungen es schon gab (für
   *   eindeutige Becher-IDs)
   */

  const [phase, setPhase] = useState<MatchPhase>({ kind: "regular" });
  const [finalWinner, setFinalWinner] = useState<"A" | "B" | null>(null);
  const [redemptionRound, setRedemptionRound] = useState<RedemptionThrow[]>([]);
  const [pendingRedemptionOutcome, setPendingRedemptionOutcome] = useState<{
    allHit: boolean;
  } | null>(null);
  const [turnEpochStart, setTurnEpochStart] = useState(0);
  const [undoFloor, setUndoFloor] = useState(0);
  const [overtimeCount, setOvertimeCount] = useState(0);

  /*
   * SPEICHERFEHLER
   */

  const [saveError, setSaveError] = useState<string | null>(null);

  /*
   * LETZTE AKTION
   */

  const lastEvent = events[events.length - 1] ?? null;

  /*
   * WESSEN TEAM IST AM ZUG?
   */

  /*
   * Würfe pro Spieler und Runde: normal 1, bei 1 gegen 1 sind es 2
   * (siehe SOLO_THROWS_PER_ROUND).
   */

  const throwsPerPlayer =
    players.filter((player) => player.team === "A").length === 1 &&
    players.filter((player) => player.team === "B").length === 1
      ? SOLO_THROWS_PER_ROUND
      : 1;

  const turnState = useMemo(() => {
    const teamAPlayers = players.filter((player) => player.team === "A");
    const teamBPlayers = players.filter((player) => player.team === "B");

    let activeTeam: "A" | "B" = startingTeam ?? (teamAPlayers.length > 0 ? "A" : "B");

    /* Pro Spieler: die Würfe der laufenden Runde in Reihenfolge. */
    let roundActions = new Map<string, ("hit" | "miss")[]>();

    for (const event of events.slice(turnEpochStart)) {
      /* Strafbecher/Umgeworfen sind kein Wurf und verbrauchen keinen Wurf der Runde. */
      if (event.type === "hit" && isNonThrowHitType(event.shotType)) {
        continue;
      }

      roundActions.set(event.playerId, [...(roundActions.get(event.playerId) ?? []), event.type]);

      const activeTeamPlayers = activeTeam === "A" ? teamAPlayers : teamBPlayers;

      const roundComplete =
        activeTeamPlayers.length > 0 &&
        activeTeamPlayers.every(
          (player) => (roundActions.get(player.id)?.length ?? 0) >= throwsPerPlayer,
        );

      if (roundComplete) {
        const allHits = activeTeamPlayers.every((player) =>
          (roundActions.get(player.id) ?? []).every((type) => type === "hit"),
        );

        if (!allHits) {
          const otherTeam = activeTeam === "A" ? "B" : "A";
          const otherTeamPlayers = otherTeam === "A" ? teamAPlayers : teamBPlayers;

          activeTeam = otherTeamPlayers.length > 0 ? otherTeam : activeTeam;
        }

        roundActions = new Map();
      }
    }

    /* Wie oft jeder Spieler in der laufenden Runde schon geworfen hat. */
    const throwCounts = new Map<string, number>(
      Array.from(roundActions.entries()).map(([playerId, types]) => [playerId, types.length]),
    );

    /* "Fertig" = sein Wurf-Kontingent in dieser Runde ist aufgebraucht. */
    const actedPlayerIds = new Set(
      Array.from(throwCounts.entries())
        .filter(([, count]) => count >= throwsPerPlayer)
        .map(([playerId]) => playerId),
    );

    return { activeTeam, actedPlayerIds, throwCounts };
  }, [events, players, startingTeam, turnEpochStart, throwsPerPlayer]);

  /*
   * ENDPHASE: wer wirft auf wen, und wie viele Spieler dürfen werfen?
   */

  const redemptionWinnerTeam = phase.kind === "redemption" ? phase.winnerTeam : null;
  const redemptionTeam: "A" | "B" | null =
    redemptionWinnerTeam === null ? null : redemptionWinnerTeam === "A" ? "B" : "A";

  const redemptionTargetRemaining = (redemptionWinnerTeam === "A" ? teamACups : teamBCups).filter(
    (cup) => !cup.hit,
  ).length;

  const redemptionPlayers = redemptionTeam
    ? players.filter((player) => player.team === redemptionTeam)
    : [];

  /*
   * Anzahl WÜRFE in der Endphasen-Runde (nicht Spieler): volle Runde =
   * jeder Spieler wirft sein Kontingent (bei 1 gegen 1 also 2 Würfe),
   * sonst genau ein Wurf eines frei gewählten Spielers.
   */
  const redemptionThrowsNeeded =
    redemptionTargetRemaining >= REDEMPTION_FULL_ROUND_MIN_CUPS
      ? redemptionPlayers.length * throwsPerPlayer
      : Math.min(1, redemptionPlayers.length);

  /*
   * Welches Team gerade "am Zug" ist (für die Anzeige): in der
   * Endphase das Team ohne Becher, sonst wie gehabt aus turnState.
   */
  const activeTeamForDisplay = redemptionTeam ?? turnState.activeTeam;

  /*
   * Hinweis "Wurf 1/2" neben "Am Zug" - nur, wenn die Runde mehrere
   * Würfe hat (1 gegen 1 bzw. volle Endphasen-Runde bei 1 gegen 1).
   */

  const getRoundThrowLabel = (team: "A" | "B"): string | null => {
    if (activeTeamForDisplay !== team) {
      return null;
    }

    if (phase.kind === "redemption") {
      return redemptionThrowsNeeded > 1
        ? t("wurfXVonY", {
            current: Math.min(redemptionRound.length + 1, redemptionThrowsNeeded),
            total: redemptionThrowsNeeded,
          })
        : null;
    }

    if (throwsPerPlayer === 1) {
      return null;
    }

    const teamPlayers = players.filter((player) => player.team === team);
    const done = teamPlayers.reduce(
      (sum, player) => sum + (turnState.throwCounts.get(player.id) ?? 0),
      0,
    );
    const total = teamPlayers.length * throwsPerPlayer;

    return t("wurfXVonY", { current: Math.min(done + 1, total), total });
  };

  const canPlayerAct = (player: MatchPlayer) => {
    if (startingTeam === null || extraOwed !== 0 || finalWinner !== null) {
      return false;
    }

    if (phase.kind === "redemption") {
      return (
        pendingRedemptionOutcome === null &&
        player.team === redemptionTeam &&
        redemptionRound.length < redemptionThrowsNeeded &&
        redemptionRound.filter((thrown) => thrown.playerId === player.id).length <
          (redemptionThrowsNeeded === 1 ? 1 : throwsPerPlayer)
      );
    }

    return player.team === turnState.activeTeam && !turnState.actedPlayerIds.has(player.id);
  };

  /*
   * Special (Umgeworfen / Strafbecher) ist unabhängig vom Zug möglich, aber
   * nicht vor dem Anwurf, nicht solange Bonus-Becher gewählt werden, nicht
   * während eine Endphasen-Runde abgerechnet wird und nicht nach Spielende.
   */

  const canUseSpecial =
    startingTeam !== null &&
    extraOwed === 0 &&
    finalWinner === null &&
    pendingRedemptionOutcome === null;

  const handleSpecial = (player: MatchPlayer) => {
    if (!canUseSpecial) {
      return;
    }

    setSpecialPlayer(player);
  };

  /*
   * RÜCKGÄNGIG: nur innerhalb der aktuellen Phase und nur, solange
   * nichts mehr abgerechnet wird. Eine bereits abgeschlossene
   * Endphasen-Runde bzw. ein Phasenwechsel lässt sich nicht mehr
   * zurückdrehen (die Abrechnung entfernt ggf. mehrere Becher, siehe
   * planRoundResolution - das wieder aufzudröseln ist nicht möglich).
   */

  const canUndo =
    lastEvent !== null &&
    finalWinner === null &&
    events.length > undoFloor &&
    extraOwed === 0 &&
    pendingRedemptionOutcome === null &&
    (phase.kind === "regular" ||
      redemptionRound.length > 0 ||
      (lastEvent.type === "hit" && isNonThrowHitType(lastEvent.shotType)));

  /*
   * MATCH STATISTIK PRO TEAM
   */

  const teamStats = useMemo(() => {
    const computeStats = (team: "A" | "B") => {
      const teamPlayerIds = new Set(
        players.filter((player) => player.team === team).map((player) => player.id),
      );

      const teamEvents = events.filter(
        (event) =>
          teamPlayerIds.has(event.playerId) &&
          !(event.type === "hit" && isNonThrowHitType(event.shotType)),
      );

      const throwsCount = teamEvents.length;
      const hitsCount = teamEvents.filter((event) => event.type === "hit").length;

      const opponentCups = team === "A" ? teamBCups : teamACups;
      const opponentCupsRemaining = opponentCups.filter((cup) => !cup.hit).length;

      return { throwsCount, hitsCount, opponentCupsRemaining };
    };

    return { A: computeStats("A"), B: computeStats("B") };
  }, [events, players, teamACups, teamBCups]);

  /*
   * VORGEMERKTE BECHER PRO TEAM (für die optische "steht noch, aber
   * schon getroffen"-Markierung, siehe BeerPongTable pendingCupIds)
   *
   * roundHits speichert pro Aktion, welches TEAM geworfen hat (shooterTeam)
   * und welche GEGNERISCHEN Becher getroffen wurden - die vorgemerkten
   * Becher für Team A sind also die cupIds aller roundHits, deren
   * shooterTeam "B" ist (und umgekehrt).
   */

  const pendingCupIdsForTeamA = useMemo(
    () => roundHits.filter((hit) => hit.shooterTeam === "B").flatMap((hit) => hit.cupIds),
    [roundHits],
  );

  const pendingCupIdsForTeamB = useMemo(
    () => roundHits.filter((hit) => hit.shooterTeam === "A").flatMap((hit) => hit.cupIds),
    [roundHits],
  );

  /*
   * PUNKTESTAND
   *
   * Zählt die Becher, die das Team dem Gegner tatsächlich weggenommen
   * hat (vom Tisch entfernt) plus die in dieser Runde schon
   * vorgemerkten. Bewusst aus dem Becherstand statt aus der Summe der
   * Aktionen berechnet: bei "beide treffen denselben Becher" würde
   * eine Summe über cupIds den geteilten Becher doppelt zählen,
   * obwohl er physisch nur einmal vom Tisch geht.
   */

  const teamAScore = useMemo(
    () => teamBCups.filter((cup) => cup.hit).length + new Set(pendingCupIdsForTeamB).size,
    [teamBCups, pendingCupIdsForTeamB],
  );

  const teamBScore = useMemo(
    () => teamACups.filter((cup) => cup.hit).length + new Set(pendingCupIdsForTeamA).size,
    [teamACups, pendingCupIdsForTeamA],
  );

  const state = useMemo<MatchState>(() => {
    /*
     * Zu speichernde Aktionen aus den Live-Ereignissen aufbauen.
     *
     * Extra-Treffer-Events (playerId "extra", kein echter Spieler)
     * werden hier NICHT als eigene Aktion übernommen: in der
     * Datenbank wird eine echte UUID als Spieler-ID erwartet (sonst
     * Fehler 22P02), und es hat ja auch niemand extra geworfen. Ihre
     * Becher werden stattdessen unten beim Abgleich dem letzten
     * echten Treffer des Teams zugeschlagen.
     */

    const actions: MatchAction[] = [];

    for (const event of events) {
      if (event.type === "hit" && event.shotType === "extra") {
        continue;
      }

      if (event.type === "hit") {
        actions.push({
          id: event.id,
          playerId: event.playerId,
          team: event.shooterTeam,
          type: event.type,
          hitType: event.shotType,
          cupIds: event.cupIds,
          formation: event.formation,
          hitSlots: event.hitSlots,
          timestamp: event.timestampMs,
        });

        continue;
      }

      const player = players.find((item) => item.id === event.playerId);

      actions.push({
        id: event.id,
        playerId: event.playerId,
        team: player?.team ?? "A",
        type: event.type,
        hitType: undefined,
        cupIds: [],
        timestamp: event.timestampMs,
      });
    }

    /*
     * ABGLEICH MIT DEM TATSÄCHLICHEN BECHERSTAND
     *
     * Welche Becher am Ende wirklich vom Tisch sind, entscheidet die
     * schwellenbasierte Abrechnung (siehe planRoundResolution) - das
     * deckt sich nicht immer mit dem, was die Spieler markiert haben:
     * - ein markierter Becher kann hinter der Umstell-Schwelle liegen
     *   und bleibt dann stehen (stattdessen wird frei gewählt)
     * - bis zur Schwelle werden ggf. Becher automatisch entfernt, und
     *   Extra-Treffer entfernen Becher, die in keiner Aktion stehen
     *
     * Damit die gespeicherten Aktionen beim späteren Laden exakt
     * denselben Endstand ergeben (Match-Historie, Statistik):
     * 1. Becher-IDs, die nie tatsächlich entfernt wurden (und auch
     *    nicht nur vorgemerkt sind), fliegen aus den Aktionen raus.
     * 2. Entfernte Becher, die in keiner Aktion des Teams stehen,
     *    werden dem letzten Treffer dieses Teams zugeschlagen.
     */

    (["A", "B"] as const).forEach((team) => {
      const opponentCups = team === "A" ? teamBCups : teamACups;
      const pendingIds = team === "A" ? pendingCupIdsForTeamB : pendingCupIdsForTeamA;

      const removedIds = opponentCups.filter((cup) => cup.hit).map((cup) => cup.id);
      const validIds = new Set([...removedIds, ...pendingIds]);
      const coveredIds = new Set<number>();

      actions.forEach((action, index) => {
        if (action.type !== "hit" || action.team !== team) {
          return;
        }

        const keptIds = action.cupIds.filter((id) => validIds.has(id));

        keptIds.forEach((id) => coveredIds.add(id));

        actions[index] = { ...action, cupIds: keptIds };
      });

      const missingIds = removedIds.filter((id) => !coveredIds.has(id));

      if (missingIds.length === 0) {
        return;
      }

      /*
       * Bevorzugt dem letzten echten Wurf-Treffer zuschlagen, nicht einem
       * Strafbecher/Umgeworfen (das wären gutgeschriebene Becher des
       * Spielers, keine Bonus-Becher einer Runde).
       */
      const findLastHit = (allowCredit: boolean) => {
        for (let index = actions.length - 1; index >= 0; index -= 1) {
          const candidate = actions[index];

          if (
            candidate.type === "hit" &&
            candidate.team === team &&
            (allowCredit || !isNonThrowHitType(candidate.hitType))
          ) {
            return index;
          }
        }

        return -1;
      };

      const targetIndex = findLastHit(false) !== -1 ? findLastHit(false) : findLastHit(true);

      if (targetIndex !== -1) {
        const target = actions[targetIndex];

        actions[targetIndex] = { ...target, cupIds: [...target.cupIds, ...missingIds] };
      }
    });

    return {
      players,
      teamACups,
      teamBCups,
      currentPlayerId: selectedPlayer?.id ?? null,
      pendingAction: null,
      actions,
      previousState: null,
      winner: finalWinner,
      isFinished: finalWinner !== null,
    };
  }, [
    events,
    players,
    selectedPlayer,
    teamACups,
    teamBCups,
    pendingCupIdsForTeamA,
    pendingCupIdsForTeamB,
    finalWinner,
  ]);

  /*
   * GETROFFEN
   */

  const matchStats = getMatchStats(state);

  const handleSaveMatch = (matchState: MatchState) => {
    savedFinishedMatchRef.current = true;
    setSaveError(null);

    saveMatch(matchState)
      .then(() => {
        sessionClosedRef.current = true;
        clearMatchSession(lobbyId);

        finishMatchLobby(lobbyId).catch((err) => {
          console.error("Lobby konnte nicht als beendet markiert werden:", err);
        });
      })
      .catch((error) => {
        console.error("Match konnte nicht gespeichert werden:", error);

        savedFinishedMatchRef.current = false;

        setSaveError(t("matchKonnteNichtGespeichert"));
      });
  };

  const handleRetrySave = () => {
    handleSaveMatch(state);
  };

  useEffect(() => {
    if (!state.isFinished || savedFinishedMatchRef.current) {
      return;
    }

    handleSaveMatch(state);
  }, [state]);

  /*
   * DISPLAY AN LASSEN
   *
   * Solange das Match (inkl. Spieler-Setup) läuft, darf sich das Display
   * nicht ausschalten. Nach Spielende wird die Sperre wieder freigegeben.
   */

  useScreenWakeLock(!state.isFinished);

  /*
   * SPIELSTAND ZWISCHENSPEICHERN UND WIEDERHERSTELLEN
   *
   * Aktualisiert das Spiel-Gerät die Seite, geht der Spielstand sonst
   * verloren und die Seite zeigt "Match läuft" (siehe matchSession.ts).
   * Gespeichert wird nach jeder Änderung; beim Öffnen wird er - falls die
   * Lobby noch läuft - wiederhergestellt.
   */

  const [sessionChecked, setSessionChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    pruneOldMatchSessions();

    const snapshot = loadMatchSession<PersistedMatch>(lobbyId);

    if (!snapshot || !snapshot.data.setupDone) {
      setSessionChecked(true);
      return;
    }

    const restore = () => {
      const d = snapshot.data;

      setPlayers(d.players);
      setTeamACups(d.teamACups);
      setTeamBCups(d.teamBCups);
      setEvents(d.events);
      setRoundHits(d.roundHits);
      setExtraOwed(d.extraOwed);
      setExtraTeam(d.extraTeam);
      setExtraPlayerName(d.extraPlayerName);
      setSelectedPlayer(d.selectedPlayer);
      setShowHitOverlay(d.showHitOverlay);
      setSpecialPlayer(d.specialPlayer);
      setStartingTeam(d.startingTeam);
      setPhase(d.phase);
      setFinalWinner(d.finalWinner);
      setRedemptionRound(d.redemptionRound);
      setPendingRedemptionOutcome(d.pendingRedemptionOutcome);
      setTurnEpochStart(d.turnEpochStart);
      setUndoFloor(d.undoFloor);
      setOvertimeCount(d.overtimeCount);
      setSetupDone(true);
      setSessionChecked(true);
    };

    /*
     * Nur wiederherstellen, wenn die Lobby noch läuft. Wurde das Match
     * inzwischen beendet/abgebrochen, ist der Zwischenstand veraltet.
     * Ist die Abfrage nicht möglich (offline), wird trotzdem
     * wiederhergestellt - sonst wäre der Spielstand verloren.
     */

    getMatchLobby(lobbyId)
      .then((lobby) => {
        if (cancelled) {
          return;
        }

        if (lobby && lobby.status !== "live") {
          sessionClosedRef.current = true;
          clearMatchSession(lobbyId);
          setSessionChecked(true);
          return;
        }

        restore();
      })
      .catch(() => {
        if (!cancelled) {
          restore();
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobbyId]);

  useEffect(() => {
    if (!sessionChecked || !setupDone || sessionClosedRef.current) {
      return;
    }

    const persisted: PersistedMatch = {
      setupDone,
      players,
      teamACups,
      teamBCups,
      events,
      roundHits,
      extraOwed,
      extraTeam,
      extraPlayerName,
      selectedPlayer,
      showHitOverlay,
      specialPlayer,
      startingTeam,
      phase,
      finalWinner,
      redemptionRound,
      pendingRedemptionOutcome,
      turnEpochStart,
      undoFloor,
      overtimeCount,
    };

    saveMatchSession(lobbyId, persisted, savedFinishedMatchRef.current);
  }, [
    sessionChecked,
    setupDone,
    lobbyId,
    players,
    teamACups,
    teamBCups,
    events,
    roundHits,
    extraOwed,
    extraTeam,
    extraPlayerName,
    selectedPlayer,
    showHitOverlay,
    specialPlayer,
    startingTeam,
    phase,
    finalWinner,
    redemptionRound,
    pendingRedemptionOutcome,
    turnEpochStart,
    undoFloor,
    overtimeCount,
  ]);

  /*
   * LIVE-ANSICHT FÜR ZUSCHAUER (siehe matchLive.ts)
   *
   * Dieses Gerät ist der Host: Es sendet nach jeder Änderung einen kleinen
   * Schnappschuss an alle anderen Geräte der Lobby, die sonst nur "Match
   * läuft" sähen. Der Kanal startet, sobald das Match läuft, und endet
   * mit der Seite. Alles best effort: Ein Fehler beim Senden stört das
   * Match nicht.
   */

  const liveRef = useRef<LiveBroadcast | null>(null);

  useEffect(() => {
    if (!sessionChecked || !setupDone || sessionClosedRef.current) {
      return;
    }

    let live: LiveBroadcast | null = null;

    try {
      live = startLiveBroadcast(lobbyId);
      liveRef.current = live;
    } catch (err) {
      console.error("Live-Ansicht konnte nicht gestartet werden:", err);
    }

    return () => {
      live?.stop();
      liveRef.current = null;
    };
  }, [sessionChecked, setupDone, lobbyId]);

  useEffect(() => {
    const live = liveRef.current;

    if (!live) {
      return;
    }

    /* "Wurf 1 von 2": nur, wenn die Runde mehrere Würfe hat (wie die Anzeige am Host). */
    let throwInfo: LiveSnapshot["throwInfo"] = null;

    if (phase.kind === "redemption") {
      if (redemptionThrowsNeeded > 1) {
        throwInfo = {
          current: Math.min(redemptionRound.length + 1, redemptionThrowsNeeded),
          total: redemptionThrowsNeeded,
        };
      }
    } else if (throwsPerPlayer > 1) {
      const teamPlayers = players.filter((player) => player.team === turnState.activeTeam);
      const done = teamPlayers.reduce(
        (sum, player) => sum + (turnState.throwCounts.get(player.id) ?? 0),
        0,
      );
      const total = teamPlayers.length * throwsPerPlayer;

      throwInfo = { current: Math.min(done + 1, total), total };
    }

    live.publish({
      sentAt: Date.now(),
      teamACups: teamACups.map((cup) => ({ id: cup.id, hit: cup.hit })),
      teamBCups: teamBCups.map((cup) => ({ id: cup.id, hit: cup.hit })),
      slotsA: teamACupSlots,
      slotsB: teamBCupSlots,
      pendingA: pendingCupIdsForTeamA,
      pendingB: pendingCupIdsForTeamB,
      scoreA: teamAScore,
      scoreB: teamBScore,
      players: players.map((player) => ({ id: player.id, name: player.name, team: player.team })),
      activeTeam: startingTeam && extraOwed === 0 ? activeTeamForDisplay : null,
      throwInfo,
      endphaseTeam: phase.kind === "redemption" && finalWinner === null ? redemptionTeam : null,
      overtime: overtimeCount,
      winner: finalWinner,
      events: events
        .slice(-8)
        .reverse()
        .map((event) => ({
          id: event.id,
          name: event.playerName,
          kind: event.type,
          shot: event.type === "hit" ? event.shotType : null,
          cups: event.type === "hit" ? event.cupIds.length : 0,
          team: event.type === "hit" ? event.shooterTeam : null,
          time: event.timestamp,
        })),
    });
    // sessionChecked/setupDone: der Kanal startet erst dann (Effekt oben), danach sofort senden.
  }, [
    sessionChecked,
    setupDone,
    players,
    teamACups,
    teamBCups,
    teamACupSlots,
    teamBCupSlots,
    pendingCupIdsForTeamA,
    pendingCupIdsForTeamB,
    teamAScore,
    teamBScore,
    startingTeam,
    extraOwed,
    activeTeamForDisplay,
    phase,
    finalWinner,
    redemptionTeam,
    redemptionRound,
    redemptionThrowsNeeded,
    throwsPerPlayer,
    turnState,
    overtimeCount,
    events,
  ]);

  /*
   * RUNDE AUFLÖSEN
   *
   * Wird aufgerufen, sobald alle Spieler des aktiven Teams geworfen
   * haben (siehe describeRoundAfter in handleMiss/handleSaveHit). Bis
   * dahin standen die getroffenen Becher nur markiert da.
   *
   * Jetzt wird abgerechnet (Details siehe planRoundResolution): Die
   * Treffer der Runde ergeben eine Gesamtzahl Becher. Bis zur letzten
   * erreichten Umstell-Schwelle (7 auf 6, 4 auf 3, 2 auf 1) werden
   * markierte Becher entfernt - die Neuaufstellung ergibt sich
   * danach automatisch über useCupSlotAssignment. Was dann noch zu
   * entfernen ist, wird anschließend über das Extra-Treffer-Overlay
   * frei aus der NEUEN Formation gewählt.
   */

  const resolveRound = (hitsThisRound: RoundHit[], activeTeamThisRound: "A" | "B") => {
    if (hitsThisRound.length === 0) {
      return;
    }

    const opponentCups = activeTeamThisRound === "A" ? teamBCups : teamACups;
    const setOpponentCups = activeTeamThisRound === "A" ? setTeamBCups : setTeamACups;

    const remainingIds = opponentCups.filter((cup) => !cup.hit).map((cup) => cup.id);

    const markedIds = Array.from(new Set(hitsThisRound.flatMap((hit) => hit.cupIds)));

    const plan = planRoundResolution(remainingIds, markedIds, calculateTotalCups(hitsThisRound));

    if (plan.removeNow.length > 0) {
      setOpponentCups((current) =>
        current.map((cup) => (plan.removeNow.includes(cup.id) ? { ...cup, hit: true } : cup)),
      );
    }

    setRoundHits([]);

    if (plan.freePicks > 0) {
      setExtraOwed(plan.freePicks);
      setExtraTeam(activeTeamThisRound);

      const lastShooter = hitsThisRound[hitsThisRound.length - 1];
      setExtraPlayerName(lastShooter?.playerName ?? "");
    }
  };

  /*
   * PHASENWECHSEL
   */

  const enterRedemption = (winnerTeam: "A" | "B") => {
    setPhase({ kind: "redemption", winnerTeam });
    setRedemptionRound([]);
    setPendingRedemptionOutcome(null);
    setUndoFloor(events.length);
  };

  /*
   * Verlängerung: beide Teams bekommen neue Becher. Die alten bleiben
   * als "getroffen" im Array (ihre IDs stehen in den gespeicherten
   * Aktionen), die neuen bekommen fortlaufende, eindeutige IDs - sonst
   * ließen sich Treffer der Verlängerung später nicht mehr von denen
   * des regulären Spiels unterscheiden. Wer beginnt, wird wie zu
   * Spielbeginn über das "Wer beginnt?"-Overlay gewählt.
   */

  const startOvertime = () => {
    const firstId = 10 + overtimeCount * OVERTIME_CUP_COUNT;

    const createOvertimeCups = (): Cup[] =>
      Array.from({ length: OVERTIME_CUP_COUNT }, (_, index) => ({
        id: firstId + index + 1,
        hit: false,
      }));

    setTeamACups((current) => [...current, ...createOvertimeCups()]);
    setTeamBCups((current) => [...current, ...createOvertimeCups()]);

    setOvertimeCount((current) => current + 1);
    setPhase({ kind: "regular" });
    setRedemptionRound([]);
    setPendingRedemptionOutcome(null);
    setTurnEpochStart(events.length);
    setUndoFloor(events.length);
    setStartingTeam(null);
  };

  /*
   * SPIELENDE PRÜFEN
   *
   * Läuft erst, wenn nichts mehr abgerechnet wird (keine offene Runde,
   * keine offenen Bonus-Becher) und entscheidet dann, wie es
   * weitergeht:
   * - normales Spiel: hat ein Team keine Becher mehr -> Endphase
   * - Endphase: Runde zu Ende -> Verlängerung (alle Becher getroffen),
   *   nochmal werfen (alle Werfer trafen) oder Match vorbei
   */

  useEffect(() => {
    if (!setupDone || finalWinner !== null) {
      return;
    }

    if (extraOwed > 0 || roundHits.length > 0) {
      return;
    }

    const teamARemaining = teamACups.filter((cup) => !cup.hit).length;
    const teamBRemaining = teamBCups.filter((cup) => !cup.hit).length;

    if (phase.kind === "regular") {
      if (teamBRemaining === 0 && teamARemaining > 0) {
        enterRedemption("A");
      } else if (teamARemaining === 0 && teamBRemaining > 0) {
        enterRedemption("B");
      }

      return;
    }

    if (!pendingRedemptionOutcome) {
      return;
    }

    const winnerRemaining = phase.winnerTeam === "A" ? teamARemaining : teamBRemaining;

    if (winnerRemaining === 0) {
      startOvertime();
      return;
    }

    if (pendingRedemptionOutcome.allHit) {
      setRedemptionRound([]);
      setPendingRedemptionOutcome(null);
      return;
    }

    setFinalWinner(phase.winnerTeam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    setupDone,
    finalWinner,
    extraOwed,
    roundHits,
    teamACups,
    teamBCups,
    phase,
    pendingRedemptionOutcome,
  ]);

  /*
   * Ist die Runde mit diesem Wurf komplett? Normales Spiel: alle
   * Spieler des aktiven Teams haben geworfen. Endphase: so viele
   * Würfe wie erlaubt (siehe redemptionThrowsNeeded) geworfen wurden.
   */

  const describeRoundAfter = (player: MatchPlayer, type: "hit" | "miss"): RoundCompletion => {
    if (phase.kind === "redemption" && redemptionTeam) {
      const thrown = [...redemptionRound, { playerId: player.id, type }];

      return {
        activeTeam: redemptionTeam,
        complete: thrown.length >= redemptionThrowsNeeded,
        redemptionThrown: thrown,
        allHit: thrown.every((item) => item.type === "hit"),
      };
    }

    const activeTeamPlayers = players.filter((item) => item.team === turnState.activeTeam);

    /* Würfe der laufenden Runde INKL. des Wurfs, der gerade passiert. */
    const throwsAfter = (item: MatchPlayer) =>
      (turnState.throwCounts.get(item.id) ?? 0) + (item.id === player.id ? 1 : 0);

    return {
      activeTeam: turnState.activeTeam,
      complete: activeTeamPlayers.every((item) => throwsAfter(item) >= throwsPerPlayer),
      redemptionThrown: null,
      allHit: false,
    };
  };

  const handleHit = (player: MatchPlayer) => {
    if (!canPlayerAct(player)) {
      return;
    }

    setSelectedPlayer(player);

    setShowHitOverlay(true);
  };

  /*
   * DANEBEN
   */

  const handleMiss = (player: MatchPlayer) => {
    if (!canPlayerAct(player)) {
      return;
    }

    const now = new Date();

    const event: MatchEvent = {
      id: crypto.randomUUID(),

      playerId: player.id,

      playerName: player.name,

      type: "miss",

      timestamp: now.toLocaleTimeString([], {
        hour: "2-digit",

        minute: "2-digit",
      }),

      timestampMs: now.getTime(),
    };

    /*
     * Prüfen, ob DIESE Aktion die Runde komplett macht - BEVOR das
     * Event hinzugefügt wird (turnState bzw. redemptionRound spiegeln
     * den Stand VOR dieser Aktion wider).
     */
    const round = describeRoundAfter(player, "miss");

    setEvents((current) => [...current, event]);

    setPlayers((current) =>
      current.map((item) =>
        item.id === player.id
          ? {
              ...item,

              throws: item.throws + 1,
            }
          : item,
      ),
    );

    if (round.redemptionThrown) {
      setRedemptionRound(round.redemptionThrown);
    }

    if (round.complete) {
      if (round.redemptionThrown) {
        setPendingRedemptionOutcome({ allHit: round.allHit });
      }

      resolveRound(roundHits, round.activeTeam);
    }
  };

  /*
   * SPECIAL SPEICHERN (STRAFBECHER / UMGEWORFEN)
   *
   * Der Becher wird dem gewählten Spieler gutgeschrieben (Strafbecher: er
   * hat den Gegner dazu gebracht, umgeworfen: der Becher des Gegners fiel
   * um) und sofort entfernt - wie ein Bonus-Becher, unabhängig vom
   * Runden-System. Es ist KEIN Wurf: der Spieler behält seinen Wurf der
   * Runde, Würfe/Treffer/Quote ändern sich nicht (siehe turnState,
   * teamStats und isNonThrowHitType), und es wird kein Treffer für die
   * Rundenabrechnung vorgemerkt.
   */

  const handleSaveCreditedCup = ({
    shotType,
    cupIds,
  }: {
    shotType: ShotType;

    cupIds: number[];
  }) => {
    if (!specialPlayer || cupIds.length === 0 || !isNonThrowHitType(shotType)) {
      return;
    }

    const now = new Date();

    const event: MatchEvent = {
      id: crypto.randomUUID(),

      playerId: specialPlayer.id,

      playerName: specialPlayer.name,

      type: "hit",

      shooterTeam: specialPlayer.team,

      shotType,

      cupIds,

      timestamp: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),

      timestampMs: now.getTime(),
    };

    setEvents((current) => [...current, event]);

    const removeCups = (cups: Cup[]) =>
      cups.map((cup) => (cupIds.includes(cup.id) ? { ...cup, hit: true } : cup));

    if (specialPlayer.team === "A") {
      setTeamBCups(removeCups);
    } else {
      setTeamACups(removeCups);
    }

    setSpecialPlayer(null);
  };

  /*
   * TREFFER SPEICHERN
   */

  const handleSaveHit = ({
    shotType,
    cupIds,
  }: {
    shotType: ShotType;

    cupIds: number[];
  }) => {
    if (!selectedPlayer) {
      return;
    }

    const now = new Date();

    /*
     * BECHERPOSITION FESTHALTEN
     *
     * Jetzt, im Moment des Wurfs, ist die Formation noch die, auf die
     * geworfen wurde (getroffene Becher werden erst am Rundenende
     * abgerechnet). Später ließe sich das nicht mehr sauber
     * rekonstruieren, weil nach einem Re-Rack neu angeordnet wird.
     */

    const targetCups = selectedPlayer.team === "A" ? teamBCups : teamACups;
    const targetSlots = selectedPlayer.team === "A" ? teamBCupSlots : teamACupSlots;
    const targetTier = getFormationTier(targetCups.filter((cup) => !cup.hit).length);

    const recordedFormation: RecordedFormation | undefined =
      targetTier === "ten" || targetTier === "six" || targetTier === "three"
        ? targetTier
        : undefined;

    const recordedSlots = recordedFormation
      ? cupIds
          .map((cupId) => targetSlots[cupId])
          .filter((slot): slot is number => slot !== undefined)
          .map((slot) => getShooterViewSlot(slot, recordedFormation, selectedPlayer.team))
      : [];

    const event: MatchEvent = {
      id: crypto.randomUUID(),

      playerId: selectedPlayer.id,

      playerName: selectedPlayer.name,

      type: "hit",

      shooterTeam: selectedPlayer.team,

      shotType,

      cupIds,

      formation: recordedFormation,

      hitSlots: recordedSlots.length > 0 ? recordedSlots : undefined,

      timestamp: now.toLocaleTimeString([], {
        hour: "2-digit",

        minute: "2-digit",
      }),

      timestampMs: now.getTime(),
    };

    setEvents((current) => [...current, event]);

    setPlayers((current) =>
      current.map((item) =>
        item.id === selectedPlayer.id
          ? {
              ...item,

              throws: item.throws + 1,

              hits: item.hits + 1,
            }
          : item,
      ),
    );

    const round = describeRoundAfter(selectedPlayer, "hit");

    const newRoundHit: RoundHit = {
      playerId: selectedPlayer.id,
      playerName: selectedPlayer.name,
      shooterTeam: selectedPlayer.team,
      cupIds,
      shotType,
    };

    if (round.redemptionThrown) {
      setRedemptionRound(round.redemptionThrown);
    }

    if (round.complete) {
      if (round.redemptionThrown) {
        setPendingRedemptionOutcome({ allHit: round.allHit });
      }

      /*
       * Direkt mit der vollständigen Liste auflösen, statt erst über
       * setRoundHits zu gehen und auf den nächsten Render zu warten -
       * roundHits (State) hätte an dieser Stelle im selben Tick noch
       * nicht den neuen Eintrag.
       */
      resolveRound([...roundHits, newRoundHit], round.activeTeam);
    } else {
      setRoundHits((current) => [...current, newRoundHit]);
    }

    setShowHitOverlay(false);

    setSelectedPlayer(null);
  };

  /*
   * EXTRA-TREFFER (BONUS-BECHER) SPEICHERN
   *
   * Läuft unabhängig vom normalen Runden-System - die Becher werden
   * hier sofort entfernt (kein weiteres Vormerken nötig, die Runde ist
   * an dieser Stelle schon aufgelöst). Ein dadurch ausgelöster
   * weiterer Re-Rack passiert wieder automatisch.
   */

  const handleSaveExtraTreffer = ({ cupIds }: { shotType: ShotType; cupIds: number[] }) => {
    if (!extraTeam || cupIds.length === 0) {
      return;
    }

    const now = new Date();

    const event: MatchEvent = {
      id: crypto.randomUUID(),

      playerId: "extra",

      playerName: extraPlayerName || t("extraTreffer"),

      type: "hit",

      shooterTeam: extraTeam,

      shotType: "extra",

      cupIds,

      timestamp: now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),

      timestampMs: now.getTime(),
    };

    setEvents((current) => [...current, event]);

    if (extraTeam === "A") {
      setTeamBCups((current) =>
        current.map((cup) => (cupIds.includes(cup.id) ? { ...cup, hit: true } : cup)),
      );
    } else {
      setTeamACups((current) =>
        current.map((cup) => (cupIds.includes(cup.id) ? { ...cup, hit: true } : cup)),
      );
    }

    setExtraOwed(0);
  };

  /*
   * LETZTE AKTION RÜCKGÄNGIG
   *
   * FIX: Da Becher jetzt erst am Rundenende entfernt werden, kann
   * die letzte Aktion entweder noch "offen" sein (steckt noch in
   * roundHits, Becher nie entfernt - dann reicht es, sie dort wieder
   * rauszunehmen) oder bereits aufgelöst (Becher schon entfernt -
   * dann wie bisher über previousState zurückrechnen).
   *
   * BEKANNTE EINSCHRÄNKUNG: Undo über eine bereits aufgelöste Runde
   * hinweg, die zusätzlich einen Extra-Treffer ausgelöst hat, wird
   * nicht vollständig zurückgedreht (der Bonus-Becher bliebe entfernt).
   * Ein seltener Randfall, der hier bewusst nicht abgedeckt wird.
   */

  const handleUndo = () => {
    if (!lastEvent || !canUndo) {
      return;
    }

    /*
     * Strafbecher/Umgeworfen zurücknehmen: nur den Becher zurückholen. Es war
     * kein Wurf, also bleiben Würfe/Treffer des Spielers, die Runde und die
     * vorgemerkten Treffer unberührt.
     */
    if (lastEvent.type === "hit" && isNonThrowHitType(lastEvent.shotType)) {
      setEvents((current) => current.slice(0, -1));

      const restoreCredited = (cups: Cup[]) =>
        cups.map((cup) => (lastEvent.cupIds.includes(cup.id) ? { ...cup, hit: false } : cup));

      if (lastEvent.shooterTeam === "A") {
        setTeamBCups(restoreCredited);
      } else {
        setTeamACups(restoreCredited);
      }

      return;
    }

    const stillPending = roundHits.some(
      (hit) =>
        hit.playerId === lastEvent.playerId &&
        hit.cupIds.join(",") === (lastEvent.type === "hit" ? lastEvent.cupIds.join(",") : ""),
    );

    setEvents((current) => current.slice(0, -1));

    if (phase.kind === "redemption") {
      setRedemptionRound((current) => current.slice(0, -1));
    }

    setPlayers((current) =>
      current.map((player) => {
        if (player.id !== lastEvent.playerId) {
          return player;
        }

        if (lastEvent.type === "miss") {
          return {
            ...player,

            throws: Math.max(0, player.throws - 1),
          };
        }

        return {
          ...player,

          throws: Math.max(0, player.throws - 1),

          hits: Math.max(0, player.hits - 1),
        };
      }),
    );

    if (lastEvent.type === "hit" && stillPending) {
      /*
       * Noch nicht aufgelöst - einfach aus den vorgemerkten Treffern
       * entfernen, die Becher standen ja noch nie als "hit" drin.
       */
      setRoundHits((current) => {
        /*
         * Nur EINEN Eintrag entfernen (den letzten passenden): Bei 1 gegen
         * 1 kann derselbe Spieler in einer Runde zweimal denselben Becher
         * treffen - ein filter() würde dann beide vormerken-Einträge
         * löschen, obwohl nur ein Wurf zurückgenommen wird.
         */
        let removeIndex = -1;

        current.forEach((hit, index) => {
          if (
            hit.playerId === lastEvent.playerId &&
            hit.cupIds.join(",") === lastEvent.cupIds.join(",")
          ) {
            removeIndex = index;
          }
        });

        return removeIndex === -1 ? current : current.filter((_, index) => index !== removeIndex);
      });

      return;
    }

    if (lastEvent.type === "hit") {
      /*
       * Bereits aufgelöst - Becher direkt zurückholen. Das Team kommt
       * jetzt vom Event selbst (shooterTeam) statt über einen
       * Spieler-Lookup - bei Extra-Treffern (playerId "extra") hätte
       * der Lookup nie einen Spieler gefunden, die Becher wären
       * beim Rückgängigmachen weg geblieben.
       */
      const restoreCups = (cups: Cup[]) =>
        cups.map((cup) => (lastEvent.cupIds.includes(cup.id) ? { ...cup, hit: false } : cup));

      if (lastEvent.shooterTeam === "A") {
        setTeamBCups(restoreCups);
      } else {
        setTeamACups(restoreCups);
      }

      /*
       * Wurde ein Extra-Treffer zurückgenommen, ist der Anspruch auf
       * diesen Bonus-Becher wieder offen - das Auswahl-Overlay öffnet
       * sich erneut, damit er (neu) gewählt werden kann.
       */
      if (lastEvent.shotType === "extra") {
        setExtraTeam(lastEvent.shooterTeam);
        setExtraPlayerName(lastEvent.playerName);
        setExtraOwed(lastEvent.cupIds.length);
      }
    }
  };

  /*
   * SPIELER-LOBBY
   */

  if (!sessionChecked) {
    return (
      <main className="min-h-screen bg-[#07090d] px-5 py-6 text-white">
        <div className="mx-auto max-w-3xl text-sm font-bold text-white/40">Lade Match …</div>
      </main>
    );
  }

  if (!setupDone) {
    return (
      <PlayerSetup
        lobbyId={lobbyId}
        onStart={(chosenPlayers) => {
          setPlayers(chosenPlayers);
          setSetupDone(true);
        }}
      />
    );
  }

  if (state.isFinished) {
    return (
      <>
        {saveError && (
          <div className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-3 border-b border-red-400/20 bg-red-400/10 px-5 py-3 text-center text-xs font-bold text-red-300">
            <span>{saveError}</span>

            <button
              type="button"
              onClick={handleRetrySave}
              className="shrink-0 rounded-full border border-red-400/30 bg-red-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-red-200 transition hover:bg-red-400/20"
            >
              {t("erneutVersuchen")}
            </button>
          </div>
        )}

        <MatchResult stats={matchStats} />
      </>
    );
  }

  return (
    <main className="relative isolate flex h-dvh flex-col overflow-hidden bg-[#050813] text-white">
      {/* Hintergrund: blauer Schein links, roter rechts (nur Optik) */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 60% 45% at 15% 0%, rgba(37,99,235,0.30), transparent 70%), radial-gradient(ellipse 55% 45% at 90% 25%, rgba(220,38,38,0.22), transparent 70%), radial-gradient(ellipse 60% 40% at 50% 100%, rgba(37,99,235,0.16), transparent 70%)",
        }}
      />

      {/* HEADER */}

      <header
        className="
          shrink-0
          border-b
          border-blue-400/15
          bg-black/30
          px-5
          py-3
          backdrop-blur-xl
        "
      >
        <div
          className="
            mx-auto
            flex
            max-w-7xl
            items-center
            justify-between
          "
        >
          <div>
            <div
              className="
                text-[9px]
                font-bold
                uppercase
                tracking-[0.2em]
                text-blue-400
              "
            >
              {t("pongStats")}
            </div>

            <h1
              className="
                mt-0.5
                text-base
                font-black
                uppercase
              "
            >
              {t("freitagAbend")}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <div
              className="
                flex
                items-center
                gap-2
                text-[10px]
                font-bold
                uppercase
                tracking-wider
                text-blue-300
              "
            >
              <span
                className="
                  h-2
                  w-2
                  rounded-full
                  bg-blue-400
                  shadow-[0_0_10px_rgba(96,165,250,0.95)]
                "
              />
              {t("matchLive")}
            </div>

            <button
              type="button"
              onClick={() => setShowAbortConfirm(true)}
              className="rounded-full border border-red-500/60 bg-red-500/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-red-200 shadow-[0_0_14px_rgba(239,68,68,0.35)] transition hover:bg-red-500/20"
            >
              {t("abbruch")}
            </button>
          </div>
        </div>
      </header>

      {/* ENDPHASE-HINWEIS */}

      {phase.kind === "redemption" && redemptionTeam && finalWinner === null && (
        <div className="shrink-0 border-b border-yellow-400/20 bg-yellow-400/[0.07] px-5 py-1.5 text-center text-[10px] font-black uppercase tracking-[0.12em] text-yellow-300 lg:text-xs">
          {t("endphaseTeamWirftAuf", {
            redemptionTeam,
            redemptionTargetRemaining,
            redemptionWinnerTeam: redemptionWinnerTeam ?? "",
            length: redemptionRound.length,
            redemptionThrowsNeeded,
          })}
        </div>
      )}

      {/* MOBILE (< lg) */}

      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden px-4 py-1.5 lg:hidden">
        <div className="flex shrink-0 gap-2">
          <div className="w-[34%] shrink-0">
            <BeerPongTable
              teamACups={teamACups}
              teamBCups={teamBCups}
              teamACupSlots={teamACupSlots}
              teamBCupSlots={teamBCupSlots}
              selectable={false}
              narrow
              pendingCupIds={[...pendingCupIdsForTeamA, ...pendingCupIdsForTeamB]}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {/* SCORE */}

            <div className="shrink-0 rounded-xl border border-blue-400/40 bg-gradient-to-r from-blue-600/30 via-[#080b16]/70 to-red-600/30 p-2 shadow-[0_0_16px_rgba(59,130,246,0.22)] backdrop-blur-md">
              <div className="flex items-center justify-center gap-3">
                <div className="text-center">
                  <div className="text-[7px] font-bold uppercase tracking-wider text-blue-300">
                    {t("teamA")}
                  </div>
                  <div className="text-lg font-black">{teamAScore}</div>
                </div>

                <div className="text-sm font-black text-white/60">:</div>

                <div className="text-center">
                  <div className="text-[7px] font-bold uppercase tracking-wider text-red-300">
                    {t("teamB")}
                  </div>
                  <div className="text-lg font-black">{teamBScore}</div>
                </div>
              </div>
            </div>

            {/* LETZTE AKTIONEN */}

            <div className="shrink-0 rounded-xl border border-blue-400/20 bg-white/[0.03] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-md">
              <div className="mb-1 text-[7px] font-black uppercase tracking-[0.18em] text-white/30">
                {t("letzteAktionen")}
              </div>

              <div className="space-y-1">
                {events.length === 0 ? (
                  <div className="text-[9px] text-white/20">{t("nochKeineAktionen")}</div>
                ) : (
                  events
                    .slice()
                    .reverse()
                    .slice(0, 4)
                    .map((event) => (
                      <div
                        key={event.id}
                        className="flex items-center justify-between gap-1 rounded-md bg-white/[0.025] px-1.5 py-1"
                      >
                        <span className="truncate text-[9px] font-bold text-white">
                          {event.playerName}
                        </span>

                        <span className="shrink-0 text-[8px] text-white/20">{event.timestamp}</span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* TEAM-PANELS */}

        {(["A", "B"] as const).map((team) => (
          <div key={team} className="shrink-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <div
                className={`text-[9px] font-black uppercase tracking-[0.15em] ${
                  team === "A"
                    ? "text-blue-400 [text-shadow:0_0_12px_rgba(59,130,246,0.7)]"
                    : "text-red-500 [text-shadow:0_0_12px_rgba(239,68,68,0.7)]"
                }`}
              >
                {t("team", { team })}
              </div>

              {startingTeam && activeTeamForDisplay === team && extraOwed === 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[7px] font-black uppercase tracking-[0.15em] ${
                    team === "A"
                      ? "border border-blue-400/40 bg-blue-500/15 text-blue-200"
                      : "border border-red-400/40 bg-red-500/15 text-red-200"
                  }`}
                >
                  {t("amZug", {
                    v: getRoundThrowLabel(team) ? ` · ${getRoundThrowLabel(team)}` : "",
                  })}
                </span>
              )}
            </div>

            <div
              className={`rounded-2xl border p-2.5 backdrop-blur-md ${
                team === "A"
                  ? "border-blue-400/35 bg-gradient-to-br from-blue-500/[0.12] to-[#0a1226]/70 shadow-[0_0_18px_rgba(59,130,246,0.18)]"
                  : "border-red-400/35 bg-gradient-to-br from-red-500/[0.12] to-[#190b12]/70 shadow-[0_0_18px_rgba(239,68,68,0.18)]"
              }`}
            >
              {players
                .filter((player) => player.team === team)
                .map((player, index) => {
                  const hitRate =
                    player.throws > 0 ? Math.round((player.hits / player.throws) * 100) : 0;

                  const playerDisabled = !canPlayerAct(player);

                  return (
                    <div
                      key={player.id}
                      className={index > 0 ? "mt-2 border-t border-white/[0.06] pt-2" : ""}
                    >
                      <div
                        className={`flex items-center justify-between gap-2 transition-opacity ${
                          playerDisabled ? "opacity-45" : "opacity-100"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <div
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[9px] font-black ${
                              team === "A"
                                ? "bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/70 shadow-[0_0_10px_rgba(59,130,246,0.4)]"
                                : "bg-red-500/15 text-red-300 ring-1 ring-red-400/70 shadow-[0_0_10px_rgba(239,68,68,0.4)]"
                            }`}
                          >
                            {player.initials}
                          </div>

                          <span className="truncate text-[11px] font-black uppercase tracking-tight text-white">
                            {player.name}
                          </span>
                        </div>

                        <span className="shrink-0 text-[10px] font-black text-white">
                          {hitRate}%
                        </span>
                      </div>

                      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMiss(player)}
                          disabled={playerDisabled}
                          className="min-h-7 rounded-lg border border-white/[0.12] bg-white/[0.07] text-[9px] font-black uppercase tracking-[0.1em] text-white/75 transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {t("daneben")}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleHit(player)}
                          disabled={playerDisabled}
                          className="min-h-7 rounded-lg border border-blue-300/50 bg-gradient-to-b from-blue-400 to-blue-600 text-[9px] font-black uppercase tracking-[0.1em] text-white shadow-[0_0_12px_rgba(59,130,246,0.5)] transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:border-blue-400/20 disabled:from-blue-500/25 disabled:to-blue-600/25 disabled:text-white/45 disabled:shadow-none"
                        >
                          {t("getroffen")}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSpecial(player)}
                          disabled={!canUseSpecial}
                          className="min-h-7 rounded-lg border border-yellow-400/50 bg-yellow-400/[0.08] text-[9px] font-black uppercase tracking-[0.1em] text-yellow-300 transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {t("special")}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        ))}

        {/* UNDO */}

        <div className="flex shrink-0 justify-center">
          <button
            type="button"
            disabled={!canUndo}
            onClick={handleUndo}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/[0.09] px-5 py-2.5 text-[11px] font-black uppercase tracking-[0.15em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md transition hover:bg-white/[0.15] active:scale-[0.98] disabled:cursor-not-allowed disabled:border-white/[0.06] disabled:bg-white/[0.02] disabled:text-white/20"
          >
            {t("rueckgaengig")}
          </button>
        </div>
      </div>

      {/* DESKTOP (ab lg) */}

      <div
        className="
          mx-auto
          hidden
          w-full
          max-w-7xl
          grid-cols-1
          gap-4
          px-5
          py-4
          lg:grid
          lg:flex-1
          lg:min-h-0
          lg:grid-cols-[1fr_minmax(0,540px)_1fr]
          lg:gap-6
        "
      >
        {/* LINKS: TEAM A */}

        <div className="flex min-h-0 flex-col gap-3">
          <div className="flex items-center gap-2">
            <div
              className="
                text-[10px]
                font-black
                uppercase
                tracking-[0.2em]
                text-blue-400
                [text-shadow:0_0_14px_rgba(59,130,246,0.7)]
              "
            >
              {t("teamA")}
            </div>

            {startingTeam && activeTeamForDisplay === "A" && extraOwed === 0 && (
              <span className="rounded-full border border-blue-400/40 bg-blue-500/15 px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.15em] text-blue-200">
                {t("amZug", { v: getRoundThrowLabel("A") ? ` · ${getRoundThrowLabel("A")}` : "" })}
              </span>
            )}
          </div>

          <div className="shrink-0 space-y-2">
            {players
              .filter((player) => player.team === "A")
              .map((player) => (
                <PlayerCard
                  key={player.id}
                  player={player}
                  onHit={handleHit}
                  onMiss={handleMiss}
                  onSpecial={handleSpecial}
                  disabled={!canPlayerAct(player)}
                  specialDisabled={!canUseSpecial}
                />
              ))}
          </div>

          {/* MATCH STATISTIK TEAM A */}

          <div
            className="
              shrink-0
              rounded-2xl
              border
              border-blue-400/30
              bg-gradient-to-br
              from-blue-500/[0.08]
              to-white/[0.02]
              p-4
              shadow-[0_0_18px_rgba(59,130,246,0.12),inset_0_1px_0_rgba(255,255,255,0.05)]
              backdrop-blur-md
            "
          >
            <div
              className="
                mb-3
                text-[9px]
                font-black
                uppercase
                tracking-[0.18em]
                text-white/60
              "
            >
              {t("matchStatistik")}
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <StatIcon kind="throws" team="A" />
                <div className="mt-1 text-xl font-black">{teamStats.A.throwsCount}</div>
                <div className="text-[8px] uppercase tracking-wider text-white/45">
                  {t("wuerfe")}
                </div>
              </div>

              <div>
                <StatIcon kind="hits" team="A" />
                <div className="mt-1 text-xl font-black">{teamStats.A.hitsCount}</div>
                <div className="text-[8px] uppercase tracking-wider text-white/45">
                  {t("treffer")}
                </div>
              </div>

              <div>
                <StatIcon kind="cups" team="A" />
                <div className="mt-1 text-xl font-black">{teamStats.A.opponentCupsRemaining}</div>
                <div className="text-[8px] uppercase tracking-wider text-white/45">
                  {t("becher")}
                </div>
              </div>
            </div>
          </div>

          {/* LETZTE AKTIONEN */}

          <div
            className="
              flex
              flex-col
              rounded-2xl
              border
              border-blue-400/20
              bg-white/[0.03]
              p-4
              shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]
              backdrop-blur-md
              lg:min-h-0
              lg:flex-1
            "
          >
            <div
              className="
                mb-2
                shrink-0
                text-[9px]
                font-black
                uppercase
                tracking-[0.18em]
                text-white/60
              "
            >
              {t("letzteAktionen")}
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto lg:max-h-none lg:min-h-0 lg:flex-1">
              {events.length === 0 ? (
                <div className="text-xs text-white/20">{t("nochKeineAktionen")}</div>
              ) : (
                events
                  .slice()
                  .reverse()
                  .map((event) => (
                    <div
                      key={event.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.025] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white">{event.playerName}</span>

                        <span className="ml-2 text-[10px] text-white/30">
                          {event.type === "miss"
                            ? t("daneben")
                            : event.shotType === "single"
                              ? t("einzeltreffer")
                              : event.shotType === "bounce"
                                ? t("aufhuepfen")
                                : event.shotType === "trickshot"
                                  ? t("trickshot")
                                  : event.shotType === "penalty"
                                    ? t("strafbecher")
                                    : event.shotType === "knockover"
                                      ? t("umgeworfen")
                                      : t("extraTreffer")}
                        </span>
                      </div>

                      <span className="shrink-0 text-[9px] text-white/20">{event.timestamp}</span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>

        {/* MITTE: SPIELFELD */}

        <div className="order-first flex min-h-0 items-center justify-center lg:order-none">
          <BeerPongTable
            teamACups={teamACups}
            teamBCups={teamBCups}
            teamACupSlots={teamACupSlots}
            teamBCupSlots={teamBCupSlots}
            selectable={false}
            pendingCupIds={[...pendingCupIdsForTeamA, ...pendingCupIdsForTeamB]}
          />
        </div>

        {/* RECHTS: TEAM B */}

        <div className="flex min-h-0 flex-col gap-3">
          <div className="flex items-center gap-2">
            <div
              className="
                text-[10px]
                font-black
                uppercase
                tracking-[0.2em]
                text-red-500
                [text-shadow:0_0_14px_rgba(239,68,68,0.7)]
              "
            >
              {t("teamB")}
            </div>

            {startingTeam && activeTeamForDisplay === "B" && extraOwed === 0 && (
              <span className="rounded-full border border-red-400/40 bg-red-500/15 px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.15em] text-red-200">
                {t("amZug", { v: getRoundThrowLabel("B") ? ` · ${getRoundThrowLabel("B")}` : "" })}
              </span>
            )}
          </div>

          <div className="shrink-0 space-y-2">
            {players
              .filter((player) => player.team === "B")
              .map((player) => (
                <PlayerCard
                  key={player.id}
                  player={player}
                  onHit={handleHit}
                  onMiss={handleMiss}
                  onSpecial={handleSpecial}
                  disabled={!canPlayerAct(player)}
                  specialDisabled={!canUseSpecial}
                />
              ))}
          </div>

          {/* MATCH STATISTIK TEAM B */}

          <div
            className="
              shrink-0
              rounded-2xl
              border
              border-red-400/30
              bg-gradient-to-br
              from-red-500/[0.08]
              to-white/[0.02]
              p-4
              shadow-[0_0_18px_rgba(239,68,68,0.12),inset_0_1px_0_rgba(255,255,255,0.05)]
              backdrop-blur-md
            "
          >
            <div
              className="
                mb-3
                text-[9px]
                font-black
                uppercase
                tracking-[0.18em]
                text-white/60
              "
            >
              {t("matchStatistik")}
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <StatIcon kind="throws" team="B" />
                <div className="mt-1 text-xl font-black">{teamStats.B.throwsCount}</div>
                <div className="text-[8px] uppercase tracking-wider text-white/45">
                  {t("wuerfe")}
                </div>
              </div>

              <div>
                <StatIcon kind="hits" team="B" />
                <div className="mt-1 text-xl font-black">{teamStats.B.hitsCount}</div>
                <div className="text-[8px] uppercase tracking-wider text-white/45">
                  {t("treffer")}
                </div>
              </div>

              <div>
                <StatIcon kind="cups" team="B" />
                <div className="mt-1 text-xl font-black">{teamStats.B.opponentCupsRemaining}</div>
                <div className="text-[8px] uppercase tracking-wider text-white/45">
                  {t("becher")}
                </div>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1" />

          {/* SCORE */}

          <div className="flex shrink-0 items-center justify-around gap-6 rounded-2xl border border-blue-400/50 bg-gradient-to-r from-blue-600/35 via-[#080b16]/80 to-red-600/35 px-6 py-3 shadow-[0_0_22px_rgba(59,130,246,0.25),0_0_22px_rgba(239,68,68,0.18),inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-md">
            <div className="text-center">
              <div className="text-[9px] font-bold uppercase tracking-wider text-blue-300">
                {t("teamA")}
              </div>
              <div className="text-4xl font-black [text-shadow:0_0_16px_rgba(59,130,246,0.8)]">
                {teamAScore}
              </div>
            </div>

            <div className="text-2xl font-black text-white/70">:</div>

            <div className="text-center">
              <div className="text-[9px] font-bold uppercase tracking-wider text-red-300">
                {t("teamB")}
              </div>
              <div className="text-4xl font-black [text-shadow:0_0_16px_rgba(239,68,68,0.8)]">
                {teamBScore}
              </div>
            </div>
          </div>

          {/* UNDO */}

          <div className="flex shrink-0 justify-center">
            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndo}
              className="
                flex
                w-full
                items-center
                justify-center
                gap-2.5
                rounded-xl
                border
                border-white/20
                bg-white/[0.09]
                px-6
                py-3.5
                text-xs
                font-black
                uppercase
                tracking-[0.15em]
                text-white
                shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]
                backdrop-blur-md
                transition
                hover:bg-white/[0.15]
                active:scale-[0.98]
                disabled:cursor-not-allowed
                disabled:border-white/[0.06]
                disabled:bg-white/[0.02]
                disabled:text-white/20
              "
            >
              {t("rueckgaengig")}
            </button>
          </div>
        </div>
      </div>

      {/* HIT OVERLAY (normaler Treffer) */}

      {showHitOverlay && selectedPlayer && (
        <HitOverlay
          playerName={selectedPlayer.name}
          playerTeam={selectedPlayer.team}
          teamACups={teamACups}
          teamBCups={teamBCups}
          teamACupSlots={teamACupSlots}
          teamBCupSlots={teamBCupSlots}
          onClose={() => {
            setShowHitOverlay(false);

            setSelectedPlayer(null);
          }}
          onSave={handleSaveHit}
        />
      )}

      {/* SPECIAL-OVERLAY (Umgeworfen / Strafbecher) */}

      {specialPlayer && (
        <HitOverlay
          playerName={specialPlayer.name}
          playerTeam={specialPlayer.team}
          teamACups={teamACups}
          teamBCups={teamBCups}
          teamACupSlots={teamACupSlots}
          teamBCupSlots={teamBCupSlots}
          mode="special"
          defaultShotType="knockover"
          onClose={() => setSpecialPlayer(null)}
          onSave={handleSaveCreditedCup}
        />
      )}

      {/* EXTRA-TREFFER-OVERLAY (Bonus-Becher nach Rundenauflösung) */}

      {extraOwed > 0 && extraTeam && (
        <HitOverlay
          playerName={extraPlayerName}
          playerTeam={extraTeam}
          teamACups={teamACups}
          teamBCups={teamBCups}
          teamACupSlots={teamACupSlots}
          teamBCupSlots={teamBCupSlots}
          defaultShotType="extra"
          requiredCupCount={extraOwed}
          onClose={() => {
            /*
             * Bewusst kein "Abbrechen" im Overlay selbst (siehe
             * HitOverlay.tsx) - über das X lässt sich der Anspruch
             * trotzdem verwerfen, falls z. B. die Hausregel im
             * Einzelfall doch nicht greifen soll.
             */
            setExtraOwed(0);
            setExtraTeam(null);
          }}
          onSave={handleSaveExtraTreffer}
        />
      )}

      {/* START-OVERLAY: WER BEGINNT? */}

      {!startingTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-blue-400/25 bg-[#0a1124]/95 p-6 text-center shadow-[0_0_40px_rgba(59,130,246,0.18)]">
            <div className="text-[9px] font-black uppercase tracking-[0.2em] text-white/40">
              {overtimeCount > 0 ? t("verlaengerung") : t("vorDemAnwurf")}
            </div>

            <h2 className="mt-1 text-lg font-black uppercase">{t("werBeginnt")}</h2>

            <div className="mt-5 space-y-2">
              <button
                type="button"
                onClick={() => setStartingTeam("A")}
                className="w-full rounded-xl border border-blue-400/50 bg-blue-500/15 px-4 py-3 text-sm font-black uppercase tracking-wider text-blue-200 shadow-[0_0_16px_rgba(59,130,246,0.3)] transition hover:bg-blue-500/25"
              >
                {t("teamA")}
              </button>

              <button
                type="button"
                onClick={() => setStartingTeam("B")}
                className="w-full rounded-xl border border-red-400/50 bg-red-500/15 px-4 py-3 text-sm font-black uppercase tracking-wider text-red-200 shadow-[0_0_16px_rgba(239,68,68,0.3)] transition hover:bg-red-500/25"
              >
                {t("teamB")}
              </button>

              <button
                type="button"
                onClick={() => setStartingTeam(Math.random() < 0.5 ? "A" : "B")}
                className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-[10px] font-black uppercase tracking-[0.15em] text-white/40 transition hover:bg-white/[0.06] hover:text-white"
              >
                {t("zufaelligEntscheiden")}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAbortConfirm(true)}
              className="mt-4 text-[10px] font-black uppercase tracking-[0.15em] text-white/25 transition hover:text-red-300"
            >
              {t("matchAbbrechen")}
            </button>
          </div>
        </div>
      )}

      {/* ABBRUCH BESTÄTIGEN - liegt über allem anderen, auch über dem Start-Overlay */}

      {showAbortConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/[0.08] bg-[#0c0f16] p-6 text-center">
            <div className="text-[9px] font-black uppercase tracking-[0.2em] text-red-400/70">
              {t("achtung")}
            </div>

            <h2 className="mt-1 text-lg font-black uppercase text-white">{t("matchAbbrechen2")}</h2>

            <p className="mt-2 text-xs text-white/40">{t("dasMatchWirdBeendet")}</p>

            <div className="mt-5 space-y-2">
              <button
                type="button"
                disabled={aborting}
                onClick={handleAbort}
                className="w-full rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm font-black uppercase tracking-wider text-red-400 transition hover:bg-red-400/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {aborting ? t("wirdAbgebrochen") : t("jaAbbrechen")}
              </button>

              <button
                type="button"
                disabled={aborting}
                onClick={() => setShowAbortConfirm(false)}
                className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-[10px] font-black uppercase tracking-[0.15em] text-white/40 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t("weiterspielen")}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
