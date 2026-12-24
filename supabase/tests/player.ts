import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const { API_URL = "", PUBLISHABLE_KEY, ANON_KEY, SERVICE_ROLE_KEY = "" } = process.env;
const PUBLIC_KEY = PUBLISHABLE_KEY || ANON_KEY || "";

// These tests create and delete accounts
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API_URL)) {
  throw new Error("The server tests only run against a local Supabase (supabase start)");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** Full access, used to look behind the scenes and to set up a situation. */
export const admin = createClient(API_URL, SERVICE_ROLE_KEY, options);

export interface Reply {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

export async function callFunction(
  name: string,
  body: unknown,
  token?: string,
  headers: Record<string, string> = {}
): Promise<Reply> {
  const res = await fetch(`${API_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      apikey: PUBLIC_KEY,
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // The gateway answers some errors in plain text
  }
  return { status: res.status, body: parsed };
}

export function preflight(name: string, origin: string): Promise<Response> {
  return fetch(`${API_URL}/functions/v1/${name}`, { method: "OPTIONS", headers: { Origin: origin } });
}

/** One device with a signed-in player, using exactly the rights the app has. */
export class Player {
  private constructor(
    readonly client: SupabaseClient,
    readonly id: string,
    readonly token: string
  ) {}

  static async guest(): Promise<Player> {
    const client = createClient(API_URL, PUBLIC_KEY, options);
    const { data, error } = await client.auth.signInAnonymously();
    if (error || !data.session) throw error ?? new Error("No session");
    return new Player(client, data.session.user.id, data.session.access_token);
  }

  /** Stands in for a Google or Apple account, which cannot sign in on a test machine. */
  static async permanent(): Promise<Player> {
    const email = `player-${crypto.randomUUID()}@example.com`;
    const password = crypto.randomUUID();
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw created.error;
    const client = createClient(API_URL, PUBLIC_KEY, options);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return new Player(client, data.user.id, data.session.access_token);
  }

  call(name: string, body: unknown): Promise<Reply> {
    return callFunction(name, body, this.token);
  }

  claim(claim: Record<string, unknown>): Promise<Reply> {
    return this.call("claim-reward", { claim });
  }

  async profile() {
    const { data, error } = await this.client.from("profiles").select("*").eq("id", this.id).single();
    if (error) throw error;
    return data;
  }

  async give(change: Record<string, unknown>): Promise<void> {
    const { error } = await admin.from("profiles").update(change).eq("id", this.id);
    if (error) throw error;
  }
}
