import { AppError } from "@/lib/appError";
import { isProPromotionActive } from "@/lib/proPromotion";
import { createClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/fetchAll";
import { cachedQuery, invalidateStatsCaches } from "@/lib/supabase/queryCache";

/*
 * --------------------------------------------------------------------------
 * | SPIELER-PROFIL
 * --------------------------------------------------------------------------
 *
 * Persistente Spieler, die über mehrere Matches hinweg wiederverwendet
 * werden können. Nutzt die bereits vorhandene `players`-Tabelle
 * (siehe matchStorage.ts) plus die neue Spalte `initials`.
 * --------------------------------------------------------------------------
 */

export type PlayerProfile = {
  id: string;
  name: string;
  initials: string;
};

type PlayerProfileRow = {
  id: string;
  name: string;
  initials: string | null;
};

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return "??";
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/*
 * --------------------------------------------------------------------------
 * | ALLE PROFILE LADEN
 * --------------------------------------------------------------------------
 */

export async function getAllPlayerProfiles(): Promise<PlayerProfile[]> {
  const supabase = createClient();

  /* Mehr als 1000 Profile gehen nur seitenweise (siehe lib/supabase/fetchAll.ts). */
  const rows = await fetchAllPages<PlayerProfileRow>((from, to) =>
    supabase
      .from("players")
      .select("id, name, initials")
      .order("name", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    initials: row.initials ?? computeInitials(row.name),
  }));
}

/*
 * --------------------------------------------------------------------------
 * | EIGENES PROFIL LADEN
 * --------------------------------------------------------------------------
 *
 * Gibt das mit dem aktuell eingeloggten Account verknüpfte Profil zurück
 * (siehe user_id-Spalte, verknüpft im Auth-Callback). null, wenn niemand
 * eingeloggt ist (z.B. Gast-Modus).
 * --------------------------------------------------------------------------
 */

export async function getOwnProfile(): Promise<PlayerProfile | null> {
  const supabase = createClient();

  /*
   * FIX: Ohne jede Session liefert supabase.auth.getUser() oft
   * GLEICHZEITIG user: null UND einen AuthSessionMissingError zurück.
   * Der Error wurde hier vorher zuerst geprüft und geworfen, bevor
   * überhaupt klar war, dass "niemand eingeloggt" der eigentliche,
   * ganz normale Grund dafür ist - das ließ z. B. PlayerHero bei
   * nicht eingeloggten Besuchern mit einer Fehlermeldung abstürzen,
   * statt einfach den Gast-/Login-Zustand zu zeigen. Jetzt wird zuerst
   * geprüft, ob überhaupt ein Nutzer da ist, der eigentliche Fehler
   * interessiert nur noch, wenn trotzdem kein Nutzer zurückkommt.
   */

  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return null;
  }

  const { data, error } = await supabase
    .from("players")
    .select("id, name, initials")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    id: data.id,
    name: data.name,
    initials: data.initials ?? computeInitials(data.name),
  };
}

/*
 * --------------------------------------------------------------------------
 * | NEUES PROFIL ANLEGEN
 * --------------------------------------------------------------------------
 */

export async function createPlayerProfile(name: string): Promise<PlayerProfile> {
  const trimmed = name.trim();

  if (!trimmed) {
    throw new Error("Name darf nicht leer sein.");
  }

  const supabase = createClient();

  const initials = computeInitials(trimmed);
  const id = crypto.randomUUID();

  /*
   * Ersteller merken: Eingeloggte Nutzer tragen sich als created_by ein
   * (Spalte aus guest-owner.sql). Ohne Login geht das nicht - dann merkt
   * sich nur dieses Gerät die ID (siehe rememberGuestOnDevice).
   */
  const { data: userData } = await supabase.auth.getUser();
  const creatorId = userData.user?.id ?? null;

  const { data, error } = await supabase
    .from("players")
    .insert({ id, name: trimmed, initials, ...(creatorId ? { created_by: creatorId } : {}) })
    .select("id, name, initials")
    .single();

  invalidateStatsCaches();

  if (error) {
    throw error;
  }

  if (!creatorId) {
    rememberGuestOnDevice(data.id);
  }

  return {
    id: data.id,
    name: data.name,
    initials: data.initials ?? initials,
  };
}

