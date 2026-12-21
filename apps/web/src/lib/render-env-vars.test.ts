// @vitest-environment node
/**
 * Tests for: render.yaml lists every env var the API needs
 * Contract source: runs/run_20261121_160034/plan.md § Interface Contract → render.yaml env vars
 *                   runs/run_20261202_211025/plan.md § Approach 3e (render.yaml)
 *                   runs/run_20261221_212338/plan.md § Interface Contract → Env var
 *
 * CONTRACT_GAPs: none
 *
 * run_20261202_211025: the three GOOGLE_* vars are listed once each as sync: false.
 * run_20261221_212338: METALS_DEV_API_KEY (the spot price provider key) is listed once as sync: false.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

function renderLines(): string[] {
  return readFileSync(path.join(repoRoot, 'render.yaml'), 'utf8').split(/\r?\n/);
}

function keyLineIndexes(name: string): number[] {
  const re = new RegExp(`^\\s*-\\s*key:\\s*${name}\\s*$`);
  return renderLines().flatMap((line, i) => (re.test(line) ? [i] : []));
}

describe('render.yaml env vars', () => {
  it.each([
    'FRONTEND_URL',
    'EMAIL_FROM',
    'RESEND_API_KEY',
    'CORS_ORIGIN',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_REDIRECT_URI',
    'METALS_DEV_API_KEY',
  ])('lists %s once as sync: false', (name) => {
    const idx = keyLineIndexes(name);
    expect(idx).toHaveLength(1);
    expect(renderLines()[idx[0] + 1]).toMatch(/^\s*sync:\s*false\s*$/);
  });

  it('still generates JWT_SECRET', () => {
    const idx = keyLineIndexes('JWT_SECRET');
    expect(idx).toHaveLength(1);
    expect(renderLines()[idx[0] + 1]).toMatch(/^\s*generateValue:\s*true\s*$/);
  });

  it('still sets TRUST_PROXY_HOPS to 1', () => {
    const idx = keyLineIndexes('TRUST_PROXY_HOPS');
    expect(idx).toHaveLength(1);
    expect(renderLines()[idx[0] + 1]).toMatch(/^\s*value:\s*['"]?1['"]?\s*$/);
  });
});
