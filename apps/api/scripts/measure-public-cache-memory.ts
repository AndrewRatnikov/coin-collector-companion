/**
 * Measures how much heap the public cache can take at its limits (ADR
 * 2026-12-25-public-reads-served-from-api-memory, "Memory"). No database: it fills a snapshot of N
 * approved coins and a response cache up to its size budget with realistic catalog pages, then
 * reports the heap growth.
 *
 *   cd apps/api && node --expose-gc -r ts-node/register/transpile-only scripts/measure-public-cache-memory.ts [coins]
 */
import { MemoryCache } from '../src/public-cache/memory-cache';
import { DEFAULT_PUBLIC_CACHE_SETTINGS } from '../src/public-cache/public-cache.service';

function coin(i: number) {
  return {
    id: `00000000-0000-4000-8000-${i.toString(16).padStart(12, '0')}`,
    country: i % 2 ? 'United States of America' : 'Ukraine',
    denomination: ['Cent', 'Dime', 'Quarter', 'Dollar', '10 Hryvnias'][i % 5],
    year: 1800 + (i % 220),
    mintMark: i % 3 ? 'D' : '',
    variety: i % 7 ? '' : `Variety ${i}`,
    name: `Some Series Name ${i % 40}`,
    obverseImageUrl: `https://images.coincompanion.app/catalog/${i}-obverse-500px.jpg`,
    obverseImageSource: `https://commons.wikimedia.org/wiki/File:Coin_${i}_obverse.jpg`,
    obverseImageLicense: 'CC BY-SA 4.0',
    reverseImageUrl: `https://images.coincompanion.app/catalog/${i}-reverse-500px.jpg`,
    reverseImageSource: `https://commons.wikimedia.org/wiki/File:Coin_${i}_reverse.jpg`,
    reverseImageLicense: 'Public domain',
    obverseImageYear: 1900 + (i % 100),
    obverseImageMintMark: 'P',
    reverseImageYear: 1900 + (i % 100),
    reverseImageMintMark: 'P',
    combinedImageUrl: null,
    combinedImageSource: null,
    combinedImageLicense: null,
    combinedObverseHalf: null,
    defaultSide: 'obverse',
    diameterMm: 24.26,
    weightG: 6.25,
    thicknessMm: 1.75,
    material: '90% silver, 10% copper',
    mintage: 12_345_678 + i,
    metal: 'silver',
    purity: 0.9,
    pureMetalOzt: 0.18084,
    isKeyDate: i % 13 === 0,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date(1_700_000_000_000 + i),
    updatedAt: new Date(1_700_000_000_000 + i),
  };
}

function heapMb(): number {
  (global as unknown as { gc?: () => void }).gc?.();
  return process.memoryUsage().heapUsed / 1024 / 1024;
}

async function main(): Promise<void> {
  if (!(global as unknown as { gc?: unknown }).gc) throw new Error('Run with node --expose-gc');
  const coinCount = Number(process.argv[2] ?? 10_000);
  const settings = DEFAULT_PUBLIC_CACHE_SETTINGS;

  const start = heapMb();
  const pinned = new MemoryCache({ ttlMs: settings.ttlMs, maxEntries: 16 });
  await pinned.get('catalog:approved-coins', ['coins'], async () => new Map(Array.from({ length: coinCount }, (_, i) => [coin(i).id, coin(i)])));
  const afterSnapshot = heapMb();

  const responses = new MemoryCache({
    ttlMs: settings.ttlMs,
    maxEntries: settings.maxEntries,
    maxBytes: settings.maxBytes,
    sizeOf: (value) => JSON.stringify(value).length,
  });
  // Pages of 20 (the default) and 100 (the maximum), each its own objects, until the budget evicts.
  for (let key = 0; key < settings.maxEntries * 2; key++) {
    const limit = key % 4 === 0 ? 100 : 20;
    await responses.get(`catalog:list:${key}`, ['coins'], async () => ({
      items: Array.from({ length: limit }, (_, i) => coin(key * limit + i)),
      page: key,
      limit,
      total: coinCount,
    }));
  }
  const afterResponses = heapMb();
  const stats = responses.stats();

  console.log(`Snapshot of ${coinCount} coins: ${(afterSnapshot - start).toFixed(1)} MB of heap`);
  console.log(
    `Responses at their limit (${stats.entries} entries, ${(stats.bytes / 1024 / 1024).toFixed(1)} MB of JSON): ` +
      `${(afterResponses - afterSnapshot).toFixed(1)} MB of heap`,
  );
  console.log(`Total: ${(afterResponses - start).toFixed(1)} MB`);
}

void main();
