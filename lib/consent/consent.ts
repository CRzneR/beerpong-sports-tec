/*
|--------------------------------------------------------------------------
| EINWILLIGUNG (COOKIES / LOKALER SPEICHER)
|--------------------------------------------------------------------------
*/

import { useCallback, useMemo, useSyncExternalStore } from "react";

/* -------------------------------------------------------
   Kategorien
------------------------------------------------------- */

export type OptionalCategoryId = "statistics" | "external" | "marketing";
export type CategoryId = "essential" | OptionalCategoryId;

export const OPTIONAL_CATEGORIES: readonly OptionalCategoryId[] = [
  "statistics",
  "external",
  "marketing",
];

export const ACTIVE_OPTIONAL_CATEGORIES: readonly OptionalCategoryId[] = [];

export const CONSENT_VERSION = 1;

export const CONSENT_COOKIE = "bst_consent";

export const CONSENT_MAX_AGE_DAYS = 180;

const CONSENT_CHANGED_EVENT = "bst:consent-changed";
const CONSENT_OPEN_EVENT = "bst:open-consent";

/* -------------------------------------------------------
   Datenmodell
------------------------------------------------------- */

export type ConsentChoices = Record<OptionalCategoryId, boolean>;

export type ConsentRecord = {
  version: number;
  timestamp: string;
  choices: ConsentChoices;
};

export const NO_CONSENT: ConsentChoices = {
  statistics: false,
  external: false,
  marketing: false,
};

/* -------------------------------------------------------
   Cookie lesen / schreiben
------------------------------------------------------- */

function readRawCookie(): string {
  if (typeof document === "undefined") {
    return "";
  }

  const prefix = `${CONSENT_COOKIE}=`;
  const entry = document.cookie.split("; ").find((part) => part.startsWith(prefix));

  return entry ? entry.slice(prefix.length) : "";
}

export function parseConsent(raw: string, now: number = Date.now()): ConsentRecord | null {
  if (!raw) {
    return null;
  }

  try {
    const data: unknown = JSON.parse(decodeURIComponent(raw));

    if (typeof data !== "object" || data === null) {
      return null;
    }

    const record = data as Partial<ConsentRecord>;

    if (record.version !== CONSENT_VERSION || typeof record.timestamp !== "string") {
      return null;
    }

    const savedAt = Date.parse(record.timestamp);

    if (!Number.isFinite(savedAt) || now - savedAt > CONSENT_MAX_AGE_DAYS * 86_400_000) {
      return null;
    }

    const source = (record.choices ?? {}) as Partial<ConsentChoices>;

    /* Nur Kategorien akzeptieren, die es gibt und aktuell genutzt werden. */
    const choices: ConsentChoices = { ...NO_CONSENT };

    for (const id of ACTIVE_OPTIONAL_CATEGORIES) {
      choices[id] = source[id] === true;
    }

    return { version: record.version, timestamp: record.timestamp, choices };
  } catch {
    return null;
  }
}

function writeCookie(record: ConsentRecord) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  const value = encodeURIComponent(JSON.stringify(record));

  document.cookie = `${CONSENT_COOKIE}=${value}; Max-Age=${CONSENT_MAX_AGE_DAYS * 86_400}; Path=/; SameSite=Lax${secure}`;
}

/* -------------------------------------------------------
   Aktionen
------------------------------------------------------- */

/**
 * Speichert die Auswahl. Kategorien, die nicht aktiv genutzt werden, werden
 * immer als "nein" gespeichert.
 */
export function saveConsent(choices: Partial<ConsentChoices>): ConsentRecord {
  const clean: ConsentChoices = { ...NO_CONSENT };

  for (const id of ACTIVE_OPTIONAL_CATEGORIES) {
    clean[id] = choices[id] === true;
  }

  const record: ConsentRecord = {
    version: CONSENT_VERSION,
    timestamp: new Date().toISOString(),
    choices: clean,
  };

  writeCookie(record);
  removeRevokedStorage(clean);
  window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));

  return record;
}

export function acceptAll(): ConsentRecord {
  const all = { ...NO_CONSENT };

  for (const id of ACTIVE_OPTIONAL_CATEGORIES) {
    all[id] = true;
  }

  return saveConsent(all);
}

export function rejectOptional(): ConsentRecord {
  return saveConsent(NO_CONSENT);
}

/** Öffnet den Einstellungsdialog (z. B. aus dem Footer). */
export function openConsentSettings() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
  }
}

export const CONSENT_OPEN_EVENT_NAME = CONSENT_OPEN_EVENT;

/**
 * Räumt auf, wenn eine Einwilligung entzogen wird: Speicher einer Kategorie,
 * die jetzt "nein" ist, wird gelöscht.
 *
 * Neuen Dienst eingebaut? Hier die Schlüssel eintragen, die er anlegt, z. B.
 *   statistics: { localStorage: ["_analytics_id"], cookies: ["_pk_id"] }
 */
const STORAGE_BY_CATEGORY: Record<
  OptionalCategoryId,
  { localStorage: string[]; cookies: string[] }
> = {
  statistics: { localStorage: [], cookies: [] },
  external: { localStorage: [], cookies: [] },
  marketing: { localStorage: [], cookies: [] },
};

function removeRevokedStorage(choices: ConsentChoices) {
  for (const id of OPTIONAL_CATEGORIES) {
    if (choices[id]) {
      continue;
    }

    const { localStorage: keys, cookies } = STORAGE_BY_CATEGORY[id];

    try {
      keys.forEach((key) => window.localStorage.removeItem(key));
    } catch {
      /* Speicher gesperrt - nichts zu löschen. */
    }

    cookies.forEach((name) => {
      document.cookie = `${name}=; Max-Age=0; Path=/`;
    });
  }
}

/* -------------------------------------------------------
   Hook
------------------------------------------------------- */

const SERVER_SNAPSHOT = "__server__";

function subscribe(onChange: () => void) {
  window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
  /* Auswahl in einem anderen Tab geändert -> beim Zurückkehren neu lesen. */
  window.addEventListener("focus", onChange);
  document.addEventListener("visibilitychange", onChange);

  return () => {
    window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
    window.removeEventListener("focus", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export type ConsentState = {
  /** false auf dem Server und beim ersten Render im Browser. */
  ready: boolean;
  /** Es gibt eine gültige Auswahl (Banner muss nicht mehr erscheinen). */
  decided: boolean;
  record: ConsentRecord | null;
  /** Hat der Besucher dieser Kategorie zugestimmt? "essential" ist immer true. */
  has: (category: CategoryId) => boolean;
};

export function useConsent(): ConsentState {
  const raw = useSyncExternalStore(subscribe, readRawCookie, () => SERVER_SNAPSHOT);

  const ready = raw !== SERVER_SNAPSHOT;
  const record = useMemo(() => (ready ? parseConsent(raw) : null), [raw, ready]);

  const has = useCallback(
    (category: CategoryId) =>
      category === "essential" ? true : record?.choices[category] === true,
    [record],
  );

  return { ready, decided: record !== null, record, has };
}

/** Einmalige Abfrage außerhalb von React (z. B. in einer Funktion). */
export function hasConsent(category: CategoryId): boolean {
  if (category === "essential") {
    return true;
  }

  return parseConsent(readRawCookie())?.choices[category] === true;
}
