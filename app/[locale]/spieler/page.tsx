"use client";

import { Suspense, useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";

import { PlayerHero } from "@/components/stats/PlayerHero";
import { PerformanceStats } from "@/components/stats/PerformanceStats";
import { PerformanceChart } from "@/components/stats/PerformanceChart";
import { PerformanceDetail } from "@/components/stats/PerformanceDetail";
import MatchHistory from "@/components/stats/MatchHistory";
import MatchHistoryDetail from "@/components/stats/match/MatchHistoryDetail";
import PlayerRanking from "@/components/stats/match/PlayerRanking";
import PlayerDetail from "@/components/stats/match/PlayerDetail";
import ProPreviewModal from "@/components/stats/ProPreviewModal";
import { UsernameGate } from "@/components/stats/UsernameGate";
import { AchievementsSection } from "@/components/stats/AchievementsSection";
import { CupPositionStats } from "@/components/stats/CupPositionStats";
import { MatchupStats } from "@/components/stats/MatchupStats";
import { ComebackStats } from "@/components/stats/ComebackStats";
import { ProfileProgressCompact } from "@/components/stats/ProfileProgressCompact";
import { SkillRating } from "@/components/stats/SkillRating";
import { TournamentCard } from "@/components/stats/TournamentCard";
import { StatsFilterButton, StatsFilterChip } from "@/components/stats/StatsFilter";
import { StatsTabs, type StatsTabId } from "@/components/stats/StatsTabs";
import { AnalysisCard } from "@/components/stats/AnalysisCard";
import { StatsHighlights } from "@/components/stats/StatsHighlights";
import { AchievementsPreview } from "@/components/stats/AchievementsPreview";
import {
  BarsIcon,
  CupIcon,
  PlusCircleIcon,
  SwapIcon,
  UsersIcon,
} from "@/components/stats/statsIcons";
import {
  comebackSummary,
  cupSummary,
  detailSummary,
  matchupSummary,
  moreSummary,
  useStatsHighlights,
} from "@/components/stats/statsHighlights";
import {
  DashboardCustomizeButton,
  DashboardCustomizeModal,
  DASHBOARD_CARDS,
  useDashboardLayout,
  type DashboardCardId,
} from "@/components/stats/DashboardLayout";

import { createClient } from "@/lib/supabase/client";
import { getOwnProStatus } from "@/app/[locale]/spieler/match/playerProfiles";

import type { SavedMatch } from "@/app/[locale]/spieler/match/matchStorage";
import type { GameMode, PlayerOverallStats, StatsRange } from "@/app/[locale]/spieler/match/playerStats";
import { useLocale, useTranslations } from "next-intl";

const DASHBOARD_CARD_COUNT = DASHBOARD_CARDS.length;

/* Gewählter Spielmodus wird pro Gerät gemerkt. */
const MODE_STORAGE_KEY = "bpst:stats-mode";

/* Gewählter Reiter und aufgeklappte Analyse-Karten werden pro Gerät gemerkt. */
const TAB_STORAGE_KEY = "bpst:stats-tab";
const OPEN_STORAGE_KEY = "bpst:analysis-open";

/* Welche Dashboard-Karten (siehe "Dashboard anpassen") zu welchem Reiter gehören. */
const TAB_CARDS: Record<StatsTabId, DashboardCardId[]> = {
  overview: ["summary", "rating", "chart"],
  analysis: ["cups", "matchup", "flow", "detail", "more"],
  games: ["history", "ranking", "tournament"],
  achievements: ["achievements", "progress"],
};

const ALL_TABS: StatsTabId[] = ["overview", "analysis", "games", "achievements"];

function isTabId(value: unknown): value is StatsTabId {
  return typeof value === "string" && (ALL_TABS as string[]).includes(value);
}

function isGameMode(value: unknown): value is GameMode {
  return value === "all" || value === "solo" || value === "team";
}

function SpielerPageInner() {
  const t = useTranslations("Stats.SpielerPage");
  const locale = useLocale();

  const searchParams = useSearchParams();
  const proRedirectStatus = searchParams.get("pro");

  const [selectedMatch, setSelectedMatch] = useState<SavedMatch | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerOverallStats | null>(null);

  /* Zeitraum für Performance, Verlauf, Detail und Becherpositionen. */
  const [range, setRange] = useState<StatsRange>("all");

  /*
   * Spielmodus (Alle / 1 gegen 1 / 2 gegen 2) für dieselben Karten. Startet
   * immer mit "all" (gleicher Server- und Browser-Stand) und übernimmt den
   * gemerkten Wert erst nach dem ersten Rendern.
   */
  const [mode, setModeState] = useState<GameMode>("all");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(MODE_STORAGE_KEY);

      if (isGameMode(stored)) {
        setModeState(stored);
      }
    } catch {
      /* Speicher gesperrt: der Modus gilt dann nur bis zum Neuladen. */
    }
  }, []);

  const setMode = (next: GameMode) => {
    setModeState(next);

    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, next);
    } catch {
      /* Speicher gesperrt: nichts zu tun. */
    }
  };

  /* Dashboard anpassen: welche Karten sind sichtbar (pro Gerät gespeichert). */
  const layout = useDashboardLayout();
  const [customizeOpen, setCustomizeOpen] = useState(false);

  /*
   * Reiter (Übersicht / Analyse / Spiele / Erfolge). Startet wie der Modus mit
   * dem Standard (gleicher Server- und Browser-Stand) und übernimmt den
   * gemerkten Wert erst nach dem ersten Rendern.
   */
  const [tab, setTabState] = useState<StatsTabId>("overview");
  const [openCards, setOpenCards] = useState<string[]>(["cups"]);

  useEffect(() => {
    try {
      const storedTab = window.localStorage.getItem(TAB_STORAGE_KEY);

      if (isTabId(storedTab)) {
        setTabState(storedTab);
      }

      const storedOpen = window.localStorage.getItem(OPEN_STORAGE_KEY);

      if (storedOpen) {
        const parsed: unknown = JSON.parse(storedOpen);

        if (Array.isArray(parsed)) {
          setOpenCards(parsed.filter((item): item is string => typeof item === "string"));
        }
      }
    } catch {
      /* Speicher gesperrt: Standardwerte gelten bis zum Neuladen. */
    }
  }, []);

  const changeTab = (next: StatsTabId) => {
    setTabState(next);

    try {
      window.localStorage.setItem(TAB_STORAGE_KEY, next);
    } catch {
      /* Speicher gesperrt: nichts zu tun. */
    }
  };

  const toggleCard = (id: string) => {
    setOpenCards((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];

      try {
        window.localStorage.setItem(OPEN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* Speicher gesperrt: nichts zu tun. */
      }

      return next;
    });
  };

  /* Reiter ohne sichtbare Karte entfallen; ist der gewählte weg, gilt der erste verbleibende. */
  const visibleTabs = layout.ready
    ? ALL_TABS.filter((id) => TAB_CARDS[id].some((card) => layout.isVisible(card)))
    : [];
  const activeTab: StatsTabId = visibleTabs.includes(tab) ? tab : (visibleTabs[0] ?? "overview");

  /*
   * LOGIN-STATUS
   */

  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const supabase = createClient();

    supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (cancelled) {
          return;
        }

        if (error) {
          console.error("Fehler beim Laden des Login-Status:", error);
        }

        setUserEmail(data.user?.email ?? null);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) {
        setUserEmail(session?.user?.email ?? null);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const [isPro, setIsPro] = useState(false);
  const [proLoading, setProLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    getOwnProStatus()
      .then((pro) => {
        if (!cancelled) {
          setIsPro(pro);
        }
      })
      .catch((err) => {
        console.error("Fehler beim Laden des Pro-Status:", err);
      })
      .finally(() => {
        if (!cancelled) {
          setProLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userEmail]);

  const de = locale === "de";

  /* Kernaussagen für Übersicht und Analyse (nur mit Pro, nur wo sie gebraucht werden). */
  const { data: highlights, loading: highlightsLoading } = useStatsHighlights(
    range,
    mode,
    Boolean(userEmail) && isPro && (activeTab === "overview" || activeTab === "analysis"),
  );

  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  /*
   * PRO-VORSCHAU
   *
   * "Freischalten" startet nicht mehr direkt den Checkout, sondern öffnet
   * zuerst die Vorschau (ProPreviewModal). Erst deren Button
   * "Jetzt Pro freischalten" ruft handleUpgrade auf und leitet zu Stripe
   * weiter.
   */

  const [showProPreview, setShowProPreview] = useState(false);

  const openProPreview = () => {
    setUpgradeError(null);
    setShowProPreview(true);
  };

  const closeProPreview = () => {
    if (upgrading) {
      return;
    }

    setShowProPreview(false);
    setUpgradeError(null);
  };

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
        body: JSON.stringify({ locale }),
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

  return (
    <main className="min-h-screen bg-[#050708] text-white">
      <UsernameGate />

      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-6 lg:px-8 lg:py-14">
        {proRedirectStatus === "success" && (
          <div className="mb-8 rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.05] px-5 py-4 text-sm font-bold text-cyan-300">{t("dankeFuerDeinenKauf")}</div>
        )}

        {proRedirectStatus === "cancelled" && (
          <div className="mb-8 rounded-2xl border border-white/[0.08] bg-white/[0.02] px-5 py-4 text-sm font-bold text-white/40">{t("kaufAbgebrochenKeinProblem")}</div>
        )}

        {selectedMatch ? (
          <section>
            <MatchHistoryDetail match={selectedMatch} onBack={() => setSelectedMatch(null)} />
          </section>
        ) : selectedPlayer ? (
          <section>
            <PlayerDetail
              playerId={selectedPlayer.playerId}
              onBack={() => setSelectedPlayer(null)}
            />
          </section>
        ) : (
          <>
            <PlayerHero />

            {proLoading ? (
              <section className="mt-10 text-sm font-bold text-white/30">{t("lade")}</section>
            ) : (
              <>
                {upgradeError && (
                  <div className="mt-10 rounded-xl border border-red-400/20 bg-red-400/[0.05] px-4 py-3 text-xs font-bold text-red-400/80">
                    {upgradeError}
                  </div>
                )}

                {visibleTabs.length > 0 && (
                  <section className="mt-8">
                    {(() => {
                      /* Filter gilt nur für Übersicht und Analyse. */
                      const showFilter =
                        Boolean(userEmail) && (activeTab === "overview" || activeTab === "analysis");
                      const filterActive = range !== "all" || mode !== "all";
                      const resetFilter = () => {
                        setRange("all");
                        setMode("all");
                      };

                      return (
                        <>
                          <div className="flex items-center gap-2">
                            <div className="min-w-0 flex-1">
                              <StatsTabs value={activeTab} tabs={visibleTabs} onChange={changeTab} />
                            </div>

                            {showFilter && (
                              <div className="flex shrink-0 items-center gap-2">
                                {filterActive && (
                                  <div className="hidden md:block">
                                    <StatsFilterChip range={range} mode={mode} onReset={resetFilter} />
                                  </div>
                                )}

                                <StatsFilterButton
                                  range={range}
                                  mode={mode}
                                  onRangeChange={setRange}
                                  onModeChange={setMode}
                                />
                              </div>
                            )}
                          </div>

                          {showFilter && filterActive && (
                            <div className="mt-3 md:hidden">
                              <StatsFilterChip range={range} mode={mode} onReset={resetFilter} />
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </section>
                )}

                {layout.ready && (
                  <>
                    {/* REITER: ÜBERSICHT */}

                    {activeTab === "overview" && (
                      <>
                        {layout.isVisible("summary") && (
                          <section className="mt-4">
                            {/* Die sechs Hauptwerte sind für alle sichtbar (auch ohne Pro). */}
                            <PerformanceStats
                              isPro={isPro}
                              range={range}
                              mode={mode}
                              showMain
                              showMore={false}
                            />
                          </section>
                        )}

                        {(() => {
                          const showRating = layout.isVisible("rating") && Boolean(userEmail);
                          const showHighlights =
                            Boolean(userEmail) &&
                            (layout.isVisible("cups") ||
                              layout.isVisible("matchup") ||
                              layout.isVisible("detail"));

                          if (!showRating && !showHighlights) {
                            return null;
                          }

                          return (
                            <section className="mt-6 md:mt-8">
                              {/* Pro-Funktion: ohne Pro unscharf mit "Freischalten". */}
                              <ProLock
                                isPro={isPro}
                                loggedIn={Boolean(userEmail)}
                                onUpgrade={openProPreview}
                                upgrading={upgrading}
                              >
                                <div
                                  className={`grid gap-6 ${
                                    showRating && showHighlights ? "md:grid-cols-2" : ""
                                  }`}
                                >
                                  {showRating && <SkillRating />}
                                  {showHighlights && (
                                    <StatsHighlights
                                      data={highlights}
                                      loading={highlightsLoading}
                                      onOpenAnalysis={() => changeTab("analysis")}
                                    />
                                  )}
                                </div>
                              </ProLock>
                            </section>
                          );
                        })()}

                        {(() => {
                          const showChart = layout.isVisible("chart");
                          const showPreview = Boolean(userEmail) && layout.isVisible("achievements");

                          if (!showChart && !showPreview) {
                            return null;
                          }

                          return (
                            <section className="mt-6 md:mt-8">
                              <ProLock
                                isPro={isPro}
                                loggedIn={Boolean(userEmail)}
                                onUpgrade={openProPreview}
                                upgrading={upgrading}
                              >
                                {/* Zwei Karten nebeneinander (mobil untereinander), gleich hoch. */}
                                <div
                                  className={`grid gap-6 ${
                                    showChart && showPreview ? "md:grid-cols-2" : ""
                                  }`}
                                >
                                  {showChart && <PerformanceChart range={range} mode={mode} />}
                                  {showPreview && (
                                    <AchievementsPreview onOpenAll={() => changeTab("achievements")} />
                                  )}
                                </div>
                              </ProLock>
                            </section>
                          );
                        })()}
                      </>
                    )}

                    {/* REITER: ANALYSE (aufklappbare Karten mit Kernaussage) */}

                    {activeTab === "analysis" && (
                      <section className="mt-4 md:mt-6">
                        <ProLock
                          isPro={isPro}
                          loggedIn={Boolean(userEmail)}
                          onUpgrade={openProPreview}
                          upgrading={upgrading}
                        >
                          <div className="space-y-3">
                            {(
                              [
                                {
                                  id: "cups",
                                  icon: <CupIcon />,
                                  title: de ? "Becher-Positionen" : "Cup positions",
                                  summary: cupSummary(highlights?.cup, de),
                                  node: <CupPositionStats range={range} mode={mode} />,
                                },
                                {
                                  id: "matchup",
                                  icon: <UsersIcon />,
                                  title: "Matchups",
                                  summary: matchupSummary(highlights?.matchups, de),
                                  node: <MatchupStats range={range} mode={mode} />,
                                },
                                {
                                  id: "flow",
                                  icon: <SwapIcon />,
                                  title: "Comebacks",
                                  summary: comebackSummary(highlights?.comeback, de),
                                  node: <ComebackStats range={range} mode={mode} />,
                                },
                                {
                                  id: "detail",
                                  icon: <BarsIcon />,
                                  title: de ? "Wurf-Details" : "Throw details",
                                  summary: detailSummary(highlights?.overall, de),
                                  node: <PerformanceDetail range={range} mode={mode} />,
                                },
                                {
                                  id: "more",
                                  icon: <PlusCircleIcon />,
                                  title: de ? "Weitere Statistiken" : "More statistics",
                                  summary: moreSummary(highlights?.overall, de),
                                  node: (
                                    <PerformanceStats
                                      isPro={isPro}
                                      range={range}
                                      mode={mode}
                                      showMain={false}
                                      showMore
                                    />
                                  ),
                                },
                              ] as const
                            )
                              .filter((card) => layout.isVisible(card.id))
                              .map((card) => (
                                <AnalysisCard
                                  key={card.id}
                                  icon={card.icon}
                                  title={card.title}
                                  summary={card.summary}
                                  open={openCards.includes(card.id)}
                                  onToggle={() => toggleCard(card.id)}
                                >
                                  {card.node}
                                </AnalysisCard>
                              ))}
                          </div>
                        </ProLock>
                      </section>
                    )}

                    {/* REITER: SPIELE */}

                    {activeTab === "games" && (
                      <>
                        {(layout.isVisible("history") || layout.isVisible("ranking")) && (
                          <section className="mt-4 md:mt-6">
                            <ProLock
                              isPro={isPro}
                              loggedIn={Boolean(userEmail)}
                              onUpgrade={openProPreview}
                              upgrading={upgrading}
                            >
                              <div
                                className={`grid gap-6 ${
                                  layout.isVisible("history") && layout.isVisible("ranking")
                                    ? "md:grid-cols-2"
                                    : ""
                                }`}
                              >
                                {layout.isVisible("history") && (
                                  <MatchHistory onSelectMatch={setSelectedMatch} />
                                )}
                                {layout.isVisible("ranking") && (
                                  <PlayerRanking onSelectPlayer={(player) => setSelectedPlayer(player)} />
                                )}
                              </div>
                            </ProLock>
                          </section>
                        )}

                        {layout.isVisible("tournament") && userEmail && isPro && (
                          /* Pro-Funktion. Erscheint nur, wenn man in der Pong League mit einem Team verknüpft ist. */
                          <section className="mt-6 empty:hidden md:mt-8">
                            <TournamentCard />
                          </section>
                        )}
                      </>
                    )}

                    {/* REITER: ERFOLGE */}

                    {activeTab === "achievements" && (
                      <section className="mt-4 md:mt-6">
                        <ProLock
                          isPro={isPro}
                          loggedIn={Boolean(userEmail)}
                          onUpgrade={openProPreview}
                          upgrading={upgrading}
                        >
                          <div
                            className={`grid gap-6 ${
                              layout.isVisible("achievements") &&
                              layout.isVisible("progress") &&
                              userEmail
                                ? "md:grid-cols-2"
                                : ""
                            }`}
                          >
                            {layout.isVisible("achievements") && <AchievementsSection />}
                            {layout.isVisible("progress") && userEmail && <ProfileProgressCompact />}
                          </div>
                        </ProLock>
                      </section>
                    )}

                    {layout.hidden.length === DASHBOARD_CARD_COUNT && (
                      <section className="mt-6 md:mt-8">
                        <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-8 text-center">
                          <div className="text-sm font-bold text-white/50">{t("alleKartenSindAusgeblendet")}</div>

                          <button
                            type="button"
                            onClick={layout.showAll}
                            className="mt-4 rounded-full border border-cyan-400/30 bg-cyan-400/[0.08] px-5 py-2.5 text-[10px] font-black uppercase tracking-wider text-cyan-300 transition hover:bg-cyan-400/[0.16]"
                          >{t("alleAnzeigen")}</button>
                        </div>
                      </section>
                    )}
                  </>
                )}
              </>
            )}

            <section className="mt-8">
              <Link
                href="/spieler/match"
                className="group relative flex min-h-28 items-center justify-between overflow-hidden rounded-3xl border border-cyan-400/20 bg-cyan-400/[0.05] px-6 transition duration-300 hover:border-cyan-400/40 hover:bg-cyan-400/[0.08] sm:px-8"
              >
                <div className="absolute -right-20 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full bg-cyan-400/10 blur-[70px]" />

                <div className="relative">
                  <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-400">{t("ready")}</div>

                  <div className="mt-2 text-xl font-black uppercase tracking-tight text-white sm:text-2xl">{t("neuesMatchStarten")}</div>

                  <div className="mt-1 text-xs text-white/35">{t("spielerHinzufuegenUndLoslegen")}</div>
                </div>

                <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-cyan-400 text-xl font-bold text-black transition-transform duration-300 group-hover:translate-x-1">
                  →
                </div>
              </Link>
            </section>

            {/* Dashboard anpassen: bewusst ganz unten, es wird nur selten gebraucht. */}
            <section className="mt-6 pb-16">
              {userEmail && !proLoading && (
                <div className="mx-auto w-fit">
                  <DashboardCustomizeButton
                    hiddenCount={layout.hidden.length}
                    onClick={() => setCustomizeOpen(true)}
                  />
                </div>
              )}
            </section>

          </>
        )}
      </div>

      {customizeOpen && (
        <DashboardCustomizeModal
          hidden={layout.hidden}
          onToggle={layout.toggle}
          onShowAll={layout.showAll}
          onClose={() => setCustomizeOpen(false)}
        />
      )}

      <ProPreviewModal
        open={showProPreview}
        onClose={closeProPreview}
        onUpgrade={handleUpgrade}
        upgrading={upgrading}
        error={upgradeError}
        loggedIn={Boolean(userEmail)}
      />
    </main>
  );
}

export default function SpielerPage() {
  return (
    <Suspense fallback={null}>
      <SpielerPageInner />
    </Suspense>
  );
}

function ProLock({
  isPro,
  loggedIn,
  onUpgrade,
  upgrading,
  children,
}: {
  isPro: boolean;
  loggedIn: boolean;
  onUpgrade: () => void;
  upgrading: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations("Stats.SpielerPage");

  if (isPro) {
    return <>{children}</>;
  }

  /*
   * Gäste sehen zuerst die Vorschau (ProPreviewModal) und werden erst
   * danach zur Anmeldung geführt - der Knopf hier öffnet nur die Vorschau.
   */
  if (!loggedIn) {
    return (
      <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] p-8 text-center">
        <div className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-400">{t("proFunktion")}</div>

        <p className="mt-2 text-sm text-white/40">{t("siehDirAnWas")}</p>

        <button
          type="button"
          onClick={onUpgrade}
          className="mt-4 rounded-full border border-cyan-400/30 bg-cyan-400/[0.1] px-5 py-2.5 text-[10px] font-black uppercase tracking-wider text-cyan-400 transition hover:bg-cyan-400/[0.18]"
        >{t("vorschauAnsehen")}</button>
      </div>
    );
  }

  return (
    <div className="relative">
      <div aria-hidden="true" className="pointer-events-none select-none blur-sm opacity-50">
        {children}
      </div>

      <div className="absolute inset-0 flex items-center justify-center rounded-3xl bg-[#050708]/50 px-4">
        <div className="rounded-2xl border border-cyan-400/20 bg-[#0c0f16]/95 px-6 py-5 text-center shadow-xl">
          <div className="text-[9px] font-black uppercase tracking-[0.2em] text-cyan-400">{t("proFunktion")}</div>

          <button
            type="button"
            onClick={onUpgrade}
            disabled={upgrading}
            className="mt-3 rounded-full bg-cyan-400 px-5 py-2.5 text-[10px] font-black uppercase tracking-wider text-black transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {upgrading ? t("laedt") : t("freischalten")}
          </button>
        </div>
      </div>
    </div>
  );
}
