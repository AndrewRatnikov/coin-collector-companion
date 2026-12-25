import type { Metadata } from 'next';
import { HomePageView } from '@/components/landing/home-page-view';
import { loadHomeInitialData } from '@/lib/server-home';
import { siteOrigin } from '@/lib/site-url';

/** Only `/` gets this canonical; the root layout stays canonical-free so no other page inherits it. */
export function generateMetadata(): Metadata {
  return { alternates: { canonical: `${siteOrigin()}/` } };
}

/** The landing counts come from the server's data cache; any that failed load in the browser. */
export default async function Home() {
  return <HomePageView initialData={await loadHomeInitialData()} />;
}
