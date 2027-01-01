/**
 * Tests for: text contrast on /login and /signup, in both themes
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Shared layout elements,
 *                  Module: button-styles, § Approach §8
 * Covers criteria: #14 (from prd.md)
 *
 * The colour pairs are computed from the real globals.css; the elements are checked for the classes
 * that pick those colours.
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/app/login/page';
import SignupPage from '@/app/signup/page';
import { GoogleSignInLink } from '@/components/auth/google-sign-in-link';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { SiteFooter } from '@/components/layout/site-footer';
import { ACCENT_BUTTON_CLASS, AUTH_LINK_CLASS } from '@/components/ui/button-styles';
import { contrastRatio } from '@/lib/contrast';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/login',
}));

vi.mock('@/lib/auth-api', () => ({
  login: vi.fn(),
  register: vi.fn(),
}));

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(here, 'globals.css'), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of the first block whose header matches `header` (a regex ending in `\{`). */
function blockBody(header: RegExp): string {
  const match = header.exec(css);
  if (!match) return '';
  const open = match.index + match[0].length - 1;
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return '';
}

const THEMES = {
  light: blockBody(/@theme\s*\{/),
  dark: blockBody(/:root\[data-theme=['"]dark['"]\]\s*\{/),
};

function token(theme: keyof typeof THEMES, name: string): string {
  const match = new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(THEMES[theme]);
  if (!match) throw new Error(`--color-${name} is not a hex colour in the ${theme} theme`);
  return match[1];
}

const FOREGROUNDS = ['text', 'neutral-700', 'neutral-800', 'danger', 'accent-700'];
const BACKGROUNDS = ['bg', 'card'];

const PAIRS: Array<[string, string]> = [
  ...FOREGROUNDS.flatMap((fg) => BACKGROUNDS.map((bg): [string, string] => [fg, bg])),
  ['on-accent', 'accent-700'],
  ['on-accent', 'accent-800'],
];

afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(['light', 'dark'] as const)('%s theme colour pairs', (theme) => {
  it.each(PAIRS)('%s on %s reaches 4.5:1', (fg, bg) => {
    expect(contrastRatio(token(theme, fg), token(theme, bg))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('button and link classes', () => {
  it('uses accent-700 with on-accent text and an accent-800 hover', () => {
    const classes = ACCENT_BUTTON_CLASS.split(/\s+/);
    expect(classes).toContain('bg-accent-700');
    expect(classes).toContain('text-on-accent');
    expect(classes).toContain('hover:bg-accent-800');
  });

  it('underlines the small links in neutral-800', () => {
    const classes = AUTH_LINK_CLASS.split(/\s+/);
    expect(classes).toContain('text-neutral-800');
    expect(classes).toContain('underline');
  });

  it.each([
    ['login-submit', LoginPage],
    ['signup-submit', SignupPage],
  ] as const)('%s is the accent button', (testId, Page) => {
    render(<Page />);

    const button = screen.getByTestId(testId);
    expect(button).toHaveClass('bg-accent-700', 'text-on-accent', 'hover:bg-accent-800');
    expect(button.className).not.toContain('bg-[var(--color-accent)]');
    expect(button.className).not.toContain('text-[var(--color-bg)]');
  });
});

describe('the darkened small text', () => {
  function expectDarkened(element: HTMLElement) {
    expect(element.className).toContain('neutral-700');
    expect(element.className).not.toContain('neutral-600');
  }

  it('footer attribution', () => {
    render(<SiteFooter />);

    const attribution = screen.getByTestId('site-footer-attribution');
    expect(attribution).toHaveTextContent('Wikipedia');
    expectDarkened(attribution);
  });

  it('Google divider', () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
    render(<GoogleSignInLink />);

    expectDarkened(screen.getByTestId('google-sign-in-divider'));
  });

  it('the language that is not selected', () => {
    render(<LanguageSwitcher />);

    expect(screen.getByTestId('language-switcher-es')).toHaveAttribute('aria-pressed', 'false');
    expectDarkened(screen.getByTestId('language-switcher-es'));
  });
});
