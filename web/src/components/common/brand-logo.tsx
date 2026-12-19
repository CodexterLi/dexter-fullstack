import { cn } from "@/lib/utils";

/** Product mark: logo glyph plus the app name. Keep it in sync with public/favicon.svg. */
export function BrandLogo({
  className,
  nameClassName,
  name,
}: {
  className?: string;
  /** Classes for the name, for example `max-sm:sr-only` to show only the glyph on phones. */
  nameClassName?: string;
  name: string;
}) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <path
          d="M11 9h5.5a7 7 0 0 1 0 14H11z"
          fill="none"
          stroke="#fff"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      </svg>
      <span className={cn("text-[17px] font-bold tracking-tight whitespace-nowrap", nameClassName)}>
        {name}
      </span>
    </span>
  );
}
