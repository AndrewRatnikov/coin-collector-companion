import { useEffect, useState } from 'react';
import type { SharedSetProgress } from '@coin-collector/shared';
import { getPublicSetProgress } from '@/lib/public-sets-api';

/**
 * The progress a set's owner shares on its public page; null while loading, when it isn't shared,
 * and after any failure (the page works without it, so nothing is reported).
 *
 * Kept in component state on purpose, not in React Query: the owner can turn sharing off at any
 * time, so an earlier visit's answer must never be shown again.
 */
export function useOwnerProgress(setId: string): SharedSetProgress | null {
  const [result, setResult] = useState<{ setId: string; progress: SharedSetProgress } | null>(null);

  useEffect(() => {
    let latest = 0;

    const load = () => {
      latest += 1;
      const request = latest;
      getPublicSetProgress(setId).then(
        (progress) => {
          if (request === latest) setResult({ setId, progress });
        },
        () => {},
      );
    };

    // The back/forward cache restores the page with its old state and runs no effect.
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setResult(null);
      load();
    };

    load();
    window.addEventListener('pageshow', onPageShow);
    return () => {
      latest += 1; // a running request's answer is now ignored
      window.removeEventListener('pageshow', onPageShow);
      setResult(null);
    };
  }, [setId]);

  // The first render after setId changes still holds the previous set's answer.
  return result?.setId === setId ? result.progress : null;
}
