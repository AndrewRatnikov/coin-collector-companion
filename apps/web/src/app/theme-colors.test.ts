/**
 * Tests for: every .ts/.tsx under apps/web/src/components and apps/web/src/app (source-text guard)
 * Contract source: runs/run_20261206_215505/plan.md § Approach §4 (Guard test) and § Interface Contract
 * Covers criteria: #4 (from prd.md) — no hard-coded colours, no `dark:` variant, no theme checks in components
 *
 * Reads the real source text of the components and fails with every offending `file:line`. Skips test
 * files, app/global-error.tsx and components/auth/google-sign-in-link.tsx. Strings, comments and class
 * lists are all scanned. The scanner itself is checked on sample lines so the guard can't pass vacuously.
 *
 * CONTRACT_GAPs: none
 */

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, '..'); // apps/web/src once copied into the repo
const ROOTS = [path.join(SRC, 'components'), path.join(SRC, 'app')];

const SKIPPED = new Set(['app/global-error.tsx', 'components/auth/google-sign-in-link.tsx']);
const LAYOUT = 'app/layout.tsx';
const LIGHTBOX = 'components/catalog/coin-lightbox.tsx';
const LIGHTBOX_ALLOWED = new Set([
  'text-white',
  'text-white/80',
  'border-white/35',
  'hover:bg-white/10',
  'focus-visible:outline-white',
]);

const PALETTE =
  /(?<![\w-])(?:[\w-]+(?:\[[^\]]*\])?:)*(?:bg|text|border|ring|outline|fill|stroke|divide|from|to|via|decoration|caret|placeholder|shadow)-(?:white|black|(?:red|green|gray|slate|zinc|stone|amber|yellow|orange|blue|emerald|lime|sky|indigo|violet|purple|pink|rose)-\d{2,3})(?:\/\d+)?(?![\w-])/g;
