/**
 * Tests for: apps/web/src/app/globals.css + apps/web/src/app/layout.tsx
 * Contract source: runs/run_20260728_071525/plan.md § Interface Contract
 *                   runs/run_20261011_095624/plan.md § Interface Contract → Token: --color-danger
 *                   runs/run_20261017_142658/plan.md § Interface Contract → Tokens (globals.css)
 *                   runs/run_20261206_215505/plan.md § Interface Contract → Stylesheet: globals.css
 * Covers criteria: #1 (from prd.md) — global design tokens applied app-wide; #12 (run_20261011_095624) --color-danger;
 *                  #1, #2, #13, #15 (run_20261017_142658) danger/metal tokens, lining numerals, animations;
 *                  #1, #2, #3, #7, #20 (run_20261206_215505) dark values, new tokens, screen-only dark blocks
 *
 * These two files carry no exports/props/testids (pure CSS + a font-loader swap in a
 * root layout), so there is nothing to render/mount here. Instead this reads both files'
 * real source text and asserts the required Classical tokens/fonts are actually present —
 * a real assertion that fails if the token/font wiring is missing, reverted, or renamed,
 * not a trivial "file exists" check.
 *
 * run_20261206_215505: the test "drops the dark-mode media query (Classical ships one fixed light
 * theme)" is replaced by the dark-value assertions at the end; every other assertion is unchanged.
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(here); // this test file lives at apps/web/src/app/ once copied into the repo

const globalsCss = readFileSync(path.join(APP_DIR, 'globals.css'), 'utf-8');
const layoutTsx = readFileSync(path.join(APP_DIR, 'layout.tsx'), 'utf-8');

/** The text between the braces of the first plain `@theme { ... }` block (not `@theme inline`). */
function themeBlock(css: string): string {
  const match = /@theme\s*\{/.exec(css);
  if (!match) return '';
  const start = match.index + match[0].length;
  let depth = 1;
  for (let i = start; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(start, i);
    }
  }
  return css.slice(start);
}

/** The declarations of the top-level `body { ... }` rule. */
function bodyRule(css: string): string {
  const match = /(?:^|\n)body\s*\{([^}]*)\}/.exec(css);
  return match ? match[1] : '';
}

/** The declarations of the `h1, h2, h3, h4, h5, h6 { ... }` rule. */
function headingRule(css: string): string {
  const match = /h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6\s*\{([^}]*)\}/.exec(css);
  return match ? match[1] : '';
}

/** Removes CSS comments so prose can't satisfy or break a structural check. */
function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** The body of the block whose header matches `header` (a regex ending in `\{`), by brace matching. */
function blockBody(css: string, header: RegExp): string | null {
  const match = header.exec(css);
  if (!match) return null;
  const open = match.index + match[0].length - 1;
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return null;
}

/** Custom-property declarations of a block body, whitespace-normalised. */
function declarations(body: string): Map<string, string> {
  const map = new Map<string, string>();
  const re = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    map.set(m[1], m[2].replace(/\s+/g, ' ').trim());
  }
  return map;
}

