import { Link, NavLink } from "react-router";

import { BrandLogo } from "@/components/common/brand-logo";
import { LanguageToggle } from "@/components/ui/language-toggle";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useI18n } from "@/core/i18n";
import { cn } from "@/lib/utils";

/** Top bar: brand, primary navigation, language and theme toggles; `actions` comes from the layout. */
export function TopBar({ actions }: { actions?: React.ReactNode }) {
  const { t } = useI18n();
  const items: { to: string; label: string; end?: boolean }[] = [
    { to: "/", label: t.nav.home, end: true },
    { to: "/example", label: t.nav.example },
  ];

  return (
    <header className="bg-background/95 pt-safe sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-2 px-4 sm:gap-4">
        <Link to="/" className="flex items-center gap-2">
          <BrandLogo name={t.common.appName} nameClassName="max-sm:sr-only" />
        </Link>
        <nav className="flex items-center gap-1">
          {items.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "rounded-md px-2.5 py-1.5 text-sm font-semibold transition-colors",
                  isActive
                    ? "text-foreground bg-muted"
                    : "text-muted-foreground hover:text-foreground",
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <LanguageToggle />
          <ThemeToggle />
          {actions && <div className="ml-1">{actions}</div>}
        </div>
      </div>
    </header>
  );
}
