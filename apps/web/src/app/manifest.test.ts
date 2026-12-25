// @vitest-environment node
/**
 * Tests for: app/manifest.ts and the icons
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → Manifest, Approach 6
 * Covers criteria: #4, #5 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, '../../public');

function pngInfo(file: string) {
  const bytes = readFileSync(path.join(publicDir, file));
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colorType: bytes[25] };
}

describe('web manifest', () => {
  it('has the app identity and the light theme colours', () => {
    expect(manifest()).toMatchObject({
      id: '/',
      start_url: '/',
      scope: '/',
      name: 'Coin Collector Companion',
      short_name: 'Coin Companion',
      display: 'standalone',
      theme_color: '#f3f2f2',
      background_color: '#f3f2f2',
    });
  });

  it('lists the three PNG icons, only the third maskable', () => {
    const icons = manifest().icons ?? [];

    expect(icons.map((i) => [i.src, i.sizes, i.type])).toEqual([
      ['/icons/icon-192.png', '192x192', 'image/png'],
      ['/icons/icon-512.png', '512x512', 'image/png'],
      ['/icons/icon-maskable-512.png', '512x512', 'image/png'],
    ]);
    expect(icons.map((i) => i.purpose === 'maskable')).toEqual([false, false, true]);
  });

  it.each([
    ['icons/icon-192.png', 192],
    ['icons/icon-512.png', 512],
    ['icons/icon-maskable-512.png', 512],
  ])('%s is a %i pixel square', (file, size) => {
    expect(pngInfo(file)).toMatchObject({ width: size, height: size });
  });

  it('gives the maskable icon an opaque background (no alpha channel)', () => {
    expect([4, 6]).not.toContain(pngInfo('icons/icon-maskable-512.png').colorType);
  });

  it('keeps apple-icon.png', () => {
    expect(existsSync(path.join(here, 'apple-icon.png'))).toBe(true);
  });
});
