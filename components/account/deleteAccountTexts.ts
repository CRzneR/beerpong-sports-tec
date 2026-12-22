/*
|--------------------------------------------------------------------------
| TEXTE: KONTO & DATEN LÖSCHEN (öffentliche Seite ohne Login)
|--------------------------------------------------------------------------
|
| Datei: components/account/deleteAccountTexts.ts
|
| Deutsch und Englisch an einer Stelle. Bewusst nicht in messages/*.json,
| damit diese Dateien unverändert bleiben.
|
| Wichtig: Was gelöscht wird und was bleibt, entspricht der Funktion
| app/api/account/delete/route.ts. Ändert sich die Funktion, hier anpassen.
|
*/

export type DeleteTexts = {
  metaTitle: string;
  metaDescription: string;
  back: string;
  eyebrow: string;
  title: string;
  lead: string;
  steps: { title: string; text: string }[];
  emailLabel: string;
  emailPlaceholder: string;
  send: string;
  sending: string;
  formNote: string;
  sentTitle: string;
  sentText: string;
  sameBrowser: string;
  otherAddress: string;
  invalidEmail: string;
  rateLimit: string;
  networkError: string;
  loggedInTitle: string;
  loggedInText: string;
  loggedInButton: string;
  deletedTitle: string;
  deletedItems: string[];
  keptTitle: string;
  keptItems: string[];
  guestNote: string;
  helpTitle: string;
  helpText: string;
  contact: string;
  privacy: string;
  legal: string;
  confirm: {
    metaTitle: string;
    eyebrow: string;
    title: string;
    warning: string;
    signedInAs: string;
    typeName: string;
    button: string;
    deleting: string;
    cancel: string;
    errorText: string;
    loading: string;
    noUserTitle: string;
    noUserText: string;
    requestAgain: string;
    doneTitle: string;
    doneText: string;
  };
};

