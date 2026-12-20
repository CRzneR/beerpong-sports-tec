"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { Link, useRouter } from "@/i18n/navigation";
import { localizePath } from "@/lib/localizePath";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Info,
  Settings,
  Trophy,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

import {
  deleteTournament,
  getTournamentDetail,
  getTournamentMembers,
  leaveTournament,
  removeTournamentMember,
  resetKoPhase,
  saveKoResult,
  startKoPhase,
  updateMatchResult,
} from "../tournamentStorage";
import {
  MAX_KO_TEAMS,
  MAX_TEAM_SIZE,
  MIN_KO_TEAMS,
  buildInviteUrl,
  buildKoBracket,
  computeGroupStandings,
  computeKoQualifiersBy,
  isKoMatchEditable,
  koChampionId,
  koRoundCode,
  koTeamCountAllowed,
  koTotalRounds,
  findMatchLegs,
  koWinnerId,
  maxQualifiersPerGroup,
  type KoMatch,
  type KoMode,
  type KoSelect,
  type Tournament,
  type TournamentMatch,
  type TournamentMember,
  type TournamentTeam,
} from "../tournamentLogic";
import { KoBracket, type KoBracketMatch } from "../KoBracket";
import { KoPreview } from "../KoPreview";
import { getOwnProStatus, getOwnProfile } from "@/app/[locale]/spieler/match/playerProfiles";
import { createClient } from "@/lib/supabase/client";
import { useLocale, useTranslations } from "next-intl";
import { useRoundText } from "../useRoundText";
import { useLegsContent } from "../leagueLegsContent";
import { LeagueBanner } from "@/components/league/LeagueArt";
import { StatusBadge } from "@/components/league/LeagueBits";
import type { Locale } from "@/i18n/routing";

type TabId = "gruppen" | "spielplan" | "ko" | "teams" | "verwaltung";

const TAB_IDS: TabId[] = ["gruppen", "spielplan", "ko", "teams", "verwaltung"];

