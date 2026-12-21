// Silver and gold content of a catalog coin, for its melt value. Pure functions: the material
// text and weight give the content where they can, and the override table below holds the known
// US issues. Sources for the table are listed in ../README.md.

export const GRAMS_PER_TROY_OUNCE = 31.1034768;

export interface MetalFields {
  metal: 'silver' | 'gold' | 'none';
  purity: number | null;
  pureMetalOzt: number | null;
}

export const NO_METAL: MetalFields = { metal: 'none', purity: null, pureMetalOzt: null };

export interface MetalSource {
  country: string;
  denomination: string;
  name: string;
  year: number;
  material: string | null;
  weightG: number | null;
}

type ParsedMetal = 'silver' | 'gold';

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/**
 * Reads "Silver (90% silver, 10% copper)" as silver 0.9. Anything unclear gives null: plated
 * coins, a metal without a percentage, or two percentages for the same metal (clad layers).
 */
export function parseMaterial(material: string | null): { metal: ParsedMetal; purity: number } | null {
  if (!material) return null;
  const text = material.trim().toLowerCase();
  if (text.includes('plated')) return null;

  const percentages: Record<ParsedMetal, number[]> = { silver: [], gold: [] };
  for (const [, percentage, metal] of text.matchAll(/(\d+(?:\.\d+)?)\s*%\s*(silver|gold)\b/g)) {
    percentages[metal as ParsedMetal].push(Number(percentage));
  }

  let metal: ParsedMetal;
  if (percentages.silver.length > 0 && percentages.gold.length > 0) {
    // Both metals: the text has to name the main one first.
    const first = /^(silver|gold)\b/.exec(text);
    if (!first) return null;
    metal = first[1] as ParsedMetal;
  } else {
    metal = percentages.gold.length > 0 ? 'gold' : 'silver';
  }

  if (percentages[metal].length !== 1) return null;
  const purity = round4(percentages[metal][0] / 100);
  return purity > 0 && purity <= 1 ? { metal, purity } : null;
}

/** Pure metal in troy ounces, rounded to 4 decimals. */
export function pureWeightOzt(weightG: number, purity: number): number {
  return round4((weightG * purity) / GRAMS_PER_TROY_OUNCE);
}

interface MetalOverride {
  denomination: string;
  fromYear: number;
  toYear: number;
  /** An extra condition on top of the denomination and years. */
  applies?: (coin: MetalSource) => boolean;
  purity: number;
  pureMetalOzt: number;
}

function isWartimeAlloy(coin: MetalSource): boolean {
  const parsed = parseMaterial(coin.material);
  return parsed?.metal === 'silver' && parsed.purity === 0.35;
}

// All silver, country USA, checked in this order. 1874 is the lower bound because these weights
// date from the Coinage Act of 1873; earlier coins are slightly lighter and use their own weight.
const US_SILVER_OVERRIDES: MetalOverride[] = [
  { denomination: 'Dime', fromYear: 1874, toYear: 1964, purity: 0.9, pureMetalOzt: 0.0723 },
  { denomination: 'Quarter', fromYear: 1874, toYear: 1964, purity: 0.9, pureMetalOzt: 0.1808 },
  { denomination: 'Half Dollar', fromYear: 1874, toYear: 1964, purity: 0.9, pureMetalOzt: 0.3617 },
  // Kennedy halves, 40% silver.
  { denomination: 'Half Dollar', fromYear: 1965, toYear: 1970, purity: 0.4, pureMetalOzt: 0.1479 },
  // War nickels. 1942 was struck in both alloys, so the material decides.
  {
    denomination: 'Nickel',
    fromYear: 1942,
    toYear: 1945,
    applies: isWartimeAlloy,
    purity: 0.35,
    pureMetalOzt: 0.0563,
  },
  // Morgan and Peace: the statutory 412.5 grains x 0.9 = 0.77344 ozt. Deriving it from the
  // rounded 26.73 g would give 0.7735.
  {
    denomination: 'Dollar',
    fromYear: 1878,
    toYear: 1935,
    applies: (coin) => /\b(?:Morgan|Peace)\b/.test(coin.name),
    purity: 0.9,
    pureMetalOzt: 0.7734,
  },
];

/** The known content of a US silver issue, whatever its material text or weight says. */
export function findMetalOverride(coin: MetalSource): MetalFields | null {
  if (coin.country !== 'USA') return null;
  const match = US_SILVER_OVERRIDES.find(
    (rule) =>
      rule.denomination === coin.denomination &&
      coin.year >= rule.fromYear &&
      coin.year <= rule.toYear &&
      (rule.applies === undefined || rule.applies(coin)),
  );
  return match ? { metal: 'silver', purity: match.purity, pureMetalOzt: match.pureMetalOzt } : null;
}

/** Override first, then the material text with the coin's weight, else no precious metal. */
export function toMetalFields(coin: MetalSource): MetalFields {
  const override = findMetalOverride(coin);
  if (override) return override;

  const parsed = parseMaterial(coin.material);
  if (!parsed || coin.weightG === null || !(coin.weightG > 0)) return { ...NO_METAL };
  return { ...parsed, pureMetalOzt: pureWeightOzt(coin.weightG, parsed.purity) };
}
