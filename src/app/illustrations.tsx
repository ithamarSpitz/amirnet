/** Original inline illustrations, coloured only with theme variables (see theme.css). */
import type { CSSProperties } from "react";

const fill = (v: string): CSSProperties => ({ fill: `var(${v})` });
const stroke = (v: string, w: number): CSSProperties => ({
  fill: "none",
  stroke: `var(${v})`,
  strokeWidth: w,
  strokeLinecap: "round",
  strokeLinejoin: "round",
});

/** Mountains, a sun and an open journal. Decorative: hidden from assistive technology. */
export function HeroIllustration({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 360 220"
      aria-hidden="true"
      focusable="false"
      data-illustration="hero"
    >
      <circle cx="262" cy="56" r="30" style={fill("--sun")} />
      <path d="M0 170 L82 66 L140 132 L196 82 L290 170 Z" style={fill("--mountain")} />
      <path d="M120 170 L214 90 L302 150 L360 110 L360 170 Z" style={fill("--mountain2")} />
      <path d="M82 66 L100 90 L88 86 L76 94 L66 82 Z" style={fill("--paper")} />
      {/* open journal */}
      <path d="M60 206 L180 190 L300 206 L300 150 L180 134 L60 150 Z" style={fill("--paper")} />
      <path d="M180 134 L180 190" style={stroke("--accent", 3)} />
      <path d="M84 160 L160 170 M84 175 L160 185 M200 170 L276 160 M200 185 L276 175" style={stroke("--mountain2", 3)} />
    </svg>
  );
}

/** The guide: a friendly portrait (head, scarf and a small pack). Decorative. */
export function GuidePortrait({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
      data-illustration="guide"
    >
      <circle cx="60" cy="60" r="58" style={fill("--soft")} />
      <path d="M22 112 C24 84 42 76 60 76 C78 76 96 84 98 112 Z" style={fill("--green")} />
      <path d="M44 78 L60 94 L76 78 Z" style={fill("--accent")} />
      <circle cx="60" cy="52" r="22" style={fill("--paper")} />
      <path d="M36 50 C36 28 84 28 84 50 C76 38 44 38 36 50 Z" style={fill("--mountain2")} />
      <circle cx="51" cy="54" r="2.5" style={fill("--ink")} />
      <circle cx="69" cy="54" r="2.5" style={fill("--ink")} />
      <path d="M52 64 C56 69 64 69 68 64" style={stroke("--ink", 2.5)} />
    </svg>
  );
}

/** A progress ring: `value` of `max`, with the text in its middle. Decorative graphic. */
export function ProgressRing({ value, max, className }: { value: number; max: number; className?: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <svg
      className={className}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      data-illustration="ring"
    >
      <circle cx="50" cy="50" r={r} style={stroke("--soft", 10)} />
      <circle
        cx="50"
        cy="50"
        r={r}
        style={stroke("--green", 10)}
        strokeDasharray={`${share * c} ${c}`}
        transform="rotate(-90 50 50)"
      />
      <text x="50" y="57" textAnchor="middle" fontSize="20" fontWeight="bold" style={fill("--ink")}>
        {value}/{max}
      </text>
    </svg>
  );
}
