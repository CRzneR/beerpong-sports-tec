import { createClient } from "@/lib/supabase/client";

/*
 * --------------------------------------------------------------------------
 * | LIVE-ANSICHT FÜR ZUSCHAUER
 * --------------------------------------------------------------------------
 *
 * Datei: app/[locale]/spieler/match/matchLive.ts
 *
 * Das Match läuft nur im Browser des Geräts, das "Match starten" geklickt
 * hat (Host). Damit alle anderen in der Lobby mitverfolgen können, sendet
 * der Host nach jeder Änderung einen kleinen Schnappschuss über einen
 * Supabase-Realtime-BROADCAST-Kanal (match_live_<lobbyId>). Broadcast
 * schreibt nichts in die Datenbank, braucht also kein SQL und lässt die
 * Datenbank nicht wachsen.
 *
 *  - Host:      startLiveBroadcast() -> publish(snapshot), stop()
 *  - Zuschauer: subscribeLiveMatch(lobbyId, onState)
 *
 * Späte Zuschauer: Wer mitten im Match öffnet, sendet ein "hello". Das
 * Host-Gerät antwortet sofort mit dem aktuellen Stand (ohne Antwort bliebe
 * die Ansicht leer, bis der nächste Wurf fällt). Das "hello" wird alle paar
 * Sekunden wiederholt, bis der erste Stand da ist.
 *
 * Alles ist best effort: Schlägt das Senden fehl, läuft das Match auf dem
 * Host ganz normal weiter. Zuschauer sehen dann nur keinen neuen Stand.
 * --------------------------------------------------------------------------
 */

export type LiveTeam = "A" | "B";

export type LiveEvent = {
  id: string;
  name: string;
  /** "hit" oder "miss". */
  kind: "hit" | "miss";
  /** Trefferart: single, bounce, trickshot, extra, penalty, knockover. */
  shot: string | null;
  /** Wie viele Becher dieses Ereignis entfernt hat (nur bei Treffern). */
  cups: number;
  team: LiveTeam | null;
  /** Uhrzeit-Text vom Host-Gerät. */
  time: string;
};

export type LiveSnapshot = {
  /** Zeitpunkt auf dem Host-Gerät (ms). Ältere Stände werden verworfen. */
  sentAt: number;
  teamACups: { id: number; hit: boolean }[];
  teamBCups: { id: number; hit: boolean }[];
  /*
   * Becher-ID -> Platz in der Formation, genau wie am Host-Gerät. Wird
   * mitgeschickt, damit auch spät hinzugekommene Zuschauer dieselbe
   * Anordnung sehen (aus den Bechern allein lässt sie sich nicht herleiten).
   */
  slotsA: Record<number, number>;
  slotsB: Record<number, number>;
  /** Becher, die in dieser Runde schon getroffen, aber noch nicht entfernt sind. */
  pendingA: number[];
  pendingB: number[];
  scoreA: number;
  scoreB: number;
  players: { id: string; name: string; team: LiveTeam }[];
  /** Welches Team gerade dran ist (null vor dem Anwurf). */
  activeTeam: LiveTeam | null;
  /** "Wurf 1 von 2", nur wenn die Runde mehrere Würfe hat. */
  throwInfo: { current: number; total: number } | null;
  /** Endphase: dieses Team wirft auf, um das Match noch zu drehen. */
  endphaseTeam: LiveTeam | null;
  overtime: number;
  /** Sieger, sobald das Match entschieden ist. */
  winner: LiveTeam | null;
  /** Letzte Ereignisse, NEUESTE ZUERST. */
  events: LiveEvent[];
};

const EVENT_NAME = "state";
const HELLO_NAME = "hello";
const THROTTLE_MS = 150;
const HELLO_RETRY_MS = 4000;

function channelName(lobbyId: string): string {
  return `match_live_${lobbyId}`;
}

/*
 * Letzter empfangener Stand je Lobby. Die "Match beendet"-Seite nutzt ihn,
 * um den Endstand zu zeigen, obwohl der Kanal dann schon nicht mehr sendet.
 */

