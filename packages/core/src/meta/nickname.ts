import { DeterministicRng } from "../util/rng.js";

/** The server names players with a copy of these words, see supabase/migrations/010. */
export const NICKNAME_WORDS = {
  tr: {
    adjectives: [
      "Cesur",
      "Minik",
      "Hızlı",
      "Sakin",
      "Parlak",
      "Neşeli",
      "Uçan",
      "Zeki",
      "Yıldız",
      "Bulut",
      "Kıvılcım",
      "Mavi",
      "Altın",
      "Rüzgar",
      "Fırtına",
      "Güneş",
      "Sihirli",
      "Kozmik",
    ],
    animals: [
      "Tilki",
      "Ejder",
      "Penguen",
      "Baykuş",
      "Kirpi",
      "Kedi",
      "Tavşan",
      "Panda",
      "Kurt",
      "Sincap",
      "Şahin",
      "Aslan",
      "Kurbağa",
      "Fok",
      "Ayıcık",
      "Kartal",
    ],
  },
  en: {
    adjectives: [
      "Brave",
      "Tiny",
      "Swift",
      "Sunny",
      "Bright",
      "Happy",
      "Flying",
      "Clever",
      "Starry",
      "Cloud",
      "Spark",
      "Azure",
      "Golden",
      "Breezy",
      "Storm",
      "Magic",
      "Cosmic",
    ],
    animals: [
      "Fox",
      "Dragon",
      "Penguin",
      "Owl",
      "Hedgehog",
      "Cat",
      "Bunny",
      "Panda",
      "Wolf",
      "Squirrel",
      "Falcon",
      "Lion",
      "Frog",
      "Seal",
      "Bear",
      "Eagle",
    ],
  },
} as const;

/**
 * Child-safe COPPA/GDPR-K compliant random nickname generator.
 * Produces fun Adjective + Animal + 2-digit number combos with zero free-text moderation risk.
 */
export function generateSafeNickname(seed: number, locale: "tr" | "en" = "tr"): string {
  const rng = new DeterministicRng(seed);
  const { adjectives, animals } = NICKNAME_WORDS[locale];
  return `${rng.pick(adjectives)}${rng.pick(animals)}${rng.nextRange(10, 99)}`;
}
