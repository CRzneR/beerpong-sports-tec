import { createClient } from "@/lib/supabase/client";

import { isNonThrowAction } from "./matchLogic";
import { getSavedMatches, type SavedMatch } from "./matchStorage";
import { getRegisteredPlayerIds } from "./playerProfiles";
import {
  getMyTournamentOutcomes,
  type MyTournamentOutcome,
} from "@/app/[locale]/turniere/tournamentStorage";

/*
 * --------------------------------------------------------------------------
 * | ACHIEVEMENTS
 * --------------------------------------------------------------------------
 *
 * Wie es funktioniert:
 *
 * 1. evaluateAchievements() ist eine reine Rechenfunktion: Sie geht alle
 *    Matches eines Spielers in zeitlicher Reihenfolge durch und sagt pro
 *    Achievement, ob und wann (in welchem Match) es erreicht wurde, plus
 *    den Fortschritt. Dieselbe Funktion vergibt auch rückwirkend alles,
 *    was schon in alten Matches steckt.
 *
 * 2. syncAchievements() läuft beim Öffnen des Profils: Sie wertet aus,
 *    speichert neu erreichte Achievements in der Tabelle `achievements`
 *    und liefert die Anzeige-Daten. Freigeschaltet bleibt freigeschaltet,
 *    auch wenn sich die Statistik später verschlechtert oder
 *    zurückgesetzt wird.
 *
 * PARTNER: Achievements gibt es nur für Spiele mit Partner (mindestens zwei
 * Spieler im eigenen Team). Einzelspiele zählen für kein Achievement
 * (nicht für Marathon, nicht für Serien, nicht für Würfe).
 *
 * "GEWERTET": Ein Spiel ist gewertet, wenn ALLE Spieler darin
 * registriert sind (kein Gast). Das passt zur Rangliste, die ebenfalls
 * nur registrierte Spieler zeigt.
 *
 * Alle Schwellenwerte stehen unten in THRESHOLDS und lassen sich dort
 * ändern - die Beschreibungstexte werden daraus erzeugt.
 * --------------------------------------------------------------------------
 */

export const THRESHOLDS = {
  marathonMatches: 100,

  /* Mindestanzahl Würfe, damit "100 % Trefferquote" etwas bedeutet. */
  perfectionistMinThrows: 8,

  onFireStreak: 5,

  /* Ten in a Row: so viele Treffer in Folge ohne Fehlwurf (innerhalb eines Spiels). */
  tenInARowStreak: 10,

  unstoppableWins: 10,

  deadeyeThrows: 20,
  deadeyeMinHits: 12, // 60 % von 20

  lastShotMatches: 5,
  /* Dein Team hatte beim entscheidenden Treffer höchstens so viele Becher. */
  lastShotMaxOwnCups: 3,

  chosenOneWins: 10,
  chosenOneHits: 50,

  anomalyThrows: 30,
  anomalyMinHits: 24, // 80 % von 30

  /* The Comeback King: so viele Becher zurückliegen und das Spiel trotzdem gewinnen. */
  comebackDeficit: 5,

  /* Das perfekte Spiel: Endstand 10:0, der Gegner trifft keinen einzigen Becher. */
  perfectGameCups: 10,

  /* Undefeated Champion: Turnier gewonnen, ohne ein Spiel zu verlieren, ab dieser Größe. */
  undefeatedMinTeams: 8,
  undefeatedMinPlayers: 16,
};

export type AchievementKey =
  | "marathon"
  | "perfectionist"
  | "onFire"
  | "tenInARow"
  | "unstoppable"
  | "deadeye"
  | "lastShot"
  | "chosenOne"
  | "undefeatedChampion"
  | "tournamentWinner"
  | "comebackKing"
  | "anomaly"
  | "perfectGame";

