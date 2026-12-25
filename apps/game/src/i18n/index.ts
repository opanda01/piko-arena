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

export function t(key: string, params?: Record<string, string | number>): string {
  const dict = DICTS[currentLocale];
  let text = dict[key] ?? DICTS.tr[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
