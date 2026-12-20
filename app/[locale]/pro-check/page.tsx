"use client";

import { useEffect, useState } from "react";

import { getOwnPaidProStatus, getOwnProStatus } from "@/app/[locale]/spieler/match/playerProfiles";
import { getProPromotionEnd, isProPromotionActive } from "@/lib/proPromotion";
import { createClient } from "@/lib/supabase/client";

/*
|--------------------------------------------------------------------------
| PRO-CHECK (Diagnose-Seite, nur zum Fehlersuchen)
|--------------------------------------------------------------------------
|
| Datei: app/[locale]/pro-check/page.tsx
| Aufruf: https://beerpongsportstec.de/pro-check  (eingeloggt)
|
| Zeigt, was die Pro-Aktion auf der Live-Seite wirklich sieht. Es werden keine
| Geheimnisse angezeigt, nur das Datum der Aktion, dein Status und Fehlertexte.
| Nach der Fehlersuche kann die Datei wieder gelöscht werden.
|
*/

type Row = { label: string; value: string; ok?: boolean };

function todayInGermany(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
}

export default function ProCheckPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const out: Row[] = [];
      const UNTIL = process.env.NEXT_PUBLIC_PRO_FREE_UNTIL;
      const FROM = process.env.NEXT_PUBLIC_PRO_FREE_FROM;
      const commit = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;

      // 1. Website: Was steckt im Build?
      out.push({
        label: "1. NEXT_PUBLIC_PRO_FREE_UNTIL im Build",
        value: UNTIL ? `"${UNTIL}"` : "FEHLT (nicht im Build)",
        ok: Boolean(UNTIL) && /^\d{4}-\d{2}-\d{2}$/.test(UNTIL ?? ""),
      });
      out.push({
        label: "   NEXT_PUBLIC_PRO_FREE_FROM im Build",
        value: FROM ? `"${FROM}"` : "(nicht gesetzt, ist optional)",
      });
      out.push({ label: "   Datum heute (Deutschland)", value: todayInGermany() });
      out.push({
        label: "2. isProPromotionActive()",
        value: String(isProPromotionActive()),
        ok: isProPromotionActive(),
      });
      out.push({ label: "   getProPromotionEnd()", value: String(getProPromotionEnd()) });
      out.push({ label: "   Build-Commit (Vercel)", value: commit ? commit.slice(0, 7) : "unbekannt" });

      // 2. Login
      const supabase = createClient();
      const { data: userData, error: userError } = await supabase.auth.getUser();
      out.push({
        label: "3. Eingeloggt",
        value: userData.user ? `ja (${userData.user.id.slice(0, 8)}…)` : `NEIN ${userError ? errText(userError) : ""}`,
        ok: Boolean(userData.user),
      });

      if (userData.user) {
        // 3. Gekauftes Pro
        try {
          const paid = await getOwnPaidProStatus();
          out.push({ label: "4. Gekauftes Pro (players.is_pro)", value: String(paid) });
        } catch (e) {
          out.push({ label: "4. Gekauftes Pro (players.is_pro)", value: `FEHLER: ${errText(e)}`, ok: false });
        }

        // 4. Gesamtstatus der Website
        try {
          const pro = await getOwnProStatus();
          out.push({ label: "5. getOwnProStatus() (Website)", value: String(pro), ok: pro });
        } catch (e) {
          out.push({ label: "5. getOwnProStatus() (Website)", value: `FEHLER: ${errText(e)}`, ok: false });
        }

        // 5. Datenbank
        const { data: dbPro, error: dbError } = await supabase.rpc("is_pro_user");
        out.push({
          label: "6. is_pro_user() (Datenbank)",
          value: dbError ? `FEHLER: ${errText(dbError)}` : String(dbPro),
          ok: !dbError && dbPro === true,
        });
      }

      if (!cancelled) {
        setRows(out);
        setDone(true);
      }
    }

    run().catch((e) => {
      if (!cancelled) {
        setRows([{ label: "Unerwarteter Fehler", value: errText(e), ok: false }]);
        setDone(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 16px", color: "#e5e7eb" }}>
      <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>Pro-Check</h1>
      <p style={{ fontSize: 13, opacity: 0.7, marginBottom: 20 }}>
        Diagnose der Pro-Aktion. Mach einen Screenshot von dieser Seite.
      </p>

      {!done && <p>Prüfe …</p>}

      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((row, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 16,
              padding: "10px 14px",
              borderRadius: 10,
              fontSize: 13,
              background: "rgba(255,255,255,0.04)",
              border: `1px solid ${
                row.ok === true ? "rgba(52,211,153,0.5)" : row.ok === false ? "rgba(248,113,113,0.6)" : "rgba(255,255,255,0.08)"
              }`,
            }}
          >
            <span style={{ whiteSpace: "pre" }}>{row.label}</span>
            <strong style={{ textAlign: "right", wordBreak: "break-word" }}>{row.value}</strong>
          </div>
        ))}
      </div>
    </main>
  );
}
