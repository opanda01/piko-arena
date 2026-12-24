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

  heartMini: `<svg viewBox="0 0 20 20" class="ic-mini"><path d="M10 17.5C9.5 17.5 2 12.2 2 6.8 2 4 4.2 2 6.8 2c1.5 0 2.6.8 3.2 2 .6-1.2 1.7-2 3.2-2C15.8 2 18 4 18 6.8c0 5.4-7.5 10.7-8 10.7Z" fill="#ef4444"/></svg>`,

  swordMini: `<svg viewBox="0 0 20 20" class="ic-mini"><path d="M15.8 2.5L17.5 4.2L9.2 12.5L7.5 10.8L15.8 2.5Z" fill="#d97706"/><path d="M5.8 9.2L10.8 14.2" stroke="#b45309" stroke-width="2.2" stroke-linecap="round"/><path d="M6.8 13.2L3.5 16.5" stroke="#78350f" stroke-width="2.4" stroke-linecap="round"/></svg>`,

  swords: `<svg viewBox="0 0 24 24" class="ic"><path d="M18.5 3.5L20.5 5.5L9.5 16.5L7.5 14.5L18.5 3.5Z" fill="#ffffff" stroke="#1e1610" stroke-width="1.9" stroke-linejoin="round"/><path d="M5.5 3.5L3.5 5.5L14.5 16.5L16.5 14.5L5.5 3.5Z" fill="#fef08a" stroke="#1e1610" stroke-width="1.9" stroke-linejoin="round"/><path d="M7 17L4 20M17 17L20 20" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/></svg>`,

  coin: `<svg viewBox="0 0 24 24" class="ic ic-coin"><circle cx="12" cy="12" r="10" fill="#facc15" stroke="#1e1610" stroke-width="2.2"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#ca8a04" stroke-width="1.8"/><ellipse cx="9.2" cy="8.5" rx="2.6" ry="1.4" transform="rotate(-25 9.2 8.5)" fill="#fef9c3" opacity="0.85"/></svg>`,

  trophy: `<svg viewBox="0 0 28 28" class="ic ic-trophy"><path d="M6 6H3v4c0 2.6 1.8 4.4 4.2 4.6M22 6h3v4c0 2.6-1.8 4.4-4.2 4.6" fill="none" stroke="#facc15" stroke-width="2.6" stroke-linecap="round"/><path d="M7 4h14v8.5c0 4-3.1 7-7 7s-7-3-7-7V4Z" fill="#facc15" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/><rect x="11.5" y="19" width="5" height="3.5" fill="#d97706" stroke="#1e1610" stroke-width="1.8"/><rect x="8" y="22" width="12" height="3.5" rx="1.5" fill="#f59e0b" stroke="#1e1610" stroke-width="2"/><rect x="9.5" y="6.2" width="3" height="7" rx="1.5" fill="#fef08a" opacity="0.7"/></svg>`,

  shield: `<svg viewBox="0 0 24 24" class="ic"><path d="M12 2.5L4.5 5.5V11.5C4.5 16.4 7.7 20.4 12 22C16.3 20.4 19.5 16.4 19.5 11.5V5.5L12 2.5Z" fill="#38bdf8" stroke="#1e1610" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 5.2V19.2C8.9 17.9 7 15 7 11.5V7.1L12 5.2Z" fill="#bae6fd" opacity="0.45"/></svg>`,

  dice: `<svg viewBox="0 0 28 28" class="ic ic-dice"><rect x="3" y="3" width="22" height="22" rx="6" fill="#ffffff" stroke="#1e1610" stroke-width="2.4"/><circle cx="9.2" cy="9.2" r="2.2" fill="#1e293b"/><circle cx="18.8" cy="9.2" r="2.2" fill="#1e293b"/><circle cx="14" cy="14" r="2.2" fill="#1e293b"/><circle cx="9.2" cy="18.8" r="2.2" fill="#1e293b"/><circle cx="18.8" cy="18.8" r="2.2" fill="#1e293b"/></svg>`,

  refresh: `<svg viewBox="0 0 20 20" class="ic-mini"><path d="M16 10a6 6 0 1 1-1.6-4.1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M15.8 3.2v3.6h-3.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  star: `<svg viewBox="0 0 20 20" class="ic-mini"><path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L10 1.8Z" fill="#fde047" stroke="#1e1610" stroke-width="1.5" stroke-linejoin="round"/></svg>`,

  sparkle: `<svg viewBox="0 0 20 20" class="ic-mini"><path d="M10 1.5L12.2 7.8L18.5 10L12.2 12.2L10 18.5L7.8 12.2L1.5 10L7.8 7.8L10 1.5Z" fill="#facc15" stroke="#1e1610" stroke-width="1.4" stroke-linejoin="round"/></svg>`,

  crown: `<svg viewBox="0 0 24 24" class="ic"><path d="M3 18L4.5 7L9.5 11.5L12 5.5L14.5 11.5L19.5 7L21 18H3Z" fill="#facc15" stroke="#1e1610" stroke-width="2" stroke-linejoin="round"/><rect x="4" y="18" width="16" height="3" rx="1.2" fill="#f59e0b" stroke="#1e1610" stroke-width="1.8"/></svg>`,

  check: `<svg viewBox="0 0 20 20" class="ic-mini"><path d="M4 10.5L8 14.5L16 6" fill="none" stroke="#16a34a" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  bolt: `<svg viewBox="0 0 24 24" class="ic"><path d="M13.2 2L4.5 13.5H11.5L10.4 22L19.5 10.5H12.5L13.2 2Z" fill="#fde047" stroke="#1e1610" stroke-width="2" stroke-linejoin="round"/></svg>`,

  menu: `<svg viewBox="0 0 24 24" class="ic"><path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,

  levelStar: `<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M22 2.500l5.600 6.200 8.200-1.600 1.500 8.300L44 22l-6.700 6.600-1.500 8.300-8.200-1.600L22 41.500l-5.600-6.200-8.200 1.600-1.500-8.300L0 22l6.700-6.600 1.500-8.300 8.200 1.600z" fill="#3f8ae0" stroke="#1b2436" stroke-width="2.400" stroke-linejoin="round"/><path d="M22 8l4.300 4.600 6.100-1.100 1.200 6L38.500 22l-4.900 4.500-1.200 6-6.100-1.100L22 36z" fill="#2f6fc0"/></svg>`,

  settings: `<svg viewBox="0 0 24 24" class="ic"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`,

  soundOn: `<svg viewBox="0 0 24 24" class="ic"><path d="M4 9.5h4.2L13.5 5v14l-5.3-4.5H4V9.5Z" fill="currentColor"/><path d="M16.8 8.6a5 5 0 0 1 0 6.8M19.3 6a8.6 8.6 0 0 1 0 12" fill="none" stroke="#fde047" stroke-width="2.3" stroke-linecap="round"/></svg>`,

  soundOff: `<svg viewBox="0 0 24 24" class="ic"><path d="M4 9.5h4.2L13.5 5v14l-5.3-4.5H4V9.5Z" fill="currentColor" opacity="0.7"/><path d="M16.5 9l5 6M21.5 9l-5 6" stroke="#fca5a5" stroke-width="2.5" stroke-linecap="round"/></svg>`,


  hand: `<svg viewBox="0 0 48 56" class="ic-hand"><path d="M18 30V9a5 5 0 0 1 10 0v15l11 3.4a6 6 0 0 1 4.2 6.6l-1.6 11A9 9 0 0 1 32.700 53H23a10 10 0 0 1-8.200-4.300L5.400 35.400a4.600 4.600 0 0 1 7-5.900L18 34.500Z" fill="#fff" stroke="#1f2b3d" stroke-width="3" stroke-linejoin="round"/></svg>`,

  close: `<svg viewBox="0 0 24 24" class="ic"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,

  trash: `<svg viewBox="0 0 24 24" class="ic"><path d="M5 7h14M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 13a1.5 1.5 0 0 0 1.5 1.4h5A1.5 1.5 0 0 0 16 20l1-13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  fastForward: `<svg viewBox="0 0 24 24" class="ic"><path d="M4 6l7.5 6L4 18V6zm8.5 0L20 12l-7.5 6V6z" fill="currentColor" stroke="#1e1610" stroke-width="1.6" stroke-linejoin="round"/></svg>`,

  scrollLog: `<svg viewBox="0 0 24 24" class="ic"><rect x="5" y="3.5" width="14" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,

  skipEnd: `<svg viewBox="0 0 24 24" class="ic"><path d="M5 6l8.5 6L5 18V6z" fill="currentColor" stroke="#1e1610" stroke-width="1.6" stroke-linejoin="round"/><rect x="16" y="6" width="3" height="12" rx="1" fill="currentColor" stroke="#1e1610" stroke-width="1.4"/></svg>`,

  /* Crisp Monochrome/Duotone Bottom Navigation Tab Symbols (Zero emoji feel) */
  tabBattle: `<svg viewBox="0 0 32 32" class="ic-tab"><g stroke="#1b2436" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 4h5l14 14-4 4L5 9z" fill="#e8eef7"/><path d="M28 4h-5L9 18l4 4L27 9z" fill="#c9d6e8"/><path d="M7 17l8 8-3 3-3-3-3 3-2-2 3-3-3-3z" fill="#f2a93b"/><path d="M25 17l-8 8 3 3 3-3 3 3 2-2-3-3 3-3z" fill="#f2a93b"/></g></svg>`,

  tabHeroes: `<svg viewBox="0 0 32 32" class="ic-tab"><g stroke="#1b2436" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><rect x="3" y="8" width="13" height="18" rx="3" transform="rotate(-10 9 17)" fill="#7fb2ee"/><rect x="16" y="8" width="13" height="18" rx="3" transform="rotate(10 23 17)" fill="#f08a7b"/><rect x="9" y="5" width="14" height="20" rx="3" fill="#fff4d6"/><path d="M16 9l1.700 3.500 3.800.5-2.800 2.700.7 3.800-3.400-1.800-3.400 1.800.7-3.800-2.800-2.700 3.800-.5z" fill="#f7c23c"/></g></svg>`,

  tabStore: `<svg viewBox="0 0 32 32" class="ic-tab"><g stroke="#1b2436" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M6 14h20v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" fill="#fff4d6"/><path d="M13 28v-8h6v8z" fill="#a8743f"/><path d="M5 5h22l2 8a3.700 3.700 0 0 1-6.600 1.500 4 4 0 0 1-6.400 0 4 4 0 0 1-6.400 0A3.700 3.700 0 0 1 3 13z" fill="#ef6a5f"/><path d="M11 5l-1.400 9.500M21 5l1.400 9.500M16 5v10.500" fill="none"/></g></svg>`,

  tabRoad: `<svg viewBox="0 0 32 32" class="ic-tab"><g stroke="#1b2436" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 9l8-3 10 3 8-3v18l-8 3-10-3-8 3z" fill="#9ed07a"/><path d="M11 6v18M21 9v18" fill="none"/><path d="M6 21c4-1 3-6 8-6s4 5 9 3" fill="none" stroke="#fff4d6" stroke-width="3"/><path d="M22 4v11" fill="none"/><path d="M22 4l7 2.500-7 3z" fill="#ef6a5f"/></g></svg>`,

  tabLeague: `<svg viewBox="0 0 32 32" class="ic-tab"><g stroke="#1b2436" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M9 7H4c0 5 2 8 6 8.500M23 7h5c0 5-2 8-6 8.500" fill="none"/><path d="M8 4h16v8c0 5-3.500 8-8 8s-8-3-8-8z" fill="#f7c23c"/><path d="M14 20h4v4h-4z" fill="#e0a020"/><path d="M9 24h14v4H9z" fill="#c98b22"/></g></svg>`,

  /* Crisp Custom Vector Battle Emote Icons (Replaces raw OS emojis) */
  emoteWave: `<svg viewBox="0 0 28 28" class="ic-emote"><path d="M8.5 14.5V7.8a1.5 1.5 0 0 1 3 0V12M11.5 12V6.2a1.5 1.5 0 0 1 3 0V12M14.5 12V7.2a1.5 1.5 0 0 1 3 0V13M17.5 13V9.6a1.5 1.5 0 0 1 3 0v6.2c0 4.4-3.1 7.7-7.2 7.7-3.6 0-6.2-2.2-7.5-5.6l-1.4-3.6a1.6 1.6 0 0 1 2.9-1.3l1.2 2" fill="#fbbf24" stroke="#1e1610" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.2 7.5c.8-1.4 2-2.4 3.4-3" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/></svg>`,

  emoteClap: `<svg viewBox="0 0 28 28" class="ic-emote"><path d="M14 4l1.9 4.5 4.9.5-3.7 3.2 1.1 4.8L14 14.5 9.8 17l1.1-4.8-3.7-3.2 4.9-.5L14 4Z" fill="#fde047" stroke="#1e1610" stroke-width="2.1" stroke-linejoin="round"/><path d="M6 21.5h16M8.5 24.5h11" stroke="#16a34a" stroke-width="2.4" stroke-linecap="round"/></svg>`,

  emoteSmile: `<svg viewBox="0 0 28 28" class="ic-emote"><circle cx="14" cy="14" r="10.5" fill="#fde047" stroke="#1e1610" stroke-width="2.2"/><path d="M9.5 11.5c.7-1.1 1.7-1.1 2.4 0M16.1 11.5c.7-1.1 1.7-1.1 2.4 0" fill="none" stroke="#1e1610" stroke-width="2.2" stroke-linecap="round"/><path d="M9.2 15.8c1.1 2.8 3 4.2 4.8 4.2s3.7-1.4 4.8-4.2H9.2Z" fill="#ef4444" stroke="#1e1610" stroke-width="1.8" stroke-linejoin="round"/></svg>`,

  emoteFire: `<svg viewBox="0 0 28 28" class="ic-emote"><path d="M14.6 3.5c.6 3.7-1.8 5.6-3.1 7.3-.9 1.2-1.2 2.4-1.2 3.5 0-1.2-1-2.5-1.9-3.1-1.6 1.8-2.6 4.1-2.6 6.5 0 4.5 3.6 7.8 8.2 7.8s8.2-3.3 8.2-7.8c0-5-3.4-9.8-7.6-14.2Z" fill="#f97316" stroke="#1e1610" stroke-width="2.1" stroke-linejoin="round"/><path d="M14 23.2c-2.2 0-3.8-1.5-3.8-3.6 0-1.8 1.2-3.3 3.4-5.2 1.8 1.8 4.2 3.2 4.2 5.2 0 2.1-1.6 3.6-3.8 3.6Z" fill="#fde047"/></svg>`,

  fox: `<svg viewBox="0 0 28 28" class="ic-fox"><circle cx="14" cy="14" r="12.5" fill="#fef3c7" stroke="#1e1610" stroke-width="2"/><path d="M7 12L9 5.5L13 10.5M21 12L19 5.5L15 10.5" fill="#f97316" stroke="#1e1610" stroke-width="1.6" stroke-linejoin="round"/><circle cx="14" cy="15" r="7.5" fill="#f97316"/><ellipse cx="14" cy="18" rx="5.5" ry="3.4" fill="#fffbeb"/><circle cx="11.5" cy="14" r="1.3" fill="#1e1610"/><circle cx="16.5" cy="14" r="1.3" fill="#1e1610"/><circle cx="14" cy="16.8" r="1.5" fill="#1e1610"/></svg>`,

  chest: `<svg viewBox="0 0 64 56" class="ic-chest"><rect x="6" y="18" width="52" height="32" rx="7" fill="var(--chest-body, #b45309)" stroke="#1e1610" stroke-width="3.5"/><path d="M8 22C8 11 16 6 32 6C48 6 56 11 56 22Z" fill="var(--chest-lid, #d97706)" stroke="#1e1610" stroke-width="3.5"/><rect x="6" y="21" width="52" height="7" fill="var(--chest-trim, #facc15)" stroke="#1e1610" stroke-width="3"/><rect x="26" y="18" width="12" height="15" rx="3.5" fill="#fde047" stroke="#1e1610" stroke-width="3"/><circle cx="32" cy="25.5" r="2.4" fill="#1e1610"/><ellipse cx="20" cy="13" rx="6" ry="2.5" fill="#ffffff" opacity="0.45"/></svg>`,

  pikoBox: `<svg viewBox="0 0 96 96" class="ic-box"><g stroke="#1b2436" stroke-width="4" stroke-linejoin="round"><path d="M10 36l38-16 38 16v38L48 92 10 74z" fill="var(--reveal, #8fb3d9)"/><path d="M48 52l38-16v38L48 92z" fill="#000" fill-opacity="0.22" stroke="none"/><path d="M10 36l38 16 38-16M48 52v40" fill="none"/><path d="M4 28l44-19 44 19-44 19z" fill="var(--reveal, #8fb3d9)"/><path d="M4 28l44-19 44 19-44 19z" fill="#fff" fill-opacity="0.3" stroke="none"/><path d="M4 28v10l44 19 44-19V28L48 47z" fill="var(--reveal, #8fb3d9)"/></g><path d="M29 62l3.500 6 6.500 2-4.500 4.500.5 7-6-3-6-3 .5-6L19 63.500l6.500.5z" fill="#fff6d8" stroke="#1b2436" stroke-width="3" stroke-linejoin="round"/></svg>`,

  scroll: `<svg viewBox="0 0 48 48" class="ic-scroll"><g stroke="#1b2436" stroke-width="3" stroke-linejoin="round"><path d="M12 8h26v30a5 5 0 0 1-5 5H12z" fill="#fff1cf"/><path d="M12 8a5 5 0 0 0-5 5v4h5z" fill="#d9b877"/><path d="M14 43h19a5 5 0 0 1-5-5v-2H8v2a5 5 0 0 0 6 5z" fill="#e8cd93"/></g><path d="M17 17l2.500 2.500 4.500-5M17 27l2.500 2.500 4.500-5" fill="none" stroke="#2b9450" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/><path d="M28 17h5M28 27h5" stroke="#8a6a3a" stroke-width="3" stroke-linecap="round"/></svg>`,

  chestOpen: `<svg viewBox="0 0 64 62" class="ic-chest ic-chest-open"><path d="M10 26L4 8C14 2 50 2 60 8L54 26Z" fill="var(--chest-lid, #d97706)" stroke="#1e1610" stroke-width="3.2" stroke-linejoin="round"/><path d="M8 23H56V30H8Z" fill="#451a03" stroke="#1e1610" stroke-width="2.5"/><ellipse cx="32" cy="28" rx="22" ry="9" fill="#fde047" opacity="0.92"/><circle cx="22" cy="26" r="5" fill="#facc15" stroke="#1e1610" stroke-width="2"/><circle cx="32" cy="23" r="5.5" fill="#fef08a" stroke="#1e1610" stroke-width="2"/><circle cx="42" cy="26" r="5" fill="#facc15" stroke="#1e1610" stroke-width="2"/><circle cx="27" cy="29" r="4.5" fill="#f59e0b" stroke="#1e1610" stroke-width="2"/><circle cx="37" cy="29" r="4.5" fill="#f59e0b" stroke="#1e1610" stroke-width="2"/><rect x="6" y="30" width="52" height="27" rx="7" fill="var(--chest-body, #b45309)" stroke="#1e1610" stroke-width="3.5"/><rect x="6" y="30" width="52" height="6" fill="var(--chest-trim, #facc15)" stroke="#1e1610" stroke-width="2.8"/><rect x="26" y="29" width="12" height="12" rx="3" fill="#fde047" stroke="#1e1610" stroke-width="2.8"/><circle cx="32" cy="35" r="2" fill="#1e1610"/></svg>`,

  google: `<svg viewBox="0 0 24 24" class="ic"><path d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.4-1.69 4.1-5.27 4.1-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 3.9 14.68 3 12.17 3 7.1 3 3 7.1 3 12.17s4.1 9.17 9.17 9.17c5.29 0 8.8-3.72 8.8-8.95 0-.6-.06-1.06-.14-1.29Z" fill="currentColor"/></svg>`,

  apple: `<svg viewBox="0 0 24 24" class="ic"><path d="M16.37 12.56c-.02-2.18 1.78-3.24 1.86-3.29-1.02-1.49-2.6-1.69-3.16-1.72-1.33-.14-2.62.79-3.3.79-.69 0-1.74-.77-2.87-.75-1.47.02-2.83.86-3.58 2.18-1.54 2.66-.39 6.6 1.09 8.76.73 1.06 1.6 2.24 2.75 2.2 1.11-.04 1.53-.71 2.87-.71 1.33 0 1.72.71 2.88.69 1.19-.02 1.94-1.07 2.66-2.13.85-1.23 1.2-2.43 1.21-2.49-.03-.01-2.38-.92-2.41-3.53ZM14.2 6.13c.6-.74 1.01-1.76.9-2.78-.87.04-1.93.58-2.55 1.31-.55.64-1.04 1.68-.91 2.67.97.08 1.96-.49 2.56-1.2Z" fill="currentColor"/></svg>`,

  cloud: `<svg viewBox="0 0 24 24" class="ic"><path d="M7.5 18.5h9.2a4.3 4.3 0 0 0 .5-8.57A5.8 5.8 0 0 0 6 11.4 3.6 3.6 0 0 0 7.5 18.5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`,

  lock: `<svg viewBox="0 0 24 24" class="ic"><rect x="5" y="10.5" width="14" height="10" rx="2.8" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2.2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,

  home: `<svg viewBox="0 0 24 24" class="ic"><path d="M3.5 11.2L12 4l8.5 7.2V20a1.5 1.5 0 0 1-1.5 1.5h-4.5v-5.5h-5v5.5H5A1.5 1.5 0 0 1 3.5 20v-8.8Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/></svg>`,

  chevronLeft: `<svg viewBox="0 0 24 24" class="ic"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  chevronRight: `<svg viewBox="0 0 24 24" class="ic"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,

  globe: `<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="2.1"/><ellipse cx="12" cy="12" rx="4.2" ry="9" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M3.5 9.2h17M3.5 14.8h17" stroke="currentColor" stroke-width="1.8"/></svg>`,

  rotate: `<svg viewBox="0 0 24 24" class="ic-mini"><path d="M4 12a8 8 0 0 1 13.7-5.6M20 12a8 8 0 0 1-13.7 5.6" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><path d="M18 3.5v3.5h-3.5M6 20.5V17h3.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
} as const;

export function getEmoteIcon(emoteId: string): string {
  if (emoteId === "emote_wave") return ICONS.emoteWave;
  if (emoteId === "emote_clap") return ICONS.emoteClap;
  if (emoteId === "emote_smile") return ICONS.emoteSmile;
  return ICONS.emoteFire;
}
