// @vitest-environment node
/**
 * Tests for: Google sign-in configuration guards (exact pin, lockfile entry, env examples)
 * Contract source: plan.md § Interface Contract → Config guard test
 * Covers criteria: #10 (pinned library), #15 (env examples)
 *
 * CONTRACT_GAP: none.
 *
 * Reads files with fs only (like render-env-vars.test.ts); no network.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

function read(relative: string): string {
  return readFileSync(path.join(repoRoot, relative), 'utf8');
}

describe('google-auth-library pin', () => {
  it('is an exact version in apps/api dependencies, not a range', () => {
    const pkg = JSON.parse(read('apps/api/package.json')) as {
      dependencies: Record<string, string>;
      devDependencies?: Record<string, string>;
    };

    expect(pkg.dependencies['google-auth-library']).toBe('11.3.4');
    expect(pkg.dependencies['google-auth-library']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.devDependencies?.['google-auth-library']).toBeUndefined();
  });

  it('has a matching package entry in pnpm-lock.yaml', () => {
    expect(read('pnpm-lock.yaml')).toMatch(/^ {2}google-auth-library@11\.3\.4:/m);
  });
});

describe('env examples', () => {
  it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'])(
    'apps/api/.env.example lists %s',
    (name) => {
      expect(read('apps/api/.env.example')).toMatch(new RegExp(`^#?\\s*${name}=`, 'm'));
    },
  );

  it('apps/web/.env.example lists NEXT_PUBLIC_GOOGLE_LOGIN', () => {
    expect(read('apps/web/.env.example')).toMatch(/^#?\s*NEXT_PUBLIC_GOOGLE_LOGIN=/m);
  });
});
