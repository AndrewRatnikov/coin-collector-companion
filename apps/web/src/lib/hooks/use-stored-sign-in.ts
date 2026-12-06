'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getStoredToken } from '@/lib/auth-token';

/**
 * Whether a sign-in token is stored: null until checked after mount (so the
 * server HTML and the first client render agree), then re-checked whenever the
 * pathname changes. Same check SiteNav runs; no API call.
 */
export function useStoredSignIn(): boolean | null {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    setSignedIn(Boolean(getStoredToken()));
  }, [pathname]);

  return signedIn;
}
