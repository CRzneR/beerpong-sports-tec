/*
|--------------------------------------------------------------------------
| TEXTE DER NAVIGATIONSLEISTE (Deutsch / Englisch)
|--------------------------------------------------------------------------
|
| Datei: components/nav/appNavContent.ts
|
| Bewusst eine eigene Datei und nicht in messages/de.json / en.json: So gibt
| es keine Konflikte mit deinen übrigen Übersetzungen.
|
*/

export type NavLocale = "de" | "en";

export type AppNavContent = {
  brand: string;
  apps: { stats: string; league: string };
  switchTo: { stats: string; league: string };
  home: string;
  menuOpen: string;
  menuClose: string;
  mainNavigation: string;
  signIn: string;
  pro: string;
  account: {
    menu: string;
    manage: string;
    signOut: string;
    signingOut: string;
    dialogTitle: string;
    signedInAs: string;
    close: string;
    username: {
      label: string;
      change: string;
      newName: string;
      save: string;
      saving: string;
      cancel: string;
      hint: string;
      lockedUntil: string;
      changed: string;
      same: string;
      taken: string;
      tooSoon: string;
      failed: string;
      usernameTooShort: string;
      usernameTooLong: string;
      usernameChars: string;
    };
  };
};

export const APP_NAV_CONTENT: Record<NavLocale, AppNavContent> = {
  de: {
    brand: "BEERPONG SPORTS TEC",
    apps: { stats: "Pong Stats", league: "Pong League" },
    switchTo: { stats: "Zu Pong Stats wechseln", league: "Zu Pong League wechseln" },
    home: "Zurück zur Landingpage",
    menuOpen: "Menü öffnen",
    menuClose: "Menü schließen",
    mainNavigation: "Hauptnavigation",
    signIn: "Anmelden",
    pro: "Pro",
    account: {
      menu: "Konto",
      manage: "Konto verwalten",
      signOut: "Abmelden",
      signingOut: "Wird abgemeldet …",
      dialogTitle: "Konto",
      signedInAs: "Angemeldet als",
      close: "Schließen",
      username: {
        label: "Benutzername",
        change: "Ändern",
        newName: "Neuer Benutzername",
        save: "Speichern",
        saving: "Wird gespeichert …",
        cancel: "Abbrechen",
        hint: "Du kannst deinen Benutzernamen alle 30 Tage ändern. Nach einer Änderung ist er 30 Tage lang gesperrt.",
        lockedUntil: "Nächste Änderung ab {date} möglich.",
        changed: "Dein Benutzername wurde geändert.",
        same: "Das ist schon dein Benutzername.",
        taken: "Dieser Benutzername ist schon vergeben.",
        tooSoon: "Du hast deinen Benutzernamen erst vor Kurzem geändert. Nächste Änderung ab {date} möglich.",
        failed: "Der Benutzername konnte nicht geändert werden. Bitte versuche es später noch einmal.",
        usernameTooShort: "Der Benutzername braucht mindestens 3 Zeichen.",
        usernameTooLong: "Der Benutzername darf höchstens 20 Zeichen haben.",
        usernameChars: "Erlaubt sind nur Buchstaben, Zahlen, Leerzeichen sowie _ . -",
      },
    },
  },
  en: {
    brand: "BEERPONG SPORTS TEC",
    apps: { stats: "Pong Stats", league: "Pong League" },
    switchTo: { stats: "Switch to Pong Stats", league: "Switch to Pong League" },
    home: "Back to landing page",
    menuOpen: "Open menu",
    menuClose: "Close menu",
    mainNavigation: "Main navigation",
    signIn: "Sign in",
    pro: "Pro",
    account: {
      menu: "Account",
      manage: "Manage account",
      signOut: "Sign out",
      signingOut: "Signing out …",
      dialogTitle: "Account",
      signedInAs: "Signed in as",
      close: "Close",
      username: {
        label: "Username",
        change: "Change",
        newName: "New username",
        save: "Save",
        saving: "Saving …",
        cancel: "Cancel",
        hint: "You can change your username every 30 days. After a change it is locked for 30 days.",
        lockedUntil: "You can change it again from {date}.",
        changed: "Your username has been changed.",
        same: "That is already your username.",
        taken: "This username is already taken.",
        tooSoon: "You changed your username recently. You can change it again from {date}.",
        failed: "The username could not be changed. Please try again later.",
        usernameTooShort: "The username needs at least 3 characters.",
        usernameTooLong: "The username can have at most 20 characters.",
        usernameChars: "Only letters, numbers, spaces and _ . - are allowed.",
      },
    },
  },
};

export function getAppNavContent(locale: string): AppNavContent {
  return APP_NAV_CONTENT[locale === "en" ? "en" : "de"];
}
