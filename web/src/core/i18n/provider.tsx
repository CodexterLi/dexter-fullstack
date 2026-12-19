import { useState, type ReactNode } from "react";

import { I18nContext } from "./context";
import { getLocaleFromCookie, setLocaleInCookie } from "./cookies";
import { DEFAULT_LOCALE, normalizeLocale, type Locale } from "./locale";

/** Read the locale the user picked before from the cookie; fall back to the default (zh-CN). */
function resolveInitialLocale(): Locale {
  const saved = getLocaleFromCookie();
  return saved ? normalizeLocale(saved) : DEFAULT_LOCALE;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(resolveInitialLocale);

  const handleSetLocale = (newLocale: Locale) => {
    setLocale(newLocale);
    setLocaleInCookie(newLocale);
    document.documentElement.lang = newLocale;
  };

  return (
    <I18nContext.Provider value={{ locale, setLocale: handleSetLocale }}>
      {children}
    </I18nContext.Provider>
  );
}
