"use client";

import { useId } from "react";

import type { SportKey } from "@/app/[locale]/turniere/sports";

/*
 * --------------------------------------------------------------------------
 * | SPORT-EMBLEM
 * --------------------------------------------------------------------------
 *
 * Goldenes Emblem der Sportart. Es steht auf der Turnierkarte an der Stelle
 * des Pokals und passt in dieselbe Box (die Größe kommt über className).
 *
 *   muted    = Turnier noch nicht gestartet: grau und gedämpft
 *   subdued  = Auswahlkachel, die nicht gewählt ist: etwas ausgegraut
 *
 * Die Zeichnungen sind einfache Vektorformen im 100x100-Raster. Der
 * Farbverlauf bekommt pro Emblem eine eigene ID, damit mehrere Emblems auf
 * einer Seite sich nicht in die Quere kommen.
 * --------------------------------------------------------------------------
 */

const DARK = "#6b4a05";
const SHINE = "#FFF7D6";

function Art({ sport, fill }: { sport: SportKey; fill: string }) {
  switch (sport) {
    case "beerpong":
      return (
        <>
          <path d="M14 40h30l-4 34a4 4 0 0 1-4 3.5H22a4 4 0 0 1-4-3.5z" fill={fill} />
          <ellipse cx="29" cy="40" rx="15" ry="4" fill="#FEF3C7" opacity=".85" />
          <path d="M56 40h30l-4 34a4 4 0 0 1-4 3.5H64a4 4 0 0 1-4-3.5z" fill={fill} />
          <ellipse cx="71" cy="40" rx="15" ry="4" fill="#FEF3C7" opacity=".85" />
          <circle cx="50" cy="19" r="8" fill={SHINE} />
          <path d="M12 86h76" stroke={fill} strokeWidth="4" strokeLinecap="round" fill="none" />
        </>
      );

    case "tabletennis":
      return (
        <>
          <rect x="57" y="60" width="15" height="30" rx="6" transform="rotate(-40 64 75)" fill="#B8860B" />
          <circle cx="42" cy="42" r="31" fill={fill} />
          <circle cx="42" cy="42" r="31" fill="none" stroke="#7a5608" strokeWidth="3" opacity=".55" />
          <path d="M26 30a22 22 0 0 1 20-10" fill="none" stroke="#FEF3C7" strokeWidth="4" strokeLinecap="round" opacity=".7" />
          <circle cx="82" cy="78" r="9" fill={SHINE} />
        </>
      );

    case "kicker":
      return (
        <>
          <path d="M8 52h84" stroke={fill} strokeWidth="5" strokeLinecap="round" fill="none" />
          <circle cx="8" cy="52" r="6" fill="#B8860B" />
          <circle cx="92" cy="52" r="6" fill="#B8860B" />
          <g fill={fill}>
            <circle cx="32" cy="22" r="11" />
            <rect x="21" y="34" width="22" height="34" rx="9" />
            <rect x="24" y="66" width="16" height="18" rx="6" />
            <circle cx="68" cy="22" r="11" />
            <rect x="57" y="34" width="22" height="34" rx="9" />
            <rect x="60" y="66" width="16" height="18" rx="6" />
          </g>
        </>
      );

    case "darts":
      return (
        <>
          <circle cx="46" cy="54" r="38" fill="none" stroke={fill} strokeWidth="6" />
          <circle cx="46" cy="54" r="24" fill="none" stroke={fill} strokeWidth="5" />
          <circle cx="46" cy="54" r="10" fill={fill} />
          <path d="M46 54L82 18" stroke={SHINE} strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M70 24l6 6M76 18l6 6" stroke={fill} strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <path d="M76 12h12v12z" fill={fill} />
        </>
      );

    case "football":
      return (
        <>
          <circle cx="50" cy="50" r="40" fill={fill} />
          <path d="M50 30l16 11-6 19H40l-6-19z" fill={DARK} opacity=".9" />
          <path d="M50 30V14M66 41l17-5M60 60l10 15M40 60L30 75M34 41l-17-5" stroke={DARK} strokeWidth="4" strokeLinecap="round" fill="none" opacity=".9" />
        </>
      );

    case "console":
      return (
        <>
          <path d="M26 30h48c10 0 16 8 18 20l4 22c1.5 8-8 12-14 6L70 66H30L18 78c-6 6-15.5 2-14-6l4-22c2-12 8-20 18-20z" fill={fill} />
          <path d="M30 42v14M23 49h14" stroke={DARK} strokeWidth="5" strokeLinecap="round" fill="none" />
          <circle cx="66" cy="44" r="4.5" fill={DARK} />
          <circle cx="76" cy="54" r="4.5" fill={DARK} />
        </>
      );

    case "billiards":
      return (
        <>
          <circle cx="50" cy="50" r="40" fill={fill} />
          <circle cx="50" cy="46" r="17" fill={SHINE} />
          <text
            x="50"
            y="56"
            textAnchor="middle"
            fontFamily="Arial Black, Arial, sans-serif"
            fontWeight="900"
            fontSize="26"
            fill={DARK}
          >
            8
          </text>
        </>
      );

    default:
      return (
        <>
          <path d="M30 14h40v22c0 14-9 23-20 23S30 50 30 36z" fill={fill} />
          <path d="M30 20H16c0 14 6 24 16 26M70 20h14c0 14-6 24-16 26" fill="none" stroke={fill} strokeWidth="6" strokeLinecap="round" />
          <rect x="44" y="58" width="12" height="14" fill={fill} />
          <rect x="32" y="72" width="36" height="8" rx="3" fill={fill} />
          <rect x="26" y="80" width="48" height="9" rx="3" fill={fill} />
          <path d="M50 24l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill={SHINE} opacity=".7" />
        </>
      );
  }
}

export function SportEmblem({
  sport,
  className = "",
  muted = false,
  subdued = false,
  glow = true,
}: {
  sport: SportKey;
  className?: string;
  muted?: boolean;
  subdued?: boolean;
  glow?: boolean;
}) {
  const gradientId = `sport-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  let filter = glow ? "drop-shadow(0 0 14px rgba(250,204,21,0.28))" : undefined;
  let opacity: number | undefined;

  if (muted) {
    filter = "grayscale(1)";
    opacity = 0.5;
  } else if (subdued) {
    filter = "grayscale(0.6)";
    opacity = 0.55;
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      style={{ filter, opacity }}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FDE68A" />
          <stop offset="0.5" stopColor="#FACC15" />
          <stop offset="1" stopColor="#B8860B" />
        </linearGradient>
      </defs>

      <Art sport={sport} fill={`url(#${gradientId})`} />
    </svg>
  );
}
