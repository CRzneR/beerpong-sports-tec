/*
|--------------------------------------------------------------------------
| PRO-AKTION: PRO-FUNKTIONEN ZEITLICH FÜR ALLE FREISCHALTEN
|--------------------------------------------------------------------------

*/

const FROM = process.env.NEXT_PUBLIC_PRO_FREE_FROM;
const UNTIL = process.env.NEXT_PUBLIC_PRO_FREE_UNTIL;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/* Heutiges Datum in Deutschland als "JJJJ-MM-TT". */
function todayInGermany(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function isProPromotionActive(): boolean {
  if (!UNTIL || !DATE_PATTERN.test(UNTIL)) {
    return false;
  }

  const today = todayInGermany();

  if (FROM && DATE_PATTERN.test(FROM) && today < FROM) {
    return false;
  }

  return today <= UNTIL;
}

export function getProPromotionEnd(): string | null {
  return UNTIL && DATE_PATTERN.test(UNTIL) ? UNTIL : null;
}