/*
 * --------------------------------------------------------------------------
 * | EIGENE GAST-PROFILE
 * --------------------------------------------------------------------------
 *
 * In der Lobby sollen nur Gäste auswählbar sein, die man selbst angelegt
 * hat. Eingeloggt: alle players-Zeilen mit created_by = eigene User-ID.
 * Nicht eingeloggt: die auf diesem Gerät gemerkten IDs (localStorage).
 * Gäste anderer Leute (und ältere Gäste ohne Ersteller) tauchen hier
 * nicht auf - sie bleiben aber in Matches sichtbar, in denen sie spielen.
 * --------------------------------------------------------------------------
 */

const DEVICE_GUESTS_KEY = "bpst:guest-ids";

function readDeviceGuests(): string[] {
  try {
    const raw = window.localStorage.getItem(DEVICE_GUESTS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];

    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function rememberGuestOnDevice(playerId: string): void {
  try {
    const ids = readDeviceGuests();

    if (!ids.includes(playerId)) {
      window.localStorage.setItem(DEVICE_GUESTS_KEY, JSON.stringify([...ids, playerId]));
    }
  } catch {
    /* Speicher gesperrt: der Gast bleibt dann nur bis zum Neuladen auswählbar. */
  }
}

function forgetGuestOnDevice(playerId: string): void {
  try {
    const ids = readDeviceGuests().filter((id) => id !== playerId);

    window.localStorage.setItem(DEVICE_GUESTS_KEY, JSON.stringify(ids));
  } catch {
    /* Speicher gesperrt: nichts zu tun. */
  }
}

/*
 * --------------------------------------------------------------------------
 * | GAST-PROFIL LÖSCHEN
 * --------------------------------------------------------------------------
 *
 * Läuft über die Datenbankfunktion delete_guest_profile (guest-delete.sql), weil
 * der Browser players-Zeilen nicht direkt löschen darf.
 *   "deleted": das Profil ist weg.
 *   "hidden":  der Gast kommt in einem gespeicherten Match vor und bleibt dort
 *              sichtbar, steht aber nicht mehr in der eigenen Gästeliste.
 * --------------------------------------------------------------------------
 */

export type DeleteGuestResult = "deleted" | "hidden";

export async function deleteGuestProfile(guestId: string): Promise<DeleteGuestResult> {
  const supabase = createClient();

  const { data, error } = await supabase.rpc("delete_guest_profile", { p_guest_id: guestId });

  invalidateStatsCaches();

  if (error) {
    throw error;
  }

  if (data === "not_allowed") {
    throw new Error("Dieses Gast-Profil kann nicht gelöscht werden.");
  }

  forgetGuestOnDevice(guestId);

  return data === "hidden" ? "hidden" : "deleted";
}

export async function getOwnGuestIds(): Promise<Set<string>> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return new Set(readDeviceGuests());
  }

  const { data, error } = await supabase
    .from("players")
    .select("id")
    .eq("created_by", userData.user.id)
    .is("user_id", null);

  if (error) {
    throw error;
  }

  return new Set((data ?? []).map((row) => row.id as string));
}

/*
 * --------------------------------------------------------------------------
 * | BENUTZERNAME
 * --------------------------------------------------------------------------
 *
 * Jeder registrierte Account braucht einen Benutzernamen. Er steht an
 * zwei Stellen: in players.name (so erscheint man in Ranking & Matches)
 * und in den Auth-Metadaten (user_metadata.username), damit er auch
 * schon vor dem ersten Profil-Eintrag bekannt ist.
 *
 * Eindeutigkeit gilt nur unter REGISTRIERTEN Spielern (user_id nicht
 * null) - Gast-Namen aus der Lobby bleiben davon unberührt.
 * --------------------------------------------------------------------------
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

/** Gibt eine Fehlermeldung zurück - oder null, wenn der Name formal passt. */
export function validateUsername(raw: string): string | null {
  const code = validateUsernameCode(raw);

  if (code === "usernameTooShort") {
    return `Der Benutzername braucht mindestens ${USERNAME_MIN_LENGTH} Zeichen.`;
  }

  if (code === "usernameTooLong") {
    return `Der Benutzername darf höchstens ${USERNAME_MAX_LENGTH} Zeichen haben.`;
  }

  if (code === "usernameChars") {
    return "Erlaubt sind nur Buchstaben, Zahlen, Leerzeichen sowie _ . -";
  }

  return null;
}

