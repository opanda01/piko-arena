import type { SupportedStorage } from "@supabase/supabase-js";

interface CapacitorPreferencesPlugin {
  get(opts: { key: string }): Promise<{ value: string | null }>;
  set(opts: { key: string; value: string }): Promise<void>;
  remove(opts: { key: string }): Promise<void>;
}

interface CapacitorSecureStoragePlugin {
  get(opts: { key: string }): Promise<{ value: string }>;
  set(opts: { key: string; value: string }): Promise<{ value: boolean }>;
  remove(opts: { key: string }): Promise<{ value: boolean }>;
}

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    SecureStoragePlugin?: CapacitorSecureStoragePlugin;
    Preferences?: CapacitorPreferencesPlugin;
  };
}

function getCapacitor(): CapacitorGlobal | undefined {
  return (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
}

/**
 * Platform-aware session storage adapter for Supabase Auth:
 * - iOS / Android (Capacitor): Uses native Keychain / EncryptedSharedPreferences when SecureStoragePlugin
 *   is installed, or Capacitor Preferences (never evicted like WebView localStorage).
 * - Web / PWA: Uses standard window.localStorage.
 *
 * NOTE: Only Auth session tokens live here. Economy & profile progression are strictly server-authoritative.
 */
export function createAuthStorage(): SupportedStorage {
  const cap = getCapacitor();
  const isNative = cap?.isNativePlatform?.() === true;

  if (isNative && cap?.Plugins?.SecureStoragePlugin) {
    const secure = cap.Plugins.SecureStoragePlugin;
    return {
      async getItem(key: string): Promise<string | null> {
        try {
          const res = await secure.get({ key });
          return res.value ?? null;
        } catch {
          return null;
        }
      },
      async setItem(key: string, value: string): Promise<void> {
        try {
          await secure.set({ key, value });
        } catch {
          // Ignore storage write errors
        }
      },
      async removeItem(key: string): Promise<void> {
        try {
          await secure.remove({ key });
        } catch {
          // Ignore removal errors
        }
      },
    };
  }

  if (isNative && cap?.Plugins?.Preferences) {
    const prefs = cap.Plugins.Preferences;
    return {
      async getItem(key: string): Promise<string | null> {
        try {
          const res = await prefs.get({ key });
          return res.value ?? null;
        } catch {
          return null;
        }
      },
      async setItem(key: string, value: string): Promise<void> {
        try {
          await prefs.set({ key, value });
        } catch {
          // Ignore storage write errors
        }
      },
      async removeItem(key: string): Promise<void> {
        try {
          await prefs.remove({ key });
        } catch {
          // Ignore removal errors
        }
      },
    };
  }

  return {
    getItem(key: string): string | null {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // Ignore storage write errors
      }
    },
    removeItem(key: string): void {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore removal errors
      }
    },
  };
}

// Ephemeral sessionStorage helpers for Web OAuth redirect conflict resolution (cleared immediately after flow)
const PENDING_CONFLICT_KEY = "piko_arena_pending_conflict_v1";

export interface PendingConflictContext {
  provider: "google" | "apple";
  phase: "linking" | "signing_in_target";
  anonAccessToken: string;
  anonRefreshToken: string;
  anonUserId: string;
  createdAt: number;
}

export function savePendingConflict(ctx: PendingConflictContext): void {
  try {
    window.sessionStorage.setItem(PENDING_CONFLICT_KEY, JSON.stringify(ctx));
  } catch {
    // Ignore storage errors
  }
}

export function loadPendingConflict(): PendingConflictContext | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_CONFLICT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingConflictContext;
    // Expire stale OAuth redirect state after 10 minutes
    if (Date.now() - parsed.createdAt > 10 * 60 * 1000) {
      clearPendingConflict();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingConflict(): void {
  try {
    window.sessionStorage.removeItem(PENDING_CONFLICT_KEY);
  } catch {
    // Ignore storage errors
  }
}
