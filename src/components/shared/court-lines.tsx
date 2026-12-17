import { cn } from "cn";

/** Decorative footvolley court (perspective outline + net), used on brand surfaces. */
export function CourtLines({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 260"
      aria-hidden="true"
      className={cn("pointer-events-none select-none", className)}
      fill="none"
    >
      <g stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M70 250 L130 40 H270 L330 250 Z" />
        <path d="M100 145 H300" strokeWidth="3" />
        <path d="M100 145 V128 M300 145 V128" />
        <path d="M100 128 H300" strokeDasharray="4 6" />
      </g>
      <circle cx="248" cy="96" r="7" fill="var(--tf-lime-400)" />
    </svg>
  );
}
