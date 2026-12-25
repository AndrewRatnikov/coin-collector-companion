// @vitest-environment node
/**
 * Tests for: iPhone safe areas (source checks; jsdom computes no layout)
 * Contract source: runs/run_20261225_144813/plan.md § Approach 7
 * Covers criteria: #7 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(path.resolve(here, '..', file), 'utf8');
const css = read('app/globals.css');

describe('globals.css', () => {
  it.each(['top', 'right', 'bottom', 'left'])('defines --safe-%s from the inset, 0 elsewhere', (side) => {
    expect(css).toMatch(new RegExp(`--safe-${side}:\\s*env\\(safe-area-inset-${side},\\s*0px\\);`));
  });

  it('pads scroll targets below the top inset and the body at the sides', () => {
    expect(css).toMatch(/scroll-padding-top:\s*var\(--safe-top\)/);
    expect(css).toContain('var(--safe-left)');
    expect(css).toContain('var(--safe-right)');
  });

  it('lifts Quick add by the bottom inset, with the coin bar rule after the base rule', () => {
    const base = css.search(/--quick-add-lift:\s*var\(--safe-bottom\)/);
    const bar = css.search(/--quick-add-lift:\s*calc\(72px \+ var\(--safe-bottom\)\)/);

    expect(base).toBeGreaterThan(-1);
    expect(bar).toBeGreaterThan(base);
  });
});

describe('root layout', () => {
  it('sets viewport-fit=cover', () => {
    expect(read('app/layout.tsx')).toMatch(/viewportFit:\s*'cover'/);
  });
});

describe('elements at a screen edge', () => {
  it.each([
    ['components/layout/site-nav.tsx', ['pt-[var(--safe-top)]']],
    ['components/layout/mobile-tab-bar.tsx', ['var(--safe-bottom)', 'var(--safe-left)', 'var(--safe-right)']],
    ['components/layout/site-footer.tsx', ['var(--safe-bottom)']],
    ['components/quick-add/quick-add-entry.tsx', ['var(--safe-right)']],
    ['components/collection-import/import-selection-bar.tsx', ['var(--safe-bottom)']],
    ['components/sets/selection-action-bar.tsx', ['var(--safe-bottom)']],
    ['components/ui/sheet.tsx', ['var(--safe-top)', 'var(--safe-right)', 'var(--safe-bottom)']],
    ['components/sets/add-coins-sheet.tsx', ['var(--safe-top)', 'var(--safe-right)', 'var(--safe-bottom)']],
    ['components/sets/add-coins/add-coins-footer.tsx', ['var(--safe-bottom)']],
    ['components/catalog/coin-lightbox.tsx', ['var(--safe-top)', 'var(--safe-bottom)']],
    ['components/ui/confirm-dialog.tsx', ['var(--safe-top)', 'var(--safe-bottom)']],
    ['components/set-new/checklist-preview.tsx', ['var(--safe-top)']],
  ])('%s accounts for the insets', (file, fragments) => {
    const source = read(file);
    for (const fragment of fragments) expect(source).toContain(fragment);
  });

  it('keeps the coin ownership bar above the taller tab bar', () => {
    expect(read('components/catalog/coin-ownership-panel.tsx')).toMatch(
      /calc\(4rem_?\+_?var\(--safe-bottom\)\)/,
    );
  });
});
