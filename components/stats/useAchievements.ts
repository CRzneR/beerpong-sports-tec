"use client";

import { useEffect, useState } from "react";

import { getOwnProfile } from "@/app/[locale]/spieler/match/playerProfiles";
import {
  syncAchievements,
  type AchievementKey,
  type AchievementView,
} from "@/app/[locale]/spieler/match/achievements";

/*
 * --------------------------------------------------------------------------
 * | ACHIEVEMENTS LADEN (gemeinsam für Kopf und Karte)
 * --------------------------------------------------------------------------
 *
 * Der Profilkopf (PlayerHero) und die Karte (AchievementsSection) brauchen
 * dieselben Daten. syncAchievements() wertet alle Matches aus und schreibt
 * in die Datenbank, deshalb läuft sie nur EINMAL pro Seitenaufruf: Wer
 * zuerst fragt, startet die Abfrage, der andere bekommt dasselbe Ergebnis.
 *
 * Das Ergebnis wird nur kurz (CACHE_MS) wiederverwendet. Wer ein Match
 * spielt und zum Profil zurückkehrt, sieht dadurch immer frische Daten
 * samt neuer Achievements.
 * --------------------------------------------------------------------------
 */

const CACHE_MS = 5000;

type Loaded = { achievements: AchievementView[] | null };

let cache: { at: number; promise: Promise<Loaded> } | null = null;

function loadAchievements(): Promise<Loaded> {
  if (cache && Date.now() - cache.at < CACHE_MS) {
    return cache.promise;
  }

  const promise = (async (): Promise<Loaded> => {
    const profile = await getOwnProfile();

    if (!profile) {
      return { achievements: null };
    }

    return { achievements: await syncAchievements(profile.id) };
  })();

  cache = { at: Date.now(), promise };

  /* Bei einem Fehler nicht im Cache behalten, der nächste Aufruf versucht es neu. */
  promise.catch(() => {
    if (cache?.promise === promise) {
      cache = null;
    }
  });

  return promise;
}

export function useAchievements() {
  const [achievements, setAchievements] = useState<AchievementView[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    loadAchievements()
      .then((result) => {
        if (cancelled) {
          return;
        }

        if (!result.achievements) {
          setLoggedIn(false);
        } else {
          setAchievements(result.achievements);
        }
      })
      .catch((err) => {
        console.error("Fehler beim Laden der Achievements:", err);

        if (!cancelled) {
          setError("Achievements konnten nicht geladen werden.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { achievements, loading, loggedIn, error };
}

/*
 * Badge-Bilder liegen in public/achievements/<key>.webp
 * (Dateiname = AchievementKey, z. B. comebackKing.webp).
 */

export function achievementBadgeSrc(key: AchievementKey): string {
  return `/achievements/${key}.webp`;
}
