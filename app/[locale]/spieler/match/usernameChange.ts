import { createClient } from "@/lib/supabase/client";

import { validateUsernameCode } from "./playerProfiles";

/*
 * --------------------------------------------------------------------------
 * | BENUTZERNAMEN ÄNDERN (höchstens alle 30 Tage)
 * --------------------------------------------------------------------------
 *
 * Entschieden wird in der Datenbank: Die Funktion change_own_username
 * (sql/05_username_change.sql der Store-App) prüft Format, Eindeutigkeit und
 * die Sperrfrist und schreibt den Namen. Dieselbe Funktion nutzt die Store-App,
 * die Sperrfrist gilt also für beide gemeinsam und lässt sich nicht umgehen.
 *
 * Hier steht nur, was die Web-App daraus macht: Format vorab prüfen, die
 * Antwort der Datenbank lesen und ausrechnen, ab wann es wieder geht.
 *
 * Die ERSTE Namenswahl nach der Registrierung bleibt frei (UsernameGate,
 * saveOwnUsername) und hat mit der Sperrfrist nichts zu tun.
 * --------------------------------------------------------------------------
 */

export const USERNAME_COOLDOWN_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Zeitpunkt, ab dem der Name wieder geändert werden darf; null, wenn es jetzt geht. */
export function nextUsernameChange(
  changedAt: string | null | undefined,
  now: Date = new Date(),
): Date | null {
  if (!changedAt) {
    return null;
  }

  const changed = new Date(changedAt);

  if (Number.isNaN(changed.getTime())) {
    return null;
  }

  const next = new Date(changed.getTime() + USERNAME_COOLDOWN_DAYS * DAY_MS);

  return next.getTime() > now.getTime() ? next : null;
}

export type ChangeStatus =
  | "changed"
  | "unchanged"
  | "taken"
  | "too_soon"
  | "invalid"
  | "not_allowed"
  | "no_player";

export type ChangeResult = { status: ChangeStatus; nextChangeAt: Date | null };

const STATUSES: readonly string[] = [
  "changed",
  "unchanged",
  "taken",
  "too_soon",
  "invalid",
  "not_allowed",
  "no_player",
];

/** Liest die JSON-Antwort von change_own_username. Unbekanntes wird zu "not_allowed" (also ein Fehler). */
export function parseChangeResult(raw: unknown): ChangeResult {
  const value = (raw ?? {}) as { status?: unknown; next_change_at?: unknown };
  const status: ChangeStatus =
    typeof value.status === "string" && STATUSES.includes(value.status)
      ? (value.status as ChangeStatus)
      : "not_allowed";

  let nextChangeAt: Date | null = null;

  if (typeof value.next_change_at === "string") {
    const date = new Date(value.next_change_at);

    nextChangeAt = Number.isNaN(date.getTime()) ? null : date;
  }

  return { status, nextChangeAt };
}

/** Der aktuelle Name und der Zeitpunkt der letzten Änderung (null, wenn noch nie geändert). */
export async function getOwnNameInfo(): Promise<{
  name: string;
  changedAt: string | null;
} | null> {
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();

  if (!userData.user) {
    return null;
  }

  const full = await supabase
    .from("players")
    .select("name, username_changed_at")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (!full.error) {
    const row = full.data as { name?: string | null; username_changed_at?: string | null } | null;

    return row?.name ? { name: row.name, changedAt: row.username_changed_at ?? null } : null;
  }

  /* Spalte fehlt (SQL noch nicht ausgeführt): ohne Zeitpunkt weitermachen, die Datenbank entscheidet beim Speichern. */
  const plain = await supabase
    .from("players")
    .select("name")
    .eq("user_id", userData.user.id)
    .maybeSingle();

  const row = plain.data as { name?: string | null } | null;

  return row?.name ? { name: row.name, changedAt: null } : null;
}

/** Gleiche Regel wie in playerProfiles.ts (dort nicht exportiert). */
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

/** Formatfehler vor dem Speichern. Der Code wird in der Oberfläche in die jeweilige Sprache übersetzt. */
export class UsernameFormatError extends Error {
  constructor(readonly code: "usernameTooShort" | "usernameTooLong" | "usernameChars") {
    super(code);
  }
}

/**
 * Ändert den Benutzernamen. Wirft UsernameFormatError bei Formatfehlern oder
 * einen technischen Fehler; alles Fachliche steht im Ergebnis (status).
 */
export async function changeOwnUsername(raw: string): Promise<ChangeResult> {
  const name = raw.trim();
  const formatCode = validateUsernameCode(name);

  if (formatCode) {
    throw new UsernameFormatError(formatCode);
  }

  const supabase = createClient();
  const { data, error } = await supabase.rpc("change_own_username", { p_name: name });

  if (error) {
    throw error;
  }

  const result = parseChangeResult(data);

  if (result.status === "changed") {
    /*
     * Kürzel (Initialen) mitziehen, sonst zeigt das Profil weiter die des alten
     * Namens. Best-effort: das Ändern von initials ist keine Namensänderung und
     * wird von der Sperre nicht blockiert.
     */
    const { data: userData } = await supabase.auth.getUser();

    if (userData.user) {
      const { error: initialsError } = await supabase
        .from("players")
        .update({ initials: computeInitials(name) })
        .eq("user_id", userData.user.id);

      if (initialsError) {
        console.error("Initialen konnten nicht aktualisiert werden:", initialsError);
      }
    }

    /* Neues Token holen, damit die Anmelde-Daten dieses Geräts den neuen Namen tragen. */
    const { error: refreshError } = await supabase.auth.refreshSession();

    if (refreshError) {
      console.error("Sitzung konnte nach der Namensänderung nicht erneuert werden:", refreshError);
    }
  }

  return result;
}
