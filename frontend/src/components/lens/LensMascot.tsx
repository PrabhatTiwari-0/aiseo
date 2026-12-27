"use client";

/**
 * Lens: OpticGEO's guide. A magnifying glass with one big eye.
 * Drawn in SVG so it is crisp at any size, follows the theme colours,
 * and costs nothing to load. Motion (blink, wave) is CSS and is switched
 * off by the global prefers-reduced-motion rule in globals.css.
 */

export type LensMood = "hello" | "point" | "think" | "happy";

type Props = {
  mood?: LensMood;
  size?: number;
  /** Static head only, no arm or motion: for small icon use. */
  bare?: boolean;
  className?: string;
};

// Where the pupil looks for each mood (offset from the eye centre).
const PUPIL: Record<LensMood, [number, number]> = {
  hello: [0, 1],
  point: [-4, 1],
  think: [3, -4],
  happy: [0, 0],
};

const EYE_X = 52;
const EYE_Y = 45;

export function LensMascot({ mood = "hello", size = 72, bare = false, className }: Props) {
  const [px, py] = PUPIL[mood];
  const ink = "var(--text)";

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      aria-hidden
      focusable="false"
      className={className}
    >
      {/* Handle */}
      <line x1="76" y1="74" x2="101" y2="99" stroke="var(--accent-solid)" strokeWidth="13" strokeLinecap="round" />
      <line x1="74" y1="72" x2="80" y2="78" stroke={ink} strokeWidth="13" strokeLinecap="round" />

      {/* Glass and rim */}
      <circle cx="52" cy="50" r="30" fill="color-mix(in srgb, var(--accent) 14%, var(--surface))" />
      <path
        d="M33 40 A22 22 0 0 1 45 28"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.75"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="52" cy="50" r="31" fill="none" stroke={ink} strokeWidth="6.5" />

      {/* Brow (thinking) */}
      {mood === "think" && (
        <path d="M43 30 Q50 25 58 29" fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      )}

      {/* Eye */}
      <g className={bare ? undefined : "lens-blink"} style={{ transformOrigin: `${EYE_X}px ${EYE_Y}px` }}>
        <circle cx={EYE_X} cy={EYE_Y} r="11.5" fill="#FFFFFF" stroke={ink} strokeWidth="2" />
        {mood === "happy" ? (
          <path
            d={`M${EYE_X - 6} ${EYE_Y + 2} Q${EYE_X} ${EYE_Y - 6} ${EYE_X + 6} ${EYE_Y + 2}`}
            fill="none"
            stroke="#09090B"
            strokeWidth="3"
            strokeLinecap="round"
          />
        ) : (
          <>
            <circle cx={EYE_X + px} cy={EYE_Y + py} r="5.5" fill="#09090B" />
            <circle cx={EYE_X + px + 2} cy={EYE_Y + py - 2} r="1.6" fill="#FFFFFF" />
          </>
        )}
      </g>

      {/* Mouth */}
      {mood === "happy" ? (
        <path d="M44 61 Q52 71 60 61 Z" fill={ink} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      ) : mood === "think" ? (
        <path d="M48 64 Q52 62 57 64" fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      ) : (
        <path d="M45 61 Q52 67 59 61" fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      )}

      {/* Arm */}
      {!bare && (mood === "hello" || mood === "happy") && (
        <g className={mood === "hello" ? "lens-wave" : undefined} style={{ transformOrigin: "23px 58px" }}>
          <path d="M23 58 Q11 50 12 35" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" />
          <circle cx="12" cy="32" r="5" fill="var(--surface)" stroke={ink} strokeWidth="3" />
        </g>
      )}
      {!bare && mood === "point" && (
        <g>
          <path d="M22 56 L9 52" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" />
          <circle cx="7" cy="51" r="5" fill="var(--surface)" stroke={ink} strokeWidth="3" />
        </g>
      )}
      {!bare && mood === "think" && (
        <g>
          <path d="M26 72 Q34 80 42 74" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" />
          <circle cx="43" cy="72" r="5" fill="var(--surface)" stroke={ink} strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}
