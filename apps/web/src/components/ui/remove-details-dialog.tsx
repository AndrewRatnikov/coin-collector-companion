'use client';

import { useTranslation } from '@/lib/i18n/i18n-context';
import { ConfirmDialog } from './confirm-dialog';

export type RemoveDetailsRequest =
  | { kind: 'one'; title: string }
  | { kind: 'many'; coins: number; withDetails: number };

export interface RemoveDetailsDialogProps {
  /** null = closed. */
  request: RemoveDetailsRequest | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Asks before removing coins that have copies, a price or a note (R24). Never shows the
 * amounts or the note itself.
 */
export function RemoveDetailsDialog({ request, onConfirm, onCancel }: RemoveDetailsDialogProps) {
  const { t } = useTranslation();

  let title = '';
  let description = '';
  let confirmLabel = '';
  if (request?.kind === 'one') {
    title = t('ui.removeDetails.title').split('{title}').join(request.title);
    description = t('ui.removeDetails.body');
    confirmLabel = t('ui.removeDetails.confirm');
  } else if (request?.kind === 'many') {
    title =
      request.coins === 1
        ? t('ui.removeDetails.bulkTitleOne')
        : t('ui.removeDetails.bulkTitle').split('{n}').join(String(request.coins));
    description = t('ui.removeDetails.bulkBody').split('{n}').join(String(request.withDetails));
    confirmLabel = t('ui.removeDetails.bulkConfirm');
  }

  return (
    <ConfirmDialog
      open={request !== null}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel={t('common.cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
      testIdPrefix="remove-details"
      variant="danger"
      manageFocus
    />
  );
}