export type AchievementDefinition = {
  key: AchievementKey;
  title: string;
  description: string;
  /**
   * false = lässt sich aktuell nicht auswerten (hängt an einer Funktion,
   * die es noch nicht gibt). Wird als "kommt später" angezeigt.
   */
  available: boolean;
  unavailableHint?: string;
  /**
   * Geheimes Achievement: Wird jederzeit normal freigeschaltet und gespeichert,
   * zeigt sich in der Anzeige aber erst, wenn ALLE anderen Achievements
   * geschafft sind. Bis dahin steht dort nur "Secret" (siehe syncAchievements).
   */
  secret?: boolean;
};

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    key: "marathon",
    title: "Marathon-Spieler",
    description: `Absolviere ${THRESHOLDS.marathonMatches} Spiele mit Partner insgesamt.`,
    available: true,
  },
  {
    key: "perfectionist",
    title: "Perfektionist",
    description: `Beende ein Spiel mit 100 % Trefferquote (mindestens ${THRESHOLDS.perfectionistMinThrows} Würfe).`,
    available: true,
  },
  {
    key: "onFire",
    title: "On Fire",
    description: `Erziele ${THRESHOLDS.onFireStreak} Treffer in Folge.`,
    available: true,
  },
  {
    key: "unstoppable",
    title: "Unaufhaltsam",
    description: `Gewinne ${THRESHOLDS.unstoppableWins} gewertete Spiele in Folge. Jede Niederlage unterbricht die Serie. Siege in Spielen mit Gästen zählen nicht.`,
    available: true,
  },
  {
    key: "tenInARow",
    title: "Ten in a Row",
    description: `Erziele ${THRESHOLDS.tenInARowStreak} Treffer in Folge ohne einen Fehlwurf.`,
    available: true,
  },
  {
    key: "deadeye",
    title: "Deadeye",
    description: `Erreiche mindestens 60 % Trefferquote in ${THRESHOLDS.deadeyeThrows} Würfen.`,
    available: true,
  },
  {
    key: "lastShot",
    title: "Last Shot Standing",
    description: `Gewinne ${THRESHOLDS.lastShotMatches} gewertete Spiele, in denen du selbst den entscheidenden letzten Treffer erzielst (nicht dein Partner), während dein Team nur noch höchstens ${THRESHOLDS.lastShotMaxOwnCups} Becher hatte.`,
    available: true,
  },
  {
    key: "chosenOne",
    title: "The Chosen One",
    description: `Gewinne ${THRESHOLDS.chosenOneWins} gewertete Spiele in Folge, mit mindestens ${THRESHOLDS.chosenOneHits} Treffern über diese Spiele. Jede Niederlage unterbricht die Serie.`,
    available: true,
  },
  {
    key: "undefeatedChampion",
    title: "Undefeated Champion",
    description: `Gewinne ein Turnier mit mindestens ${THRESHOLDS.undefeatedMinPlayers} Teilnehmern oder ${THRESHOLDS.undefeatedMinTeams} Teams ohne Niederlage.`,
    available: true,
  },
  {
    key: "tournamentWinner",
    title: "Turniersieger",
    description:
      "Gewinne ein Turnier in der Pong League. Dein Profil muss dafür mit deinem Team verknüpft sein.",
    available: true,
  },
  {
    key: "comebackKing",
    title: "The Comeback King",
    description: `Hole einen Rückstand von mindestens ${THRESHOLDS.comebackDeficit} Bechern auf und gewinne das gewertete Spiel.`,
    available: true,
  },
  {
    key: "anomaly",
    title: "Statistical Anomaly",
    description: `Erreiche 80 % Trefferquote über ${THRESHOLDS.anomalyThrows} Würfe in gewerteten Spielen.`,
    available: true,
  },
  {
    key: "perfectGame",
    title: "Das perfekte Spiel",
    description: `Gewinne ein gewertetes Spiel mit ${THRESHOLDS.perfectGameCups}:0, ohne dass der Gegner einen einzigen Becher trifft.`,
    available: true,
    secret: true,
  },
];

/* Texte, solange ein geheimes Achievement noch verborgen ist. */
export const SECRET_TITLE = "Secret";
export const SECRET_HINT =
  "Ein geheimes Achievement. Schalte alle anderen Achievements frei, dann zeigt es sich.";

/*
 * --------------------------------------------------------------------------
 * | AUSWERTUNG (reine Funktion)
 * --------------------------------------------------------------------------
 */

export type AchievementProgress = {
  current: number;
  target: number;
  label: string;
};

