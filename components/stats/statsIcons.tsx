import type { ReactNode } from "react";

/*
 * --------------------------------------------------------------------------
 * | NEUTRALE LINIEN-ICONS FÜR DIE STATISTIK-KARTEN
 * --------------------------------------------------------------------------
 *
 * Einfarbig (currentColor), ohne Füllung - sie übernehmen die Textfarbe der
 * Umgebung und bleiben dadurch dezent. Alle 20 x 20.
 * --------------------------------------------------------------------------
 */

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/* Becher */
export function CupIcon() {
  return (
    <Icon>
      <path d="M4.5 4.5h11l-1.4 11a1.5 1.5 0 0 1-1.5 1.3H7.4a1.5 1.5 0 0 1-1.5-1.3L4.5 4.5Z" />
      <path d="M5 8h10" />
    </Icon>
  );
}

/* Zwei Personen */
export function UsersIcon() {
  return (
    <Icon>
      <circle cx="7.5" cy="7" r="2.6" />
      <path d="M2.5 16c.4-2.6 2.4-4 5-4s4.6 1.4 5 4" />
      <circle cx="14" cy="7.8" r="2" />
      <path d="M13.8 12.2c2 .1 3.3 1.3 3.7 3.5" />
    </Icon>
  );
}

/* Pfeil nach oben im Verlauf */
export function TrendIcon() {
  return (
    <Icon>
      <path d="M2.5 14.5 7.5 9.5l3 3 6-6.5" />
      <path d="M12 6h4.5v4.5" />
    </Icon>
  );
}

/* Säulen */
export function BarsIcon() {
  return (
    <Icon>
      <path d="M4 16.5V10" />
      <path d="M10 16.5V4" />
      <path d="M16 16.5v-8" />
    </Icon>
  );
}

/* Plus im Kreis */
export function PlusCircleIcon() {
  return (
    <Icon>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6.8v6.4M6.8 10h6.4" />
    </Icon>
  );
}

/* Zielscheibe */
export function TargetIcon() {
  return (
    <Icon>
      <circle cx="10" cy="10" r="7" />
      <circle cx="10" cy="10" r="3.2" />
    </Icon>
  );
}

/* Umgekehrte Pfeile (Comeback) */
export function SwapIcon() {
  return (
    <Icon>
      <path d="M4 7h11l-3-3" />
      <path d="M16 13H5l3 3" />
    </Icon>
  );
}

export function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 150ms ease" }}
    >
      <path d="m5 8 5 5 5-5" />
    </svg>
  );
}
