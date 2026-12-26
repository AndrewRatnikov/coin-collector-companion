'use client';

import { useEffect, useState } from 'react';
import { WaitingMarks } from '@/components/pwa/waiting-marks';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import { readShellPaths } from '@/lib/pwa/service-worker';
import { formatSavedAt, listSavedLists, type SavedListEntry } from '@/lib/saved-lists';

/** The want lists that open without a connection: both the data and the page are stored. */
export function OfflineView() {
  const { t, locale } = useTranslation();
  // null until the device has been read, so the "nothing saved" text never flashes.
  const [entries, setEntries] = useState<SavedListEntry[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void readShellPaths().then((paths) => {
      if (!cancelled) setEntries(listSavedLists().filter((entry) => paths.includes(entry.path)));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main
      data-testid="offline-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 px-[clamp(20px,5vw,48px)] py-10"
    >
      <div className="flex flex-col gap-1">
        <h1 className="m-0 font-[family-name:var(--font-heading)] text-[40px] font-semibold leading-[1.1] text-text max-[719px]:text-[30px]">
          {t('wantList.savedListsTitle')}
        </h1>
        <p className="text-sm text-neutral-700">{t('wantList.savedListsIntro')}</p>
      </div>
      <WaitingMarks />

      {entries !== null && entries.length === 0 && (
        <p data-testid="offline-list-empty" className="text-sm text-text">
          {t('wantList.savedListsEmpty')}
        </p>
      )}

      {entries !== null && entries.length > 0 && (
        <ul
          data-testid="offline-list"
          className="m-0 flex list-none flex-col border-t border-divider p-0"
        >
          {entries.map((entry) => (
            <li key={entry.path} className="border-b border-divider">
              {/* Not next/link: a plain link is a navigation, which the service worker answers. */}
              <a
                href={entry.path}
                data-testid="offline-list-link"
                className="flex min-h-11 flex-col justify-center py-3 text-[15px] font-medium text-accent-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
              >
                {entry.name === null
                  ? t('wantList.title')
                  : resolveLocalizedText(entry.name, locale)}
                <span
                  data-testid="offline-list-date"
                  className="text-[13px] font-normal text-neutral-700"
                >
                  {fill(t('wantList.savedOn'), { date: formatSavedAt(entry.savedAt, locale) })}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
