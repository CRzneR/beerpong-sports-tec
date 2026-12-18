"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";

import { PanelModal, PanelTitle } from "@/components/stats/PanelCard";

import { achievementBadgeSrc, useAchievements } from "@/components/stats/useAchievements";
import type { AchievementView } from "@/app/[locale]/spieler/match/achievements";

/*
 * --------------------------------------------------------------------------
 * | ACHIEVEMENTS IM PROFIL: DIE HERAUSFORDERUNGEN
 * --------------------------------------------------------------------------
 *
 * AchievementsSection lädt die Daten (und speichert dabei neu erreichte
 * Achievements), AchievementsView zeigt sie nur an.
 *
 * Gezeigt werden die Herausforderungen untereinander (eine pro Zeile):
 * ganz links das Abzeichen, daneben Titel, Aufgabe und Fortschritt. Das
 * Abzeichen sieht man nur, wenn die Herausforderung geschafft ist. Vorher
 * steht dort eine schwarze Kachel mit Schloss. Das macht neugierig: Man
 * sieht, was man noch schaffen kann, und wie weit man schon ist.
 *
 *  - Karte im Profil: die 4 Herausforderungen, die am nächsten dran sind.
 *    Sind weniger als 4 offen, füllen die zuletzt geschafften auf.
 *  - "Alle Achievements": Overlay mit allen, getrennt in "Offen" und
 *    "Geschafft".
 *
 * GEHEIME Achievements (z. B. "Das perfekte Spiel") erscheinen als "Secret"
 * mit Fragezeichen, bis alle anderen geschafft sind (item.hidden). Sie stehen
 * immer ganz unten bei "Offen" und zählen in den Summen noch nicht mit.
 *
 * Fast geschafft (ab 75 %) wird gold hervorgehoben. Klassen stehen bewusst
 * als vollständige Strings da, damit Tailwind sie beim Build nicht
 * wegoptimiert. Die Balkenbreite kommt per style (nie per Klasse).
 * --------------------------------------------------------------------------
 */

/* Ab diesem Anteil gilt eine Herausforderung als "fast geschafft". */
const ALMOST_THRESHOLD = 75;

const PREVIEW_COUNT = 4;

/* Hinweis unter der Liste und im Overlay. */
const PARTNER_NOTE = "Achievements zählen nur in Spielen mit Partner.";

function formatDate(iso: string | null): string {
  if (!iso) {
    return "";
  }

  const date = new Date(iso);

  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("de-DE");
}

/* Fortschritt in Prozent (0-100). Ohne Fortschrittsdaten 0. */
function percentOf(item: AchievementView): number {
  if (item.unlocked) {
    return 100;
  }

  if (!item.progress || item.progress.target <= 0) {
    return 0;
  }

  return Math.max(
    0,
    Math.min(100, Math.round((item.progress.current / item.progress.target) * 100)),
  );
}

function timeOf(item: AchievementView): number {
  return item.unlockedAt ? new Date(item.unlockedAt).getTime() : 0;
}

/* Offen: Wer am weitesten ist, steht oben. Bei Gleichstand bleibt die Reihenfolge aus der Definition. */
function sortOpen(items: AchievementView[]): AchievementView[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      /* Verborgene (Secret) immer ganz unten. */
      if (a.item.hidden !== b.item.hidden) {
        return a.item.hidden ? 1 : -1;
      }

      const availableA = a.item.available ? 1 : 0;
      const availableB = b.item.available ? 1 : 0;

      if (availableA !== availableB) {
        return availableB - availableA;
      }

      return percentOf(b.item) - percentOf(a.item) || a.index - b.index;
    })
    .map((entry) => entry.item);
}

/* Geschafft: Neueste zuerst. */
function sortDone(items: AchievementView[]): AchievementView[] {
  return [...items].sort((a, b) => timeOf(b) - timeOf(a));
}

