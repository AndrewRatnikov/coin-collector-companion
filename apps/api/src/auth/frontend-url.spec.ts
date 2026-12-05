/**
 * Tests for: resolveFrontendUrl (apps/api/src/auth/frontend-url.ts)
 * Contract source: plan.md § Approach 3a, Interface Contract → Module: frontend-url.ts
 * Covers criterion: #15 (FRONTEND_URL fallback works as for password-reset links)
 *
 * CONTRACT_GAP: none.
 */

import type { ConfigService } from '@nestjs/config';
import { resolveFrontendUrl } from './frontend-url';

function configWith(values: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('resolveFrontendUrl', () => {
  it('uses FRONTEND_URL and trims trailing slashes', () => {
    expect(resolveFrontendUrl(configWith({ FRONTEND_URL: 'https://coins.example.com//' }))).toBe(
      'https://coins.example.com',
    );
  });

  it('prefers FRONTEND_URL over a CORS_ORIGIN list', () => {
    expect(
      resolveFrontendUrl(
        configWith({ FRONTEND_URL: 'https://front.example', CORS_ORIGIN: 'https://one.example,https://two.example' }),
      ),
    ).toBe('https://front.example');
  });

  it('falls back to the first CORS_ORIGIN entry, trimmed and without a trailing slash', () => {
    expect(resolveFrontendUrl(configWith({ CORS_ORIGIN: ' https://one.example/ , https://two.example' }))).toBe(
      'https://one.example',
    );
    expect(resolveFrontendUrl(configWith({ CORS_ORIGIN: 'https://two.example,https://one.example' }))).toBe(
      'https://two.example',
    );
  });

  it('falls back to http://localhost:3000 when neither is set', () => {
    expect(resolveFrontendUrl(configWith({}))).toBe('http://localhost:3000');
  });
});
