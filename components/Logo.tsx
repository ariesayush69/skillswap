import { cn } from "@/lib/utils";

/**
 * SkillSwap logo, drawn entirely in code as inline SVG (no image file,
 * no box/container): just the two arrow ribbons with SKILL / SWAP text,
 * transparent background, sitting directly on the header/footer like a
 * native brand mark. Light mode: black arrows, white text. Dark mode:
 * brand-yellow arrows, black text — never disappears.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="28 14 304 254"
      role="img"
      aria-label="SkillSwap"
      className={cn("block w-auto shrink-0", className)}
    >
      <title>SkillSwap</title>
      {/* Top ribbon: arrow pointing right */}
      <polygon
        className="fill-slate-900 dark:fill-brand-500"
        points="28,34 238,14 332,72 238,130 28,112 62,73"
      />
      {/* Bottom ribbon: arrow pointing left */}
      <polygon
        className="fill-slate-900 dark:fill-brand-500"
        points="332,168 122,148 28,208 122,268 332,250 298,209"
      />
      <g
        className="fill-white dark:fill-slate-900"
        fontFamily="Arial, Helvetica, sans-serif"
        fontWeight={900}
        fontStyle="italic"
        textAnchor="middle"
      >
        <text x="152" y="95" fontSize="60" letterSpacing="1">
          SKILL
        </text>
        <text x="208" y="232" fontSize="64" letterSpacing="2">
          SWAP
        </text>
      </g>
    </svg>
  );
}