export const DELETE_TEXTS: Record<"de" | "en", DeleteTexts> = {
  de: {
    metaTitle: "Konto & Daten löschen | BeerPongSportsTec",
    metaDescription:
      "Konto und Daten bei BeerPongSportsTec (Pong Stats & Pong League) löschen: ohne vorherigen Login, per Bestätigungslink an deine E-Mail-Adresse.",
    back: "Zurück zur Startseite",
    eyebrow: "Datenschutz",
    title: "Konto & Daten löschen",
    lead: "Du kannst dein BeerPongSportsTec-Konto jederzeit löschen, ohne dich vorher einzuloggen. Das gilt für die Website und die App (Pong Stats & Pong League).",
    steps: [
      { title: "E-Mail eingeben", text: "Die Adresse, mit der du dich registriert hast." },
      {
        title: "Link bestätigen",
        text: "Wir senden dir einen Bestätigungslink. So stellen wir sicher, dass nur du dein Konto löschst.",
      },
      {
        title: "Löschen bestätigen",
        text: "Nach dem Klick auf den Link löschst du dein Konto endgültig.",
      },
    ],
    emailLabel: "E-Mail-Adresse",
    emailPlaceholder: "name@beispiel.de",
    send: "Bestätigungslink senden",
    sending: "Wird gesendet …",
    formNote:
      "Wir antworten immer gleich, egal ob zu der Adresse ein Konto existiert. Der Link ist begrenzt gültig (60 Minuten).",
    sentTitle: "Prüfe dein Postfach",
    sentText:
      "Falls zu dieser Adresse ein Konto existiert, haben wir dir einen Bestätigungslink geschickt. Schau auch im Spam-Ordner nach. Die Mail ist die übliche Login-Mail: Mit dem Link gelangst du zum letzten Schritt der Löschung.",
    sameBrowser: "Öffne den Link im selben Browser, in dem du diese Seite geöffnet hast.",
    otherAddress: "Andere Adresse verwenden",
    invalidEmail: "Bitte gib eine gültige E-Mail-Adresse ein.",
    rateLimit: "Zu viele Anfragen. Bitte warte einige Minuten und versuche es dann erneut.",
    networkError: "Die Anfrage konnte nicht gesendet werden. Bitte prüfe deine Verbindung und versuche es erneut.",
    loggedInTitle: "Du bist angemeldet",
    loggedInText: "Du musst keinen Link anfordern und kannst direkt zum letzten Schritt gehen.",
    loggedInButton: "Weiter zum Löschen",
    deletedTitle: "Wird gelöscht",
    deletedItems: [
      "Dein Login (E-Mail-Adresse)",
      "Dein Spielerprofil: Dein Name wird anonymisiert",
      "Deine Erfolge (Achievements)",
      "Deine Pro-Freischaltung",
    ],
    keptTitle: "Bleibt bestehen",
    keptItems: [
      "Matches und Statistiken, an denen auch andere beteiligt waren, anonym als „Gelöschter Spieler“",
      "Deine Turniere, ohne Zuordnung zu dir als Veranstalter",
      "Kaufbelege (gesetzliche Aufbewahrungspflicht), ohne Verknüpfung zu einem Konto",
    ],
    guestNote:
      "Als Gast ohne Konto sind keine Daten mit einer E-Mail-Adresse verknüpft. Bei Fragen zu Gast-Namen in Matches melde dich über die Kontaktseite.",
    helpTitle: "Kein Zugriff mehr auf deine E-Mail-Adresse?",
    helpText: "Schreib uns über die Kontaktseite. Wir prüfen den Fall und helfen dir weiter.",
    contact: "Kontakt",
    privacy: "Datenschutz",
    legal: "Impressum",
    confirm: {
      metaTitle: "Konto endgültig löschen | BeerPongSportsTec",
      eyebrow: "Letzter Schritt",
      title: "Konto endgültig löschen?",
      warning:
        "Das kann nicht rückgängig gemacht werden. Dein Login und dein Profil werden gelöscht, deine Statistiken sind danach nicht mehr dir zugeordnet.",
      signedInAs: "Angemeldet als",
      typeName: "Gib zur Bestätigung deinen Benutzernamen ein:",
      button: "Konto endgültig löschen",
      deleting: "Wird gelöscht …",
      cancel: "Abbrechen",
      errorText: "Das Konto konnte nicht gelöscht werden. Bitte versuche es erneut oder melde dich bei uns.",
      loading: "Wird geladen …",
      noUserTitle: "Link ungültig oder abgelaufen",
      noUserText:
        "Der Bestätigungslink ist abgelaufen oder wurde schon benutzt. Fordere bitte einen neuen an und öffne ihn im selben Browser.",
      requestAgain: "Neuen Link anfordern",
      doneTitle: "Dein Konto wurde gelöscht",
      doneText: "Vielen Dank fürs Mitspielen. Du wirst gleich zur Startseite weitergeleitet.",
    },
  },
  en: {
    metaTitle: "Delete account & data | BeerPongSportsTec",
    metaDescription:
      "Delete your BeerPongSportsTec account and data (Pong Stats & Pong League): no login required, via a confirmation link sent to your e-mail address.",
    back: "Back to home",
    eyebrow: "Privacy",
    title: "Delete account & data",
    lead: "You can delete your BeerPongSportsTec account at any time without logging in first. This applies to the website and the app (Pong Stats & Pong League).",
    steps: [
      { title: "Enter your e-mail", text: "The address you registered with." },
      {
        title: "Confirm the link",
        text: "We send you a confirmation link so that only you can delete your account.",
      },
      { title: "Confirm deletion", text: "After clicking the link you delete your account permanently." },
    ],
    emailLabel: "E-mail address",
    emailPlaceholder: "name@example.com",
    send: "Send confirmation link",
    sending: "Sending …",
    formNote:
      "We always show the same answer, whether or not an account exists for that address. The link is valid for a limited time (60 minutes).",
    sentTitle: "Check your inbox",
    sentText:
      "If an account exists for this address, we have sent you a confirmation link. Please also check your spam folder. The e-mail is our usual login e-mail: the link takes you to the final step of the deletion.",
    sameBrowser: "Open the link in the same browser in which you opened this page.",
    otherAddress: "Use a different address",
    invalidEmail: "Please enter a valid e-mail address.",
    rateLimit: "Too many requests. Please wait a few minutes and try again.",
    networkError: "The request could not be sent. Please check your connection and try again.",
    loggedInTitle: "You are signed in",
    loggedInText: "You do not need to request a link and can go straight to the final step.",
    loggedInButton: "Continue to deletion",
    deletedTitle: "Will be deleted",
    deletedItems: [
      "Your login (e-mail address)",
      "Your player profile: your name is anonymised",
      "Your achievements",
      "Your Pro unlock",
    ],
    keptTitle: "Will be kept",
    keptItems: [
      "Matches and statistics that involve other players, shown anonymously as “Deleted player”",
      "Your tournaments, no longer linked to you as organiser",
      "Purchase receipts (statutory retention), not linked to any account",
    ],
    guestNote:
      "As a guest without an account, no data is linked to an e-mail address. For questions about guest names in matches, please use the contact page.",
    helpTitle: "No access to your e-mail address any more?",
    helpText: "Write to us via the contact page. We will check your case and help you.",
    contact: "Contact",
    privacy: "Privacy",
    legal: "Legal notice",
    confirm: {
      metaTitle: "Delete account permanently | BeerPongSportsTec",
      eyebrow: "Final step",
      title: "Delete your account permanently?",
      warning:
        "This cannot be undone. Your login and profile will be deleted, and your statistics will no longer be linked to you.",
      signedInAs: "Signed in as",
      typeName: "To confirm, type your username:",
      button: "Delete account permanently",
      deleting: "Deleting …",
      cancel: "Cancel",
      errorText: "The account could not be deleted. Please try again or contact us.",
      loading: "Loading …",
      noUserTitle: "Link invalid or expired",
      noUserText:
        "The confirmation link has expired or was already used. Please request a new one and open it in the same browser.",
      requestAgain: "Request a new link",
      doneTitle: "Your account has been deleted",
      doneText: "Thanks for playing. You will be redirected to the home page shortly.",
    },
  },
};
