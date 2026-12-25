import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Headers,
  HttpCode,
  NotFoundException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator';
import { PublicCacheService } from './public-cache.service';

/**
 * Compares two secrets in constant time. Both sides are hashed first, so neither their content
 * nor their length shows in the timing.
 */
export function secretsMatch(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * POST /cache/clear: drops the public cache, so new catalog data shows at once after the catalog
 * import or seed:canonical. Off (404) unless CACHE_REFRESH_SECRET is set; the caller sends it as
 * `Authorization: Bearer <secret>`. Not a user route, so it's left out of the OpenAPI document.
 */
@ApiExcludeController()
@Controller('cache')
export class CacheClearController {
  constructor(
    private readonly cache: PublicCacheService,
    private readonly config: ConfigService,
  ) {}

  // Five per minute per client IP: an import calls it once.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Public()
  @Post('clear')
  @HttpCode(204)
  clear(@Headers('authorization') authorization: string | undefined): void {
    const secret = this.config.get<string>('CACHE_REFRESH_SECRET')?.trim();
    if (!secret) throw new NotFoundException();

    const match = /^Bearer (.+)$/.exec(authorization ?? '');
    if (!match || !secretsMatch(match[1].trim(), secret)) {
      throw new UnauthorizedException();
    }
    this.cache.clear();
  }
}
