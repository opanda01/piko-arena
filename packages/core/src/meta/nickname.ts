import { DeterministicRng } from "../util/rng.js";

const ADJECTIVES_TR = [
  "Cesur",
  "Minik",
  "Hizli",
  "Sakin",
  "Parlak",
  "Neseli",
  "Ucan",
  "Zeki",
  "Yildiz",
  "Bulut",
  "Kivilcim",
  "Mavi",
  "Altin",
  "Ruzgar",
  "Firtina",
  "Gunes",
  "Sihirli",
  "Kozmik",
] as const;

const ANIMALS_TR = [
  "Tilki",
  "Ejder",
  "Penguen",
  "Baykus",
  "Kirpi",
  "Kedi",
  "Tavsan",
  "Panda",
  "Kurt",
  "Sincap",
  "Sahin",
  "Aslan",
  "Kurbaga",
  "Fok",
  "Ayicik",
  "Kartal",
] as const;

const ADJECTIVES_EN = [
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
] as const;

const ANIMALS_EN = [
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
] as const;

/**
 * Child-safe COPPA/GDPR-K compliant random nickname generator.
 * Produces fun Adjective + Animal + 2-digit number combos with zero free-text moderation risk.
 */
export function generateSafeNickname(seed: number, locale: "tr" | "en" = "tr"): string {
  const rng = new DeterministicRng(seed);
  const adjs = locale === "en" ? ADJECTIVES_EN : ADJECTIVES_TR;
  const animals = locale === "en" ? ANIMALS_EN : ANIMALS_TR;
  const adj = rng.pick(adjs);
  const animal = rng.pick(animals);
  const num = rng.nextRange(10, 99);
  return `${adj}${animal}${num}`;
}
