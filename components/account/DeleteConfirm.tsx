"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "next-intl";

import { getOwnProfile } from "@/app/[locale]/spieler/match/playerProfiles";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/client";

import { DELETE_TEXTS } from "./deleteAccountTexts";

/*
|--------------------------------------------------------------------------
| KONTO LÖSCHEN: LETZTER SCHRITT
|--------------------------------------------------------------------------
|
| Datei: components/account/DeleteConfirm.tsx
|
| Die Person kommt über den Bestätigungslink aus der E-Mail hierher (der Link
| hat sie über /auth/callback angemeldet) oder war schon angemeldet.
| Gelöscht wird erst nach Eingabe des Benutzernamens, mit derselben
| serverseitigen Funktion wie in der App: POST /api/account/delete.
|
*/

type State = "loading" | "nouser" | "ready" | "deleting" | "done";

export function DeleteConfirm() {
  const locale = useLocale() as Locale;
  const t = DELETE_TEXTS[locale === "en" ? "en" : "de"].confirm;

  const [state, setState] = useState<State>("loading");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const { data } = await createClient().auth.getUser();

      if (!active) return;

      if (!data.user) {
        setState("nouser");
        return;
      }

      const profile = await getOwnProfile().catch(() => null);

      if (!active) return;

      setEmail(data.user.email ?? "");
      /* Ohne Profil (selten) gilt die E-Mail-Adresse als Bestätigungstext. */
      setName(profile?.name ?? data.user.email ?? "");
      setState("ready");
    }

    load().catch(() => {
      if (active) setState("nouser");
    });

    return () => {
      active = false;
    };
  }, []);

  const matches = name !== "" && typed.trim().toLowerCase() === name.toLowerCase();

  const handleDelete = async (event: FormEvent) => {
    event.preventDefault();

    if (!matches || state === "deleting") return;

    setState("deleting");
    setError(null);

    try {
      const response = await fetch("/api/account/delete", { method: "POST" });

      if (!response.ok) {
        throw new Error("delete failed");
      }

      await createClient().auth.signOut();
      setState("done");

      window.setTimeout(() => {
        window.location.href = locale === "en" ? "/en" : "/";
      }, 4000);
    } catch {
      setError(t.errorText);
      setState("ready");
    }
  };

  if (state === "loading") {
    return <p className="text-sm text-white/50">{t.loading}</p>;
  }

  if (state === "nouser") {
    return (
      <div role="alert" className="rounded-3xl border border-amber-400/30 bg-amber-400/[0.06] p-6">
        <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">{t.noUserTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/70">{t.noUserText}</p>
        <Link
          href="/konto-loeschen"
          className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-emerald-400 text-sm font-black uppercase tracking-wide text-[#04130c] transition hover:bg-emerald-300"
        >
          {t.requestAgain}
        </Link>
      </div>
    );
  }

  if (state === "done") {
    return (
      <div role="status" className="rounded-3xl border border-emerald-400/30 bg-emerald-400/[0.06] p-6">
        <h2 className="text-sm font-black uppercase tracking-wider text-emerald-300">{t.doneTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/70">{t.doneText}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleDelete} className="space-y-4">
      <div className="rounded-3xl border border-red-400/30 bg-red-400/[0.06] p-5 text-sm leading-relaxed text-red-100/90">
        {t.warning}
      </div>

      {email && (
        <p className="text-xs text-white/50">
          {t.signedInAs} <span className="font-bold text-white/80">{email}</span>
        </p>
      )}

      <div>
        <label htmlFor="delete-confirm-name" className="text-[11px] font-black uppercase tracking-widest text-white/50">
          {t.typeName}
        </label>
        <input
          id="delete-confirm-name"
          type="text"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={name}
          className="mt-2 h-12 w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-red-400/50"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-bold text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!matches || state === "deleting"}
        className="flex h-12 w-full items-center justify-center rounded-xl bg-red-500 text-sm font-black uppercase tracking-wide text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {state === "deleting" ? t.deleting : t.button}
      </button>

      <Link href="/" className="block text-center text-xs font-bold text-white/40 transition hover:text-white/70">
        {t.cancel}
      </Link>
    </form>
  );
}
