import type { Metadata } from 'next';
import { HomePageView } from '@/components/landing/home-page-view';
import { siteOrigin } from '@/lib/site-url';

/** Only `/` gets this canonical; the root layout stays canonical-free so no other page inherits it. */
export function generateMetadata(): Metadata {
  return { alternates: { canonical: `${siteOrigin()}/` } };
}

export default function Home() {
  return <HomePageView />;
}
