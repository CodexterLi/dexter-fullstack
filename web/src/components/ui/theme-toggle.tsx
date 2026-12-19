import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { useI18n } from "@/core/i18n";

/**
 * Theme toggle button.
 */
export function ThemeToggle() {
  // Use resolvedTheme: with defaultTheme="system", theme is "system" and the first click would do nothing.
  const { resolvedTheme, setTheme } = useTheme();
  const { t } = useI18n();

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="hover:bg-muted flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors"
      aria-label={t.common.switchTheme}
    >
      {resolvedTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
