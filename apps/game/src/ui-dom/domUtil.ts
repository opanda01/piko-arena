export function esc(value: string | number): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function unitAssetUrl(unitId: string): string {
  return `assets/units/${encodeURIComponent(unitId)}.png`;
}

export function emoteUrl(id: string): string {
  return `assets/emotes/${encodeURIComponent(id)}.webp`;
}
