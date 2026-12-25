// @vitest-environment node
/**
 * Tests for: next.config.ts headers() for the worker file
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → next.config.ts
 * Covers criteria: #29 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import config from '../../next.config';

describe('next.config.ts headers', () => {
  it('makes the browser check /sw.js for a new version every time, and sets nothing else', async () => {
    if (!config.headers) throw new Error('next.config.ts has no headers()');

    expect(await config.headers()).toEqual([
      {
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
    ]);
  });

  it('keeps the three /relay rewrites', async () => {
    const rewrites = (await config.rewrites?.()) as { source: string }[];

    expect(rewrites.map((r) => r.source)).toEqual(['/relay/static/:path*', '/relay/array/:path*', '/relay/:path*']);
  });
});
