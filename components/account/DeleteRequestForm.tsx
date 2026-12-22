"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "next-intl";

import { Link, getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/client";

import { DELETE_TEXTS } from "./deleteAccountTexts";

/*
|--------------------------------------------------------------------------
| KONTO LÖSCHEN: E-MAIL EINGEBEN, BESTÄTIGUNGSLINK ANFORDERN
|--------------------------------------------------------------------------
|
| Datei: components/account/DeleteRequestForm.tsx
|
| Läuft ohne Login. Die Person gibt ihre E-Mail-Adresse ein, wir senden den
| Supabase-Magic-Link (nur für bestehende Konten, shouldCreateUser: false).
| Der Link führt über /auth/callback zur Bestätigungsseite, erst dort wird
| gelöscht.
|
| Wichtig: Die Antwort ist immer gleich, egal ob es das Konto gibt. So lässt
| sich nicht herausfinden, wer registriert ist. Nur "zu viele Anfragen" und
| Verbindungsfehler werden gemeldet, denn die verraten nichts über Konten.
|
*/

type Status = "idle" | "sending" | "sent";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function DeleteRequestForm() {
  const locale = useLocale() as Locale;
  const t = DELETE_TEXTS[locale === "en" ? "en" : "de"];

  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  /* Wer schon angemeldet ist, kann den Link überspringen. */
  useEffect(() => {
    let active = true;

    createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (active && data.user) {
          setSignedInEmail(data.user.email ?? "");
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (status === "sending") return;

    const trimmed = email.trim();

    if (!EMAIL_PATTERN.test(trimmed)) {
      setError(t.invalidEmail);
      return;
    }

    setError(null);
    setStatus("sending");

    const confirmPath = getPathname({ locale, href: "/konto-loeschen/bestaetigen" });

    const { error: otpError } = await createClient().auth.signInWithOtp({
      email: trimmed,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(confirmPath)}`,
      },
    });

    if (otpError) {
      const code = (otpError as { code?: string }).code ?? "";
      const httpStatus = (otpError as { status?: number }).status;

      if (httpStatus === 429 || code.startsWith("over_")) {
        setError(t.rateLimit);
        setStatus("idle");
        return;
      }

      /* Kein HTTP-Status = Verbindungsproblem. Alles andere (z. B. "kein Konto") wird bewusst nicht verraten. */
      if (!httpStatus) {
        setError(t.networkError);
        setStatus("idle");
        return;
      }
    }

    setStatus("sent");
  };

  if (signedInEmail !== null) {
    return (
      <div className="rounded-3xl border border-emerald-400/30 bg-emerald-400/[0.06] p-6">
        <h2 className="text-sm font-black uppercase tracking-wider text-emerald-300">{t.loggedInTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/70">
          {t.loggedInText}
          {signedInEmail ? ` (${signedInEmail})` : ""}
        </p>
        <Link
          href="/konto-loeschen/bestaetigen"
          className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-emerald-400 text-sm font-black uppercase tracking-wide text-[#04130c] transition hover:bg-emerald-300"
        >
          {t.loggedInButton}
        </Link>
      </div>
    );
  }

  if (status === "sent") {
    return (
      <div
        role="status"
        className="rounded-3xl border border-emerald-400/30 bg-emerald-400/[0.06] p-6 text-sm leading-relaxed text-emerald-100/90"
      >
        <h2 className="text-sm font-black uppercase tracking-wider text-emerald-300">{t.sentTitle}</h2>
        <p className="mt-2">{t.sentText}</p>
        <p className="mt-2 text-white/60">{t.sameBrowser}</p>
        <button
          type="button"
          onClick={() => {
            setStatus("idle");
            setEmail("");
          }}
          className="mt-4 text-xs font-bold text-emerald-300 underline-offset-4 transition hover:text-emerald-200 hover:underline"
        >
          {t.otherAddress}
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6"
    >
      <label htmlFor="delete-email" className="text-[11px] font-black uppercase tracking-widest text-white/50">
        {t.emailLabel}
      </label>
      <input
        id="delete-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder={t.emailPlaceholder}
        className="mt-2 h-12 w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-emerald-400/50"
      />

      {error && (
        <p role="alert" className="mt-3 text-xs font-bold text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={status === "sending"}
        className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-emerald-400 text-sm font-black uppercase tracking-wide text-[#04130c] transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "sending" ? t.sending : t.send}
      </button>

      <p className="mt-3 text-[11px] leading-relaxed text-white/40">{t.formNote}</p>
    </form>
  );
}
