/**
 * Tests for: PublicSetsPager
 * Contract source: runs/run_20261130_224602/plan.md § Interface Contract → Component: PublicSetsPager
 * Covers criteria: #21 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Every element renders in jsdom whatever the viewport (CSS hides the phone or desktop row), so the desktop
 * and phone rows are both queried.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PublicSetsPager } from '@/components/sets/public-sets-pager';

function renderPager(overrides: Partial<React.ComponentProps<typeof PublicSetsPager>> = {}) {
  const onPageChange = vi.fn();
  const props = { page: 1, totalPages: 10, from: 1, to: 20, total: 183, onPageChange, ...overrides };
  render(<PublicSetsPager {...props} />);
  return { onPageChange };
}

function pageLabels() {
  return screen.getAllByTestId('public-sets-pagination-page').map((el) => el.textContent);
}

describe('PublicSetsPager', () => {
  describe('visibility', () => {
    it.each([1, 0])('renders nothing when totalPages is %i', (totalPages) => {
      renderPager({ totalPages });

      expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
    });

    it('renders a labelled pagination nav from 2 pages up', () => {
      renderPager({ totalPages: 2 });

      const nav = screen.getByTestId('public-sets-pagination');
      expect(nav.tagName).toBe('NAV');
      expect(nav).toHaveAttribute('aria-label', 'Pagination');
    });
  });

  describe('summary', () => {
    it('shows Showing from–to of total in a polite live region', () => {
      renderPager({ from: 1, to: 20, total: 183 });

      const summary = screen.getByTestId('public-sets-pagination-summary');
      expect(summary).toHaveTextContent('Showing 1–20 of 183');
      expect(summary).toHaveAttribute('aria-live', 'polite');
    });

    it('follows its props', () => {
      renderPager({ page: 10, from: 181, to: 183, total: 183 });

      expect(screen.getByTestId('public-sets-pagination-summary')).toHaveTextContent('Showing 181–183 of 183');
    });
  });

  describe('numbered pages', () => {
    it('page 1 of 10 shows 1 2 3 … 10', () => {
      renderPager({ page: 1, totalPages: 10 });

      expect(pageLabels()).toEqual(['1', '2', '3', '10']);
      expect(screen.getAllByTestId('public-sets-pagination-ellipsis')).toHaveLength(1);
    });

    it('page 4 of 10 shows 1 2 3 4 5 … 10 (a one-page gap shows the page, not an ellipsis)', () => {
      renderPager({ page: 4, totalPages: 10 });

      expect(pageLabels()).toEqual(['1', '2', '3', '4', '5', '10']);
      expect(screen.getAllByTestId('public-sets-pagination-ellipsis')).toHaveLength(1);
    });

    it('page 10 of 10 shows 1 … 8 9 10', () => {
      renderPager({ page: 10, totalPages: 10 });

      expect(pageLabels()).toEqual(['1', '8', '9', '10']);
    });

    it('shows every page without an ellipsis for 3 pages', () => {
      renderPager({ page: 2, totalPages: 3, from: 21, to: 40, total: 60 });

      expect(pageLabels()).toEqual(['1', '2', '3']);
      expect(screen.queryByTestId('public-sets-pagination-ellipsis')).not.toBeInTheDocument();
    });

    it('hides the ellipsis from assistive technology', () => {
      renderPager({ page: 1, totalPages: 10 });

      expect(screen.getByTestId('public-sets-pagination-ellipsis')).toHaveAttribute('aria-hidden', 'true');
    });

    it('marks the current page with aria-current as a non-clickable span, and the others as buttons', () => {
      renderPager({ page: 2, totalPages: 3, from: 21, to: 40, total: 60 });

      const pages = screen.getAllByTestId('public-sets-pagination-page');
      expect(pages[1].tagName).toBe('SPAN');
      expect(pages[1]).toHaveAttribute('aria-current', 'page');
      expect(pages[0].tagName).toBe('BUTTON');
      expect(pages[2].tagName).toBe('BUTTON');
      expect(pages[0]).not.toHaveAttribute('aria-current');
      expect(pages[2]).not.toHaveAttribute('aria-current');
    });

    it('calls onPageChange with the number of the clicked page', async () => {
      const user = userEvent.setup();
      const { onPageChange } = renderPager({ page: 1, totalPages: 3, from: 1, to: 20, total: 60 });

      await user.click(screen.getAllByTestId('public-sets-pagination-page')[2]);
      expect(onPageChange).toHaveBeenLastCalledWith(3);
      await user.click(screen.getAllByTestId('public-sets-pagination-page')[1]);
      expect(onPageChange).toHaveBeenLastCalledWith(2);
    });

    it('does nothing when the current page is clicked', async () => {
      const user = userEvent.setup();
      const { onPageChange } = renderPager({ page: 1, totalPages: 3, from: 1, to: 20, total: 60 });

      await user.click(screen.getAllByTestId('public-sets-pagination-page')[0]);
      expect(onPageChange).not.toHaveBeenCalled();
    });
  });

  describe('desktop prev and next', () => {
    it('labels the buttons with the catalog keys and shows the arrows', () => {
      renderPager({ page: 2 });

      const prev = screen.getByTestId('public-sets-pagination-prev');
      const next = screen.getByTestId('public-sets-pagination-next');
      expect(prev).toHaveAttribute('aria-label', 'Previous page');
      expect(next).toHaveAttribute('aria-label', 'Next page');
      expect(prev).toHaveTextContent('‹');
      expect(next).toHaveTextContent('›');
    });

    it('disables prev on page 1 and enables next', () => {
      renderPager({ page: 1 });

      expect(screen.getByTestId('public-sets-pagination-prev')).toBeDisabled();
      expect(screen.getByTestId('public-sets-pagination-next')).toBeEnabled();
    });

    it('disables next on the last page and enables prev', () => {
      renderPager({ page: 10 });

      expect(screen.getByTestId('public-sets-pagination-next')).toBeDisabled();
      expect(screen.getByTestId('public-sets-pagination-prev')).toBeEnabled();
    });

    it('enables both in the middle', () => {
      renderPager({ page: 5 });

      expect(screen.getByTestId('public-sets-pagination-prev')).toBeEnabled();
      expect(screen.getByTestId('public-sets-pagination-next')).toBeEnabled();
    });

    it('goes one page back or forward', async () => {
      const user = userEvent.setup();
      const { onPageChange } = renderPager({ page: 5 });

      await user.click(screen.getByTestId('public-sets-pagination-prev'));
      expect(onPageChange).toHaveBeenLastCalledWith(4);
      await user.click(screen.getByTestId('public-sets-pagination-next'));
      expect(onPageChange).toHaveBeenLastCalledWith(6);
    });

    it('does not call onPageChange from a disabled prev or next', async () => {
      const user = userEvent.setup();
      const first = renderPager({ page: 1 });
      await user.click(screen.getByTestId('public-sets-pagination-prev'));
      expect(first.onPageChange).not.toHaveBeenCalled();
    });
  });

  describe('phone row', () => {
    it('shows Prev, "page / total" and Next', () => {
      renderPager({ page: 2, totalPages: 10 });

      const phone = screen.getByTestId('public-sets-pagination-phone');
      expect(within(phone).getByTestId('public-sets-pagination-phone-prev')).toHaveTextContent('Prev');
      expect(within(phone).getByTestId('public-sets-pagination-phone-status')).toHaveTextContent('2 / 10');
      expect(within(phone).getByTestId('public-sets-pagination-phone-next')).toHaveTextContent('Next');
    });

    it('status follows the page and total', () => {
      renderPager({ page: 7, totalPages: 9 });

      expect(screen.getByTestId('public-sets-pagination-phone-status')).toHaveTextContent('7 / 9');
    });

    it('disables prev on page 1 and next on the last page', () => {
      renderPager({ page: 1 });
      expect(screen.getByTestId('public-sets-pagination-phone-prev')).toBeDisabled();
      expect(screen.getByTestId('public-sets-pagination-phone-next')).toBeEnabled();
    });

    it('disables next on the last page', () => {
      renderPager({ page: 10 });
      expect(screen.getByTestId('public-sets-pagination-phone-next')).toBeDisabled();
      expect(screen.getByTestId('public-sets-pagination-phone-prev')).toBeEnabled();
    });

    it('goes one page back or forward', async () => {
      const user = userEvent.setup();
      const { onPageChange } = renderPager({ page: 5 });

      await user.click(screen.getByTestId('public-sets-pagination-phone-prev'));
      expect(onPageChange).toHaveBeenLastCalledWith(4);
      await user.click(screen.getByTestId('public-sets-pagination-phone-next'));
      expect(onPageChange).toHaveBeenLastCalledWith(6);
    });

    it('does not add numbered page elements', () => {
      renderPager({ page: 1, totalPages: 3, from: 1, to: 20, total: 60 });

      const phone = screen.getByTestId('public-sets-pagination-phone');
      expect(within(phone).queryAllByTestId('public-sets-pagination-page')).toHaveLength(0);
      expect(screen.getAllByTestId('public-sets-pagination-page')).toHaveLength(3);
    });
  });
});
