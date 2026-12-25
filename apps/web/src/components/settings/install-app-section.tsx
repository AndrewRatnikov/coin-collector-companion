'use client';

import { useSyncExternalStore } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { isAppleMobile, isStandalone, useInstallPrompt } from '@/lib/pwa/install-prompt';

const neverChanges = () => () => {};

/** False on the server and during hydration: what to show depends on the device. */
function useIsClient(): boolean {
  return useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );
}

/**
 * "Install the app" in Settings: a button where the browser offers a prompt, the manual steps on
 * iPhone and iPad, and nothing once installed or where neither applies.
 */
export function InstallAppSection() {
  const { t } = useTranslation();
  const { canPrompt, prompt } = useInstallPrompt();
  const isClient = useIsClient();

  if (!isClient || isStandalone() || (!canPrompt && !isAppleMobile())) return null;

  return (
    <section
      data-testid="settings-install"
      className="flex w-full max-w-[420px] flex-col gap-4 border-t border-[var(--color-divider)] pt-6"
    >
      <h2 className="text-[20px] font-normal [font-family:var(--font-heading)]">
        {t('settings.installTitle')}
      </h2>
      <p className="text-sm text-[var(--color-neutral-600)]">{t('settings.installBody')}</p>

      {canPrompt ? (
        <button
          type="button"
          data-testid="settings-install-button"
          onClick={() => void prompt()}
          className="w-fit rounded-[2px] bg-[var(--color-accent)] px-[26px] py-[13px] text-[12px] font-medium uppercase tracking-[0.1em] text-[var(--color-bg)] hover:bg-[color-mix(in_srgb,var(--color-accent)_86%,#000)]"
        >
          {t('settings.installButton')}
        </button>
      ) : (
        <>
          <ol
            data-testid="settings-install-steps"
            className="m-0 flex list-decimal flex-col gap-1 pl-6 text-sm"
          >
            <li>{t('settings.installStepShare')}</li>
            <li>{t('settings.installStepAdd')}</li>
          </ol>
          <p className="text-sm text-[var(--color-neutral-600)]">{t('settings.installNote')}</p>
        </>
      )}
    </section>
  );
}
