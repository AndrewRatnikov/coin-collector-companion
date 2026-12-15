/**
 * Tests for: ReportIssueLink
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: coin page and § Interface Contract → Component: ReportIssueLink
 * Covers criteria: #7, #8 (from prd.md), R11 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * The link is a real <a href="/login"> in server HTML and for a signed-out visitor. Only when `signedIn` is true does a
 * click call preventDefault and hand the anchor to `onOpen`. jsdom would try to navigate on an unprevented click, so
 * the "was it prevented" question is answered by a document-level listener that records `defaultPrevented` and then
 * prevents the click itself (React's handler runs first, at the root).
 */

import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportIssueLink } from '@/components/reports/report-issue-link';

function clickObservingPrevention(element: Element): boolean {
  let prevented = false;
  const listener = (event: Event) => {
    prevented = event.defaultPrevented;
    event.preventDefault();
  };
  document.addEventListener('click', listener);
  try {
    fireEvent.click(element);
  } finally {
    document.removeEventListener('click', listener);
  }
  return prevented;
}

const VARIANTS = [
  { variant: 'specs', testId: 'coin-detail-report-link', text: 'Report a data issue' },
  { variant: 'photo', testId: 'coin-detail-report-photo-link', text: 'Report a photo issue' },
] as const;

describe('ReportIssueLink', () => {
  describe.each(VARIANTS)('variant $variant', ({ variant, testId, text }) => {
    it('is a link to /login with its own test id and text', () => {
      render(<ReportIssueLink variant={variant} signedIn={false} onOpen={() => {}} />);

      const link = screen.getByTestId(testId);
      expect(link.tagName).toBe('A');
      expect(link).toHaveAttribute('href', '/login');
      expect(link).toHaveTextContent(text);
    });

    it('is in the server HTML as a real /login link (no JavaScript needed)', () => {
      const html = renderToString(<ReportIssueLink variant={variant} signedIn={false} onOpen={() => {}} />);

      expect(html).toContain('href="/login"');
      expect(html).toContain(text);
      expect(html).toContain(testId);
    });

    it('keeps the /login href when signed in too (a click is intercepted, the markup is not changed)', () => {
      render(<ReportIssueLink variant={variant} signedIn onOpen={() => {}} />);

      expect(screen.getByTestId(testId)).toHaveAttribute('href', '/login');
    });

    it('signed out: a click is not prevented and onOpen is not called', () => {
      const onOpen = vi.fn();
      render(<ReportIssueLink variant={variant} signedIn={false} onOpen={onOpen} />);

      const prevented = clickObservingPrevention(screen.getByTestId(testId));

      expect(prevented).toBe(false);
      expect(onOpen).not.toHaveBeenCalled();
    });

    it('signed in: a click is prevented and onOpen gets the anchor that was clicked', () => {
      const onOpen = vi.fn();
      render(<ReportIssueLink variant={variant} signedIn onOpen={onOpen} />);
      const link = screen.getByTestId(testId);

      const prevented = clickObservingPrevention(link);

      expect(prevented).toBe(true);
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(onOpen).toHaveBeenCalledWith(link);
    });

    it('signed in: the keyboard opens it too (Enter on a focused link is a click)', async () => {
      const user = userEvent.setup();
      const onOpen = vi.fn();
      render(<ReportIssueLink variant={variant} signedIn onOpen={onOpen} />);
      screen.getByTestId(testId).focus();

      document.addEventListener('click', (event) => event.preventDefault(), { once: true });
      await user.keyboard('{Enter}');

      expect(onOpen).toHaveBeenCalledTimes(1);
    });
  });

  it('only the specs variant has the flag icon, and it is decorative', () => {
    const { rerender } = render(<ReportIssueLink variant="specs" signedIn={false} onOpen={() => {}} />);
    const icon = screen.getByTestId('coin-detail-report-link').querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');

    rerender(<ReportIssueLink variant="photo" signedIn={false} onOpen={() => {}} />);
    expect(screen.getByTestId('coin-detail-report-photo-link').querySelector('svg')).toBeNull();
  });

  it('renders only the link of the variant it is given', () => {
    render(<ReportIssueLink variant="photo" signedIn={false} onOpen={() => {}} />);

    expect(screen.getByTestId('coin-detail-report-photo-link')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-report-link')).not.toBeInTheDocument();
  });
});
