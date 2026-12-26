'use client';

import { fill } from '@/lib/fill-template';
import { useWaitingCount } from '@/lib/hooks/use-pending-owned';
import { useTranslation } from '@/lib/i18n/i18n-context';

const LINE_CLASSES = 'm-0 min-h-[20px] text-sm leading-[20px] text-neutral-700 print:hidden';

/**
 * How many marked coins the server doesn't have yet. With `reserve` the line keeps its height at
 * zero, so the coin buttons below don't move while marks come and go.
 */
export function WaitingMarks({ reserve = false }: { reserve?: boolean }) {
  const { t } = useTranslation();
  const count = useWaitingCount();

  if (count === 0) return reserve ? <p aria-hidden="true" className={LINE_CLASSES} /> : null;
  return (
    <p data-testid="waiting-marks" className={LINE_CLASSES}>
      {count === 1 ? t('wantList.waitingOne') : fill(t('wantList.waitingOther'), { n: count })}
    </p>
  );
}
