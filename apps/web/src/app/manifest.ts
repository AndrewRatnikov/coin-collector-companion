import type { MetadataRoute } from 'next';
import { THEME_COLOR_LIGHT } from '@/lib/theme/theme-preference';

/** The installed app. Next links this from every page. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    start_url: '/',
    scope: '/',
    name: 'Coin Collector Companion',
    short_name: 'Coin Companion',
    display: 'standalone',
    theme_color: THEME_COLOR_LIGHT,
    background_color: THEME_COLOR_LIGHT,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
