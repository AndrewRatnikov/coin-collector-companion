'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { COIN_GRADES, type CoinGrade } from '@coin-collector/shared';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { gradeName, gradeOptionLabel, parseGradeValue } from '@/lib/grades';

export interface SetActionsMenuProps {
  onRename: () => void;
  /** Opens the Share dialog; the item renders only when given. Focus is on the trigger when it runs. */
  onShare?: () => void;
  onDelete: () => void;
  onDownloadMissing: () => void;
  printMissingHref: string;
  nothingMissing: boolean;
  /** Mobile only (hidden from 900px): enters select mode. The item renders only when given. */
  onSelectCoins?: () => void;
  /** Mobile only (hidden from 900px): marks every idle missing coin owned. Renders only when given. */
  onMarkAllOwned?: () => void;
  markAllCount?: number;
  /** The value the Minimum grade select shows (null = None). */
  minGrade?: CoinGrade | null;
  /** Renders the Minimum grade section when given; called with the picked code or null for None. */
  onMinGradeChange?: (minGrade: CoinGrade | null) => void;
  /** Marks the select aria-busy while a save is in flight. */
  minGradePending?: boolean;
  /** The "Circulation coins only" switch (a menuitemcheckbox), right after Minimum grade. */
  circulationSwitch?: ReactNode;
}

// Text colour is kept out of the base so the Delete item's `text-danger` never competes with `text-text`.
const ITEM_BASE_CLASSNAME =
  'flex min-h-10 w-full items-center gap-2.5 rounded-[var(--radius-md)] px-3 text-left text-sm hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50';
const ITEM_CLASSNAME = `${ITEM_BASE_CLASSNAME} text-text`;

function RenameIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M10.5 2.5l3 3L6 13H3v-3l7.5-7.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 10V2.5M5 5.25L8 2.25l3 3M5 7.5H3.5v6h9v-6H11"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PrintIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4.5 6V2.5h7V6M4.5 11.5h-2v-5h11v5h-2M4.5 9.5h7v4h-7z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SelectIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.5 8.25l1.75 1.75 3.25-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MarkAllIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 8.5l2.5 2.5L9.5 5M7.5 10.5l.5.5 6-6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Enabled, visible menu items in DOM order (disabled buttons, aria-disabled links and items
// hidden by CSS at this breakpoint, such as the mobile-only ones on desktop, are skipped).
// The Minimum grade <select> is not a menuitem, but the menu's arrow keys reach it too.
function enabledItems(menu: HTMLElement | null): HTMLElement[] {
  if (!menu) return [];
  return Array.from(
    menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"], select'),
  ).filter(
    (item) =>
      !item.hasAttribute('disabled') &&
      item.getAttribute('aria-disabled') !== 'true' &&
      window.getComputedStyle(item).display !== 'none',
  );
}

