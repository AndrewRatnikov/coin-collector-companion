'use client';

import { useTranslation } from '@/lib/i18n/i18n-context';

export interface QuickAddEntryProps {
  variant: 'fab' | 'button';
  onOpen: () => void;
}

function PlusIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The way into Quick add (R1, R2): a round "+" on phones, fixed above the tab bar (globals.css
 * lifts it above a page's sticky bar and hides it under sheets, dialogs and the selection bar),
 * and a primary "Quick add" button in the desktop bar. No react-query here, so SiteNav still
 * renders without a QueryClientProvider.
 */
export function QuickAddEntry({ variant, onOpen }: QuickAddEntryProps) {
  const { t } = useTranslation();

  if (variant === 'fab') {
    return (
      <button
        type="button"
        data-testid="quick-add-fab"
        aria-label={t('quickAdd.title')}
        onClick={onOpen}
        className="fixed right-4 bottom-[calc(76px+var(--quick-add-lift,0px))] z-[9] inline-flex size-14 cursor-pointer items-center justify-center rounded-full bg-[var(--color-accent-700)] text-on-accent shadow-[var(--shadow-lg)] hover:bg-[var(--color-accent-800)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700 min-[900px]:hidden print:hidden"
      >
        <PlusIcon size={24} />
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="quick-add-button"
      onClick={onOpen}
      className="hidden min-h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] bg-[var(--color-accent-700)] px-[18px] text-sm font-medium text-on-accent hover:bg-[var(--color-accent-800)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700 min-[900px]:inline-flex"
    >
      <PlusIcon size={16} />
      {t('quickAdd.title')}
    </button>
  );
}
