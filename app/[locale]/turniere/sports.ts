/*
 * --------------------------------------------------------------------------
 * | SPORTARTEN FÜR TURNIERE
 * --------------------------------------------------------------------------
 *
 * Jedes Turnier hat eine Sportart (Spalte "sport" in der Tabelle
 * "tournaments"). Sie bestimmt das Emblem, das auf der Turnierkarte dort
 * steht, wo vorher immer der Pokal war.
 *
 * Neue Sportart ergänzen:
 *   1. hier in SPORTS eintragen (Schlüssel, deutscher und englischer Name)
 *   2. in components/league/SportEmblem.tsx das Emblem zeichnen
 * Die Datenbank braucht dafür keine Änderung: Die Spalte nimmt jeden Text an.
 * Unbekannte Werte werden als "Andere" (Pokal) angezeigt.
 *
 * Die Datei hat bewusst keine Importe, damit sie überall (Logik, Speicher,
 * Oberfläche) ohne Zirkelbezüge genutzt werden kann.
 * --------------------------------------------------------------------------
 */

export const SPORTS = [
  { key: "beerpong", de: "Beer Pong", en: "Beer Pong" },
  { key: "tabletennis", de: "Tischtennis", en: "Table tennis" },
  { key: "kicker", de: "Kicker", en: "Foosball" },
  { key: "darts", de: "Dart", en: "Darts" },
  { key: "football", de: "Fußball", en: "Football" },
  { key: "console", de: "Konsole", en: "Console" },
  { key: "billiards", de: "Billard", en: "Billiards" },
  { key: "other", de: "Andere", en: "Other" },
] as const;

export type SportKey = (typeof SPORTS)[number]["key"];

export const DEFAULT_SPORT: SportKey = "beerpong";

/* Macht aus einem Datenbankwert eine gültige Sportart. Leer = Standard, unbekannt = "Andere". */
export function normalizeSport(value: unknown): SportKey {
  if (value === null || value === undefined || value === "") {
    return DEFAULT_SPORT;
  }

  const match = SPORTS.find((sport) => sport.key === value);

  return match ? match.key : "other";
}

export function sportLabel(key: SportKey, locale: string): string {
  const sport = SPORTS.find((item) => item.key === key) ?? SPORTS[0];

  return locale === "de" ? sport.de : sport.en;
}