/** Wie validateUsername, liefert aber einen Fehler-Code (Namensraum "Errors") statt eines Satzes. */
export function validateUsernameCode(
  raw: string,
): "usernameTooShort" | "usernameTooLong" | "usernameChars" | null {
  const name = raw.trim();

  if (name.length < USERNAME_MIN_LENGTH) {
    return "usernameTooShort";
  }

  if (name.length > USERNAME_MAX_LENGTH) {
    return "usernameTooLong";
  }

  if (!/^[\p{L}\p{N}_.\- ]+$/u.test(name)) {
    return "usernameChars";
  }

  return null;
}

/** true, wenn ein anderer registrierter Spieler den Namen schon hat. */
export async function isUsernameTaken(raw: string, ownPlayerId?: string): Promise<boolean> {
  const supabase = createClient();

  /* ilike ohne Platzhalter = Vergleich ohne Groß-/Kleinschreibung. */
  const escaped = raw.trim().replace(/[\\%_]/g, (char) => `\\${char}`);

  let query = supabase
    .from("players")
    .select("id")
    .ilike("name", escaped)
    .not("user_id", "is", null)
    .limit(1);

  if (ownPlayerId) {
    query = query.neq("id", ownPlayerId);
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return (data ?? []).length > 0;
}

/**
 * Setzt den Benutzernamen des eingeloggten Accounts: aktualisiert die
 * verknüpfte players-Zeile (oder legt sie an, falls es noch keine gibt)
 * und schreibt den Namen in die Auth-Metadaten.
 */
export async function saveOwnUsername(raw: string): Promise<PlayerProfile> {
  const name = raw.trim();
  const formatError = validateUsernameCode(name);

  if (formatError) {
    throw new AppError(formatError);
  }

  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    throw new AppError("notLoggedIn");
  }

  const { data: existing, error: existingError } = await supabase
    .from("players")
    .select("id")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (existingError) {
    throw existingError;
  }

  if (await isUsernameTaken(name, existing?.id)) {
    throw new AppError("usernameTaken");
  }

  const initials = computeInitials(name);

  const query = existing
    ? supabase.from("players").update({ name, initials }).eq("id", existing.id)
    : supabase.from("players").insert({
        id: crypto.randomUUID(),
        name,
        initials,
        user_id: userData.user.id,
      });

  const { data, error } = await query.select("id, name, initials").single();

  invalidateStatsCaches();

  if (error) {
    /* 23505 = unique violation (falls der Index aus username.sql aktiv ist) */
    if (error.code === "23505") {
      throw new AppError("usernameTaken");
    }

    throw error;
  }

  const { error: metaError } = await supabase.auth.updateUser({ data: { username: name } });

  if (metaError) {
    console.error("Benutzername konnte nicht in den Auth-Daten gespeichert werden:", metaError);
  }

  return { id: data.id, name: data.name, initials: data.initials ?? initials };
}

/**
 * Für den UsernameGate: Wie steht es um den Account?
 *  - "anonymous": niemand eingeloggt, nichts zu tun
 *  - "ok": Benutzername vorhanden
 *  - "missing": eingeloggt, aber ohne Benutzernamen -> Abfrage nötig
 *    (suggestion = Name aus der Registrierung, falls schon bekannt)
 */
export async function getUsernameStatus(): Promise<
  { state: "anonymous" } | { state: "ok" } | { state: "missing"; suggestion: string }
> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    return { state: "anonymous" };
  }

  const metaName =
    typeof user.user_metadata?.username === "string" ? user.user_metadata.username.trim() : "";

  const { data: row } = await supabase
    .from("players")
    .select("name")
    .eq("user_id", user.id)
    .maybeSingle();

  const rowName = row?.name?.trim() ?? "";

  /*
   * Registrierung mit Namen, aber das Profil trägt noch einen anderen
   * (z. B. aus der E-Mail abgeleiteten) Namen: den gewählten übernehmen.
   */
  if (metaName && rowName.toLowerCase() !== metaName.toLowerCase()) {
    try {
      await saveOwnUsername(metaName);
      return { state: "ok" };
    } catch {
      return { state: "missing", suggestion: metaName };
    }
  }

  if (metaName) {
    return { state: "ok" };
  }

  return { state: "missing", suggestion: "" };
}

/*
 * --------------------------------------------------------------------------
 * | STATISTIKEN ZURÜCKSETZEN
 * --------------------------------------------------------------------------
 *
 * Löscht bewusst KEINE Matches/Actions - ein Match gehört nicht nur
 * einer Person, andere Mitspieler sollen davon unberührt bleiben.
 * Stattdessen wird nur ein Zeitstempel gesetzt: alle Aggregations-
 * Funktionen in playerStats.ts zählen für DIESEN Spieler ab sofort
 * nur noch Matches, die NACH diesem Zeitpunkt gespeichert wurden.
 * --------------------------------------------------------------------------
 */

export async function resetPlayerStats(playerId: string): Promise<void> {
  const supabase = createClient();

  const { error } = await supabase
    .from("players")
    .update({ stats_reset_at: new Date().toISOString() })
    .eq("id", playerId);

  invalidateStatsCaches();

  if (error) {
    throw error;
  }
}

/*
 * --------------------------------------------------------------------------
 * | SPIELER-VERZEICHNIS (registrierte Spieler, Reset-Zeitpunkte)
 * --------------------------------------------------------------------------
 *
 * getRegisteredPlayerIds, getRatedOpponentIds und getStatsResetTimestamps
 * brauchten bisher je eine eigene Abfrage auf die komplette players-Tabelle.
 * Jetzt lädt EINE Abfrage alles, und zwar nur die Zeilen, die dafür zählen:
 * Spieler mit Account sowie gelöschte Konten. Gäste (oft die Mehrheit) werden
 * gar nicht erst übertragen. Seitenweise wegen des 1000-Zeilen-Limits.
 *
 *  - registeredIds:    Spieler mit Account (user_id gesetzt)
 *  - ratedIds:         registrierte Spieler plus gelöschte Konten
 *  - resetTimestamps:  stats_reset_at je Spieler (fehlt ein Spieler: nie zurückgesetzt)
 * --------------------------------------------------------------------------
 */

type PlayerDirectoryRow = {
  id: string;
  user_id: string | null;
  name: string;
  stats_reset_at: string | null;
};

type PlayerDirectory = {
  registeredIds: Set<string>;
  ratedIds: Set<string>;
  resetTimestamps: Map<string, string | null>;
};

const DIRECTORY_COLUMNS = "id, user_id, name, stats_reset_at";

function getPlayerDirectory(): Promise<PlayerDirectory> {
  return cachedQuery("player-directory", async () => {
    const supabase = createClient();

    const [registered, deleted] = await Promise.all([
      fetchAllPages<PlayerDirectoryRow>((from, to) =>
        supabase
          .from("players")
          .select(DIRECTORY_COLUMNS)
          .not("user_id", "is", null)
          .order("id", { ascending: true })
          .range(from, to),
      ),
      fetchAllPages<PlayerDirectoryRow>((from, to) =>
        supabase
          .from("players")
          .select(DIRECTORY_COLUMNS)
          .is("user_id", null)
          .eq("name", DELETED_PLAYER_NAME)
          .order("id", { ascending: true })
          .range(from, to),
      ),
    ]);

    const registeredIds = new Set(registered.map((row) => row.id));
    const ratedIds = new Set([...registered, ...deleted].map((row) => row.id));

    const resetTimestamps = new Map<string, string | null>(
      [...registered, ...deleted].map((row) => [row.id, row.stats_reset_at ?? null]),
    );

    return { registeredIds, ratedIds, resetTimestamps };
  });
}

