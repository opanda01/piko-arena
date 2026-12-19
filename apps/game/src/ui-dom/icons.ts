import type { UnitRole } from "@piko-arena/core";

export interface RoleMeta {
  color: string;
  dark: string;
  light: string;
  bg: string;
}

export const ROLE_META: Record<UnitRole, RoleMeta> = {
  Tank: { color: "#3b82f6", dark: "#1d4ed8", light: "#93c5fd", bg: "#dbeafe" },
  Menzilli: { color: "#10b981", dark: "#047857", light: "#6ee7b7", bg: "#d1fae5" },
  Buyucu: { color: "#f97316", dark: "#c2410c", light: "#fdba74", bg: "#ffedd5" },
  Destek: { color: "#22c55e", dark: "#15803d", light: "#86efac", bg: "#dcfce7" },
  Suikastci: { color: "#a855f7", dark: "#7e22ce", light: "#d8b4fe", bg: "#f3e8ff" },
};

export function getRoleMeta(role: UnitRole): RoleMeta {
  return ROLE_META[role] ?? ROLE_META.Tank;
}

export const ICONS = {
  heartFull: `<svg viewBox="0 0 28 26" class="ic ic-heart"><path d="M14 23.6C13.4 23.6 2 16 2 8.4 2 4.3 5.1 1.5 8.8 1.5c2.2 0 4.1 1.1 5.2 2.8 1.1-1.7 3-2.8 5.2-2.8 3.7 0 6.8 2.8 6.8 6.9 0 7.6-11.4 15.2-12 15.2Z" fill="#ef4444" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="8.5" cy="7" rx="2.6" ry="1.5" transform="rotate(-24 8.5 7)" fill="#ffffff" opacity="0.65"/></svg>`,

  heartEmpty: `<svg viewBox="0 0 28 26" class="ic ic-heart empty"><path d="M14 23.6C13.4 23.6 2 16 2 8.4 2 4.3 5.1 1.5 8.8 1.5c2.2 0 4.1 1.1 5.2 2.8 1.1-1.7 3-2.8 5.2-2.8 3.7 0 6.8 2.8 6.8 6.9 0 7.6-11.4 15.2-12 15.2Z" fill="#4b3f39" stroke="#1e1610" stroke-width="2.4" stroke-linejoin="round"/></svg>`,

  coin: `<svg viewBox="0 0 24 24" class="ic ic-coin"><circle cx="12" cy="12" r="10" fill="#facc15" stroke="#1e1610" stroke-width="2.2"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#ca8a04" stroke-width="1.8"/><ellipse cx="9.2" cy="8.5" rx="2.6" ry="1.4" transform="rotate(-25 9.2 8.5)" fill="#fef9c3" opacity="0.85"/></svg>`,

  trophy: `<svg viewBox="0 0 28 28" class="ic ic-trophy"><path d="M6 6H3v4c0 2.6 1.8 4.4 4.2 4.6M22 6h3v4c0 2.6-1.8 4.4-4.2 4.6" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linecap="round"/><path d="M7 4h14v8.5c0 4-3.1 7-7 7s-7-3-7-7V4Z" fill="#facc15" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/><rect x="11.5" y="19" width="5" height="3.5" fill="#d97706" stroke="#1e1610" stroke-width="1.8"/><rect x="8" y="22" width="12" height="3.5" rx="1.5" fill="#f59e0b" stroke="#1e1610" stroke-width="2"/><rect x="9.5" y="6.2" width="3" height="7" rx="1.5" fill="#fef08a" opacity="0.7"/></svg>`,

  sword: `<svg viewBox="0 0 24 24" class="ic"><path d="M18.5 3.5L20.5 5.5L10.5 15.5L8.5 13.5L18.5 3.5Z" fill="#e2e8f0" stroke="#1e1610" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 11.5L12.5 17.5" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/><path d="M7.5 16.5L4.5 19.5" stroke="#92400e" stroke-width="3" stroke-linecap="round"/></svg>`,

  shield: `<svg viewBox="0 0 24 24" class="ic"><path d="M12 2.5L4.5 5.5V11.5C4.5 16.4 7.7 20.4 12 22C16.3 20.4 19.5 16.4 19.5 11.5V5.5L12 2.5Z" fill="#38bdf8" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 5.2V19.2C8.9 17.9 7 15 7 11.5V7.1L12 5.2Z" fill="#bae6fd" opacity="0.45"/></svg>`,

  dice: `<svg viewBox="0 0 28 28" class="ic ic-dice"><rect x="3" y="3" width="22" height="22" rx="6" fill="#ffffff" stroke="#1e1610" stroke-width="2.4"/><circle cx="9.2" cy="9.2" r="2.2" fill="#1e293b"/><circle cx="18.8" cy="9.2" r="2.2" fill="#1e293b"/><circle cx="14" cy="14" r="2.2" fill="#1e293b"/><circle cx="9.2" cy="18.8" r="2.2" fill="#1e293b"/><circle cx="18.8" cy="18.8" r="2.2" fill="#1e293b"/></svg>`,

  settings: `<svg viewBox="0 0 24 24" class="ic"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`,

  soundOn: `<svg viewBox="0 0 24 24" class="ic"><path d="M4 9.5h4.2L13.5 5v14l-5.3-4.5H4V9.5Z" fill="currentColor"/><path d="M16.8 8.6a5 5 0 0 1 0 6.8M19.3 6a8.6 8.6 0 0 1 0 12" fill="none" stroke="#fde047" stroke-width="2.3" stroke-linecap="round"/></svg>`,

  soundOff: `<svg viewBox="0 0 24 24" class="ic"><path d="M4 9.5h4.2L13.5 5v14l-5.3-4.5H4V9.5Z" fill="currentColor" opacity="0.7"/><path d="M16.5 9l5 6M21.5 9l-5 6" stroke="#fca5a5" stroke-width="2.5" stroke-linecap="round"/></svg>`,

  menu: `<svg viewBox="0 0 24 24" class="ic"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`,

  close: `<svg viewBox="0 0 24 24" class="ic"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,

  tabBattle: `<svg viewBox="0 0 26 26" class="ic-tab"><path d="M19.5 4.5L21.5 6.5L10.5 17.5L8.5 15.5L19.5 4.5Z" fill="#fde047" stroke="#1e1610" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 4.5L4.5 6.5L15.5 17.5L17.5 15.5L6.5 4.5Z" fill="#e2e8f0" stroke="#1e1610" stroke-width="2" stroke-linejoin="round"/><path d="M7.5 18.5L4.5 21.5M18.5 18.5L21.5 21.5" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/></svg>`,

  tabHeroes: `<svg viewBox="0 0 26 26" class="ic-tab"><path d="M13 3L5 6.5V12.5C5 17.8 8.4 21.8 13 23.5C17.6 21.8 21 17.8 21 12.5V6.5L13 3Z" fill="#38bdf8" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/><path d="M13 8.5l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5L13 8.5Z" fill="#fef08a" stroke="#1e1610" stroke-width="1.3" stroke-linejoin="round"/></svg>`,

  tabThemes: `<svg viewBox="0 0 26 26" class="ic-tab"><path d="M13 3.5C7.8 3.5 3.5 7.4 3.5 12.2c0 4.6 3.5 8.5 8.2 9.2 1.6.2 2.8-.8 2.8-2.2 0-.9-.5-1.6-.9-2.1-.5-.7-.1-1.6.8-1.6h2.2c3.2 0 5.9-2.4 5.9-5.5C22.5 6.3 18.2 3.5 13 3.5Z" fill="#fb923c" stroke="#1e1610" stroke-width="2.1" stroke-linejoin="round"/><circle cx="8.8" cy="10.2" r="1.7" fill="#ef4444"/><circle cx="13" cy="7.8" r="1.7" fill="#facc15"/><circle cx="17.2" cy="10.2" r="1.7" fill="#22c55e"/><circle cx="9.8" cy="14.8" r="1.7" fill="#38bdf8"/></svg>`,

  tabLeague: `<svg viewBox="0 0 26 26" class="ic-tab"><path d="M6 6H3.5v3.5c0 2.3 1.6 4 3.8 4.2M20 6h2.5v3.5c0 2.3-1.6 4-3.8 4.2" fill="none" stroke="#facc15" stroke-width="2.4" stroke-linecap="round"/><path d="M7 4.5h12v7.5c0 3.6-2.7 6.3-6 6.3s-6-2.7-6-6.3V4.5Z" fill="#facc15" stroke="#1e1610" stroke-width="2.1" stroke-linejoin="round"/><rect x="10.8" y="18" width="4.4" height="3" fill="#d97706" stroke="#1e1610" stroke-width="1.7"/><rect x="8" y="20.6" width="10" height="3" rx="1.4" fill="#f59e0b" stroke="#1e1610" stroke-width="1.9"/></svg>`,

  fox: `<svg viewBox="0 0 28 28" class="ic-fox"><circle cx="14" cy="14" r="12.5" fill="#fef3c7" stroke="#1e1610" stroke-width="2"/><path d="M7 12L9 5.5L13 10.5M21 12L19 5.5L15 10.5" fill="#f97316" stroke="#1e1610" stroke-width="1.6" stroke-linejoin="round"/><circle cx="14" cy="15" r="7.5" fill="#f97316"/><ellipse cx="14" cy="18" rx="5.5" ry="3.4" fill="#fffbeb"/><circle cx="11.5" cy="14" r="1.3" fill="#1e1610"/><circle cx="16.5" cy="14" r="1.3" fill="#1e1610"/><circle cx="14" cy="16.8" r="1.5" fill="#1e1610"/></svg>`,

  chest: `<svg viewBox="0 0 64 56" class="ic-chest"><rect x="6" y="18" width="52" height="32" rx="7" fill="var(--chest-body, #b45309)" stroke="#1e1610" stroke-width="3.5"/><path d="M8 22C8 11 16 6 32 6C48 6 56 11 56 22Z" fill="var(--chest-lid, #d97706)" stroke="#1e1610" stroke-width="3.5"/><rect x="6" y="21" width="52" height="7" fill="var(--chest-trim, #facc15)" stroke="#1e1610" stroke-width="3"/><rect x="26" y="18" width="12" height="15" rx="3.5" fill="#fde047" stroke="#1e1610" stroke-width="3"/><circle cx="32" cy="25.5" r="2.4" fill="#1e1610"/><ellipse cx="20" cy="13" rx="6" ry="2.5" fill="#ffffff" opacity="0.45"/></svg>`,

  trash: `<svg viewBox="0 0 24 24" class="ic"><path d="M5 7h14M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 13a1.5 1.5 0 0 0 1.5 1.4h5A1.5 1.5 0 0 0 16 20l1-13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  bolt: `<svg viewBox="0 0 24 24" class="ic"><path d="M13 2L4.5 13.5H11.5L10.5 22L19.5 10.5H12.5L13 2Z" fill="#fde047" stroke="#1e1610" stroke-width="2" stroke-linejoin="round"/></svg>`,
} as const;
