"use client";

import { useEffect, useMemo, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";

import { createTournament } from "../tournamentStorage";
import {
  groupSizesFor,
  koAmountChoicesFor,
  koTeamCountAllowed,
  pickKoAmount,
  shuffleArray,
  suggestedKoAmount,
  type KoMode,
  type KoSelect,
} from "../tournamentLogic";
import { createClient } from "@/lib/supabase/client";
import { useLocale, useTranslations } from "next-intl";
import { useLegsContent } from "../leagueLegsContent";
import { DEFAULT_SPORT, SPORTS, type SportKey } from "../sports";
import { SportEmblem } from "@/components/league/SportEmblem";

const MIN_TEAMS = 2;
const MAX_TEAMS = 64;

export default function NeuesTurnierPage() {
  const t = useTranslations("League.NewPage");
  const legs = useLegsContent();
  const locale = useLocale();

  const router = useRouter();

  const [checkingAuth, setCheckingAuth] = useState(true);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [sport, setSport] = useState<SportKey>(DEFAULT_SPORT);
  const [name, setName] = useState("");

  /*
   * Die Zahlenfelder halten den getippten TEXT. Würde man bei jedem
   * Tastendruck direkt auf eine Zahl (mit Mindestwert) zurückrechnen,
   * ließe sich die letzte Ziffer nicht löschen: leer wird sofort wieder
   * zu 2 bzw. 1. Korrigiert wird erst beim Verlassen des Feldes (onBlur).
   */
  const [teamCountText, setTeamCountText] = useState("8");
  const [doubleRoundRobin, setDoubleRoundRobin] = useState(false);
  const [groupCountText, setGroupCountText] = useState("2");

  const teamCount = Number.parseInt(teamCountText, 10) || 0;
  const groupCount = Number.parseInt(groupCountText, 10) || 0;

  /* K.-o.-Plan (Schritt 2). koAmount 0 = automatischer Vorschlag. */
  const [koEnabled, setKoEnabled] = useState(true);
  const [koSelect, setKoSelect] = useState<KoSelect>("group");
  const [koMode, setKoMode] = useState<KoMode>("reseed");
  const [koAmount, setKoAmount] = useState(0);

  const [teamNames, setTeamNames] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) {
        return;
      }

      if (!data.user) {
        router.replace({ pathname: "/login", query: { next: "/turniere/neu" } });
        return;
      }

      setCheckingAuth(false);
    });

    return () => {
      cancelled = true;
    };
  }, [router]);

  const step1Valid =
    name.trim().length > 0 &&
    teamCount >= MIN_TEAMS &&
    teamCount <= MAX_TEAMS &&
    groupCount >= 1 &&
    groupCount <= teamCount;

  const handleTeamCountBlur = () => {
    const clamped = Math.min(MAX_TEAMS, Math.max(MIN_TEAMS, teamCount || MIN_TEAMS));

    setTeamCountText(String(clamped));

    /* Gruppen dürfen nie mehr sein als Teams. */
    if (groupCount > clamped) {
      setGroupCountText(String(clamped));
    }
  };

  const handleGroupCountBlur = () => {
    const upper = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, teamCount || MIN_TEAMS));

    setGroupCountText(String(Math.min(upper, Math.max(1, groupCount || 1))));
  };

  const de = locale === "de";

  /* So viele Gruppen entstehen wirklich (bei ungünstigen Zahlen weniger als eingegeben). */
  const groupSizes = useMemo(() => groupSizesFor(teamCount, groupCount), [teamCount, groupCount]);
  const realGroupCount = groupSizes.length;
  const koAmountChoices = koAmountChoicesFor(koSelect, koMode, groupSizes, teamCount);
  const koEffectiveAmount = pickKoAmount(
    koAmountChoices,
    koAmount,
    suggestedKoAmount(koSelect, realGroupCount),
  );
  const koQualifierCount = koSelect === "group" ? koEffectiveAmount * realGroupCount : koEffectiveAmount;
  const koValid = !koEnabled || koAmountChoices.includes(koEffectiveAmount);

  /* Alle denkbaren Werte der Auswahl (nicht passende sind gesperrt, wie auf der Turnierseite). */
  const koAmountOptions =
    koSelect === "group"
      ? Array.from({ length: realGroupCount === 0 ? 0 : Math.min(...groupSizes) }, (_, index) => index + 1)
      : Array.from({ length: Math.max(0, Math.min(teamCount, 32) - 1) }, (_, index) => index + 2);

  const koRoundNames: Record<number, [string, string]> = {
    2: ["Finale", "Final"],
    4: ["Halbfinale", "Semifinals"],
    8: ["Viertelfinale", "Quarterfinals"],
    16: ["Achtelfinale", "Round of 16"],
  };
  const koRound = koRoundNames[koQualifierCount]?.[de ? 0 : 1] ?? null;

  const koSelectOptions: { id: KoSelect; title: string; text: string }[] = [
    {
      id: "group",
      title: de ? "Beste jeder Gruppe" : "Best of each group",
      text: de
        ? "Aus jeder Gruppe kommen gleich viele Teams weiter, zum Beispiel die zwei Ersten."
        : "The same number of teams advance from every group, for example the top two.",
    },
    {
      id: "overall",
      title: de ? "Beste Teams insgesamt" : "Top teams overall",
      text: de
        ? "Die besten Teams über alle Gruppen, egal aus welcher Gruppe sie kommen."
        : "The best teams across all groups, regardless of which group they come from.",
    },
  ];

  const koModeOptions: { id: KoMode; title: string; text: string }[] = [
    {
      id: "reseed",
      title: de ? "Bester gegen Schlechtesten" : "Best vs. worst",
      text: de
        ? "Der beste Platz spielt gegen den schlechtesten, der zweitbeste gegen den zweitschlechtesten und so weiter, in jeder Runde neu. Keine Freilose, die Teamzahl muss 2, 4, 8 oder 16 sein."
        : "The best seed plays the worst, the second best plays the second worst, and so on, re-seeded every round. No byes; the number of teams must be 2, 4, 8 or 16.",
    },
    {
      id: "bracket",
      title: de ? "Mit Freilos für die Besten" : "With byes for the top seeds",
      text: de
        ? "Passt die Teamzahl nicht auf 2, 4, 8 oder 16 (zum Beispiel 6), haben die besten Teams in Runde 1 frei, bei 6 Teams die beiden besten. Links und rechts im Baum stehen gleich viele Teams, deshalb nur gerade Teamzahlen."
        : "If the number of teams isn't 2, 4, 8 or 16 (for example 6), the best teams get a bye in round 1, with 6 teams the top two. There are equally many teams on the left and right of the bracket, so only even team counts work.",
    },
  ];

  const handleContinue = () => {
    if (!step1Valid) {
      return;
    }

    /*
     * Bereits eingegebene Namen (falls man zurückgegangen ist) bleiben
     * erhalten, wird die Teamanzahl kleiner/größer wird entsprechend
     * gekürzt/aufgefüllt.
     */
    setTeamNames((current) =>
      Array.from({ length: teamCount }, (_, index) => current[index] ?? ""),
    );

    setStep(2);
  };

  const handleTeamNameChange = (index: number, value: string) => {
    setTeamNames((current) => {
      const next = [...current];
      next[index] = value;
      return next;
    });
  };

  const allTeamNamesFilled =
    teamNames.length === teamCount && teamNames.every((teamName) => teamName.trim().length > 0);

  const handleCreate = async () => {
    if (!allTeamNamesFilled || creating) {
      return;
    }

    setCreating(true);
    setError(null);

    try {
      const tournament = await createTournament(
        name.trim(),
        teamNames.map((teamName) => teamName.trim()),
        groupCount,
        doubleRoundRobin,
        sport,
        koEnabled && koAmountChoices.length > 0
          ? { select: koSelect, amount: koEffectiveAmount, mode: koMode }
          : null,
      );

      router.push({ pathname: "/turniere/[tournamentId]", params: { tournamentId: tournament.id } });
    } catch (err) {
      console.error("Fehler beim Erstellen des Turniers:", err);
      setError(t("createFailed"));
      setCreating(false);
    }
  };

  if (checkingAuth) {
    return (
      <main className="min-h-screen bg-[#07090d] px-5 py-10 text-white">
        <div className="mx-auto max-w-2xl text-sm font-bold text-white/40">{t("lade")}</div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#07090d] px-5 py-10 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/turniere"
          className="group mb-8 inline-flex items-center gap-2 text-xs font-semibold text-white/30 transition hover:text-white"
        >
          <span className="transition-transform group-hover:-translate-x-1">←</span>{t("zurueckZuTurnieren")}</Link>

        <div className="text-[9px] font-black uppercase tracking-[0.2em] text-yellow-400">{t("pongLeague")}</div>

        <h1 className="mt-1 text-2xl font-black uppercase tracking-tight">{t("neuesTurnier")}</h1>

        <div className="mt-6 grid grid-cols-3 gap-2" aria-label={de ? "Schritte" : "Steps"}>
          {[
            de ? "1 · Grunddaten" : "1 · Basics",
            de ? "2 · K.-o.-Phase" : "2 · Knockout",
            de ? "3 · Teams" : "3 · Teams",
          ].map((label, index) => (
            <div
              key={label}
              aria-current={step === index + 1 ? "step" : undefined}
              className={`border-t-[3px] pt-2 text-[10px] font-black uppercase tracking-wider ${
                step === index + 1
                  ? "border-yellow-400 text-yellow-400"
                  : step > index + 1
                    ? "border-yellow-400/40 text-white/55"
                    : "border-white/10 text-white/30"
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/[0.05] px-4 py-3 text-xs font-bold text-red-400/80">
            {error}
          </div>
        )}

        {step === 1 ? (
          <div className="mt-8 space-y-5">
            <div>
              <div id="sport-label" className="text-[10px] font-black uppercase tracking-wider text-white/40">
                {locale === "de" ? "Sportart" : "Sport"}
              </div>

              <div role="radiogroup" aria-labelledby="sport-label" className="mt-2.5 grid grid-cols-4 gap-2 sm:gap-2.5">
                {SPORTS.map((option) => {
                  const selected = option.key === sport;

                  return (
                    <button
                      key={option.key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSport(option.key)}
                      className={`flex min-w-0 flex-col items-center gap-2 rounded-2xl border px-1 pb-2.5 pt-3 transition focus:outline-none focus-visible:border-yellow-400/60 ${
                        selected
                          ? "border-yellow-400/70 bg-gradient-to-br from-yellow-400/[0.10] to-yellow-400/[0.02] shadow-[0_0_28px_rgba(250,204,21,0.12)]"
                          : "border-white/[0.08] bg-white/[0.02] hover:border-white/20"
                      }`}
                    >
                      <SportEmblem
                        sport={option.key}
                        subdued={!selected}
                        glow={selected}
                        className="h-9 w-9 sm:h-11 sm:w-11"
                      />

                      <span
                        className={`w-full truncate text-center text-[10.5px] font-bold sm:text-xs ${
                          selected ? "text-white" : "text-white/55"
                        }`}
                      >
                        {locale === "de" ? option.de : option.en}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-white/40">{t("turniername")}</label>

              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("zBSpringChampionship")}
                className="mt-2 w-full rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-sm font-semibold text-white placeholder:text-white/25 focus:border-yellow-400/40 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-white/40">{t("anzahlTeams")}</label>

                <input
                  type="number"
                  min={MIN_TEAMS}
                  max={MAX_TEAMS}
                  value={teamCountText}
                  onChange={(event) => setTeamCountText(event.target.value)}
                  onBlur={handleTeamCountBlur}
                  className="mt-2 w-full rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-sm font-semibold text-white focus:border-yellow-400/40 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-white/40">{t("anzahlGruppen")}</label>

                <input
                  type="number"
                  min={1}
                  max={Math.max(teamCount, 1)}
                  value={groupCountText}
                  onChange={(event) => setGroupCountText(event.target.value)}
                  onBlur={handleGroupCountBlur}
                  className="mt-2 w-full rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-sm font-semibold text-white focus:border-yellow-400/40 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-white/40">
                {legs.optionLabel}
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={doubleRoundRobin}
                onClick={() => setDoubleRoundRobin((value) => !value)}
                className={`mt-2 flex w-full items-center justify-between gap-4 rounded-xl border px-4 py-3 text-left transition focus:outline-none focus-visible:border-yellow-400/60 ${
                  doubleRoundRobin
                    ? "border-yellow-400/40 bg-yellow-400/[0.06]"
                    : "border-white/[0.08] bg-white/[0.02] hover:border-white/20"
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-white">{legs.optionTitle}</span>
                  <span className="mt-0.5 block text-xs text-white/40">{legs.optionHint}</span>
                </span>

                <span
                  aria-hidden="true"
                  className={`relative inline-block h-6 w-11 shrink-0 rounded-full transition ${
                    doubleRoundRobin ? "bg-yellow-400" : "bg-white/15"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                      doubleRoundRobin ? "left-[22px]" : "left-0.5"
                    }`}
                  />
                </span>
              </button>
            </div>

            <p className="text-xs text-white/30">
              {doubleRoundRobin ? legs.infoDouble : legs.infoSingle}
            </p>

            <button
              type="button"
              onClick={handleContinue}
              disabled={!step1Valid}
              className="w-full rounded-full bg-yellow-400 px-6 py-4 text-sm font-black uppercase tracking-wider text-black transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:bg-white/[0.05] disabled:text-white/20"
            >{de ? "Weiter zur K.-o.-Phase" : "Continue to knockout stage"}</button>
          </div>
        ) : step === 2 ? (
          <div className="mt-8 space-y-6">
            <div>
              <div id="ko-enabled-label" className="text-[10px] font-black uppercase tracking-wider text-white/40">
                {de ? "K.-o.-Phase" : "Knockout stage"}
              </div>

              <div
                role="radiogroup"
                aria-labelledby="ko-enabled-label"
                className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5"
              >
                {[true, false].map((value) => (
                  <button
                    key={String(value)}
                    type="button"
                    role="radio"
                    aria-checked={koEnabled === value}
                    onClick={() => setKoEnabled(value)}
                    className={`rounded-xl px-3 py-3 text-sm font-extrabold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60 ${
                      koEnabled === value ? "bg-yellow-400 text-black" : "text-white/50 hover:text-white"
                    }`}
                  >
                    {value
                      ? de
                        ? "Mit K.-o.-Phase"
                        : "With knockout stage"
                      : de
                        ? "Nur Gruppenphase"
                        : "Group stage only"}
                  </button>
                ))}
              </div>
            </div>

            {koEnabled ? (
              <>
                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-white/40">
                    {de ? "Wer kommt weiter?" : "Who advances?"}
                  </div>

                  <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                    {koSelectOptions.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={koSelect === option.id}
                        onClick={() => {
                          setKoSelect(option.id);
                          setKoAmount(0);
                        }}
                        className={`rounded-2xl border p-4 text-left transition ${
                          koSelect === option.id
                            ? "border-yellow-400/60 bg-yellow-400/[0.08]"
                            : "border-white/10 bg-white/[0.02] hover:border-yellow-400/30"
                        }`}
                      >
                        <div className="text-sm font-black text-white">{option.title}</div>
                        <div className="mt-1 text-xs font-semibold leading-relaxed text-white/45">{option.text}</div>
                      </button>
                    ))}
                  </div>

                  {realGroupCount <= 1 && (
                    <p className="mt-3 text-xs font-semibold text-white/35">
                      {de
                        ? "Dein Turnier hat nur eine Gruppe, beide Auswahlen ergeben dasselbe Ergebnis."
                        : "Your tournament has only one group, so both options give the same result."}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="ko-amount" className="text-[10px] font-black uppercase tracking-wider text-white/40">
                    {de ? "Wie viele Teams kommen weiter?" : "How many teams advance?"}
                  </label>

                  <select
                    id="ko-amount"
                    value={koEffectiveAmount}
                    onChange={(event) => setKoAmount(Number(event.target.value))}
                    className="mt-2.5 w-full rounded-xl border border-white/[0.08] bg-[#0b0f14] px-4 py-3 text-sm font-bold text-white focus:border-yellow-400/40 focus:outline-none"
                  >
                    {koAmountOptions.map((amount) => {
                      const total = koSelect === "group" ? amount * realGroupCount : amount;

                      return (
                        <option key={amount} value={amount} disabled={!koTeamCountAllowed(koMode, total)}>
                          {koSelect === "group"
                            ? de
                              ? `${amount} pro Gruppe (${total} Teams gesamt)`
                              : `${amount} per group (${total} teams total)`
                            : de
                              ? `Die besten ${amount} Teams`
                              : `Top ${amount} teams`}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <div className="text-[10px] font-black uppercase tracking-wider text-white/40">
                    {de ? "Modus" : "Mode"}
                  </div>

                  <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                    {koModeOptions.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={koMode === option.id}
                        onClick={() => setKoMode(option.id)}
                        className={`rounded-2xl border p-4 text-left transition ${
                          koMode === option.id
                            ? "border-yellow-400/60 bg-yellow-400/[0.08]"
                            : "border-white/10 bg-white/[0.02] hover:border-yellow-400/30"
                        }`}
                      >
                        <div className="text-sm font-black text-white">{option.title}</div>
                        <div className="mt-1 text-xs font-semibold leading-relaxed text-white/45">{option.text}</div>
                      </button>
                    ))}
                  </div>

                  {koAmountChoices.length === 0 && (
                    <p className="mt-3 text-xs font-bold text-yellow-400/80">
                      {koMode === "reseed"
                        ? de
                          ? "Mit dieser Auswahl ergibt sich nie 2, 4, 8 oder 16 Teams. Wähle „Beste Teams insgesamt“ oder „Mit Freilos für die Besten“."
                          : "This selection never results in 2, 4, 8 or 16 teams. Choose “Top teams overall” or “With byes for the top seeds”."
                        : de
                          ? "Mit dieser Auswahl ergibt sich keine gerade Teamzahl."
                          : "This selection doesn't result in an even number of teams."}
                    </p>
                  )}
                </div>

                {koAmountChoices.length > 0 && (
                  <div className="rounded-2xl border border-yellow-400/30 bg-yellow-400/[0.05] px-4 py-4 text-sm font-semibold leading-relaxed text-white/70">
                    <span className="font-black text-white">{de ? "Dein Plan: " : "Your plan: "}</span>
                    {de
                      ? `${teamCount} Teams in ${realGroupCount} ${realGroupCount === 1 ? "Gruppe" : "Gruppen"}. `
                      : `${teamCount} teams in ${realGroupCount} ${realGroupCount === 1 ? "group" : "groups"}. `}
                    {koSelect === "group"
                      ? de
                        ? `Die ${koEffectiveAmount === 1 ? "Besten" : `${koEffectiveAmount} Besten`} jeder Gruppe kommen weiter, `
                        : `The top ${koEffectiveAmount === 1 ? "team" : `${koEffectiveAmount} teams`} of each group advance, `
                      : de
                        ? `Die besten ${koEffectiveAmount} Teams kommen weiter, `
                        : `The best ${koEffectiveAmount} teams advance, `}
                    <span className="font-black text-white">
                      {de ? `das sind ${koQualifierCount} Teams` : `that is ${koQualifierCount} teams`}
                    </span>
                    {koRound ? ` (${koRound})` : ""}
                    {de
                      ? ". Im Reiter „K.-o.-Phase“ siehst du schon während der Gruppenphase, wer aktuell dabei wäre."
                      : ". In the “Knockout” tab you can see during the group stage who would be in right now."}
                  </div>
                )}
              </>
            ) : (
              <p className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-4 text-sm font-semibold leading-relaxed text-white/55">
                {de
                  ? "Das Turnier wird nur mit Gruppenphase gespielt. Eine K.-o.-Phase kannst du später trotzdem noch starten."
                  : "The tournament is played as a group stage only. You can still start a knockout stage later."}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-full border border-white/[0.08] bg-white/[0.025] px-6 py-4 text-sm font-black uppercase tracking-wider text-white/40 transition hover:bg-white/[0.06] hover:text-white"
              >{t("zurueck")}</button>

              <button
                type="button"
                onClick={() => setStep(3)}
                disabled={!koValid}
                className="flex-1 rounded-full bg-yellow-400 px-6 py-4 text-sm font-black uppercase tracking-wider text-black transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:bg-white/[0.05] disabled:text-white/20"
              >{t("weiterZuTeamNamen")}</button>
            </div>

            <p className="text-xs text-white/30">
              {de
                ? "Die Auswahl lässt sich vor dem Start der K.-o.-Phase noch ändern."
                : "You can still change this before the knockout stage starts."}
            </p>
          </div>
        ) : (
          <div className="mt-8 space-y-5">
            <div className="flex items-center justify-between">
              <div className="text-[10px] font-black uppercase tracking-wider text-white/40">{t("teamNamenTeams", { teamCount })}</div>

              <button
                type="button"
                onClick={() => setTeamNames((current) => shuffleArray(current))}
                className="rounded-full border border-white/[0.08] px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/40 transition hover:border-yellow-400/30 hover:text-yellow-400"
              >{t("mischen")}</button>
            </div>

            <div className="space-y-2">
              {teamNames.map((teamName, index) => (
                <input
                  key={index}
                  type="text"
                  value={teamName}
                  onChange={(event) => handleTeamNameChange(index, event.target.value)}
                  placeholder={t("team", { v: index + 1 })}
                  className="w-full rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-sm font-semibold text-white placeholder:text-white/25 focus:border-yellow-400/40 focus:outline-none"
                />
              ))}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={creating}
                className="rounded-full border border-white/[0.08] bg-white/[0.025] px-6 py-4 text-sm font-black uppercase tracking-wider text-white/40 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >{t("zurueck")}</button>

              <button
                type="button"
                onClick={handleCreate}
                disabled={!allTeamNamesFilled || creating}
                className="flex-1 rounded-full bg-yellow-400 px-6 py-4 text-sm font-black uppercase tracking-wider text-black transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:bg-white/[0.05] disabled:text-white/20"
              >
                {creating ? t("erstelleTurnier") : t("turnierErstellen")}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