export type AchievementEvaluation = {
  key: AchievementKey;
  unlocked: boolean;
  /** Zeitpunkt (savedAt) des Matches, in dem es erreicht wurde. */
  unlockedAt: string | null;
  matchId: string | null;
  progress: AchievementProgress | null;
};

type EvalMatch = Pick<SavedMatch, "id" | "savedAt"> & {
  state: Pick<SavedMatch["state"], "players" | "actions" | "winner">;
};

/** Läuft über eine Folge von Würfen (1 = Treffer, 0 = Fehlwurf) mit festem Fenster. */
class ThrowWindow {
  private values: number[] = [];
  private sum = 0;
  best = 0;

  constructor(
    private readonly size: number,
    private readonly minHits: number,
  ) {}

  get length(): number {
    return this.values.length;
  }

  /** true, sobald das Fenster zum ersten Mal die Schwelle erreicht. */
  push(value: number): boolean {
    const hadReached = this.best >= this.minHits;

    this.values.push(value);
    this.sum += value;

    if (this.values.length > this.size) {
      this.sum -= this.values[this.values.length - 1 - this.size];
    }

    if (this.values.length >= this.size) {
      this.best = Math.max(this.best, this.sum);
    }

    return !hadReached && this.best >= this.minHits;
  }
}

export function evaluateAchievements(
  matches: EvalMatch[],
  playerId: string,
  registeredIds: Set<string>,
): AchievementEvaluation[] {
  const chronological = matches
    .filter((match) => {
      const me = match.state.players.find((player) => player.id === playerId);

      /* Nur Spiele mit Partner: mindestens zwei Spieler im eigenen Team. */
      return (
        Boolean(me) && match.state.players.filter((player) => player.team === me?.team).length >= 2
      );
    })
    .sort((a, b) => new Date(a.savedAt).getTime() - new Date(b.savedAt).getTime());

  const unlocks = new Map<AchievementKey, { at: string; matchId: string }>();

  const unlock = (key: AchievementKey, match: EvalMatch) => {
    if (!unlocks.has(key)) {
      unlocks.set(key, { at: match.savedAt, matchId: match.id });
    }
  };

  /* Zustand über alle Matches hinweg */

  let matchCount = 0;

  const deadeyeWindow = new ThrowWindow(THRESHOLDS.deadeyeThrows, THRESHOLDS.deadeyeMinHits);
  const anomalyWindow = new ThrowWindow(THRESHOLDS.anomalyThrows, THRESHOLDS.anomalyMinHits);

  let bestOnFireStreak = 0;
  /* Größter Becher-Vorsprung in einem gewonnenen, gewerteten Spiel (10 = perfektes Spiel). */
  let bestMargin = 0;
  let bestPerfectionRate = -1; // beste Trefferquote in einem Match mit genug Würfen

  let winStreak = 0;
  let bestWinStreak = 0;
  let streakHits: number[] = [];

  let lastShotCount = 0;

  /* Größter Becher-Rückstand, den du in einem gewonnenen, gewerteten Spiel aufgeholt hast. */
  let bestComeback = 0;

  for (const match of chronological) {
    const { players, actions, winner } = match.state;

    const me = players.find((player) => player.id === playerId);

    if (!me) {
      continue;
    }

    const rated = players.every((player) => registeredIds.has(player.id));
    const won = winner === me.team;
    const lost = Boolean(winner) && winner !== me.team;

    matchCount += 1;

    if (matchCount >= THRESHOLDS.marathonMatches) {
      unlock("marathon", match);
    }

    /* Eigene Würfe in Reihenfolge */

    let throws = 0;
    let hits = 0;
    let currentStreak = 0;
    let bestStreakInMatch = 0;

    for (const action of actions) {
      /* Strafbecher/Umgeworfen sind keine Würfe und zählen hier nicht mit. */
      if (action.playerId !== playerId || isNonThrowAction(action)) {
        continue;
      }

      const isHit = action.type === "hit" ? 1 : 0;

      throws += 1;
      hits += isHit;

      currentStreak = isHit ? currentStreak + 1 : 0;
      bestStreakInMatch = Math.max(bestStreakInMatch, currentStreak);

      if (bestOnFireStreak < bestStreakInMatch) {
        bestOnFireStreak = bestStreakInMatch;
      }

      if (currentStreak >= THRESHOLDS.onFireStreak) {
        unlock("onFire", match);
      }

      if (currentStreak >= THRESHOLDS.tenInARowStreak) {
        unlock("tenInARow", match);
      }

      if (deadeyeWindow.push(isHit)) {
        unlock("deadeye", match);
      }

      if (rated && anomalyWindow.push(isHit)) {
        unlock("anomaly", match);
      }
    }

    /* Perfektionist */

    if (throws >= THRESHOLDS.perfectionistMinThrows) {
      const rate = Math.round((hits / throws) * 100);

      bestPerfectionRate = Math.max(bestPerfectionRate, rate);

      if (hits === throws) {
        unlock("perfectionist", match);
      }
    }

    /*
     * SIEGESSERIEN: Jede Niederlage unterbricht die Serie, auch in einem
     * Spiel mit Gästen. Siege in Spielen mit Gästen zählen nicht mit,
     * unterbrechen aber nichts. Ein Spiel ohne Ergebnis (abgebrochen) ist
     * neutral.
     */

    if (lost) {
      winStreak = 0;
      streakHits = [];
    }

    /* Siegesserien (nur gewertete Spiele) */

    if (rated) {
      if (won) {
        winStreak += 1;
        streakHits.push(hits);
        bestWinStreak = Math.max(bestWinStreak, winStreak);

        if (winStreak >= THRESHOLDS.unstoppableWins) {
          unlock("unstoppable", match);
        }

        if (winStreak >= THRESHOLDS.chosenOneWins) {
          const lastWindow = streakHits.slice(-THRESHOLDS.chosenOneWins);
          const total = lastWindow.reduce((sum, value) => sum + value, 0);

          if (total >= THRESHOLDS.chosenOneHits) {
            unlock("chosenOne", match);
          }
        }
      }
    }

    /*
     * THE COMEBACK KING
     *
     * Rückstand = Becher deines Teams, die der Gegner getroffen hat, minus
     * Becher des Gegners, die dein Team getroffen hat (Strafbecher und
     * umgeworfene Becher zählen mit, sie entfernen ebenfalls einen Becher).
     * Entscheidend ist der größte Rückstand während des Spiels. Wer das
     * Spiel danach gewinnt, hat ihn aufgeholt.
     */

    if (rated) {
      const ownCupsLost = new Set<number>();
      const opponentCupsLost = new Set<number>();
      let worstDeficit = 0;

      for (const action of actions) {
        if (action.type !== "hit") {
          continue;
        }

        const target = action.team === me.team ? opponentCupsLost : ownCupsLost;

        action.cupIds.filter((id) => id >= 1 && id <= 10).forEach((id) => target.add(id));

        worstDeficit = Math.max(worstDeficit, ownCupsLost.size - opponentCupsLost.size);
      }

      if (won) {
        bestComeback = Math.max(bestComeback, worstDeficit);

        if (worstDeficit >= THRESHOLDS.comebackDeficit) {
          unlock("comebackKing", match);
        }
      }
    }

    /*
     * DAS PERFEKTE SPIEL
     *
     * Endstand 10:0: Dein Team hat alle 10 gegnerischen Becher entfernt und
     * der Gegner nicht einen einzigen eigenen Becher (auch keinen in einer
     * Verlängerung oder beim Nachwerfen). Nur gewertete, gewonnene Spiele.
     */

    if (rated && won) {
      const opponentCupsRemoved = new Set<number>();
      const ownCupsRemoved = new Set<number>();

      for (const action of actions) {
        if (action.type !== "hit") {
          continue;
        }

        if (action.team === me.team) {
          action.cupIds.filter((id) => id >= 1 && id <= 10).forEach((id) => opponentCupsRemoved.add(id));
        } else {
          action.cupIds.forEach((id) => ownCupsRemoved.add(id));
        }
      }

      bestMargin = Math.max(bestMargin, opponentCupsRemoved.size - ownCupsRemoved.size);

      if (opponentCupsRemoved.size >= THRESHOLDS.perfectGameCups && ownCupsRemoved.size === 0) {
        unlock("perfectGame", match);
      }
    }

    /*
     * LAST SHOT STANDING
     *
     * Der letzte Treffer des Gewinnerteams im Match stammt von dir, und
     * dein Team hatte in dem Moment nur noch höchstens
     * lastShotMaxOwnCups Becher (also: ein Fehlwurf hätte das Match
     * kippen können). Die eigenen Becher ergeben sich aus den Treffern
     * des Gegners davor.
     */

    if (rated && won) {
      let finalIndex = -1;

      for (let index = actions.length - 1; index >= 0; index -= 1) {
        if (
          actions[index].type === "hit" &&
          actions[index].team === me.team &&
          !isNonThrowAction(actions[index])
        ) {
          finalIndex = index;
          break;
        }
      }

      if (finalIndex !== -1 && actions[finalIndex].playerId === playerId) {
        const ownCupsHit = new Set<number>();

        for (let index = 0; index < finalIndex; index += 1) {
          const earlier = actions[index];

          if (earlier.type === "hit" && earlier.team !== me.team) {
            earlier.cupIds.filter((id) => id >= 1 && id <= 10).forEach((id) => ownCupsHit.add(id));
          }
        }

        const ownRemaining = 10 - ownCupsHit.size;

        /* Zählt insgesamt, nicht in Folge: andere Spiele dazwischen ändern nichts. */

        if (ownRemaining >= 1 && ownRemaining <= THRESHOLDS.lastShotMaxOwnCups) {
          lastShotCount += 1;

          if (lastShotCount >= THRESHOLDS.lastShotMatches) {
            unlock("lastShot", match);
          }
        }
      }
    }
  }

  /* Ergebnis zusammenbauen */

  const windowLabel = (
    window: ThrowWindow,
    size: number,
    minHits: number,
  ): AchievementProgress => ({
    current: window.length >= size ? Math.min(window.best, minHits) : 0,
    target: minHits,
    label:
      window.length >= size
        ? `Bester Lauf: ${window.best} von ${size} Würfen`
        : `Noch ${size - window.length} Würfe bis zur ersten Wertung`,
  });

  const progress: Partial<Record<AchievementKey, AchievementProgress>> = {
    marathon: {
      current: Math.min(matchCount, THRESHOLDS.marathonMatches),
      target: THRESHOLDS.marathonMatches,
      label: `${matchCount} von ${THRESHOLDS.marathonMatches} Spielen`,
    },
    perfectionist: {
      current: Math.max(bestPerfectionRate, 0),
      target: 100,
      label:
        bestPerfectionRate >= 0
          ? `Beste Trefferquote: ${bestPerfectionRate} %`
          : `Noch kein Spiel mit mindestens ${THRESHOLDS.perfectionistMinThrows} Würfen`,
    },
    onFire: {
      current: Math.min(bestOnFireStreak, THRESHOLDS.onFireStreak),
      target: THRESHOLDS.onFireStreak,
      label: `Längste Serie: ${bestOnFireStreak} Treffer`,
    },
    unstoppable: {
      current: Math.min(winStreak, THRESHOLDS.unstoppableWins),
      target: THRESHOLDS.unstoppableWins,
      label: `Aktuelle Serie: ${winStreak} · Rekord: ${bestWinStreak}`,
    },
    chosenOne: {
      current: Math.min(winStreak, THRESHOLDS.chosenOneWins),
      target: THRESHOLDS.chosenOneWins,
      label: `Aktuelle Serie: ${winStreak} · Rekord: ${bestWinStreak}`,
    },
    tenInARow: {
      current: Math.min(bestOnFireStreak, THRESHOLDS.tenInARowStreak),
      target: THRESHOLDS.tenInARowStreak,
      label: `Längste Serie: ${bestOnFireStreak} Treffer`,
    },
    perfectGame: {
      current: Math.min(bestMargin, THRESHOLDS.perfectGameCups),
      target: THRESHOLDS.perfectGameCups,
      label:
        bestMargin > 0
          ? `Größter Vorsprung: ${bestMargin} Becher`
          : "Noch kein gewonnenes Spiel mit Vorsprung",
    },
    deadeye: windowLabel(deadeyeWindow, THRESHOLDS.deadeyeThrows, THRESHOLDS.deadeyeMinHits),
    comebackKing: {
      current: Math.min(bestComeback, THRESHOLDS.comebackDeficit),
      target: THRESHOLDS.comebackDeficit,
      label:
        bestComeback > 0
          ? `Größter aufgeholter Rückstand: ${bestComeback} Becher`
          : "Noch kein Rückstand aufgeholt",
    },
    anomaly: windowLabel(anomalyWindow, THRESHOLDS.anomalyThrows, THRESHOLDS.anomalyMinHits),
    lastShot: {
      current: Math.min(lastShotCount, THRESHOLDS.lastShotMatches),
      target: THRESHOLDS.lastShotMatches,
      label: `${lastShotCount} von ${THRESHOLDS.lastShotMatches} Spielen`,
    },
  };

  return ACHIEVEMENTS.map((definition) => {
    const hit = unlocks.get(definition.key);

    return {
      key: definition.key,
      unlocked: Boolean(hit),
      unlockedAt: hit?.at ?? null,
      matchId: hit?.matchId ?? null,
      progress: progress[definition.key] ?? null,
    };
  });
}

