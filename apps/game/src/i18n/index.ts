import tr from "./tr.json";
import en from "./en.json";

export type Locale = "tr" | "en";

const DICTS: Record<Locale, Record<string, string>> = { tr, en };

let currentLocale: Locale;

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  currentLocale = locale;
  // Screen readers choose their voice by this
  document.documentElement.lang = locale;
}

// Before an account exists the device language decides; afterwards the profile does
setLocale(navigator.language.toLowerCase().startsWith("tr") ? "tr" : "en");

export function toggleLocale(): Locale {
  setLocale(currentLocale === "tr" ? "en" : "tr");
  return currentLocale;
}

/**
 * Looks up a text and fills in its values. "{n}" is the value itself, "{n:win|wins}" the word that
 * goes with it: the first one for exactly 1, the second one for everything else.
 */
export function t(key: string, params?: Record<string, string | number>): string {
  const text = DICTS[currentLocale][key] ?? DICTS.tr[key] ?? key;
  if (!params) return text;
  return text.replace(
    /\{(\w+)(?::([^|}]*)\|([^}]*))?\}/g,
    (placeholder, name: string, one?: string, many?: string) => {
      const value = params[name];
      if (value === undefined) return placeholder;
      if (one === undefined || many === undefined) return String(value);
      return Number(value) === 1 ? one : many;
    }
  );
}
