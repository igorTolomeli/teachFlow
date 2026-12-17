import { cn } from "cn";

/** Brand mark: a "T" whose bar follows a ball trajectory, plus the ball. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="8" fill="var(--tf-lime-400)" />
      <path
        d="M8 12c5.3-2.6 10.7-2.6 16 0"
        fill="none"
        stroke="var(--tf-navy-900)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path d="M16 11v13" stroke="var(--tf-navy-900)" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="23.25" cy="20.75" r="2.6" fill="var(--tf-navy-900)" />
    </svg>
  );
}

export function Logo({
  className,
  tone = "dark",
}: {
  className?: string;
  /** "dark" for light backgrounds, "light" for navy backgrounds. */
  tone?: "dark" | "light";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span
        className={cn(
          "text-[1.1875rem] leading-none font-extrabold tracking-[-0.04em]",
          tone === "light" ? "text-white" : "text-foreground",
        )}
      >
        Teach<span className={tone === "light" ? "text-brand-lime" : "text-highlight"}>Flow</span>
      </span>
    </span>
  );
}