/*
 * --------------------------------------------------------------------------
 * | TURNIER-ACHIEVEMENTS (Pong League)
 * --------------------------------------------------------------------------
 *
 * Diese Achievements hängen nicht an einzelnen Matches, sondern an Turnieren,
 * in denen das eigene Profil über den Beitritts-Link mit einem Team
 * verknüpft ist:
 *   - Turniersieger: das eigene Team hat das Finale der K.-o.-Phase gewonnen.
 *   - Undefeated Champion: Turniersieg ohne Niederlage (Gruppe und K.-o.),
 *     in einem Turnier ab undefeatedMinTeams Teams bzw. undefeatedMinPlayers
 *     verknüpften Spielern.
 * Freigeschaltet wird beim nächsten Öffnen des Profils.
 * --------------------------------------------------------------------------
 */

export function applyTournamentAchievements(
  evaluation: AchievementEvaluation[],
  outcomes: MyTournamentOutcome[],
): AchievementEvaluation[] {
  const earliest = (list: MyTournamentOutcome[]) =>
    list
      .map((item) => item.decidedAt)
      .filter((value): value is string => Boolean(value))
      .sort()[0] ?? null;

  const won = outcomes.filter((item) => item.wonTournament);
  const undefeated = outcomes.filter(
    (item) =>
      item.wonUndefeated &&
      (item.teamCount >= THRESHOLDS.undefeatedMinTeams ||
        item.linkedPlayers >= THRESHOLDS.undefeatedMinPlayers),
  );

  const unlock = (key: AchievementKey, list: MyTournamentOutcome[]) => ({
    key,
    unlocked: list.length > 0,
    unlockedAt: earliest(list),
    matchId: null,
    progress: null,
  });

  return evaluation.map((item) => {
    if (item.key === "tournamentWinner") {
      return unlock("tournamentWinner", won);
    }

    if (item.key === "undefeatedChampion") {
      return unlock("undefeatedChampion", undefeated);
    }

    return item;
  });
}

