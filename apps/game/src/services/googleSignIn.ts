import { Capacitor, registerPlugin } from "@capacitor/core";

/** Why there is no Google account to sign in with; the player reads "auth.problem_<reason>". */
export type SignInProblem = "cancelled" | "offline" | "no_account" | "no_play_services" | "failed";

export class SignInError extends Error {
  constructor(
    public readonly problem: SignInProblem,
    message: string
  ) {
    super(message);
  }
}

/** Android opens its own account chooser, see GoogleSignInPlugin.java. */
interface GoogleSignInPlugin {
  signIn(options: { clientId: string; nonce: string }): Promise<{ idToken: string }>;
  signOut(): Promise<void>;
}

const GoogleSignIn = registerPlugin<GoogleSignInPlugin>("GoogleSignIn");
const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? "";

/** False in the browser and on iOS, which have no such chooser yet. */
export function hasGoogleSignIn(): boolean {
  return clientId !== "" && Capacitor.isPluginAvailable("GoogleSignIn");
}

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * Lets the player choose a Google account. Google only sees the hash of the nonce and puts it into
 * the token; the server gets the nonce itself, so a token from elsewhere is of no use.
 */
export async function chooseGoogleAccount(): Promise<{ token: string; nonce: string }> {
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
  try {
    const { idToken } = await GoogleSignIn.signIn({ clientId, nonce: toHex(new Uint8Array(hash)) });
    return { token: idToken, nonce };
  } catch (error) {
    const { code, message } = error as { code?: SignInProblem; message?: string };
    throw new SignInError(code ?? "failed", message ?? String(error));
  }
}

/** The phone asks again next time instead of going on with the same account. */
export async function forgetGoogleAccount(): Promise<void> {
  if (hasGoogleSignIn()) await GoogleSignIn.signOut().catch(() => {});
}
