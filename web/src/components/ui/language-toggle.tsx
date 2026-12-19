import { Languages } from "lucide-react";

import { useI18n } from "@/core/i18n";

/**
 * Language toggle button (Chinese / English).
 */
export function LanguageToggle() {
  const { locale, t, changeLocale } = useI18n();

  return (
    <button
      type="button"
      onClick={() => changeLocale(locale === "zh-CN" ? "en-US" : "zh-CN")}
      className="hover:bg-muted flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors"
      aria-label={t.common.switchLanguage}
    >
      <Languages size={18} />
    </button>
  );
}
