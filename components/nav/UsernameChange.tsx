"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "next-intl";

import { USERNAME_MAX_LENGTH } from "@/app/[locale]/spieler/match/playerProfiles";
import {
  USERNAME_COOLDOWN_DAYS,
  UsernameFormatError,
  changeOwnUsername,
  getOwnNameInfo,
  nextUsernameChange,
} from "@/app/[locale]/spieler/match/usernameChange";

import type { AppNavContent } from "./appNavContent";

/*
|--------------------------------------------------------------------------
| BENUTZERNAME ÄNDERN (im Konto-Fenster)
|--------------------------------------------------------------------------
|
| Datei: components/nav/UsernameChange.tsx
|
| Zeigt den aktuellen Benutzernamen und einen Knopf "Ändern". Geändert werden
| darf er höchstens alle 30 Tage. Die Sperrfrist erzwingt die Datenbank
| (change_own_username), hier wird nur angezeigt, ab wann es wieder geht.
|
| Nach einer Änderung lädt AccountDialog die Seite beim Schließen neu, damit
| der neue Name überall (Profil, Rangliste, ...) erscheint.
|
| Stile: app-nav.css (.bst-nav-username*), Akzentfarbe per data-app.
*/

type Message = { kind: "ok" | "error"; text: string } | null;

export function UsernameChange({
  content,
  onChanged,
}: {
  content: AppNavContent;
  onChanged: () => void;
}) {
  const locale = useLocale();
  const text = content.account.username;

  const [name, setName] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  useEffect(() => {
    let cancelled = false;

    getOwnNameInfo()
      .then((info) => {
        if (cancelled || !info) {
          return;
        }

        setName(info.name);
        setLockedUntil(nextUsernameChange(info.changedAt));
      })
      .catch((err) => console.error("Fehler beim Laden des Benutzernamens:", err))
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const formatDate = (date: Date) =>
    date.toLocaleDateString(locale === "en" ? "en-GB" : "de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

  const fill = (template: string, date: Date) => template.replace("{date}", formatDate(date));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (saving) {
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const result = await changeOwnUsername(value);

      switch (result.status) {
        case "changed": {
          const next = result.nextChangeAt ?? new Date(Date.now() + USERNAME_COOLDOWN_DAYS * 86400000);

          setName(value.trim());
          setLockedUntil(next);
          setEditing(false);
          setMessage({ kind: "ok", text: text.changed });
          onChanged();
          break;
        }

        case "unchanged":
          setMessage({ kind: "error", text: text.same });
          break;

        case "taken":
          setMessage({ kind: "error", text: text.taken });
          break;

        case "too_soon":
          if (result.nextChangeAt) {
            setLockedUntil(result.nextChangeAt);
            setEditing(false);
            setMessage({ kind: "error", text: fill(text.tooSoon, result.nextChangeAt) });
          } else {
            setMessage({ kind: "error", text: text.failed });
          }
          break;

        default:
          setMessage({ kind: "error", text: text.failed });
      }
    } catch (err) {
      if (err instanceof UsernameFormatError) {
        setMessage({ kind: "error", text: text[err.code] });
      } else {
        console.error("Benutzername konnte nicht geändert werden:", err);
        setMessage({ kind: "error", text: text.failed });
      }
    } finally {
      setSaving(false);
    }
  }

  /* Ohne Profil (noch kein Name) gibt es hier nichts zu ändern, das übernimmt das Namensfenster. */
  if (loading || !name) {
    return null;
  }

  return (
    <div className="bst-nav-username">
      <div className="bst-nav-dropdown-label">{text.label}</div>

      <div className="bst-nav-username-row">
        <div className="bst-nav-account-value">{name}</div>

        {!editing && (
          <button
            type="button"
            className="bst-nav-username-btn"
            disabled={Boolean(lockedUntil)}
            onClick={() => {
              setValue(name);
              setMessage(null);
              setEditing(true);
            }}
          >
            {text.change}
          </button>
        )}
      </div>

      {editing ? (
        <form className="bst-nav-username-form" onSubmit={handleSubmit}>
          <label className="bst-nav-username-label" htmlFor="bst-username-input">
            {text.newName}
          </label>

          <input
            id="bst-username-input"
            className="bst-nav-username-input"
            type="text"
            value={value}
            maxLength={USERNAME_MAX_LENGTH}
            autoFocus
            autoComplete="off"
            onChange={(event) => setValue(event.target.value)}
          />

          <div className="bst-nav-username-actions">
            <button type="submit" className="bst-nav-username-save" disabled={saving}>
              {saving ? text.saving : text.save}
            </button>

            <button
              type="button"
              className="bst-nav-username-cancel"
              disabled={saving}
              onClick={() => {
                setEditing(false);
                setMessage(null);
              }}
            >
              {text.cancel}
            </button>
          </div>

          <p className="bst-nav-username-hint">{text.hint}</p>
        </form>
      ) : lockedUntil ? (
        <p className="bst-nav-username-hint">{fill(text.lockedUntil, lockedUntil)}</p>
      ) : (
        <p className="bst-nav-username-hint">{text.hint}</p>
      )}

      {message && (
        <p
          role="status"
          className={`bst-nav-username-msg ${
            message.kind === "ok" ? "bst-nav-username-ok" : "bst-nav-username-error"
          }`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
