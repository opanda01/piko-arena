import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";

export const NATIVE_AUTH_REDIRECT_URL = "pikoarena://auth/callback";

export interface NativeIdTokenResult {
  idToken: string;
  accessToken?: string;
  rawNonce?: string;
}

interface NativeSocialLoginPlugin {
  login(opts: {
    provider: "google" | "apple";
    options?: Record<string, unknown>;
  }): Promise<{
    result?: {
      idToken?: string;
      accessToken?: { token?: string } | string;
    };
  }>;
}

export function isNativeMobile(): boolean {
  return Capacitor.isNativePlatform();
}

/** Generates a cryptographically random raw nonce + SHA-256 hex digest (required by Sign in with Apple). */
export async function generateNoncePair(): Promise<{ rawNonce: string; hashedNonce: string }> {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const rawNonce = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawNonce));
  const hashedNonce = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return { rawNonce, hashedNonce };
}

/**
 * Attempts native Google / Apple Sign-In when a Capacitor SocialLogin plugin is bundled in the native app.
 * Returns `null` on Web or when native SDK is not present so caller cleanly falls back to system browser PKCE.
 */
export async function tryNativeSocialIdToken(
  provider: "google" | "apple"
): Promise<NativeIdTokenResult | null> {
  if (!isNativeMobile()) return null;

  const plugins = (
    window as unknown as {
      Capacitor?: { Plugins?: { SocialLogin?: NativeSocialLoginPlugin } };
    }
  ).Capacitor?.Plugins;

  const social = plugins?.SocialLogin;
  if (!social) return null;

  try {
    if (provider === "apple") {
      const { rawNonce, hashedNonce } = await generateNoncePair();
      const res = await social.login({
        provider: "apple",
        options: { scopes: ["email"], nonce: hashedNonce },
      });
      const idToken = res.result?.idToken;
      if (!idToken) return null;
      return { idToken, rawNonce };
    }

    const res = await social.login({
      provider: "google",
      options: { scopes: ["email", "profile"] },
    });
    const idToken = res.result?.idToken;
    if (!idToken) return null;
    const rawAccess = res.result?.accessToken;
    const accessToken = typeof rawAccess === "string" ? rawAccess : rawAccess?.token;
    return { idToken, accessToken };
  } catch {
    return null;
  }
}

/** Opens OAuth URL inside system ASWebAuthenticationSession (iOS) / Chrome Custom Tabs (Android). */
export async function openNativeOAuthBrowser(url: string): Promise<void> {
  await Browser.open({ url, presentationStyle: "popover" });
}

export async function closeNativeOAuthBrowser(): Promise<void> {
  if (!isNativeMobile()) return;
  await Browser.close().catch(() => {});
}

/**
 * Registers the `pikoarena://auth/callback` deep-link handler on Capacitor iOS & Android.
 * Automatically closes the system OAuth browser sheet and forwards the callback URL to auth bootstrap.
 */
export function registerNativeAuthDeepLink(onCallbackUrl: (url: string) => void): () => void {
  if (!isNativeMobile()) return () => {};

  let active = true;
  const listenerPromise = App.addListener("appUrlOpen", (event) => {
    if (!active || !event.url) return;
    if (event.url.startsWith(NATIVE_AUTH_REDIRECT_URL)) {
      void closeNativeOAuthBrowser();
      onCallbackUrl(event.url);
    }
  });

  return () => {
    active = false;
    void listenerPromise.then((handle) => handle.remove());
  };
}
