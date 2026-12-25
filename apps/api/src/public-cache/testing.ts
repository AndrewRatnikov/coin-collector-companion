import type { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_PUBLIC_CACHE_SETTINGS, PublicCacheService } from './public-cache.service';
import type { PublicCacheSettings } from './public-cache.service';

/** A PublicCacheService for specs. Off by default, so a service behaves exactly as without a cache. */
export function publicCacheForTests(
  prisma: unknown,
  settings: Partial<PublicCacheSettings> = {},
): PublicCacheService {
  return new PublicCacheService(prisma as PrismaService, {
    ...DEFAULT_PUBLIC_CACHE_SETTINGS,
    enabled: false,
    ...settings,
  });
}
