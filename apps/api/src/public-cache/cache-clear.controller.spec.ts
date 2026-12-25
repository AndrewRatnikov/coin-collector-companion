/**
 * Tests for: POST /cache/clear (CacheClearController) and secretsMatch.
 * Covers: off (404) without CACHE_REFRESH_SECRET, 401 for a missing or wrong secret, 204 and a cleared cache for the
 * right one, the rate limit and public metadata, the constant-time comparison, and that the route is left out of
 * the OpenAPI document.
 */

import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import { CacheClearController, secretsMatch } from './cache-clear.controller';
import { publicCacheForTests } from './testing';

const SECRET = 'a-long-random-secret-for-tests';

function controllerWith(secret: string | undefined) {
  const cache = publicCacheForTests({}, { enabled: true });
  const clear = jest.spyOn(cache, 'clear');
  const config = { get: (key: string) => (key === 'CACHE_REFRESH_SECRET' ? secret : undefined) } as unknown as ConfigService;
  return { controller: new CacheClearController(cache, config), clear };
}

describe('secretsMatch', () => {
  it('matches equal secrets only', () => {
    expect(secretsMatch(SECRET, SECRET)).toBe(true);
    expect(secretsMatch(`${SECRET}x`, SECRET)).toBe(false);
    expect(secretsMatch('', SECRET)).toBe(false);
    expect(secretsMatch('short', SECRET)).toBe(false);
  });
});

describe('CacheClearController', () => {
  it.each([undefined, '', '   '])('is off (404) when CACHE_REFRESH_SECRET is %p, whatever is sent', (secret) => {
    const { controller, clear } = controllerWith(secret);
    expect(() => controller.clear(`Bearer ${SECRET}`)).toThrow(NotFoundException);
    expect(() => controller.clear(undefined)).toThrow(NotFoundException);
    expect(clear).not.toHaveBeenCalled();
  });

  it.each([undefined, '', SECRET, `Basic ${SECRET}`, 'Bearer wrong', `Bearer ${SECRET}-and-more`])(
    'answers 401 for the Authorization header %p',
    (header) => {
      const { controller, clear } = controllerWith(SECRET);
      expect(() => controller.clear(header)).toThrow(UnauthorizedException);
      expect(clear).not.toHaveBeenCalled();
    },
  );

  it('clears the cache for the right secret', () => {
    const { controller, clear } = controllerWith(` ${SECRET} `);
    expect(controller.clear(`Bearer ${SECRET}`)).toBeUndefined();
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it('is public (no user token), answers 204 and is limited to 5 calls a minute', () => {
    const reflector = new Reflector();
    const handler = CacheClearController.prototype.clear;
    expect(reflector.get(IS_PUBLIC_KEY, handler)).toBe(true);
    expect(Reflect.getMetadata('__httpCode__', handler)).toBe(204);
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBe(5);
    expect(Reflect.getMetadata('THROTTLER:TTLdefault', handler)).toBe(60_000);
  });

  it('is left out of the OpenAPI document', () => {
    expect(Reflect.getMetadata('swagger/apiExcludeController', CacheClearController)).toEqual([true]);
  });
});