export default function TurnierDetailPage() {
  const t = useTranslations("League.DetailPage");
  const legsText = useLegsContent();
  const roundOf = useRoundText();
  const locale = useLocale() as Locale;

  const params = useParams();
  const router = useRouter();
  const tournamentId = params.tournamentId as string;

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [members, setMembers] = useState<TournamentMember[]>([]);
  const [koMatches, setKoMatches] = useState<KoMatch[]>([]);

  /* K.-o.-Phase starten (nur Veranstalter) */
  /* "Anzahl": Teams pro Gruppe (koSelectChoice "group") bzw. Teams insgesamt ("overall"). 0 = Vorschlag. */
  const [koPerGroup, setKoPerGroup] = useState(0);
  const [koSelectChoice, setKoSelectChoice] = useState<KoSelect>("group");
  const [koModeChoice, setKoModeChoice] = useState<KoMode>("reseed");
  const [startingKo, setStartingKo] = useState(false);
  const [koError, setKoError] = useState<string | null>(null);
  const [confirmingKoReset, setConfirmingKoReset] = useState(false);
  const [resettingKo, setResettingKo] = useState(false);
  const [confirmingKoBack, setConfirmingKoBack] = useState(false);
  /* Die K.-o.-Phase ist eine Pro-Funktion. null = Status wird noch geladen. */
  const [isPro, setIsPro] = useState<boolean | null>(null);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  /* Rückkehr von Stripe (?pro=success bzw. ?pro=cancelled). */
  const [proReturn, setProReturn] = useState<string | null>(null);
  /* Spiel, dessen Ergebnis der Veranstalter gerade im Baum einträgt. */
  const [koDialogMatchId, setKoDialogMatchId] = useState<string | null>(null);

  /*
   * Wer schaut hier zu? Der Veranstalter darf alles ändern. Spieler, die
   * ihr Profil über den Beitritts-Link mit einem Team verknüpft haben,
   * dürfen das Turnier nur ansehen (die Datenbank erzwingt das, die
   * Oberfläche blendet die Bedienelemente zusätzlich aus).
   */

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /*
   * MENÜ
   *
   * "Gruppen" = Tabellen je Gruppe, "Spielplan" = alle Spiele (der
   * Veranstalter trägt hier Ergebnisse ein), "Teams" = verknüpfte Spieler
   * und Einladung, "Verwaltung" (nur Veranstalter) = u. a. Turnier löschen.
   */

  const [tab, setTab] = useState<TabId>("gruppen");

  /* Filter der Tabs "Gruppen" und "Spielplan" ("all" oder ein Gruppenbuchstabe) und Sortierung des Spielplans. */
  const [groupFilter, setGroupFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [planSort, setPlanSort] = useState<"group" | "open">("group");

  const [copied, setCopied] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (cancelled) {
          return;
        }

        /*
         * Ohne Login direkt zur Anmeldung - RLS würde ein fremdes oder
         * nicht eingeloggtes Turnier ohnehin als "nicht gefunden"
         * zurückgeben, aber der Login-Hinweis ist hier hilfreicher als
         * die generische Fehlermeldung.
         */
        if (!data.user) {
          router.replace({ pathname: "/login", query: { next: `/turniere/${tournamentId}` } });
          return;
        }

        setCurrentUserId(data.user.id);
        setOrigin(window.location.origin);

        return Promise.all([
          getTournamentDetail(tournamentId),
          getTournamentMembers(tournamentId),
          getOwnProfile().catch(() => null),
          getOwnProStatus().catch(() => false),
        ]).then(([result, memberRows, profile, pro]) => {
          if (cancelled) {
            return;
          }

          if (!result) {
            setError(t("turnierWurdeNichtGefunden"));
            return;
          }

          setTournament(result.tournament);

          /* K.-o.-Plan vom Erstellen übernehmen: Auswahl im Startformular und Vorschau folgen ihm. */
          if (result.tournament.koPlan) {
            setKoSelectChoice(result.tournament.koPlan.select);
            setKoModeChoice(result.tournament.koPlan.mode);
            setKoPerGroup(result.tournament.koPlan.amount);
          }

          setTeams(result.teams);
          setMatches(result.matches);
          setKoMatches(result.koMatches);
          setMembers(memberRows);
          setMyPlayerId(profile?.id ?? null);
          setIsPro(pro);
        });
      })
      .catch((err) => {
        console.error("Fehler beim Laden des Turniers:", err);

        if (!cancelled) {
          setError(t("turnierKonnteNichtGeladen"));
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
  }, [tournamentId, router]);

  useEffect(() => {
    setProReturn(new URLSearchParams(window.location.search).get("pro"));
  }, []);

  /*
   * Direkt nach der Zahlung schaltet der Stripe-Webhook Pro erst nach ein paar
   * Sekunden frei. Deshalb kurz nachfragen, statt den Hinweis stehen zu lassen.
   */
  useEffect(() => {
    if (proReturn !== "success" || isPro !== false) {
      return;
    }

    let attempts = 0;

    const timer = window.setInterval(() => {
      attempts += 1;

      getOwnProStatus()
        .then((pro) => {
          if (pro) {
            setIsPro(true);
          }
        })
        .catch(() => undefined);

      if (attempts >= 8) {
        window.clearInterval(timer);
      }
    }, 2500);

    return () => window.clearInterval(timer);
  }, [proReturn, isPro]);

  const teamById = (id: string) => teams.find((team) => team.id === id);

  const groupLabels = Array.from(new Set(teams.map((team) => team.groupLabel))).sort();

  const isOwner = tournament !== null && tournament.userId === currentUserId;
  const myTeamId = members.find((member) => member.playerId === myPlayerId)?.teamId ?? null;
  const myTeam = myTeamId ? teamById(myTeamId) : undefined;

  /* K.-o.-Phase */

  const koStarted = tournament !== null && tournament.koMode !== null;
  /* Mit K.-o.-Plan gibt es schon vor dem Start eine Vorschau mit dem aktuellen Stand. */
  const showKoPreview = tournament !== null && tournament.koPlan !== null && !koStarted;
  const koTotal = koTotalRounds(koMatches);
  const championId = koChampionId(koMatches);
  const championTeam = championId ? teamById(championId) : undefined;
  const openGroupMatches = matches.filter((match) => match.status !== "finished").length;
  const maxPerGroup = maxQualifiersPerGroup(teams);
  /* Bei nur einer Gruppe führen beide Auswahlen zum selben Ergebnis, bleiben aber wählbar. */
  const singleGroup = groupLabels.length <= 1;
  const selectChoice: KoSelect = koSelectChoice;
  const maxOverall = Math.min(teams.length, MAX_KO_TEAMS);

  /* Mögliche Werte der Auswahl (Teamzahl muss zum Modus passen: 2, 4, 8 ... bzw. gerade). */
  const amountChoices =
    selectChoice === "group"
      ? Array.from({ length: maxPerGroup }, (_, index) => index + 1).filter((count) =>
          koTeamCountAllowed(koModeChoice, count * groupLabels.length),
        )
      : Array.from({ length: Math.max(0, maxOverall - 1) }, (_, index) => index + 2).filter(
          (count) => koTeamCountAllowed(koModeChoice, count),
        );

  /* Vorschlag: etwa 4 Teams insgesamt (Halbfinale). */
  const suggestedAmount =
    selectChoice === "group" ? Math.max(1, Math.ceil(4 / Math.max(1, groupLabels.length))) : 4;
  const effectivePerGroup =
    koPerGroup > 0 && amountChoices.includes(koPerGroup)
      ? koPerGroup
      : amountChoices.includes(suggestedAmount)
        ? suggestedAmount
        : (amountChoices.find((count) => count >= suggestedAmount) ??
          amountChoices[amountChoices.length - 1] ??
          suggestedAmount);
  const koQualifiers = computeKoQualifiersBy(selectChoice, teams, matches, effectivePerGroup);
  const koTeamCountValid = koTeamCountAllowed(koModeChoice, koQualifiers.length);
  const koDraftAll = koTeamCountValid
    ? buildKoBracket(
        koModeChoice,
        koQualifiers.map((entry) => entry.team.id),
      )
    : [];
  const koPreview = koDraftAll.filter((match) => match.round === 1);
  /* Der Entwurf als Baum-Vorschau (ohne echte IDs, nur zum Zeichnen). */
  const koDraftTreeMatches: KoBracketMatch[] = koDraftAll.map((match) => ({
    id: `draft-${match.round}-${match.slot}`,
    round: match.round,
    slot: match.slot,
    teamAId: match.teamAId,
    teamBId: match.teamBId,
    teamAScore: null,
    teamBScore: null,
    status: match.status,
  }));
  /* Alle Teams in Setzreihenfolge für die Vorschau (die ersten koQualifiers.length sind qualifiziert). */
  const koFullRanking = showKoPreview
    ? computeKoQualifiersBy(selectChoice, teams, matches, Math.max(1, teams.length))
    : [];
  const koPreviewSeedById = new Map(koQualifiers.map((entry) => [entry.team.id, entry.seed]));

  /* Gruppenplatz jedes Teams ("1. Gruppe A" im Turnierbaum). */
  const groupRankById = new Map<string, number>();

  for (const label of groupLabels) {
    computeGroupStandings(
      teams.filter((team) => team.groupLabel === label),
      matches.filter((match) => match.groupLabel === label),
    ).forEach((standing, index) => groupRankById.set(standing.team.id, index + 1));
  }

  const koTagOf = (teamId: string): string | null => {
    const team = teamById(teamId);
    const rank = groupRankById.get(teamId);

    return team && rank ? t("koTag", { rank, group: team.groupLabel }) : null;
  };

  /* Paarungen der Vorschau (Turnierbaum bzw. Runde 1): gemeinsam für das Startformular und die K.-o.-Vorschau. */
  const koPairingsContent = (
    <>
                      {koTeamCountValid && koModeChoice === "bracket" && (
                        <div className="mt-3 hidden md:block">
                          <KoBracket
                            matches={koDraftTreeMatches}
                            teamById={teamById}
                            tagOf={koTagOf}
                            seedOf={(teamId) => koPreviewSeedById.get(teamId) ?? null}
                            myTeamId={null}
                            championId={null}
                          />
                        </div>
                      )}

                      {koTeamCountValid ? (
                        <ul
                          className={
                            koModeChoice === "bracket"
                              ? "mt-3 space-y-1.5 md:hidden"
                              : "mt-3 space-y-1.5"
                          }
                        >
                          {koPreview.map((match) => {
                            const a = teamById(match.teamAId ?? "");
                            const b = teamById(match.teamBId ?? "");

                            return (
                              <li
                                key={match.slot}
                                className="flex items-center gap-2 text-sm font-bold text-white/70"
                              >
                                <span className="min-w-0 truncate">
                                  <span className="mr-1.5 text-[10px] font-black text-white/30">
                                    #{koQualifiers.find((entry) => entry.team.id === a?.id)?.seed}
                                  </span>
                                  {a?.name}
                                </span>

                                {match.status === "bye" ? (
                                  <span className="shrink-0 rounded-full border border-yellow-400/30 bg-yellow-400/[0.08] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-yellow-400">{t("freilos")}</span>
                                ) : (
                                  <>
                                    <span className="shrink-0 text-white/25">{t("gegen")}</span>
                                    <span className="min-w-0 truncate">
                                      <span className="mr-1.5 text-[10px] font-black text-white/30">
                                        #
                                        {
                                          koQualifiers.find((entry) => entry.team.id === b?.id)
                                            ?.seed
                                        }
                                      </span>
                                      {b?.name}
                                    </span>
                                  </>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="mt-3 text-xs font-bold text-red-400/80">
                          {koModeChoice === "reseed"
                            ? t("ohneFreiloseGehtDas")
                            : t("waehleEineGeradeTeamzahl", { MIN_KO_TEAMS, MAX_KO_TEAMS })}
                        </div>
                      )}
    </>
  );

  const koDialogMatch = koDialogMatchId
    ? koMatches.find((match) => match.id === koDialogMatchId)
    : undefined;

  const handleStartKo = async () => {
    if (!tournament) {
      return;
    }

    setStartingKo(true);
    setKoError(null);

    try {
      const result = await startKoPhase(
        tournament,
        teams,
        matches,
        koModeChoice,
        selectChoice,
        effectivePerGroup,
      );

      if (result !== "started") {
        setKoError(
          result === "group_open"
            ? t("koFehlerGruppeOffen")
            : result === "already_started"
              ? t("koFehlerLaeuftBereits")
              : result === "not_allowed"
                ? t("koFehlerNurVeranstalter")
                : result === "pro_required"
                  ? t("koFehlerNurPro")
                  : t("koFehlerAuswahlUngueltig"),
        );

        if (result === "pro_required") {
          setIsPro(false);
        }

        return;
      }

      const fresh = await getTournamentDetail(tournamentId);

      if (fresh) {
        setTournament(fresh.tournament);
        setTeams(fresh.teams);
        setMatches(fresh.matches);
        setKoMatches(fresh.koMatches);
      }
    } catch (err) {
      console.error("Fehler beim Starten der K.-o.-Phase:", err);

      /* Supabase-Fehler sind keine Error-Objekte, deshalb Code und Text einzeln lesen. */
      const code = (err as { code?: string } | null)?.code ?? "";
      const message = (err as { message?: string } | null)?.message ?? "";

      setKoError(
        code === "PGRST202" || code === "42883" || /could not find the function/i.test(message)
          ? t("koFehlerDatenbankFunktion")
          : `${t("koFehlerStart")}${message ? ` (${code ? `${code}: ` : ""}${message})` : ""}`,
      );
    } finally {
      setStartingKo(false);
    }
  };

  const handleResetKo = async () => {
    setResettingKo(true);
    setKoError(null);

    try {
      await resetKoPhase(tournamentId);

      const fresh = await getTournamentDetail(tournamentId);

      if (fresh) {
        setTournament(fresh.tournament);
        setTeams(fresh.teams);
        setMatches(fresh.matches);
        setKoMatches(fresh.koMatches);
      }

      setConfirmingKoReset(false);
      setConfirmingKoBack(false);
      setTab("ko");
    } catch (err) {
      console.error("Fehler beim Zurücksetzen der K.-o.-Phase:", err);
      setKoError(t("kOPhaseKonnte"));
    } finally {
      setResettingKo(false);
    }
  };

  const handleSaveKoResult = async (matchId: string, teamAScore: number, teamBScore: number) => {
    /* Fehler fängt KoMatchCard selbst ab und zeigt sie an der betroffenen Karte. */
    if (!tournament) {
      return;
    }

    const updated = await saveKoResult(
      tournament,
      teams,
      koMatches,
      matchId,
      teamAScore,
      teamBScore,
    );

    setKoMatches(updated);
    setTournament({ ...tournament, status: koChampionId(updated) ? "finished" : "active" });
  };

  const inviteUrl = tournament?.joinCode ? buildInviteUrl(origin, tournament.joinCode, locale) : "";

  /* Pro freischalten: Stripe-Checkout, danach zurück zu diesem Turnier. */
  const handleUpgrade = async () => {
    if (upgrading) {
      return;
    }

    setUpgrading(true);
    setUpgradeError(null);

    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnTo: `/turniere/${tournamentId}`, locale }),
      });
      const data = await response.json();

      if (!response.ok || !data.url) {
        throw new Error(data.error ?? "Checkout failed.");
      }

      window.location.href = data.url;
    } catch (err) {
      console.error("Fehler beim Starten des Checkouts:", err);
      setUpgradeError(t("checkoutKonnteNichtGestartet"));
      setUpgrading(false);
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* Zwischenablage gesperrt: der Link steht im Feld und lässt sich markieren. */
    }
  };

  const handleRemoveMember = async (playerId: string) => {
    setMemberBusy(true);
    setMemberError(null);

    try {
      await removeTournamentMember(tournamentId, playerId);
      setMembers((current) => current.filter((member) => member.playerId !== playerId));
      setConfirmRemoveId(null);
    } catch (err) {
      console.error("Fehler beim Entfernen des Spielers:", err);
      setMemberError(t("spielerKonnteNichtEntfernt"));
    } finally {
      setMemberBusy(false);
    }
  };

  const handleLeave = async () => {
    setMemberBusy(true);
    setMemberError(null);

    try {
      await leaveTournament(tournamentId);

      /* Ohne Verknüpfung darf ein Teilnehmer das Turnier nicht mehr sehen. */
      if (!isOwner) {
        router.push("/turniere");
        return;
      }

      setMembers((current) => current.filter((member) => member.playerId !== myPlayerId));
      setConfirmingLeave(false);
    } catch (err) {
      console.error("Fehler beim Lösen der Verknüpfung:", err);
      setMemberError(t("verknuepfungKonnteNichtGeloest"));
    } finally {
      setMemberBusy(false);
    }
  };

  const handleSaveResult = async (
    matchId: string,
    teamAScore: number,
    teamBScore: number,
    previousFinishedAt: string | null,
  ) => {
    /*
     * Absichtlich kein try/catch hier - MatchRow fängt den Fehler
     * selbst ab, zeigt ihn direkt an der betroffenen Zeile an und
     * bleibt dann im Bearbeiten-Modus, statt die Felder zu sperren.
     */
    const updated = await updateMatchResult(matchId, teamAScore, teamBScore, previousFinishedAt);

    setMatches((current) => current.map((match) => (match.id === matchId ? updated : match)));
  };

  const handleDeleteTournament = async () => {
    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteTournament(tournamentId);
      router.push("/turniere");
    } catch (err) {
      console.error("Fehler beim Löschen des Turniers:", err);
      setDeleteError(t("turnierKonnteNichtGeloescht"));
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#07090d] px-5 py-10 text-white">
        <div className="mx-auto max-w-4xl text-sm font-bold text-white/40">{t("ladeTurnier")}</div>
      </main>
    );
  }

  if (error || !tournament) {
    return (
      <main className="min-h-screen bg-[#07090d] px-5 py-10 text-white">
        <div className="mx-auto max-w-4xl text-sm font-bold text-red-400/70">
          {error ?? t("turnierWurdeNichtGefunden")}
        </div>
      </main>
    );
  }

  /*
   * ABGELEITETE WERTE FÜR DIE NEUE OBERFLÄCHE
   */

  /* Spielfortschritt: läuft die K.-o.-Phase, zählt sie (ohne Freilose), sonst die Gruppenphase. */
  const koReal = koMatches.filter((match) => match.status !== "bye");
  const inKoPhase = koStarted && koReal.length > 0;
  const progressDone = inKoPhase
    ? koReal.filter((match) => match.status === "finished").length
    : matches.filter((match) => match.status === "finished").length;
  const progressTotal = inKoPhase ? koReal.length : matches.length;
  const progressPercent =
    tournament.status === "finished"
      ? 100
      : progressTotal > 0
        ? Math.round((progressDone / progressTotal) * 100)
        : 0;

  /* Nächstes Spiel: erstes offenes Gruppenspiel, danach das erste spielbare K.-o.-Spiel. */
  const nextGroupMatch = matches.find((match) => match.status !== "finished");
  const nextKoMatch = nextGroupMatch
    ? undefined
    : koMatches
        .filter((match) => match.status === "pending" && match.teamAId && match.teamBId)
        .sort((a, b) => a.round - b.round || a.slot - b.slot)[0];

  const nextMatch: NextMatchInfo = nextGroupMatch
    ? {
        kind: "group",
        label: t("gruppe2", { groupLabel: nextGroupMatch.groupLabel }),
        teamA: teamById(nextGroupMatch.teamAId)?.name ?? "?",
        teamB: teamById(nextGroupMatch.teamBId)?.name ?? "?",
      }
    : nextKoMatch
      ? {
          kind: "ko",
          label: roundOf(koRoundCode(nextKoMatch.round, koTotal)),
          teamA: teamById(nextKoMatch.teamAId ?? "")?.name ?? "?",
          teamB: teamById(nextKoMatch.teamBId ?? "")?.name ?? "?",
        }
      : {
          kind: tournament.status === "finished" ? "finished" : "groupsDone",
        };

  const handleOpenNextMatch = () => {
    if (nextGroupMatch) {
      setPlanFilter("all");
      setTab("spielplan");
    } else {
      setTab("ko");
    }
  };

  /* Gruppen-Infos */
  const teamsPerGroup = groupLabels.map(
    (label) => teams.filter((team) => team.groupLabel === label).length,
  );
  const minTeams = teamsPerGroup.length ? Math.min(...teamsPerGroup) : 0;
  const maxTeams = teamsPerGroup.length ? Math.max(...teamsPerGroup) : 0;
  const teamsPerGroupText = minTeams === maxTeams ? String(minTeams) : `${minTeams}–${maxTeams}`;
  /* Vor dem Start der K.-o.-Phase gilt der Plan vom Erstellen. */
  const advanceOverall = (tournament.koSelect ?? tournament.koPlan?.select) === "overall";
  const advanceAmount = tournament.koPerGroup ?? tournament.koPlan?.amount ?? null;
  const advanceText = advanceAmount !== null ? String(advanceAmount) : "–";

  const tabs: { id: TabId; icon: LucideIcon }[] = [
    { id: "gruppen", icon: Users },
    { id: "spielplan", icon: CalendarDays },
    { id: "ko", icon: Trophy },
    { id: "teams", icon: UsersRound },
    { id: "verwaltung", icon: Settings },
  ];

  const groupFilterItems = [
    { key: "all", label: t("filterAllGroups") },
    ...groupLabels.map((label) => ({ key: label, label: t("gruppe2", { groupLabel: label }) })),
  ];

  const planFilterItems = [
    { key: "all", label: t("filterAllMatches") },
    ...groupLabels.map((label) => ({ key: label, label: t("gruppe2", { groupLabel: label }) })),
  ];

  const shownGroupLabels = groupFilter === "all" ? groupLabels : groupLabels.filter((label) => label === groupFilter);
  const shownPlanLabels = planFilter === "all" ? groupLabels : groupLabels.filter((label) => label === planFilter);

  /* Eine Spielzeile: Veranstalter trägt ein, alle anderen sehen nur. */
  const matchLegs = findMatchLegs(matches);
  const hasLegs = matchLegs.size > 0;

  const legLabelOf = (match: TournamentMatch) => {
    const leg = matchLegs.get(match.id);
    return leg === "return" ? legsText.returnLeg : leg === "first" ? legsText.firstLeg : undefined;
  };

  const renderMatch = (match: TournamentMatch, groupTag?: string) =>
    isOwner ? (
      <MatchRow
        key={match.id}
        match={match}
        teamAName={teamById(match.teamAId)?.name ?? "?"}
        teamBName={teamById(match.teamBId)?.name ?? "?"}
        groupTag={groupTag}
        legLabel={legLabelOf(match)}
        onSave={handleSaveResult}
      />
    ) : (
      <MatchRowReadOnly
        key={match.id}
        match={match}
        teamAName={teamById(match.teamAId)?.name ?? "?"}
        teamBName={teamById(match.teamBId)?.name ?? "?"}
        groupTag={groupTag}
        legLabel={legLabelOf(match)}
        highlight={match.teamAId === myTeamId || match.teamBId === myTeamId}
      />
    );

  /* Spielplan "Offene zuerst": alle gefilterten Spiele in einer Liste, offene oben. */
  const openFirstMatches = matches
    .filter((match) => shownPlanLabels.includes(match.groupLabel))
    .map((match, index) => ({ match, index }))
    .sort(
      (a, b) =>
        Number(a.match.status === "finished") - Number(b.match.status === "finished") ||
        a.index - b.index,
    )
    .map((entry) => entry.match);

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#07090d] text-white">
      <LeagueBanner compact />

      <div className="relative mx-auto max-w-[1464px] px-5 py-8 md:px-8 md:py-10">
        <Link
          href="/turniere"
          className="group inline-flex items-center gap-2 text-sm font-semibold text-white/70 transition hover:text-white"
        >
          <ArrowLeft
            size={16}
            strokeWidth={2}
            className="transition-transform group-hover:-translate-x-1"
            aria-hidden="true"
          />
          {t("zurueckZuTurnieren")}
        </Link>

        {/* KOPF: Name, Status und Turnierfortschritt */}

        <header className="mt-10 grid gap-6 md:mt-12 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start">
          <div className="min-w-0">
            <div className="text-xs font-black uppercase tracking-[0.3em] text-yellow-400">{t("pongLeague")}</div>

            <h1 className="mt-3 break-words text-4xl font-black uppercase tracking-tight md:text-5xl">
              {tournament.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/60">
              <span className="inline-flex items-center gap-2">
                <Users size={16} strokeWidth={1.75} aria-hidden="true" />
                {t("teamsGruppen", { teams: tournament.teamCount, groups: tournament.groupCount })}
              </span>

              <StatusBadge status={tournament.status} />
            </div>

            {championTeam && (
              <div className="mr-2 mt-4 inline-flex items-center gap-2 rounded-full border border-yellow-400/50 bg-yellow-400/[0.12] px-4 py-2 text-[11px] font-black uppercase tracking-wider text-yellow-300">{t("turniersieger", { name: championTeam.name })}</div>
            )}

            {myTeam && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-yellow-400/30 bg-yellow-400/[0.06] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-yellow-400">{t("duSpielstFuer", { name: myTeam.name })}</div>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0b0d12]/70 px-4 py-3 backdrop-blur md:px-5 md:py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="text-lg font-black">{t("progressTitle")}</div>

              <div className="text-right text-sm text-white/60">
                <div>{t("progressGames", { done: progressDone, total: progressTotal })}</div>
                <div className="mt-0.5 font-black text-white">{progressPercent} %</div>
              </div>
            </div>

            <div
              className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/10"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPercent}
              aria-label={t("progressTitle")}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  tournament.status === "finished"
                    ? "bg-emerald-400"
                    : "bg-gradient-to-r from-yellow-500 to-yellow-300 shadow-[0_0_12px_rgba(250,204,21,0.5)]"
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </header>

        {/* MENÜ */}

        <nav className="mt-8 flex gap-1 overflow-x-auto border-b border-white/10" role="tablist">
          {tabs
            .filter(({ id }) => id !== "verwaltung" || isOwner)
            .map(({ id, icon: Icon }) => {
              const active = tab === id;

              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={`relative inline-flex shrink-0 items-center gap-2.5 px-3.5 py-3 text-sm font-semibold transition md:px-6 md:py-4 md:text-base ${
                    active ? "text-yellow-400" : "text-white/60 hover:text-white"
                  }`}
                >
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />

                  {t(`tab_${id}`)}

                  {id === "ko" && isOwner && isPro === false && !koStarted && (
                    <span className="rounded-full border border-yellow-400/30 bg-yellow-400/[0.08] px-1.5 py-0.5 text-[8px] font-black tracking-wider text-yellow-400">{t("pro")}</span>
                  )}

                  {active && (
                    <span
                      className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-yellow-400 shadow-[0_0_12px_rgba(250,204,21,0.6)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
        </nav>

        {/* GRUPPEN */}

        {tab === "gruppen" && (
          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px] xl:items-start">
            <div className="min-w-0">
              <FilterPills items={groupFilterItems} value={groupFilter} onChange={setGroupFilter} />

              <div className="mt-5 space-y-5">
                {shownGroupLabels.map((groupLabel) => (
                  <GroupCard
                    key={groupLabel}
                    groupLabel={groupLabel}
                    teams={teams.filter((team) => team.groupLabel === groupLabel)}
                    matches={matches.filter((match) => match.groupLabel === groupLabel)}
                    myTeamId={myTeamId}
                  />
                ))}
              </div>
            </div>

            <aside className="space-y-5">
              <NextMatchCard info={nextMatch} onOpen={handleOpenNextMatch} />

              <SideCard icon={Info} title={t("infoGroupsTitle")}>
                <StatTriple
                  items={[
                    {
                      value: String(groupLabels.length),
                      label: t("infoGroups", { count: groupLabels.length }),
                    },
                    { value: teamsPerGroupText, label: t("infoTeamsPerGroup") },
                    {
                      value: advanceText,
                      label: advanceOverall ? t("infoAdvanceOverall") : t("infoAdvancePerGroup"),
                    },
                  ]}
                />
                <p className="mt-4 text-xs font-semibold text-white/45">
                  {legsText.modeLabel}: {hasLegs ? legsText.modeDouble : legsText.modeSingle}
                </p>
              </SideCard>
            </aside>
          </div>
        )}

        {/* SPIELPLAN (ohne Uhrzeiten) */}

        {tab === "spielplan" && (
          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px] xl:items-start">
            <div className="min-w-0 rounded-3xl border border-white/10 bg-white/[0.02] p-4 md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <FilterPills items={planFilterItems} value={planFilter} onChange={setPlanFilter} />

                <select
                  value={planSort}
                  onChange={(event) => setPlanSort(event.target.value as "group" | "open")}
                  aria-label={t("sortLabel")}
                  className="rounded-xl border border-white/10 bg-[#0b0f14] px-4 py-2.5 text-sm font-semibold text-white focus:border-yellow-400/40 focus:outline-none"
                >
                  <option value="group">{t("sortByGroup")}</option>
                  <option value="open">{t("sortOpenFirst")}</option>
                </select>
              </div>

              {planSort === "group" ? (
                <div className="mt-6 space-y-6">
                  {shownPlanLabels.map((groupLabel) => (
                    <div key={groupLabel}>
                      <div className="text-xl font-black text-yellow-400">{t("gruppe2", { groupLabel })}</div>

                      <div className="mt-3 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
                        {matches
                          .filter((match) => match.groupLabel === groupLabel)
                          .map((match) => renderMatch(match))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-6 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
                  {openFirstMatches.map((match) =>
                    renderMatch(match, t("gruppe2", { groupLabel: match.groupLabel })),
                  )}
                </div>
              )}
            </div>

            <aside className="space-y-5">
              <NextMatchCard info={nextMatch} onOpen={handleOpenNextMatch} />

              <SideCard icon={Info} title={t("detailsTitle")}>
                <StatTriple
                  items={[
                    {
                      value: String(teams.length),
                      label: t("detailTeams", { count: teams.length }),
                    },
                    {
                      value: String(groupLabels.length),
                      label: t("infoGroups", { count: groupLabels.length }),
                    },
                    {
                      value: koStarted ? t("formatGroupKo") : t("formatGroup"),
                      label: t("detailFormat"),
                      small: true,
                    },
                  ]}
                />
                <p className="mt-4 text-xs font-semibold text-white/45">
                  {legsText.modeLabel}: {hasLegs ? legsText.modeDouble : legsText.modeSingle}
                </p>
              </SideCard>
            </aside>
          </div>
        )}

        {/* K.-O. */}

        {tab === "ko" && (
          <div className="mt-6 space-y-6">
            {koStarted ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-bold text-white/30">
                    {tournament.koMode === "reseed"
                      ? t("besterGegenSchlechtestenVor")
                      : t("mitFreilosFuerDie")}
                    {" · "}
                    {tournament.koSelect === "overall"
                      ? t("besteTeams", { koPerGroup: tournament.koPerGroup ?? 0 })
                      : t("proGruppe", { koPerGroup: tournament.koPerGroup ?? 0 })}
                  </div>

                  {isOwner && !confirmingKoBack && (
                    <button
                      type="button"
                      onClick={() => {
                        setKoError(null);

                        /* Ohne eingetragene Ergebnisse geht nichts verloren: direkt zurück. */
                        if (koMatches.some((match) => match.status === "finished")) {
                          setConfirmingKoBack(true);
                        } else {
                          void handleResetKo();
                        }
                      }}
                      disabled={resettingKo}
                      className="rounded-full border border-white/[0.08] px-4 py-2 text-[10px] font-black uppercase tracking-wider text-white/50 transition hover:border-yellow-400/40 hover:text-yellow-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >{t("zurueckZurAuswahl")}</button>
                  )}
                </div>

                {isOwner && confirmingKoBack && (
                  <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.03] p-4">
                    <p className="text-sm text-white/60">{t("zurueckZurAuswahlDie")}</p>

                    <div className="mt-3 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={handleResetKo}
                        disabled={resettingKo}
                        className="rounded-full bg-red-400 px-5 py-2.5 text-[10px] font-black uppercase tracking-wider text-black transition hover:bg-red-300 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {resettingKo ? t("setztZurueck") : t("jaZurueckZurAuswahl")}
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmingKoBack(false)}
                        disabled={resettingKo}
                        className="rounded-full border border-white/[0.08] px-5 py-2.5 text-[10px] font-black uppercase tracking-wider text-white/40 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                      >{t("abbrechen")}</button>
                    </div>

                    {koError && (
                      <div className="mt-3 text-xs font-bold text-red-400/80">{koError}</div>
                    )}
                  </div>
                )}

                {tournament.koMode === "bracket" && (
                  <div className="hidden md:block">
                    <KoBracket
                      matches={koMatches}
                      teamById={teamById}
                      tagOf={koTagOf}
                      seedOf={(teamId) => teamById(teamId)?.koSeed ?? null}
                      myTeamId={myTeamId}
                      championId={championId}
                      onSelectMatch={isOwner ? setKoDialogMatchId : undefined}
                    />
                  </div>
                )}

                <div
                  className={
                    tournament.koMode === "bracket"
                      ? "flex flex-col gap-6 md:hidden"
                      : "flex flex-col gap-6 md:flex-row md:gap-4 md:overflow-x-auto md:pb-2"
                  }
                >
                  {Array.from({ length: koTotal }, (_, index) => index + 1).map((round) => (
                    <div key={round} className="flex flex-col md:min-w-[230px] md:flex-1">
                      <div className="text-[10px] font-black uppercase tracking-[0.2em] text-yellow-400">
                        {roundOf(koRoundCode(round, koTotal))}
                      </div>

                      <div className="mt-3 flex flex-1 flex-col gap-3 md:justify-around">
                        {koMatches
                          .filter((match) => match.round === round)
                          .sort((a, b) => a.slot - b.slot)
                          .map((match) => (
                            <KoMatchCard
                              key={match.id}
                              match={match}
                              teamById={teamById}
                              isOwner={isOwner}
                              editable={isKoMatchEditable(match, koMatches)}
                              myTeamId={myTeamId}
                              onSave={handleSaveKoResult}
                            />
                          ))}
                      </div>
                    </div>
                  ))}
                </div>

                {isOwner && koDialogMatch && (
                  <KoResultDialog
                    key={koDialogMatch.id}
                    match={koDialogMatch}
                    teamById={teamById}
                    editable={isKoMatchEditable(koDialogMatch, koMatches)}
                    onSave={handleSaveKoResult}
                    onClose={() => setKoDialogMatchId(null)}
                  />
                )}
              </>
            ) : (
              <>
                {showKoPreview && (
                  <KoPreview
                    locale={locale}
                    ranking={koFullRanking}
                    qualifierCount={koQualifiers.length}
                    select={selectChoice}
                    amount={effectivePerGroup}
                    mode={koModeChoice}
                    groupDone={matches.length - openGroupMatches}
                    groupTotal={matches.length}
                    isOwner={isOwner}
                    tagOf={koTagOf}
                    pairings={koPairingsContent}
                    widePairings={koModeChoice === "bracket" && koTeamCountValid}
                  />
                )}

                {isOwner && isPro === null ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center text-sm font-bold text-white/40">{t("laedt")}</div>
            ) : isOwner && !isPro ? (
              <div className="rounded-2xl border border-yellow-400/20 bg-yellow-400/[0.03] p-6 text-center md:p-8">
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-yellow-400">{t("proFunktion")}</div>

                <div className="mt-2 text-lg font-black text-white">{t("kOPhaseMit")}</div>

                <p className="mx-auto mt-2 max-w-md text-sm text-white/50">{t("mitProStartestDu")}</p>

                {proReturn === "success" && (
                  <div className="mx-auto mt-4 max-w-md rounded-xl border border-yellow-400/20 bg-yellow-400/[0.05] px-4 py-3 text-xs font-bold text-yellow-300">{t("dankeFuerDeinenKauf")}</div>
                )}

                {upgradeError && (
                  <div className="mt-3 text-xs font-bold text-red-400/80">{upgradeError}</div>
                )}

                <button
                  type="button"
                  onClick={handleUpgrade}
                  disabled={upgrading}
                  className="mt-5 rounded-full bg-yellow-400 px-6 py-3 text-xs font-black uppercase tracking-wider text-black shadow-[0_0_25px_rgba(250,204,21,0.18)] transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {upgrading ? t("laedt") : t("proFreischalten")}
                </button>
              </div>
            ) : isOwner ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-yellow-400">{t("kOPhaseStarten")}</div>

                <p className="mt-2 text-sm text-white/50">{t("dieBestenTeamsSpielen")}</p>

                {openGroupMatches > 0 ? (
                  <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/50">{t("tragZuerstAlleGruppenspiele", { count: openGroupMatches })}</div>
                ) : (
                  <>
                    <div className="mt-5">
                      <div className="text-[10px] font-black uppercase tracking-wider text-white/40">{t("werKommtWeiter")}</div>

                      <div className="mt-2 grid gap-3 md:grid-cols-2">
                        {(
                          [
                            {
                              id: "group",
                              title: t("optBesteJederGruppeTitle"),
                              text: t("optBesteJederGruppeText"),
                            },
                            {
                              id: "overall",
                              title: t("optBesteInsgesamtTitle"),
                              text: t("optBesteInsgesamtText"),
                            },
                          ] as { id: KoSelect; title: string; text: string }[]
                        ).map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => {
                              setKoSelectChoice(option.id);
                              setKoPerGroup(0);
                            }}
                            aria-pressed={selectChoice === option.id}
                            className={`rounded-2xl border p-4 text-left transition ${
                              selectChoice === option.id
                                ? "border-yellow-400/60 bg-yellow-400/[0.08]"
                                : "border-white/10 bg-white/[0.02] hover:border-yellow-400/30"
                            }`}
                          >
                            <div className="text-sm font-black text-white">{option.title}</div>
                            <div className="mt-1 text-xs font-semibold leading-relaxed text-white/45">
                              {option.text}
                            </div>
                          </button>
                        ))}
                      </div>

                      {singleGroup && (
                        <p className="mt-3 text-xs font-semibold text-white/35">{t("deinTurnierHatNur")}</p>
                      )}
                    </div>

                    <div className="mt-5">
                      <label
                        htmlFor="ko-per-group"
                        className="text-[10px] font-black uppercase tracking-wider text-white/40"
                      >{t("wieVieleTeamsKommen")}</label>

                      <select
                        id="ko-per-group"
                        value={effectivePerGroup}
                        onChange={(event) => setKoPerGroup(Number(event.target.value))}
                        className="mt-2 w-full rounded-lg border border-white/[0.08] bg-[#0b0f14] px-3 py-2.5 text-sm font-bold text-white focus:border-yellow-400/40 focus:outline-none md:w-auto md:min-w-[260px]"
                      >
                        {selectChoice === "group"
                          ? Array.from({ length: maxPerGroup }, (_, index) => index + 1).map(
                              (count) => {
                                const total = count * groupLabels.length;

                                return (
                                  <option
                                    key={count}
                                    value={count}
                                    disabled={!koTeamCountAllowed(koModeChoice, total)}
                                  >{t("proGruppeTeamsGesamt", { count, total })}</option>
                                );
                              },
                            )
                          : Array.from(
                              { length: Math.max(0, maxOverall - 1) },
                              (_, index) => index + 2,
                            ).map((count) => (
                              <option
                                key={count}
                                value={count}
                                disabled={!koTeamCountAllowed(koModeChoice, count)}
                              >{t("dieBestenTeams", { count })}</option>
                            ))}
                      </select>
                    </div>

                    <div className="mt-5">
                      <div className="text-[10px] font-black uppercase tracking-wider text-white/40">{t("modus")}</div>

                      <div className="mt-2 grid gap-3 md:grid-cols-2">
                        {(
                          [
                            {
                              id: "reseed",
                              title: t("optReseedTitle"),
                              text: t("optReseedText"),
                            },
                            {
                              id: "bracket",
                              title: t("optBracketTitle"),
                              text: t("optBracketText"),
                            },
                          ] as { id: KoMode; title: string; text: string }[]
                        ).map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setKoModeChoice(option.id)}
                            aria-pressed={koModeChoice === option.id}
                            className={`rounded-2xl border p-4 text-left transition ${
                              koModeChoice === option.id
                                ? "border-yellow-400/60 bg-yellow-400/[0.08]"
                                : "border-white/10 bg-white/[0.02] hover:border-yellow-400/30"
                            }`}
                          >
                            <div className="text-sm font-black text-white">{option.title}</div>
                            <div className="mt-1 text-xs font-semibold leading-relaxed text-white/45">
                              {option.text}
                            </div>
                          </button>
                        ))}
                      </div>

                      {amountChoices.length === 0 && (
                        <p className="mt-3 text-xs font-bold text-yellow-400/80">
                          {koModeChoice === "reseed"
                            ? t("mitDieserAuswahlErgibt")
                            : t("mitDieserAuswahlErgibt2")}
                        </p>
                      )}
                    </div>

                    {!showKoPreview && (
                      <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                      <div className="text-[10px] font-black uppercase tracking-wider text-white/40">
                        {t(koModeChoice === "bracket" ? "vorschauTurnierbaumTeams" : "vorschauRunde1Teams", {
                          count: koQualifiers.length,
                        })}</div>

                        {koPairingsContent}
                      </div>
                    )}

                    {koError && (
                      <div className="mt-4 text-xs font-bold text-red-400/80">{koError}</div>
                    )}

                    <button
                      type="button"
                      onClick={handleStartKo}
                      disabled={startingKo || !koTeamCountValid}
                      className="mt-5 w-full rounded-full bg-yellow-400 px-5 py-3.5 text-xs font-black uppercase tracking-wider text-black shadow-[0_0_25px_rgba(250,204,21,0.18)] transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-40 md:w-auto md:px-8"
                    >
                      {startingKo ? t("startet") : t("kOPhaseStarten")}
                    </button>
                  </>
                )}
              </div>
            ) : showKoPreview ? (
              <p className="text-xs font-bold text-white/35">{t("dieKOPhase")}</p>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center text-sm font-bold text-white/40">{t("dieKOPhase")}</div>
            )}
              </>
            )}
          </div>
        )}

        {/* TEAMS */}

        {tab === "teams" && (
          <div className="mt-6 max-w-5xl space-y-6">
            {isOwner && inviteUrl && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-yellow-400">{t("spielerEinladen")}</div>

                <p className="mt-2 text-sm text-white/50">{t("jederSpielerOeffnetDen")}</p>

                <div className="mt-4 flex flex-col gap-5 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex gap-2">
                      <input
                        readOnly
                        value={inviteUrl}
                        onFocus={(event) => event.currentTarget.select()}
                        aria-label={t("beitrittsLink")}
                        className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-xs font-bold text-white/70 focus:border-yellow-400/40 focus:outline-none"
                      />

                      <button
                        type="button"
                        onClick={handleCopyInvite}
                        className="shrink-0 rounded-full bg-yellow-400 px-4 py-2 text-[10px] font-black uppercase tracking-wider text-black transition hover:bg-yellow-300"
                      >
                        {copied ? t("kopiert") : t("kopieren")}
                      </button>
                    </div>

                    {!myTeamId && (
                      <Link
                        href={{ pathname: "/turniere/beitreten/[code]", params: { code: tournament.joinCode } }}
                        className="mt-3 inline-block text-xs font-bold text-yellow-400/80 transition hover:text-yellow-400"
                      >{t("selbstMitspielenMichMit")}</Link>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-center gap-2 self-center">
                    <div className="rounded-xl bg-white p-3">
                      <QRCodeSVG value={inviteUrl} size={132} />
                    </div>

                    <div className="text-[9px] font-black uppercase tracking-[0.2em] text-white/30">{t("mitDemHandyScannen")}</div>
                  </div>
                </div>
              </div>
            )}

            {memberError && <div className="text-xs font-bold text-red-400/80">{memberError}</div>}

            {groupLabels.map((groupLabel) => (
              <div key={groupLabel}>
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-yellow-400">{t("gruppe2", { groupLabel })}</div>

                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {teams
                    .filter((team) => team.groupLabel === groupLabel)
                    .map((team) => {
                      const teamMembers = members.filter((member) => member.teamId === team.id);
                      const isMine = team.id === myTeamId;

                      return (
                        <div
                          key={team.id}
                          className={`rounded-2xl border p-4 ${
                            isMine
                              ? "border-yellow-400/40 bg-yellow-400/[0.05]"
                              : "border-white/10 bg-white/[0.02]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0 truncate text-sm font-black text-white">
                              {team.name}
                            </div>

                            <div className="shrink-0 text-[9px] font-black uppercase tracking-wider text-white/30">
                              {teamMembers.length}/{MAX_TEAM_SIZE}
                            </div>
                          </div>

                          {teamMembers.length === 0 ? (
                            <div className="mt-3 text-xs font-bold text-white/25">{t("nochKeinSpielerVerknuepft")}</div>
                          ) : (
                            <ul className="mt-3 space-y-1.5">
                              {teamMembers.map((member) => (
                                <li
                                  key={member.playerId}
                                  className="flex items-center justify-between gap-3 text-sm font-bold text-white/70"
                                >
                                  <span className="min-w-0 truncate">
                                    {member.name}
                                    {member.playerId === myPlayerId && (
                                      <span className="ml-2 text-[9px] font-black uppercase tracking-wider text-yellow-400">{t("du")}</span>
                                    )}
                                  </span>

                                  {isOwner &&
                                    member.playerId !== myPlayerId &&
                                    (confirmRemoveId === member.playerId ? (
                                      <span className="flex shrink-0 gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveMember(member.playerId)}
                                          disabled={memberBusy}
                                          className="rounded-full bg-red-400 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-black transition hover:bg-red-300 disabled:opacity-60"
                                        >{t("entfernen")}</button>

                                        <button
                                          type="button"
                                          onClick={() => setConfirmRemoveId(null)}
                                          disabled={memberBusy}
                                          className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-white/40 transition hover:text-white disabled:opacity-60"
                                        >{t("nein")}</button>
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmRemoveId(member.playerId)}
                                        aria-label={t("ausDemTurnierEntfernen", { name: member.name })}
                                        className="shrink-0 rounded-full border border-white/[0.08] px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-white/30 transition hover:border-red-400/30 hover:text-red-400"
                                      >{t("entfernen")}</button>
                                    ))}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}

            {myTeamId && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">{t("deineVerknuepfung")}</div>

                <p className="mt-2 text-sm text-white/50">{t("deinProfilVerknuepft", { team: myTeam?.name ?? t("deinemTeam") })}{" "}
                  {isOwner
                    ? t("duKannstDieVerknuepfung")
                    : t("wennDuSieLoest")}
                </p>

                {confirmingLeave ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleLeave}
                      disabled={memberBusy}
                      className="rounded-full bg-red-400 px-5 py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-red-300 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {memberBusy ? t("loest") : t("jaVerknuepfungLoesen")}
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmingLeave(false)}
                      disabled={memberBusy}
                      className="rounded-full border border-white/[0.08] px-5 py-3 text-xs font-black uppercase tracking-wider text-white/40 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >{t("abbrechen")}</button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingLeave(true)}
                    className="mt-4 rounded-full border border-white/[0.08] px-5 py-3 text-xs font-black uppercase tracking-wider text-white/40 transition hover:border-red-400/30 hover:text-red-400"
                  >{t("verknuepfungLoesen")}</button>
                )}
              </div>
            )}
          </div>
        )}

        {/* VERWALTUNG */}

        {tab === "verwaltung" && isOwner && (
          <div className="mt-6 max-w-5xl space-y-4">
            {koStarted && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">{t("kOPhase")}</div>

                <p className="mt-2 text-sm text-white/50">{t("setztDieKO")}</p>

                {koError && <div className="mt-3 text-xs font-bold text-red-400/80">{koError}</div>}

                {confirmingKoReset ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={handleResetKo}
                      disabled={resettingKo}
                      className="rounded-full bg-red-400 px-5 py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-red-300 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {resettingKo ? t("setztZurueck") : t("jaZuruecksetzen")}
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmingKoReset(false)}
                      disabled={resettingKo}
                      className="rounded-full border border-white/[0.08] px-5 py-3 text-xs font-black uppercase tracking-wider text-white/40 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >{t("abbrechen")}</button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingKoReset(true)}
                    className="mt-4 rounded-full border border-white/[0.08] px-5 py-3 text-xs font-black uppercase tracking-wider text-white/40 transition hover:border-red-400/30 hover:text-red-400"
                  >{t("kOPhaseZuruecksetzen")}</button>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.03] p-5">
              <div className="text-[10px] font-black uppercase tracking-[0.2em] text-red-400">{t("gefahrenzone")}</div>

              <p className="mt-2 text-sm text-white/50">{t("loeschtDiesesTurnierUnwiderruflich")}</p>

              {deleteError && (
                <div className="mt-3 text-xs font-bold text-red-400/80">{deleteError}</div>
              )}

              {confirmingDelete ? (
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleDeleteTournament}
                    disabled={deleting}
                    className="rounded-full bg-red-400 px-5 py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-red-300 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {deleting ? t("loescht") : t("jaEndgueltigLoeschen")}
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={deleting}
                    className="rounded-full border border-white/[0.08] px-5 py-3 text-xs font-black uppercase tracking-wider text-white/40 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >{t("abbrechen")}</button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="mt-4 rounded-full border border-red-400/30 px-5 py-3 text-xs font-black uppercase tracking-wider text-red-400 transition hover:bg-red-400/10"
                >{t("turnierLoeschen")}</button>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

/*
|--------------------------------------------------------------------------
| BAUSTEINE DER TURNIERSEITE
|--------------------------------------------------------------------------
*/

type NextMatchInfo = {
  kind: "group" | "ko" | "groupsDone" | "finished";
  label?: string;
  teamA?: string;
  teamB?: string;
};

/* Filter als Pillen ("Alle Gruppen", "Gruppe A", ...). */
function FilterPills({
  items,
  value,
  onChange,
}: {
  items: { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {items.map((item) => {
        const selected = value === item.key;

        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(item.key)}
            className={`rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition md:px-5 md:py-2.5 md:text-sm ${
              selected
                ? "border-yellow-400 bg-yellow-400 text-black shadow-[0_0_24px_rgba(250,204,21,0.2)]"
                : "border-white/10 bg-white/[0.02] text-white/80 hover:border-white/25 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/* Karte der rechten Spalte: Symbol + Titel, darunter der Inhalt. */
function SideCard({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-white/10 bg-white/[0.025] p-5 md:p-6">
      <div className="flex items-center gap-3 text-lg font-black">
        <Icon size={22} strokeWidth={1.75} className="text-yellow-400" aria-hidden="true" />
        {title}
      </div>

      <div className="mt-4 border-t border-white/10 pt-5">{children}</div>
    </section>
  );
}

/* Drei Kennzahlen nebeneinander, durch feine Linien getrennt. */
function StatTriple({ items }: { items: { value: string; label: string; small?: boolean }[] }) {
  return (
    <div className="grid grid-cols-3 divide-x divide-white/10">
      {items.map((item) => (
        <div key={item.label} className="px-2 text-center">
          <div
            className={`font-black text-yellow-400 ${
              item.small ? "text-base leading-9" : "text-3xl leading-9"
            }`}
          >
            {item.value}
          </div>

          <div className="mt-1 text-sm text-white/60">{item.label}</div>
        </div>
      ))}
    </div>
  );
}

/* "Nächstes Spiel": goldene Karte mit Pfeil zum Spielplan bzw. zur K.-o.-Phase. */
function NextMatchCard({ info, onOpen }: { info: NextMatchInfo; onOpen: () => void }) {
  const t = useTranslations("League.DetailPage");

  const playable = info.kind === "group" || info.kind === "ko";

  return (
    <section className="relative overflow-hidden rounded-3xl border border-yellow-400/70 bg-gradient-to-br from-yellow-400/[0.1] via-[#0b0d12] to-[#0b0d12] p-5 shadow-[0_0_40px_rgba(250,204,21,0.1)] md:p-6">
      <div className="flex items-center gap-3 text-lg font-black">
        <CalendarDays size={22} strokeWidth={1.75} className="text-yellow-400" aria-hidden="true" />
        {t("nextMatch")}
      </div>

      {playable ? (
        <div className="mt-4 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm text-white/70">{info.label}</div>

            <div className="mt-2 flex flex-wrap items-center gap-x-3 text-xl font-black md:text-2xl">
              <span className="break-words">{info.teamA}</span>
              <span className="text-white/40" aria-hidden="true">
                —
              </span>
              <span className="break-words">{info.teamB}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpen}
            aria-label={info.kind === "ko" ? t("nextMatchOpenKo") : t("nextMatchOpen")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-yellow-400 text-yellow-400 transition hover:bg-yellow-400 hover:text-black md:h-12 md:w-12"
          >
            <ArrowRight size={22} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <p className="mt-4 text-sm font-semibold text-white/60">
          {info.kind === "finished" ? t("nextMatchFinished") : t("nextMatchGroupsDone")}
        </p>
      )}
    </section>
  );
}

/*
|--------------------------------------------------------------------------
| GRUPPENKARTE: TABELLE MIT FORM
|--------------------------------------------------------------------------
*/

function GroupCard({
  groupLabel,
  teams,
  matches,
  myTeamId,
}: {
  groupLabel: string;
  teams: TournamentTeam[];
  matches: TournamentMatch[];
  myTeamId: string | null;
}) {
  const t = useTranslations("League.DetailPage");

  const [legendOpen, setLegendOpen] = useState(false);

  const standings = computeGroupStandings(teams, matches);
  const done = matches.filter((match) => match.status === "finished").length;
  const total = matches.length;
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  const legend = [
    `${t("sp")} = ${t("spiele")}`,
    `${t("s")} = ${t("siege")}`,
    `${t("n")} = ${t("niederlagen")}`,
    `${t("treffer")} = ${t("trefferverhaeltnisErzieltKassiert")}`,
    `${t("diff")} = ${t("diffTitle")}`,
    `${t("pkt")} = ${t("punkte")}`,
    `${t("form")} = ${t("formLetzte3Spiele")}`,
  ].join(" · ");

  return (
    <section className="rounded-3xl border border-white/10 bg-white/[0.02] p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xl font-black text-yellow-400">
          <Users size={22} strokeWidth={1.75} aria-hidden="true" />
          {t("gruppe2", { groupLabel })}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-sm text-white/70">{t("progressGames", { done, total })}</span>

          <div
            className="h-2 w-24 overflow-hidden rounded-full bg-white/10 md:w-32"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={t("progressTitle")}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-yellow-500 to-yellow-300"
              style={{ width: `${percent}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => setLegendOpen((open) => !open)}
            aria-expanded={legendOpen}
            aria-label={t("legendToggle")}
            title={t("legendToggle")}
            className="text-white/70 transition hover:text-white"
          >
            <Info size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {legendOpen && <p className="mt-3 text-xs font-semibold leading-relaxed text-white/50">{legend}</p>}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left sm:min-w-[640px]">
          <thead>
            <tr className="text-[11px] font-bold uppercase tracking-wider text-white/45">
              <th className="w-10 pb-3 pl-1">#</th>
              <th className="pb-3">{t("team")}</th>
              <th className="pb-3 text-center" title={t("spiele")}>{t("sp")}</th>
              <th className="pb-3 text-center" title={t("siege")}>{t("s")}</th>
              <th className="pb-3 text-center" title={t("niederlagen")}>{t("n")}</th>
              <th className="hidden pb-3 text-center sm:table-cell" title={t("trefferverhaeltnisErzieltKassiert")}>{t("treffer")}</th>
              <th className="hidden pb-3 text-center sm:table-cell" title={t("diffTitle")}>{t("diff")}</th>
              <th className="pb-3 text-center" title={t("punkte")}>{t("pkt")}</th>
              <th className="pb-3 text-center" title={t("formLetzte3Spiele")}>{t("form")}</th>
            </tr>
          </thead>

          <tbody>
            {standings.map((row, index) => {
              const mine = row.team.id === myTeamId;
              const diff = row.scoredTotal - row.concededTotal;
              const form = [
                ...Array.from({ length: Math.max(0, 3 - row.form.length) }, () => null),
                ...row.form,
              ];

              return (
                <tr
                  key={row.team.id}
                  className={`border-t border-white/[0.06] ${mine ? "bg-yellow-400/[0.07]" : ""}`}
                >
                  <td className="py-2.5 pl-1 text-sm font-bold text-white/80">{index + 1}</td>

                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-3">
                      <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-white/70 sm:flex">
                        <Users size={16} strokeWidth={1.75} aria-hidden="true" />
                      </span>

                      <span className="break-words text-sm font-black text-white sm:text-base">{row.team.name}</span>

                      {mine && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-yellow-400"
                          aria-label={t("deinTeam")}
                        />
                      )}
                    </div>
                  </td>

                  <td className="py-2.5 text-center text-sm text-white/80">{row.played}</td>
                  <td className="py-2.5 text-center text-sm text-white/80">{row.wins}</td>
                  <td className="py-2.5 text-center text-sm text-white/80">{row.losses}</td>
                  <td className="hidden whitespace-nowrap py-2.5 text-center text-sm text-white/80 sm:table-cell">
                    {row.scoredTotal}:{row.concededTotal}
                  </td>
                  <td className="hidden py-2.5 text-center text-sm text-white/80 sm:table-cell">
                    {diff > 0 ? `+${diff}` : diff}
                  </td>
                  <td className="py-2.5 text-center text-lg font-black text-yellow-400">{row.points}</td>

                  <td className="py-2.5">
                    <div className="flex justify-center gap-1 sm:gap-1.5">
                      {form.map((result, formIndex) => (
                        <span
                          key={formIndex}
                          className={`flex h-6 w-6 items-center justify-center rounded-md text-xs font-black sm:w-8 ${
                            result === "S"
                              ? "bg-green-400/20 text-green-400"
                              : result === "N"
                                ? "bg-red-400/20 text-red-400"
                                : result === "U"
                                  ? "bg-white/10 text-white/60"
                                  : "bg-white/[0.08] text-white/40"
                          }`}
                        >
                          {result === "S" ? t("s") : result === "N" ? t("n") : (result ?? "–")}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* Linke Spalte einer Spielzeile: Gruppe (nur "Offene zuerst") und Hin-/Rückspiel. */
function RowTag({ groupTag, legLabel }: { groupTag?: string; legLabel?: string }) {
  if (!groupTag && !legLabel) {
    return null;
  }

  return (
    <span className="flex shrink-0 flex-row flex-wrap items-baseline gap-x-3 gap-y-0.5 md:w-24 md:flex-col md:gap-x-0">
      {groupTag && (
        <span className="text-[11px] font-black uppercase tracking-wider text-yellow-400/80">
          {groupTag}
        </span>
      )}
      {legLabel && (
        <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">
          {legLabel}
        </span>
      )}
    </span>
  );
}

/*
|--------------------------------------------------------------------------
| SPIEL-ZEILE MIT ERGEBNIS-EINGABE
|--------------------------------------------------------------------------
|
| Solange kein Ergebnis eingetragen ist, sind die Felder direkt offen
| ("Speichern"). Sobald ein Ergebnis gespeichert ist, werden die Felder
| gesperrt - "Bearbeiten" öffnet sie wieder zum Korrigieren, danach
| wird erneut gespeichert und wieder gesperrt.
|
| Ohne Datum und Uhrzeit: Die Zeile zeigt nur die beiden Teams und das
| Ergebnis. groupTag erscheint nur in der Sortierung "Offene zuerst".
|
*/

function TeamCell({ name, className = "" }: { name: string; className?: string }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 ${className}`}>
      <span
        className="h-3 w-3 shrink-0 rounded-full bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.5)]"
        aria-hidden="true"
      />

      <span className="min-w-0 truncate text-base font-bold text-white">{name}</span>
    </div>
  );
}

/*
 * Raster einer Spielzeile. Mobil stehen die Teams untereinander, das Ergebnis
 * jeweils rechts daneben. Ab md steht alles in einer Reihe:
 * Team A, Ergebnis A : Ergebnis B, Team B.
 */
const ROW_GRID_CLASS =
  "grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[minmax(0,1fr)_auto_auto_auto_minmax(0,1fr)] md:gap-x-4";
const CELL_A_CLASS = "col-start-1 row-start-1 md:col-auto md:row-auto";
const SCORE_A_CLASS = "col-start-2 row-start-1 md:col-auto md:row-auto";
const COLON_CLASS = "hidden text-white/30 md:block";
const SCORE_B_CLASS = "col-start-2 row-start-2 md:col-auto md:row-auto";
const CELL_B_CLASS = "col-start-1 row-start-2 md:col-auto md:row-auto";

const SCORE_INPUT_CLASS =
  "h-11 w-16 shrink-0 rounded-xl border border-white/10 bg-white/[0.03] px-1 text-center text-base font-black text-white focus:border-yellow-400/50 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40";

function MatchRow({
  match,
  teamAName,
  teamBName,
  groupTag,
  legLabel,
  onSave,
}: {
  match: TournamentMatch;
  teamAName: string;
  teamBName: string;
  groupTag?: string;
  legLabel?: string;
  onSave: (
    matchId: string,
    teamAScore: number,
    teamBScore: number,
    previousFinishedAt: string | null,
  ) => Promise<void>;
}) {
  const t = useTranslations("League.DetailPage");

  const [scoreA, setScoreA] = useState(match.teamAScore?.toString() ?? "");
  const [scoreB, setScoreB] = useState(match.teamBScore?.toString() ?? "");
  const [editing, setEditing] = useState(match.status !== "finished");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const isLocked = match.status === "finished" && !editing;

  const handleEdit = () => {
    setEditing(true);
    setSaveError(null);
  };

  const handleSave = async () => {
    const a = Number(scoreA);
    const b = Number(scoreB);

    if (scoreA.trim() === "" || scoreB.trim() === "" || Number.isNaN(a) || Number.isNaN(b)) {
      return;
    }

    setSaving(true);
    setSaveError(null);

    try {
      await onSave(match.id, a, b, match.finishedAt);
      setEditing(false);
    } catch (err) {
      console.error("Fehler beim Speichern des Ergebnisses:", err);
      setSaveError(t("konnteNichtGespeichertWerden"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="flex flex-col gap-3 px-4 py-3.5 md:flex-row md:items-center md:gap-6 md:px-5">
        <RowTag groupTag={groupTag} legLabel={legLabel} />

        <div className={ROW_GRID_CLASS}>
          <TeamCell name={teamAName} className={CELL_A_CLASS} />

          <input
            type="number"
            min={0}
            value={scoreA}
            onChange={(event) => setScoreA(event.target.value)}
            disabled={isLocked}
            aria-label={teamAName}
            className={`${SCORE_INPUT_CLASS} ${SCORE_A_CLASS}`}
          />

          <span className={COLON_CLASS}>:</span>

          <input
            type="number"
            min={0}
            value={scoreB}
            onChange={(event) => setScoreB(event.target.value)}
            disabled={isLocked}
            aria-label={teamBName}
            className={`${SCORE_INPUT_CLASS} ${SCORE_B_CLASS}`}
          />

          <TeamCell name={teamBName} className={CELL_B_CLASS} />
        </div>

        <button
          type="button"
          onClick={isLocked ? handleEdit : handleSave}
          disabled={saving}
          className={`w-full shrink-0 rounded-full px-5 py-2.5 text-sm font-black transition disabled:cursor-not-allowed disabled:opacity-60 md:w-32 ${
            isLocked
              ? "border border-white/15 text-white/60 hover:border-white/30 hover:text-white"
              : "bg-yellow-400 text-black shadow-[0_0_20px_rgba(250,204,21,0.18)] hover:bg-yellow-300"
          }`}
        >
          {saving ? t("speichert") : isLocked ? t("bearbeiten") : t("speichern")}
        </button>
      </div>

      {saveError && <div className="px-5 pb-3 text-xs font-bold text-red-400/70">{saveError}</div>}
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| SPIEL-ZEILE NUR ZUM ANSEHEN (FÜR VERKNÜPFTE SPIELER)
|--------------------------------------------------------------------------
*/

function MatchRowReadOnly({
  match,
  teamAName,
  teamBName,
  groupTag,
  legLabel,
  highlight,
}: {
  match: TournamentMatch;
  teamAName: string;
  teamBName: string;
  groupTag?: string;
  legLabel?: string;
  highlight: boolean;
}) {
  const finished =
    match.status === "finished" && match.teamAScore !== null && match.teamBScore !== null;

  const scoreBoxClass = (extra: string) =>
    `flex h-11 w-16 items-center justify-center rounded-xl text-base font-black ${
      finished ? "bg-white/[0.06] text-white" : "text-white/30"
    } ${extra}`;

  return (
    <div
      className={`flex flex-col gap-3 px-4 py-3.5 md:flex-row md:items-center md:gap-6 md:px-5 ${
        highlight ? "bg-yellow-400/[0.06]" : ""
      }`}
    >
      <RowTag groupTag={groupTag} legLabel={legLabel} />

      <div className={ROW_GRID_CLASS}>
        <TeamCell name={teamAName} className={CELL_A_CLASS} />

        <div className={scoreBoxClass(SCORE_A_CLASS)}>{finished ? match.teamAScore : "–"}</div>

        <span className={COLON_CLASS}>:</span>

        <div className={scoreBoxClass(SCORE_B_CLASS)}>{finished ? match.teamBScore : "–"}</div>

        <TeamCell name={teamBName} className={CELL_B_CLASS} />
      </div>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| K.-O.-SPIELKARTE
|--------------------------------------------------------------------------
|
| Zwei Zeilen (Team A und Team B) mit Setzplatz und Ergebnis. Der
| Veranstalter trägt das Ergebnis ein, alle anderen sehen es nur. Ein
| Freilos wird als solches angezeigt. Ein Unentschieden gibt es nicht.
|
*/

function KoMatchCard({
  match,
  teamById,
  isOwner,
  editable,
  myTeamId,
  onSave,
}: {
  match: KoMatch;
  teamById: (id: string) => TournamentTeam | undefined;
  isOwner: boolean;
  editable: boolean;
  myTeamId: string | null;
  onSave: (matchId: string, teamAScore: number, teamBScore: number) => Promise<void>;
}) {
  const t = useTranslations("League.DetailPage");

  const teamA = match.teamAId ? teamById(match.teamAId) : undefined;
  const teamB = match.teamBId ? teamById(match.teamBId) : undefined;

  const [scoreA, setScoreA] = useState(match.teamAScore?.toString() ?? "");
  const [scoreB, setScoreB] = useState(match.teamBScore?.toString() ?? "");
  const [editing, setEditing] = useState(match.status !== "finished");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const winnerId = koWinnerId(match);
  const isBye = match.status === "bye";
  const ready = Boolean(teamA && teamB);
  const mine = Boolean(myTeamId && (match.teamAId === myTeamId || match.teamBId === myTeamId));
  const showInputs = isOwner && ready && !isBye && editing;

  const handleSave = async () => {
    const a = Number(scoreA);
    const b = Number(scoreB);

    if (scoreA.trim() === "" || scoreB.trim() === "" || Number.isNaN(a) || Number.isNaN(b)) {
      return;
    }

    if (a === b) {
      setError(t("unentschiedenIstImK"));
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await onSave(match.id, a, b);
      setEditing(false);
    } catch (err) {
      console.error("Fehler beim Speichern des K.-o.-Ergebnisses:", err);
      setError(t("konnteNichtGespeichertWerden"));
    } finally {
      setSaving(false);
    }
  };

  const row = (team: TournamentTeam | undefined, isA: boolean) => {
    const isWinner = Boolean(team && winnerId === team.id);
    const score = isA ? match.teamAScore : match.teamBScore;

    return (
      <div className="flex items-center gap-2">
        <span className="w-6 shrink-0 text-[10px] font-black text-white/30">
          {team?.koSeed ? `#${team.koSeed}` : ""}
        </span>

        <span
          className={`min-w-0 flex-1 truncate text-sm ${
            team
              ? isWinner
                ? "font-black text-white"
                : winnerId
                  ? "font-bold text-white/40"
                  : "font-bold text-white"
              : "font-bold text-white/20"
          }`}
        >
          {team ? team.name : isBye ? "–" : t("offen2")}
        </span>

        {showInputs ? (
          <input
            type="number"
            min={0}
            value={isA ? scoreA : scoreB}
            onChange={(event) =>
              isA ? setScoreA(event.target.value) : setScoreB(event.target.value)
            }
            aria-label={t("treffer2", { v: team?.name ?? "" })}
            className="w-14 shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2 py-1.5 text-center text-sm font-black text-white focus:border-yellow-400/40 focus:outline-none"
          />
        ) : (
          <span
            className={`w-8 shrink-0 text-center text-sm font-black ${
              isWinner ? "text-yellow-400" : "text-white/40"
            }`}
          >
            {match.status === "finished" && score !== null ? score : ""}
          </span>
        )}
      </div>
    );
  };

  return (
    <div>
      <div
        className={`rounded-2xl border p-3.5 ${
          mine ? "border-yellow-400/40 bg-yellow-400/[0.05]" : "border-white/10 bg-white/[0.02]"
        }`}
      >
        <div className="space-y-2">
          {row(teamA, true)}
          {isBye ? (
            <div className="pl-8 text-[9px] font-black uppercase tracking-wider text-yellow-400/80">{t("freilos")}</div>
          ) : (
            row(teamB, false)
          )}
        </div>

        {isOwner && ready && !isBye && (
          <div className="mt-3 flex items-center justify-between gap-2">
            {showInputs ? (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="rounded-full bg-yellow-400 px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-black transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? t("speichert") : t("speichern")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                  setError(null);
                }}
                disabled={!editable}
                title={editable ? undefined : t("inEinerSpaeterenRunde")}
                className="rounded-full border border-white/[0.08] px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-white/30 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-white/30"
              >{t("bearbeiten")}</button>
            )}

            {!showInputs && !editable && (
              <span className="text-[9px] font-bold text-white/25">{t("gesperrt")}</span>
            )}
          </div>
        )}

        {!ready && !isBye && (
          <div className="mt-2 text-[9px] font-bold uppercase tracking-wider text-white/25">{t("wartetAufDieVorrunde")}</div>
        )}
      </div>

      {error && <div className="mt-1.5 px-1 text-[10px] font-bold text-red-400/70">{error}</div>}
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| K.-O.-ERGEBNIS-DIALOG
|--------------------------------------------------------------------------
|
| Öffnet sich, wenn der Veranstalter im Turnierbaum auf ein Spiel klickt.
| Ein Unentschieden gibt es im K.-o. nicht. Ist in einer späteren Runde
| schon gespielt worden, ist das Ergebnis gesperrt.
|
*/

function KoResultDialog({
  match,
  teamById,
  editable,
  onSave,
  onClose,
}: {
  match: KoMatch;
  teamById: (id: string) => TournamentTeam | undefined;
  editable: boolean;
  onSave: (matchId: string, teamAScore: number, teamBScore: number) => Promise<void>;
  onClose: () => void;
}) {
  const t = useTranslations("League.DetailPage");

  const teamA = match.teamAId ? teamById(match.teamAId) : undefined;
  const teamB = match.teamBId ? teamById(match.teamBId) : undefined;

  const [scoreA, setScoreA] = useState(match.teamAScore?.toString() ?? "");
  const [scoreB, setScoreB] = useState(match.teamBScore?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSave = async () => {
    const a = Number(scoreA);
    const b = Number(scoreB);

    if (scoreA.trim() === "" || scoreB.trim() === "" || Number.isNaN(a) || Number.isNaN(b)) {
      setError(t("tragFuerBeideTeams"));
      return;
    }

    if (a === b) {
      setError(t("unentschiedenIstImK"));
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await onSave(match.id, a, b);
      onClose();
    } catch (err) {
      console.error("Fehler beim Speichern des K.-o.-Ergebnisses:", err);
      setError(t("konnteNichtGespeichertWerden"));
      setSaving(false);
    }
  };

  const field = (
    team: TournamentTeam | undefined,
    value: string,
    setValue: (v: string) => void,
  ) => (
    <label className="flex items-center gap-3">
      <span className="min-w-0 flex-1 truncate text-sm font-black text-white">
        {team?.name ?? t("offen2")}
      </span>

      <input
        type="number"
        min={0}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        disabled={!editable}
        aria-label={t("treffer2", { v: team?.name ?? "" })}
        className="w-16 shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2 py-2 text-center text-sm font-black text-white focus:border-yellow-400/40 focus:outline-none disabled:opacity-50"
      />
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("kOErgebnisEintragen")}
        className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0b0f14] p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-yellow-400">{t("ergebnisEintragen")}</div>

        <div className="mt-4 space-y-3">
          {field(teamA, scoreA, setScoreA)}
          {field(teamB, scoreB, setScoreB)}
        </div>

        {!editable && (
          <div className="mt-4 text-xs font-bold text-white/40">{t("gesperrtInEinerSpaeteren")}</div>
        )}

        {error && <div className="mt-4 text-xs font-bold text-red-400/80">{error}</div>}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/[0.08] px-4 py-2 text-[10px] font-black uppercase tracking-wider text-white/50 transition hover:text-white"
          >{t("schliessen")}</button>

          {editable && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="rounded-full bg-yellow-400 px-4 py-2 text-[10px] font-black uppercase tracking-wider text-black transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? t("speichert") : t("speichern")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