/*
 * --------------------------------------------------------------------------
 * | RESET-ZEITSTEMPEL ALLER SPIELER LADEN
 * --------------------------------------------------------------------------
 *
 * Für getAllPlayerOverallStats() in playerStats.ts: dort wird in EINEM
 * Durchlauf über alle Matches aggregiert, deshalb werden die Reset-
 * Zeitstempel aller Spieler auf einmal als Map geladen statt pro
 * Spieler einzeln nachzufragen.
 * --------------------------------------------------------------------------
 */

export async function getStatsResetTimestamps(): Promise<Map<string, string | null>> {
  return (await getPlayerDirectory()).resetTimestamps;
}

/*
 * --------------------------------------------------------------------------
 * | REGISTRIERTE SPIELER ERMITTELN
 * --------------------------------------------------------------------------
 *
 * "Registriert" heißt hier: die players-Zeile ist über user_id mit einem
 * echten Supabase-Auth-Account verknüpft (siehe getOwnProfile). Gäste
 * (per createPlayerProfile ohne Login angelegt) haben kein user_id.
 * Wird genutzt, um Gäste aus öffentlichen Listen (Match-Historie,
 * Spieler-Rangliste) auszublenden.
 * --------------------------------------------------------------------------
 */

export async function getRegisteredPlayerIds(): Promise<Set<string>> {
  return (await getPlayerDirectory()).registeredIds;
}

/*
 * --------------------------------------------------------------------------
 * | GEGNER, GEGEN DIE STATISTIKEN ZÄHLEN
 * --------------------------------------------------------------------------
 *
 * Statistiken im Profil zählen nur Matches gegen registrierte Gegner.
 * Dazu zählen auch gelöschte Konten: Beim Löschen wird die players-Zeile
 * anonymisiert ("Gelöschter Spieler", ohne user_id) statt entfernt - die
 * Statistiken der Mitspieler sollen dadurch nicht schrumpfen (siehe
 * app/api/account/delete/route.ts, dort steht derselbe Name).
 * Gäste haben ebenfalls kein user_id, aber einen frei gewählten Namen.
 * --------------------------------------------------------------------------
 */

const DELETED_PLAYER_NAME = "Gelöschter Spieler";

export async function getRatedOpponentIds(): Promise<Set<string>> {
  return (await getPlayerDirectory()).ratedIds;
}

/*
 * --------------------------------------------------------------------------
 * | EIGENEN PRO-STATUS LADEN
 * --------------------------------------------------------------------------
 *
 * is_pro wird NICHT in PlayerProfile aufgenommen - der Typ wird an
 * vielen Stellen (Lobby, Teams) verwendet, wo Pro-Status irrelevant
 * ist. Eigene, schlanke Funktion stattdessen, nur für die Paywall auf
 * der Profilseite. false, wenn niemand eingeloggt ist.
 * --------------------------------------------------------------------------
 */

export async function getOwnProStatus(): Promise<boolean> {
  const supabase = createClient();

  // Gleicher Fix wie bei getOwnProfile() oben - Details siehe dort.
  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return false;
  }

  /*
   * PRO-AKTION: Läuft sie (siehe lib/proPromotion.ts), hat jede:r
   * angemeldete Nutzer:in Pro. Die Datenbank bleibt unverändert.
   */
  if (isProPromotionActive()) {
    return true;
  }

  return fetchPaidPro(supabase, userData.user.id);
}

/*
 * Nur der GEKAUFTE Pro-Status (ohne Aktion). Für das "PRO"-Abzeichen in der
 * Navigation: Während der Aktion sollen nicht alle ein Abzeichen tragen.
 */
export async function getOwnPaidProStatus(): Promise<boolean> {
  const supabase = createClient();

  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return false;
  }

  return fetchPaidPro(supabase, userData.user.id);
}

async function fetchPaidPro(
  supabase: ReturnType<typeof createClient>,
  userId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("players")
    .select("is_pro")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.is_pro ?? false;
}