/* Balken, der beim Erscheinen von 0 auf den Wert läuft. */
function ProgressBar({ percent, almost }: { percent: number; almost: boolean }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(percent));

    return () => cancelAnimationFrame(frame);
  }, [percent]);

  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${
          almost
            ? "bg-gradient-to-r from-yellow-500 to-yellow-300 shadow-[0_0_10px_rgba(250,204,21,0.55)]"
            : "bg-gradient-to-r from-cyan-500 to-cyan-300"
        }`}
        style={{ width: `${shown}%` }}
      />
    </div>
  );
}

/* Anfangsbuchstaben als Ersatz, falls die Bilddatei fehlt. */
function initials(title: string): string {
  return title
    .split(/[\s-]+/)
    .filter((word) => word.length > 0 && word.toLowerCase() !== "the")
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
}

/*
 * Kachel ganz links. Geschafft: das Abzeichen. Sonst: schwarz mit Schloss,
 * das Bild wird dann gar nicht erst geladen.
 */
function BadgeTile({ item }: { item: AchievementView }) {
  const [failed, setFailed] = useState(false);

  if (item.hidden) {
    return (
      <div
        aria-label="Geheim"
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-violet-400/25 bg-black text-2xl font-black text-violet-300/70 md:h-16 md:w-16"
      >
        ?
      </div>
    );
  }

  if (!item.unlocked) {
    return (
      <div
        aria-label="Noch gesperrt"
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-black text-white/25 md:h-16 md:w-16"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
      </div>
    );
  }

  return (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-400/30 bg-black md:h-16 md:w-16">
      {failed ? (
        <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
          {initials(item.title)}
        </span>
      ) : (
        <Image
          src={achievementBadgeSrc(item.key)}
          alt={item.title}
          width={128}
          height={128}
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

function Challenge({ item }: { item: AchievementView }) {
  const percent = percentOf(item);
  const done = item.unlocked;
  const almost = !done && item.available && percent >= ALMOST_THRESHOLD;

  const frame = item.hidden
    ? "border-violet-400/20 bg-violet-400/[0.03]"
    : done
    ? "border-emerald-400/25 bg-emerald-400/[0.04]"
    : almost
      ? "border-yellow-400/35 bg-yellow-400/[0.04]"
      : "border-white/[0.08] bg-[#0b0f14]";

  let status: ReactNode;

  if (item.hidden) {
    status = (
      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-violet-300/80">
        <span className="h-1.5 w-1.5 rounded-full bg-violet-400/70" />
        Secret
      </div>
    );
  } else if (done) {
    status = (
      <div className="flex items-center justify-between gap-3 text-[10px] font-black uppercase tracking-wider">
        <span className="flex items-center gap-1.5 text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Geschafft
        </span>

        {item.unlockedAt && <span className="text-white/30">{formatDate(item.unlockedAt)}</span>}
      </div>
    );
  } else if (!item.available) {
    status = (
      <div className="text-[10px] font-black uppercase tracking-wider text-white/35">
        {item.unavailableHint ?? "Kommt später"}
      </div>
    );
  } else if (item.progress) {
    status = (
      <div>
        <ProgressBar percent={percent} almost={almost} />

        <div className="mt-1.5 flex items-center justify-between gap-3 text-[10px] font-bold">
          <span className="min-w-0 truncate text-white/45">{item.progress.label}</span>

          <span
            className={`shrink-0 font-black uppercase tracking-wider ${
              almost ? "text-yellow-300" : "text-cyan-300"
            }`}
          >
            {almost ? `Fast geschafft · ${percent} %` : `${percent} %`}
          </span>
        </div>
      </div>
    );
  } else {
    status = (
      <div className="text-[10px] font-black uppercase tracking-wider text-white/35">
        Noch offen
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center gap-3.5 rounded-xl border p-3.5 md:gap-4 md:rounded-2xl md:p-4 ${frame}`}
    >
      <BadgeTile item={item} />

      <div className="min-w-0 flex-1">
        <h3 className="min-w-0 text-sm font-black leading-tight tracking-tight text-white md:text-base">
          {item.title}
          {item.isNew && (
            <span className="ml-2 inline-block rounded-full border border-yellow-400/30 bg-yellow-400/10 px-1.5 py-0.5 align-middle text-[7px] font-black uppercase tracking-wider text-yellow-400">
              Neu
            </span>
          )}
        </h3>

        <p className="mb-3 mt-1.5 text-[11px] font-semibold leading-snug text-white/55 md:text-xs">
          {item.description}
        </p>

        {status}
      </div>
    </div>
  );
}