const FUNCTIONAL_COLOR = /(?<![A-Za-z0-9-])(?:rgba|rgb|hsla|hsl)\(/;
const ACCENT_MIX_HOVER = /color-mix\(in_srgb,var\(--color-[\w-]+\)_\d+%,#000\)/g;
const HEX = /#[0-9a-fA-F]{3,8}(?![\w-])/;
const DARK_VARIANT = /(?<![\w-])dark:/;
const NEUTRAL_900 = /(?<![\w-])bg-neutral-900(?![\w-])/;
const TRANSLUCENT_TEXT_FILL = /(?<![\w-])bg-text\/|(?<![\w-])bg-\[var\(--color-text\)\]\//;
const THEME_CHECK = /prefers-color-scheme|data-theme/;

/** Every rule-violation message for one line of one file (`rel` is relative to apps/web/src). */
function violationsInLine(rel: string, line: string): string[] {
  const found: string[] = [];

  for (const match of line.matchAll(PALETTE)) {
    if (rel === LIGHTBOX && LIGHTBOX_ALLOWED.has(match[0])) continue;
    found.push(`palette colour "${match[0]}"`);
  }
  if (FUNCTIONAL_COLOR.test(line)) found.push('rgb()/rgba()/hsl()/hsla() colour');
  if (HEX.test(line.replace(ACCENT_MIX_HOVER, ''))) found.push('hex colour');
  if (DARK_VARIANT.test(line)) found.push('dark: variant');
  if (NEUTRAL_900.test(line)) found.push('bg-neutral-900 (use bg-bar)');
  if (TRANSLUCENT_TEXT_FILL.test(line)) found.push('translucent text-coloured fill');
  if (rel !== LAYOUT && THEME_CHECK.test(line)) found.push('theme check (prefers-color-scheme / data-theme)');

  return found;
}

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listSourceFiles(full));
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function scannedFiles(): Array<{ rel: string; full: string }> {
  return ROOTS.flatMap(listSourceFiles)
    .map((full) => ({ rel: path.relative(SRC, full).split(path.sep).join('/'), full }))
    .filter(({ rel }) => !SKIPPED.has(rel))
    .sort((a, b) => a.rel.localeCompare(b.rel));
}

describe('theme guard: scanner rules (sample lines)', () => {
  it('flags palette colours, including variants and opacity', () => {
    expect(violationsInLine('components/x.tsx', 'className="bg-white p-2"')).toHaveLength(1);
    expect(violationsInLine('components/x.tsx', 'className="hover:text-red-700"')).toHaveLength(1);
    expect(violationsInLine('components/x.tsx', 'className="max-[899px]:bg-black/40"')).toHaveLength(1);
    expect(violationsInLine('components/x.tsx', 'className="border-gray-300"')).toHaveLength(1);
    expect(violationsInLine('components/x.tsx', 'className="text-green-700"')).toHaveLength(1);
  });

  it('flags rgb/hsl functions, hex colours, dark: and theme checks', () => {
    expect(violationsInLine('components/x.tsx', 'shadow-[0_8px_24px_rgba(45,43,43,0.3)]').length).toBeGreaterThan(0);
    expect(violationsInLine('components/x.tsx', "color: 'hsl(10 20% 30%)'").length).toBeGreaterThan(0);
    expect(violationsInLine('components/x.tsx', "const c = '#ff00aa';")).toContain('hex colour');
    expect(violationsInLine('components/x.tsx', 'className="dark:bg-card"')).toContain('dark: variant');
    expect(violationsInLine('components/x.tsx', 'window.matchMedia("(prefers-color-scheme: dark)")')).toContain(
      'theme check (prefers-color-scheme / data-theme)',
    );
    expect(violationsInLine('components/x.tsx', 'bg-neutral-900 text-on-bar')).toContain('bg-neutral-900 (use bg-bar)');
    expect(violationsInLine('components/x.tsx', 'bg-text/94')).toContain('translucent text-coloured fill');
    expect(violationsInLine('components/x.tsx', 'bg-[var(--color-text)]/90')).toContain(
      'translucent text-coloured fill',
    );
  });

  it('accepts token classes and the accent darkening hover', () => {
    const clean = [
      'className="bg-card text-on-accent border-neutral-300 hover:bg-danger-bg"',
      'className="bg-raised shadow-lg bg-scrim text-on-danger"',
      'className="hover:bg-[color-mix(in_srgb,var(--color-accent)_86%,#000)]"',
      'className="bg-[var(--color-text)] text-[var(--color-bg)]"',
      'className="bg-card/90 border-card"',
    ];
    for (const line of clean) {
      expect(violationsInLine('components/x.tsx', line), line).toEqual([]);
    }
  });

  it('allows data-theme only in app/layout.tsx', () => {
    expect(violationsInLine('app/layout.tsx', 'data-theme={themeAttributeFor(themePreference)}')).toEqual([]);
    expect(violationsInLine('components/x.tsx', 'data-theme={x}')).toHaveLength(1);
  });

  it('allows exactly the five white lightbox control classes, only in the lightbox', () => {
    for (const allowed of LIGHTBOX_ALLOWED) {
      expect(violationsInLine(LIGHTBOX, `className="${allowed}"`), allowed).toEqual([]);
      expect(violationsInLine('components/other.tsx', `className="${allowed}"`), allowed).toHaveLength(1);
    }
    expect(violationsInLine(LIGHTBOX, 'className="bg-white"')).toHaveLength(1);
    expect(violationsInLine(LIGHTBOX, 'className="text-white/50"')).toHaveLength(1);
  });
});

describe('theme guard: apps/web/src/components and apps/web/src/app', () => {
  const files = scannedFiles();

  it('scans the real component and app sources (guard is not vacuous)', () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.map((f) => f.rel)).toContain('app/layout.tsx');
    expect(files.map((f) => f.rel)).toContain('components/layout/site-nav.tsx');
    expect(files.map((f) => f.rel)).toContain(LIGHTBOX);
    expect(files.map((f) => f.rel)).not.toContain('app/global-error.tsx');
    expect(files.map((f) => f.rel)).not.toContain('components/auth/google-sign-in-link.tsx');
    expect(files.every((f) => !/\.test\.tsx?$/.test(f.rel))).toBe(true);
  });

  it('has no hard-coded colour, dark: variant, bg-neutral-900, translucent text fill or theme check', () => {
    const offenders: string[] = [];
    for (const { rel, full } of files) {
      readFileSync(full, 'utf-8')
        .split('\n')
        .forEach((line, index) => {
          for (const message of violationsInLine(rel, line)) {
            offenders.push(`${rel}:${index + 1}: ${message}: ${line.trim()}`);
          }
        });
    }

    expect(offenders, `\n${offenders.join('\n')}\n`).toEqual([]);
  });
});