// The owner-only ⋯ menu on the set page: rename / download / print / delete behind one
// trigger. Keyboard: focus lands on the first enabled item when it opens, arrows / Home /
// End move between enabled items (wrapping), Escape closes and refocuses the trigger, Tab closes.
export function SetActionsMenu({
  onRename,
  onShare,
  onDelete,
  onDownloadMissing,
  printMissingHref,
  nothingMissing,
  onSelectCoins,
  onMarkAllOwned,
  markAllCount = 0,
  minGrade = null,
  onMinGradeChange,
  minGradePending = false,
  circulationSwitch,
}: SetActionsMenuProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);
  // The group carries no name of its own: the select's visible <label> names it, and a second
  // "Minimum grade" name on the group would make the label ambiguous to label queries.
  // True while the select holds focus because the menu's arrow keys moved it there: arrows then
  // keep walking the menu. Focused any other way (click, Tab, a pointer), arrows stay native.
  const selectReachedByArrowRef = useRef(false);
  const minGradeSelectId = useId();

  useEffect(() => {
    if (!isOpen) return;
    enabledItems(menuRef.current)[0]?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      } else if (event.key === 'Tab') {
        // No preventDefault: focus moves on naturally, the menu just closes.
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.target === selectRef.current && !selectReachedByArrowRef.current) return;
    const items = enabledItems(menuRef.current);
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = current < 0 ? 0 : (current + 1) % items.length;
        break;
      case 'ArrowUp':
        next = current < 0 ? items.length - 1 : (current - 1 + items.length) % items.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (items[next] === selectRef.current) selectReachedByArrowRef.current = true;
    items[next].focus();
  }

  function run(action: () => void) {
    setIsOpen(false);
    action();
  }

  function handleShare(open: () => void) {
    // The item unmounts with the menu, and the dialog returns focus to whatever had it on open.
    triggerRef.current?.focus();
    run(open);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        data-testid="set-editor-actions-trigger"
        aria-label={t('setEditor.actionsLabel')}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card text-neutral-800 hover:border-accent"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
          <circle cx="4" cy="9" r="1.6" />
          <circle cx="9" cy="9" r="1.6" />
          <circle cx="14" cy="9" r="1.6" />
        </svg>
      </button>

      {isOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={t('setEditor.actionsLabel')}
          data-testid="set-editor-actions-menu"
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 top-[52px] z-10 flex w-60 flex-col rounded-[var(--radius-lg)] border border-neutral-300 bg-raised p-1.5 shadow-lg"
        >
          {onSelectCoins && (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-testid="set-editor-select-item"
              onClick={() => run(onSelectCoins)}
              className={`${ITEM_CLASSNAME} min-[900px]:hidden`}
            >
              <SelectIcon />
              {t('setPage.selectCoinsItem')}
            </button>
          )}
          {onMarkAllOwned && (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-testid="set-editor-mark-all-item"
              disabled={markAllCount === 0}
              onClick={() => run(onMarkAllOwned)}
              className={`${ITEM_CLASSNAME} min-[900px]:hidden`}
            >
              <MarkAllIcon />
              {markAllCount === 1
                ? t('setPage.markOneOwned')
                : t('setPage.markAllOwned').split('{n}').join(String(markAllCount))}
            </button>
          )}
          {(onSelectCoins || onMarkAllOwned) && (
            <span aria-hidden="true" className="mx-1 my-1.5 h-px bg-neutral-200 min-[900px]:hidden" />
          )}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-testid="set-editor-rename-item"
            onClick={() => run(onRename)}
            className={ITEM_CLASSNAME}
          >
            <RenameIcon />
            {t('setEditor.renameSet')}
          </button>
          {onShare && (
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-testid="set-editor-share-item"
              onClick={() => handleShare(onShare)}
              className={ITEM_CLASSNAME}
            >
              <ShareIcon />
              {t('setEditor.share')}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-testid="set-editor-download-missing"
            disabled={nothingMissing}
            onClick={() => run(onDownloadMissing)}
            className={ITEM_CLASSNAME}
          >
            <DownloadIcon />
            {t('setEditor.downloadMissing')}
          </button>
          {nothingMissing ? (
            <Link
              href={printMissingHref}
              role="menuitem"
              data-testid="set-editor-print-missing"
              aria-disabled="true"
              tabIndex={-1}
              onClick={(e) => e.preventDefault()}
              className={`${ITEM_CLASSNAME} pointer-events-none opacity-50`}
            >
              <PrintIcon />
              {t('setEditor.printMissing')}
            </Link>
          ) : (
            <Link
              href={printMissingHref}
              role="menuitem"
              tabIndex={-1}
              data-testid="set-editor-print-missing"
              onClick={() => setIsOpen(false)}
              className={ITEM_CLASSNAME}
            >
              <PrintIcon />
              {t('setEditor.printMissing')}
            </Link>
          )}
          {onMinGradeChange && (
            <>
              <span aria-hidden="true" className="mx-1 my-1.5 h-px bg-neutral-200" />
              <div
                data-testid="set-editor-min-grade"
                role="group"
                className="flex flex-col gap-1 px-3 py-1.5"
              >
                <label htmlFor={minGradeSelectId} className="text-xs font-medium text-neutral-700">
                  {t('setEditor.minGradeLabel')}
                </label>
                <select
                  ref={selectRef}
                  id={minGradeSelectId}
                  data-testid="set-editor-min-grade-select"
                  value={minGrade ?? ''}
                  aria-busy={minGradePending ? true : undefined}
                  onChange={(e) => onMinGradeChange(parseGradeValue(e.target.value))}
                  onMouseDown={() => {
                    selectReachedByArrowRef.current = false;
                  }}
                  onBlur={() => {
                    selectReachedByArrowRef.current = false;
                  }}
                  className="min-h-10 w-full rounded-[var(--radius-md)] border border-neutral-400 bg-card px-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
                >
                  <option value="">{t('setEditor.minGradeNone')}</option>
                  {COIN_GRADES.map((code) => (
                    <option key={code} value={code} title={gradeName(t, code)}>
                      {gradeOptionLabel(t, code)}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          {circulationSwitch}
          <span aria-hidden="true" className="mx-1 my-1.5 h-px bg-neutral-200" />
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            data-testid="set-editor-delete-button"
            onClick={() => run(onDelete)}
            className={`${ITEM_BASE_CLASSNAME} font-medium text-danger`}
          >
            <TrashIcon />
            {t('setEditor.deleteMenuItem')}
          </button>
        </div>
      )}
    </div>
  );
}