const DARK_ATTR_HEADER = /:root\[data-theme=['"]dark['"]\]\s*\{/;
const DARK_SYSTEM_HEADER = /:root:not\(\[data-theme=['"]light['"]\]\)\s*\{/;
const SCREEN_HEADER = /@media\s+screen\s*\{/;
const SCREEN_DARK_HEADER = /@media\s+screen\s+and\s+\(prefers-color-scheme:\s*dark\)\s*\{/;

const ACCENT_STEPS = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
const accentDark: Record<number, string> = {
  100: '#3a2d19',
  200: '#4d3b1f',
  300: '#6e5428',
  400: '#a07a3c',
  500: '#c99a4f',
  600: '#d0a256',
  700: '#d6a85c',
  800: '#ecc887',
  900: '#f6e2bb',
};

/** Every dark value from the plan's Approach §1.2 (existing tokens, accent-2, shadows, 13 new tokens). */
const DARK_VALUES: Array<[string, string]> = [
  ['--color-bg', '#1a1815'],
  ['--color-surface', '#23201c'],
  ['--color-text', '#ede7dd'],
  ['--color-divider', 'color-mix(in srgb, #ede7dd 13%, transparent)'],
  ['--color-danger', '#f08b80'],
  ['--color-danger-bg', '#3a1d1a'],
  ['--color-danger-line', '#7a3a33'],
  ['--color-neutral-100', '#23201c'],
  ['--color-neutral-200', '#2f2b26'],
  ['--color-neutral-300', '#4a443d'],
  ['--color-neutral-400', '#5f584f'],
  ['--color-neutral-500', '#7a7268'],
  ['--color-neutral-600', '#9a9186'],
  ['--color-neutral-700', '#b8afa3'],
  ['--color-neutral-800', '#d3cbbf'],
  ['--color-neutral-900', '#e4ddd2'],
  ['--color-accent', '#c99a4f'],
  ['--color-accent-2', '#c29550'],
  ...ACCENT_STEPS.map((n): [string, string] => [`--color-accent-${n}`, accentDark[n]]),
  ...ACCENT_STEPS.map((n): [string, string] => [`--color-accent-2-${n}`, accentDark[n]]),
  ['--color-gold-1', '#b89a58'],
  ['--color-gold-2', '#8a6d35'],
  ['--color-silver-1', '#a8a49e'],
  ['--color-silver-2', '#7c7872'],
  ['--color-copper-1', '#a77a59'],
  ['--color-copper-2', '#7a5238'],
  ['--shadow-sm', '0 1px 2px rgb(0 0 0 / 40%)'],
  ['--shadow-md', '0 3px 10px rgb(0 0 0 / 45%)'],
  ['--shadow-lg', '0 12px 32px rgb(0 0 0 / 55%)'],
  ['--color-card', '#2a2622'],
  ['--color-on-accent', '#1a1510'],
  ['--color-raised', '#35302a'],
  ['--color-bar', '#35302a'],
  ['--color-on-bar', '#ede7dd'],
  ['--color-on-bar-muted', '#b8afa3'],
  ['--color-on-bar-accent', '#ecc887'],
  ['--color-bar-line', '#7a7268'],
  ['--color-lightbox-backdrop', 'color-mix(in srgb, #000000 94%, transparent)'],
  ['--color-danger-strong', '#e06b5f'],
  ['--color-on-danger', '#1a1815'],
  ['--color-success', '#7fc28f'],
  ['--color-scrim', 'rgb(0 0 0 / 60%)'],
];

/** The 13 new tokens with their light values (plan Approach §1.1), plain `@theme` block. */
const NEW_LIGHT_VALUES: Array<[string, string]> = [
  ['--color-card', '#ffffff'],
  ['--color-on-accent', '#ffffff'],
  ['--color-raised', '#ffffff'],
  ['--color-bar', '#2d2b2b'],
  ['--color-on-bar', '#ffffff'],
  ['--color-on-bar-muted', '#d7d3d3'],
  ['--color-on-bar-accent', '#ffe3bf'],
  ['--color-bar-line', '#9b9797'],
  ['--color-lightbox-backdrop', 'color-mix(in srgb, #201f1d 94%, transparent)'],
  ['--color-danger-strong', '#a3271f'],
  ['--color-on-danger', '#ffffff'],
  ['--color-success', '#15803d'],
  ['--color-scrim', 'rgb(0 0 0 / 40%)'],
];

describe('Classical design tokens (globals.css)', () => {
  describe('criterion 1: global design tokens applied app-wide', () => {
    it('defines the Classical color tokens with their exact values', () => {
      expect(globalsCss).toMatch(/--color-bg:\s*#f3f2f2/);
      expect(globalsCss).toMatch(/--color-text:\s*#201f1d/);
      expect(globalsCss).toMatch(/--color-accent:\s*#b68235/);
      expect(globalsCss).toMatch(/--color-surface:\s*#eae9e9/);
    });

    it('no longer defines the legacy Next.js starter tokens', () => {
      expect(globalsCss).not.toMatch(/--background:\s*#ffffff/);
      expect(globalsCss).not.toMatch(/--foreground:\s*#171717/);
    });

    it('defines --font-heading, --font-body, and --font-mono custom properties', () => {
      expect(globalsCss).toMatch(/--font-heading:/);
      expect(globalsCss).toMatch(/--font-body:/);
      expect(globalsCss).toMatch(/--font-mono:/);
    });
  });

  describe('run_20261011_095624 criterion 12: danger token', () => {
    it('defines --color-danger with its exact value inside the @theme block', () => {
      expect(globalsCss).toMatch(/--color-danger:\s*#a3271f/);

      const themeStart = globalsCss.indexOf('@theme');
      expect(themeStart).toBeGreaterThanOrEqual(0);
      const dangerIndex = globalsCss.search(/--color-danger:\s*#a3271f/);
      expect(dangerIndex).toBeGreaterThan(themeStart);
    });
  });

  describe('run_20261017_142658 criterion 1: danger and metal tokens', () => {
    const tokens: Array<[string, string]> = [
      ['--color-danger', '#a3271f'],
      ['--color-danger-bg', '#fbeceb'],
      ['--color-danger-line', '#e7b7b3'],
      ['--color-gold-1', '#ecd59a'],
      ['--color-gold-2', '#c9a55a'],
      ['--color-silver-1', '#dedcd8'],
      ['--color-silver-2', '#b3afa9'],
      ['--color-copper-1', '#dfae88'],
      ['--color-copper-2', '#b07651'],
    ];

    it.each(tokens)('defines %s as %s inside the plain @theme block', (name, value) => {
      const theme = themeBlock(globalsCss);
      expect(theme).not.toBe('');
      expect(theme).toMatch(new RegExp(`${name}:\\s*${value}`));
    });

    it('keeps each token distinct (no two metals share a value)', () => {
      const values = tokens.map(([, value]) => value);
      expect(new Set(values).size).toBe(values.length);
    });
  });

  describe('run_20261017_142658 criterion 2: lining numerals', () => {
    it('sets font-variant-numeric: lining-nums on body', () => {
      expect(bodyRule(globalsCss)).toMatch(/font-variant-numeric:\s*lining-nums/);
    });

    it('does not override font-variant-numeric on the h1-h6 rule, so Cormorant headings inherit lining figures', () => {
      const headings = headingRule(globalsCss);
      expect(headings).not.toBe('');
      expect(headings).toMatch(/font-family:/);
      expect(headings).not.toMatch(/font-variant-numeric/);
    });
  });

  describe('run_20261017_142658 criteria 13 and 15: animations', () => {
    it('defines --animate-skeleton as a 1.4s ease-in-out infinite pulse inside @theme', () => {
      expect(themeBlock(globalsCss)).toMatch(
        /--animate-skeleton:\s*skeleton-pulse\s+1\.4s\s+ease-in-out\s+infinite/,
      );
    });

    it('defines --animate-check-spin as a 0.8s linear infinite spin inside @theme', () => {
      expect(themeBlock(globalsCss)).toMatch(/--animate-check-spin:\s*check-spin\s+0\.8s\s+linear\s+infinite/);
    });

    it('defines the skeleton-pulse keyframes as a halfway dip to 0.5 opacity', () => {
      expect(globalsCss).toMatch(/@keyframes\s+skeleton-pulse\s*\{\s*50%\s*\{\s*opacity:\s*0\.5;?\s*\}/);
    });

    it('defines the check-spin keyframes as a full turn', () => {
      expect(globalsCss).toMatch(/@keyframes\s+check-spin\s*\{\s*to\s*\{\s*transform:\s*rotate\(360deg\);?\s*\}/);
    });

    it('does not copy the classical.css class or animation names into the app', () => {
      expect(globalsCss).not.toMatch(/\.ccard|\.coin\.gold|cc-pulse|cc-spin|--a100/);
    });
  });

  describe('run_20261206_215505 criteria 1 and 2: new tokens with light values', () => {
    const theme = declarations(themeBlock(stripComments(globalsCss)));

    it.each(NEW_LIGHT_VALUES)('defines %s as %s inside the plain @theme block', (name, value) => {
      expect(theme.get(name)).toBe(value);
    });

    it('keeps the existing light values byte-for-byte', () => {
      expect(theme.get('--color-bg')).toBe('#f3f2f2');
      expect(theme.get('--color-surface')).toBe('#eae9e9');
      expect(theme.get('--color-text')).toBe('#201f1d');
      expect(theme.get('--color-accent')).toBe('#b68235');
      expect(theme.get('--color-accent-2')).toBe('#ac803e');
      expect(theme.get('--color-divider')).toBe('color-mix(in srgb, #201f1d 16%, transparent)');
      expect(theme.get('--color-neutral-100')).toBe('#f8f4f4');
      expect(theme.get('--color-neutral-900')).toBe('#2d2b2b');
      expect(theme.get('--color-accent-200')).toBe('#ffe3bf');
      expect(theme.get('--color-accent-2-200')).toBe('#ffe3be');
      expect(theme.get('--shadow-lg')).toBe('0 12px 32px color-mix(in srgb, #2d2b2b 22%, transparent)');
    });

    it('does not put any dark selector or media query inside the @theme block', () => {
      const raw = themeBlock(stripComments(globalsCss));
      expect(raw).not.toMatch(/data-theme/);
      expect(raw).not.toMatch(/prefers-color-scheme/);
    });
  });

  describe('run_20261206_215505 criteria 1, 3, 7, 20: dark values (replaces "drops the dark-mode media query")', () => {
    const css = stripComments(globalsCss);
    const screenBlock = blockBody(css, SCREEN_HEADER);
    const screenDarkBlock = blockBody(css, SCREEN_DARK_HEADER);
    const attrBody = screenBlock ? blockBody(screenBlock, DARK_ATTR_HEADER) : null;
    const systemBody = screenDarkBlock ? blockBody(screenDarkBlock, DARK_SYSTEM_HEADER) : null;

    it('has a screen-only :root[data-theme="dark"] block', () => {
      expect(screenBlock).not.toBeNull();
      expect(attrBody).not.toBeNull();
    });

    it('has a :root:not([data-theme="light"]) block inside @media screen and (prefers-color-scheme: dark)', () => {
      expect(screenDarkBlock).not.toBeNull();
      expect(systemBody).not.toBeNull();
    });

    it('uses prefers-color-scheme: dark exactly once, in that media query', () => {
      expect(css.match(/prefers-color-scheme:\s*dark/g) ?? []).toHaveLength(1);
      expect(css).toMatch(SCREEN_DARK_HEADER);
    });

    it('keeps :root:not([data-theme="light"]) out of the plain @media screen block', () => {
      expect(screenBlock).not.toBeNull();
      expect(screenBlock).not.toMatch(/prefers-color-scheme/);
      expect(screenBlock).not.toMatch(DARK_SYSTEM_HEADER);
    });

    describe.each([
      ['[data-theme="dark"] block', () => attrBody],
      ['prefers-color-scheme block', () => systemBody],
    ])('%s', (_label, getBody) => {
      it.each(DARK_VALUES)('declares %s as %s', (name, value) => {
        const body = getBody();
        expect(body).not.toBeNull();
        expect(declarations(body ?? '').get(name)).toBe(value);
      });
    });

    it('declares exactly the same dark values in both blocks', () => {
      const a = declarations(attrBody ?? '');
      const b = declarations(systemBody ?? '');
      expect(a.size).toBeGreaterThanOrEqual(DARK_VALUES.length);
      expect([...a.entries()].sort()).toEqual([...b.entries()].sort());
    });

    it('declares only the listed dark values (no stray tokens)', () => {
      const names = [...declarations(attrBody ?? '').keys()].sort();
      expect(names).toEqual(DARK_VALUES.map(([name]) => name).sort());
    });

    it('makes accent-2-100..900 equal accent-100..900 in dark', () => {
      const dark = declarations(attrBody ?? '');
      for (const n of ACCENT_STEPS) {
        expect(dark.get(`--color-accent-2-${n}`)).toBe(dark.get(`--color-accent-${n}`));
      }
    });

    it('differs from the light value for the core tokens (a dark value is not a copy of light)', () => {
      const light = declarations(themeBlock(css));
      const dark = declarations(attrBody ?? '');
      for (const name of ['--color-bg', '--color-text', '--color-surface', '--color-accent', '--color-neutral-900']) {
        expect(dark.get(name)).toBeDefined();
        expect(dark.get(name)).not.toBe(light.get(name));
      }
    });

    it('puts scrims at 40% black in light and 60% in dark, and the lightbox backdrop at #201f1d / #000 94%', () => {
      const light = declarations(themeBlock(css));
      const dark = declarations(attrBody ?? '');
      expect(light.get('--color-scrim')).toBe('rgb(0 0 0 / 40%)');
      expect(dark.get('--color-scrim')).toBe('rgb(0 0 0 / 60%)');
      expect(light.get('--color-lightbox-backdrop')).toBe('color-mix(in srgb, #201f1d 94%, transparent)');
      expect(dark.get('--color-lightbox-backdrop')).toBe('color-mix(in srgb, #000000 94%, transparent)');
    });
  });
});

describe('Classical font loaders (layout.tsx)', () => {
  describe('criterion 1: Cormorant Garamond / IBM Plex Sans / IBM Plex Mono replace Geist', () => {
    it('imports Cormorant_Garamond, IBM_Plex_Sans, and IBM_Plex_Mono from next/font/google', () => {
      const importLine = layoutTsx.match(/import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/google['"]/);
      expect(importLine).not.toBeNull();
      const imported = importLine![1];
      expect(imported).toMatch(/Cormorant_Garamond/);
      expect(imported).toMatch(/IBM_Plex_Sans/);
      expect(imported).toMatch(/IBM_Plex_Mono/);
    });

    it('no longer imports Geist or Geist_Mono', () => {
      const importLine = layoutTsx.match(/import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/google['"]/);
      expect(importLine).not.toBeNull();
      const imported = importLine![1];
      expect(imported).not.toMatch(/\bGeist\b/);
      expect(imported).not.toMatch(/Geist_Mono/);
    });

    it('applies all three font loader variables as classNames on the <html> element', () => {
      const htmlTag = layoutTsx.match(/<html[^>]*className=\{([^}]+)\}/);
      expect(htmlTag).not.toBeNull();
      const classNameExpr = htmlTag![1];
      expect(classNameExpr).toMatch(/\.variable/);
      // Three distinct font loader instances should each contribute their .variable
      const variableRefs = classNameExpr.match(/\.variable/g) ?? [];
      expect(variableRefs.length).toBeGreaterThanOrEqual(3);
    });
  });
});