const lastSnapshots = new Map<string, LiveSnapshot>();

export function getLastLiveSnapshot(lobbyId: string): LiveSnapshot | null {
  return lastSnapshots.get(lobbyId) ?? null;
}

function isSnapshot(value: unknown): value is LiveSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<LiveSnapshot>;

  return (
    typeof candidate.sentAt === "number" &&
    Array.isArray(candidate.teamACups) &&
    Array.isArray(candidate.teamBCups) &&
    Array.isArray(candidate.players) &&
    Array.isArray(candidate.events) &&
    typeof candidate.slotsA === "object" &&
    typeof candidate.slotsB === "object" &&
    typeof candidate.scoreA === "number" &&
    typeof candidate.scoreB === "number"
  );
}

/*
 * --------------------------------------------------------------------------
 * | HOST: STAND SENDEN
 * --------------------------------------------------------------------------
 */

export type LiveBroadcast = {
  publish: (snapshot: LiveSnapshot) => void;
  stop: () => void;
};

export function startLiveBroadcast(lobbyId: string): LiveBroadcast {
  const supabase = createClient();
  const channel = supabase.channel(channelName(lobbyId), {
    config: { broadcast: { self: false } },
  });

  let latest: LiveSnapshot | null = null;
  let subscribed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const send = () => {
    if (!subscribed || !latest) {
      return;
    }

    channel
      .send({ type: "broadcast", event: EVENT_NAME, payload: latest })
      .catch(() => {
        /* Senden gescheitert: nächster Stand versucht es erneut. */
      });
  };

  channel
    .on("broadcast", { event: HELLO_NAME }, () => {
      /* Ein Zuschauer ist neu dazugekommen: sofort den aktuellen Stand schicken. */
      send();
    })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        subscribed = true;
        send();
      }
    });

  return {
    publish(snapshot) {
      latest = snapshot;

      /* Mehrere schnelle Änderungen zu einer Nachricht zusammenfassen. */
      if (timer) {
        return;
      }

      timer = setTimeout(() => {
        timer = null;
        send();
      }, THROTTLE_MS);
    },

    stop() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }

      supabase.removeChannel(channel);
    },
  };
}

/*
 * --------------------------------------------------------------------------
 * | ZUSCHAUER: STAND EMPFANGEN
 * --------------------------------------------------------------------------
 *
 * onConnection(true) sobald der Kanal steht. Gibt eine Funktion zum Beenden
 * zurück (in useEffect als Cleanup nutzen).
 * --------------------------------------------------------------------------
 */

export function subscribeLiveMatch(
  lobbyId: string,
  onState: (snapshot: LiveSnapshot) => void,
  onConnection?: (connected: boolean) => void,
): () => void {
  const supabase = createClient();
  const channel = supabase.channel(channelName(lobbyId), {
    config: { broadcast: { self: false } },
  });

  let lastSentAt = 0;
  let gotState = false;
  let helloTimer: ReturnType<typeof setInterval> | null = null;

  const hello = () => {
    channel
      .send({ type: "broadcast", event: HELLO_NAME, payload: {} })
      .catch(() => {
        /* Wird gleich noch einmal versucht. */
      });
  };

  const stopHello = () => {
    if (helloTimer) {
      clearInterval(helloTimer);
      helloTimer = null;
    }
  };

  channel
    .on("broadcast", { event: EVENT_NAME }, ({ payload }) => {
      if (!isSnapshot(payload) || payload.sentAt < lastSentAt) {
        return;
      }

      lastSentAt = payload.sentAt;
      gotState = true;
      stopHello();

      lastSnapshots.set(lobbyId, payload);
      onState(payload);
    })
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        onConnection?.(true);
        hello();

        if (!gotState && !helloTimer) {
          helloTimer = setInterval(hello, HELLO_RETRY_MS);
        }
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        onConnection?.(false);
      }
    });

  return () => {
    stopHello();
    supabase.removeChannel(channel);
  };
}