/* Gesamt-Fortschritt im Overlay: wie viele Herausforderungen sind geschafft? */
function Summary({ achievements }: { achievements: AchievementView[] }) {
  /* Verborgene Secrets zählen noch nicht mit. */
  const counted = achievements.filter((item) => !item.hidden);
  const total = counted.length;
  const done = counted.filter((item) => item.unlocked).length;

  return (
    <div className="mb-5 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-xs font-black uppercase tracking-wider text-white/60">
          Dein Fortschritt
        </div>

        <div className="text-sm font-black text-white">
          {done} <span className="text-white/40">von {total} geschafft</span>
        </div>
      </div>

      <div className="mt-3">
        <ProgressBar percent={total > 0 ? Math.round((done / total) * 100) : 0} almost={false} />
      </div>

      <p className="mt-3 text-[11px] font-semibold text-white/40">{PARTNER_NOTE}</p>
    </div>
  );
}

export function AchievementsView({ achievements }: { achievements: AchievementView[] }) {
  const open = sortOpen(achievements.filter((item) => !item.unlocked));
  const done = sortDone(achievements.filter((item) => item.unlocked));

  return (
    <div>
      <Summary achievements={achievements} />

      {open.length > 0 && (
        <section>
          <div className="mb-3 text-[10px] font-black uppercase tracking-[0.14em] text-white/40">
            Offen ({open.length})
          </div>

          <div className="grid gap-2.5 md:gap-3">
            {open.map((item) => (
              <Challenge key={item.key} item={item} />
            ))}
          </div>
        </section>
      )}

      {done.length > 0 && (
        <section className={open.length > 0 ? "mt-6" : ""}>
          <div className="mb-3 text-[10px] font-black uppercase tracking-[0.14em] text-white/40">
            Geschafft ({done.length})
          </div>

          <div className="grid gap-2.5 md:gap-3">
            {done.map((item) => (
              <Challenge key={item.key} item={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/*
 * KARTE IM PROFIL
 *
 * Zeigt die PREVIEW_COUNT Herausforderungen, die am nächsten dran sind.
 * "Alle Achievements" öffnet die komplette Übersicht in einem Overlay.
 */

export function AchievementsSection() {
  const { achievements, loading, loggedIn, error } = useAchievements();
  const [showAll, setShowAll] = useState(false);

  /* Verborgene Secrets zählen noch nicht mit. */
  const counted = (achievements ?? []).filter((item) => !item.hidden);
  const doneCount = counted.filter((item) => item.unlocked).length;

  /* Vorschau: erst die offenen (nächste zuerst), mit den zuletzt geschafften aufgefüllt. */
  const preview = achievements
    ? [
        ...sortOpen(achievements.filter((item) => !item.unlocked)),
        ...sortDone(achievements.filter((item) => item.unlocked)),
      ].slice(0, PREVIEW_COUNT)
    : [];

  let body: ReactNode;

  if (loading) {
    body = (
      <div className="py-8 text-center text-sm font-bold text-white/40">Lade Achievements …</div>
    );
  } else if (!loggedIn) {
    body = (
      <div className="py-8 text-center text-sm font-bold text-white/50">
        Melde dich an, um deine Achievements zu sehen.
      </div>
    );
  } else if (error || !achievements) {
    body = (
      <div className="py-8 text-center text-sm font-bold text-red-400/80">
        {error ?? "Achievements konnten nicht geladen werden."}
      </div>
    );
  } else {
    body = (
      <div className="grid gap-2.5">
        {preview.map((item) => (
          <Challenge key={item.key} item={item} />
        ))}
      </div>
    );
  }

  return (
    <>
      <section className="flex h-full flex-col rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5 sm:p-7">
        <PanelTitle
          action={
            achievements ? (
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-white/30">
                {doneCount} von {counted.length} geschafft
              </span>
            ) : null
          }
        >
          Achievements
        </PanelTitle>

        <div className="mt-5">{body}</div>

        {loggedIn && !loading && !error && achievements && (
          <p className="mt-4 text-[11px] font-semibold text-white/35">{PARTNER_NOTE}</p>
        )}

        {loggedIn && !loading && !error && achievements && (
          <div className="mt-auto flex justify-end pt-5">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="rounded-full border border-cyan-400/30 bg-cyan-400/[0.06] px-5 py-2.5 text-[10px] font-black uppercase tracking-wider text-cyan-300 transition hover:bg-cyan-400/[0.14]"
            >
              Alle Achievements
            </button>
          </div>
        )}
      </section>

      {showAll && achievements && (
        <PanelModal title="Achievements" onClose={() => setShowAll(false)}>
          <AchievementsView achievements={achievements} />
        </PanelModal>
      )}
    </>
  );
}
