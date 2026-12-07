/**
 * Tests for: apps/web/src/app/globals.css print rules
 * Contract source: runs/run_20261001_205959/plan.md § Interface Contract → Stylesheet: print rules
 *                   runs/run_20261117_063301/plan.md § Interface Contract → Print rule
 *                   runs/run_20261206_215505/plan.md § Interface Contract → Stylesheet: globals.css
 * Covers criteria: #12 (from prd.md), and #15 of run_20261117_063301, and #3 of run_20261206_215505
 *
 * run_20261117_063301: the existing assertions are unchanged; a print-region block is added at the end.
 * run_20261206_215505: a final block checks that print stays light (color-scheme: light !important, and
 * no dark value or dark selector inside the print block).
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const globalsCss = readFileSync(path.join(here, 'globals.css'), 'utf-8');

/** Returns the body of the first `@media print { ... }` block using brace matching. */
function extractPrintBlock(css: string): string | null {
  const start = css.search(/@media\s+print\s*\{/);
  if (start === -1) return null;
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return null;
}

/** Splits a block body into { selectors, declarations } rules (no nesting expected). */
function parseRules(body: string): { selectors: string[]; declarations: string }[] {
  const rules: { selectors: string[]; declarations: string }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    rules.push({
      selectors: m[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      declarations: m[2],
    });
  }
  return rules;
}

describe('globals.css @media print', () => {
  const block = extractPrintBlock(globalsCss);

  it('contains an @media print block', () => {
    expect(block).not.toBeNull();
  });

  it('hides nav, footer and button with display: none !important', () => {
    const rules = parseRules(block ?? '');
    const hiding = rules.filter((r) => /display:\s*none\s*!important/.test(r.declarations));
    const hiddenSelectors = hiding.flatMap((r) => r.selectors);

    expect(hiddenSelectors).toContain('nav');
    expect(hiddenSelectors).toContain('footer');
    expect(hiddenSelectors).toContain('button');
  });

  it('mentions nav, footer, button and display none in the print block text', () => {
    expect(block).toMatch(/\bnav\b/);
    expect(block).toMatch(/\bfooter\b/);
    expect(block).toMatch(/\bbutton\b/);
    expect(block).toMatch(/display:\s*none/);
  });

  it('does not hide main, table, h1 or p', () => {
    const rules = parseRules(block ?? '');
    const hiddenSelectors = rules
      .filter((r) => /display:\s*none/.test(r.declarations))
      .flatMap((r) => r.selectors);

    for (const kept of ['main', 'table', 'h1', 'p', 'body', 'html']) {
      expect(hiddenSelectors).not.toContain(kept);
    }
  });

  it('keeps the existing design tokens untouched', () => {
    expect(globalsCss).toMatch(/--color-bg:\s*#f3f2f2/);
    expect(globalsCss).toMatch(/--color-accent:\s*#b68235/);
  });
});

describe('globals.css @media print: data-print-region (landing want list)', () => {
  const SCOPE = 'body:has([data-print-region])';
  const rules = parseRules(extractPrintBlock(globalsCss) ?? '');

  it('hides everything on the page while a print region exists, using visibility', () => {
    const hiding = rules.filter(
      (r) => /visibility:\s*hidden/.test(r.declarations) && r.selectors.some((s) => s.startsWith(SCOPE)),
    );

    expect(hiding.length).toBeGreaterThan(0);
    expect(hiding.flatMap((r) => r.selectors)).toContain(`${SCOPE} *`);
  });

  it('shows the print region and its descendants again', () => {
    const showing = rules.filter((r) => /visibility:\s*visible/.test(r.declarations));
    const selectors = showing.flatMap((r) => r.selectors);

    expect(selectors).toContain(`${SCOPE} [data-print-region]`);
    expect(selectors).toContain(`${SCOPE} [data-print-region] *`);
  });

  it('pulls the print region to the top of the page with absolute positioning', () => {
    const positioned = rules.filter(
      (r) => /position:\s*absolute/.test(r.declarations) && r.selectors.includes(`${SCOPE} [data-print-region]`),
    );

    expect(positioned.length).toBeGreaterThan(0);
  });

  it('scopes every data-print-region selector by body:has([data-print-region])', () => {
    const selectors = rules.flatMap((r) => r.selectors).filter((s) => s.includes('[data-print-region]'));

    expect(selectors.length).toBeGreaterThanOrEqual(3);
    for (const selector of selectors) {
      expect(selector.startsWith(SCOPE), selector).toBe(true);
    }
  });

  it('adds no display: none on structural elements for the print region', () => {
    const hiddenSelectors = rules
      .filter((r) => /display:\s*none/.test(r.declarations))
      .flatMap((r) => r.selectors);

    for (const selector of hiddenSelectors) {
      expect(selector).not.toContain('data-print-region');
    }
    for (const kept of ['main', 'table', 'h1', 'p', 'body', 'html']) {
      expect(hiddenSelectors).not.toContain(kept);
    }
  });
});

describe('globals.css @media print: always the light look (run_20261206_215505, criterion 3)', () => {
  const printBlock = extractPrintBlock(globalsCss) ?? '';
  const rules = parseRules(printBlock);

  it('forces color-scheme: light !important on :root so native controls print light', () => {
    const forcing = rules.filter(
      (r) => r.selectors.includes(':root') && /color-scheme:\s*light\s*!important/.test(r.declarations),
    );

    expect(forcing.length).toBeGreaterThan(0);
  });

  it('does not force a dark color-scheme anywhere in print', () => {
    expect(printBlock).not.toMatch(/color-scheme:\s*dark/);
    expect(printBlock).not.toMatch(/color-scheme:\s*light\s+dark/);
  });

  it('contains no dark selector, media query or dark token value in the print block', () => {
    expect(printBlock).not.toMatch(/prefers-color-scheme/);
    expect(printBlock).not.toMatch(/data-theme/);
    for (const darkValue of ['#1a1815', '#ede7dd', '#23201c', '#35302a']) {
      expect(printBlock).not.toContain(darkValue);
    }
  });

  it('keeps the dark blocks outside @media print: they are declared only under @media screen', () => {
    const withoutPrint = globalsCss.replace(printBlock, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const darkAttr = withoutPrint.search(/:root\[data-theme=['"]dark['"]\]/);
    const screenStart = withoutPrint.search(/@media\s+screen\s*\{/);
    expect(darkAttr).toBeGreaterThan(-1);
    expect(screenStart).toBeGreaterThan(-1);
    expect(darkAttr).toBeGreaterThan(screenStart);
    expect(withoutPrint).toMatch(/@media\s+screen\s+and\s+\(prefers-color-scheme:\s*dark\)/);
  });
});
