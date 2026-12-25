import type { Metadata } from 'next';
import { OfflineView } from '@/components/pwa/offline-view';

export const metadata: Metadata = {
  robots: { index: false },
};

/** Where the service worker sends a navigation it can't answer without a connection. */
export default function OfflinePage() {
  return <OfflineView />;
}