/*
 * --------------------------------------------------------------------------
 * | SPEICHERN UND LADEN (Tabelle `achievements`)
 * --------------------------------------------------------------------------
 */

export type AchievementView = AchievementDefinition & {
  unlocked: boolean;
  unlockedAt: string | null;
  /** Noch nicht angesehen: wird als "Neu" markiert. */
  isNew: boolean;
  progress: AchievementProgress | null;
  /**
   * Geheimes Achievement, das noch verborgen ist (nicht alle anderen geschafft).
   * Titel und Beschreibung sind dann durch "Secret" ersetzt, unlocked ist false.
   * Ob es heimlich schon erreicht wurde, bleibt gespeichert und zeigt sich erst
   * beim Aufdecken.
   */
  hidden: boolean;
};

type StoredAchievement = {
  key: string;
  unlocked_at: string;
  seen_at: string | null;
};

export async function syncAchievements(playerId: string): Promise<AchievementView[]> {
  const supabase = createClient();

  const [matches, registeredIds, tournamentOutcomes] = await Promise.all([
    getSavedMatches(),
    getRegisteredPlayerIds(),
    /* Turnier-Daten sind eine Zugabe: Fehlt z. B. noch das SQL, läuft der Rest trotzdem. */
    getMyTournamentOutcomes(playerId).catch((err) => {
      console.error("Turnier-Ergebnisse für Achievements konnten nicht geladen werden:", err);
      return [] as MyTournamentOutcome[];
    }),
  ]);

  /*
   * Bewusst ALLE Matches, auch vor einem Statistik-Reset: Achievements
   * sind eine Errungenschaft und hängen nicht an der Reset-Funktion.
   */
  const evaluation = applyTournamentAchievements(
    evaluateAchievements(matches, playerId, registeredIds),
    tournamentOutcomes,
  );

  const { data: storedRows, error: loadError } = await supabase
    .from("achievements")
    .select("key, unlocked_at, seen_at")
    .eq("player_id", playerId);

  if (loadError) {
    /* Tabelle fehlt (SQL nicht ausgeführt) o. ä.: Anzeige läuft trotzdem, nur ohne Speichern. */
    console.error("Achievements konnten nicht geladen werden:", loadError);
  }

  const stored = new Map<string, StoredAchievement>(
    ((storedRows ?? []) as StoredAchievement[]).map((row) => [row.key, row]),
  );

  const toInsert = evaluation
    .filter((item) => item.unlocked && !stored.has(item.key))
    .map((item) => ({
      player_id: playerId,
      key: item.key,
      unlocked_at: item.unlockedAt,
      match_id: item.matchId,
    }));

  if (!loadError && toInsert.length > 0) {
    const { error: insertError } = await supabase
      .from("achievements")
      .upsert(toInsert, { onConflict: "player_id,key", ignoreDuplicates: true });

    if (insertError) {
      console.error("Achievements konnten nicht gespeichert werden:", insertError);
    }
  }

  const evaluationByKey = new Map(evaluation.map((item) => [item.key, item]));

  const realViews: AchievementView[] = ACHIEVEMENTS.map((definition) => {
    const evaluated = evaluationByKey.get(definition.key);
    const storedRow = stored.get(definition.key);

    const unlocked = Boolean(storedRow) || Boolean(evaluated?.unlocked);

    return {
      ...definition,
      unlocked,
      unlockedAt: storedRow?.unlocked_at ?? evaluated?.unlockedAt ?? null,
      /* Gerade erst gespeichert oder noch nie angesehen -> neu. */
      isNew: unlocked && (!storedRow || storedRow.seen_at === null),
      progress: evaluated?.progress ?? null,
      hidden: false,
    };
  });

  /*
   * GEHEIME ACHIEVEMENTS: erst sichtbar, wenn alle anderen geschafft sind.
   * Freigeschaltet und gespeichert wird trotzdem jederzeit (siehe oben), hier
   * wird nur die Anzeige verborgen. Titel, Beschreibung, Fortschritt und
   * Zeitpunkt gehen dann gar nicht erst an die Oberfläche.
   */

  const allOthersUnlocked = realViews.filter((view) => !view.secret).every((view) => view.unlocked);

  const views: AchievementView[] = realViews.map((view) =>
    view.secret && !allOthersUnlocked
      ? {
          ...view,
          title: SECRET_TITLE,
          description: SECRET_HINT,
          unlocked: false,
          unlockedAt: null,
          isNew: false,
          progress: null,
          hidden: true,
        }
      : view,
  );

  /*
   * Neue direkt als gesehen markieren - die Anzeige oben behält "Neu" für diesen Besuch.
   * Verborgene bleiben ungesehen, damit sie beim Aufdecken noch als "Neu" erscheinen.
   */

  const toMarkSeen = views.filter((view) => view.isNew).map((view) => view.key);

  if (!loadError && toMarkSeen.length > 0) {
    const { error: seenError } = await supabase
      .from("achievements")
      .update({ seen_at: new Date().toISOString() })
      .eq("player_id", playerId)
      .is("seen_at", null)
      .in("key", toMarkSeen);

    if (seenError) {
      console.error("Achievements konnten nicht als gesehen markiert werden:", seenError);
    }
  }

  return views;
}
