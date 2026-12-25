import { Capacitor } from "@capacitor/core";
import { backendClient } from "./backendClient.js";

const MAX_REPORTS_PER_SESSION = 5;
const seen = new Set<string>();

/** Removes query strings, tokens and e-mail addresses so a report cannot carry personal data. */
export function scrub(text: string): string {
  return text
    .replace(/([?#])[^\s)'"]*/g, "$1…")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]");
}

export function reportError(error: unknown): void {
  const err = error instanceof Error ? error : new Error(String(error));
  const message = scrub(`${err.name}: ${err.message}`).slice(0, 300);
  if (seen.has(message) || seen.size >= MAX_REPORTS_PER_SESSION) return;
  seen.add(message);
  void backendClient.reportClientError({
    appVersion: __APP_VERSION__,
    platform: Capacitor.getPlatform(),
    message,
    stack: scrub(err.stack ?? "").slice(0, 2000),
  });
}

/** Sends uncaught errors from release builds; development errors stay in the console. */
export function installErrorReporter(): void {
  if (import.meta.env.DEV) return;
  window.addEventListener("error", (ev) => reportError(ev.error ?? ev.message));
  window.addEventListener("unhandledrejection", (ev) => reportError(ev.reason));
}
