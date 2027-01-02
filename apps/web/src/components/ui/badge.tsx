'use client';

import type { ReactNode } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

export type BadgeVariant = 'owned' | 'in-set' | 'missing' | 'key-date' | 'complete';

export interface BadgeProps {
  variant: BadgeVariant;
  count?: number;
  children?: ReactNode;
  /** 'small' is the 18px pill used inside compact coin cards. Default 'default' (22px). */
  size?: BadgeSize;
  /** true: the label may wrap onto a second line inside a pill that grows. Default false. */
  wrap?: boolean;
}

export type BadgeSize = 'default' | 'small';

const BASE_CLASSES = 'inline-flex items-center gap-1 font-medium';

const NOWRAP_CLASSES = 'rounded-full whitespace-nowrap leading-none';

/** With `wrap`: no fixed height, so a long label can take a second line inside the pill. */
const WRAP_CLASSES: Record<BadgeSize, string> = {
  default: 'min-h-[22px] py-[3px] px-2 text-xs rounded-[11px] whitespace-normal leading-tight',
  small: 'min-h-[18px] py-[2px] px-1.5 text-[10px] rounded-[9px] whitespace-normal leading-tight',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  default: 'h-[22px] px-2 text-xs',
  small: 'h-[18px] px-1.5 text-[10px]',
};

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  owned: 'bg-accent-100 text-accent-800 border border-accent-400',
  'in-set': 'bg-surface text-neutral-800 border border-neutral-300',
  missing: 'bg-card text-neutral-800 border border-dashed border-neutral-500',
  'key-date': 'bg-accent-800 text-accent-100',
  complete: 'bg-accent-700 text-on-accent',
};

function labelKey(variant: BadgeVariant, count: number | undefined): MessageKey {
  switch (variant) {
    case 'owned':
      return 'ui.badge.owned';
    case 'in-set':
      if (count === undefined) return 'ui.badge.inThisSet';
      return count === 1 ? 'ui.badge.inOneSet' : 'ui.badge.inSets';
    case 'missing':
      return 'ui.badge.missing';
    case 'key-date':
      return 'ui.badge.keyDate';
    case 'complete':
      return 'ui.badge.complete';
  }
}

/** Small status pill: owned, in N sets, N missing, key date or complete. */
export function Badge({ variant, count, children, size = 'default', wrap = false }: BadgeProps) {
  const { t } = useTranslation();
  const n = variant === 'missing' ? (count ?? 1) : count;
  const label = t(labelKey(variant, count))
    .split('{n}')
    .join(String(n ?? ''));

  return (
    <span
      data-testid="badge"
      data-variant={variant}
      data-size={size}
      className={`${BASE_CLASSES} ${wrap ? WRAP_CLASSES[size] : `${NOWRAP_CLASSES} ${SIZE_CLASSES[size]}`} ${VARIANT_CLASSES[variant]}`}
    >
      {children ?? label}
    </span>
  );
}
