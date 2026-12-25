import type { MetadataRoute } from 'next';
import { siteOrigin } from '@/lib/site-url';

/**
 * The crawler policy, in one place. Every crawler may read the public site; the signed-in and
 * auth-only paths are disallowed. The AI search, user-triggered and training crawlers get an
 * explicit group each so the policy is visible and easy to change per bot. Each named group
 * repeats the disallow list because a crawler follows only its most specific matching group,
 * not the `*` group. To block one bot, give its group `disallow: '/'`.
 *
 * SEO tool crawlers (backlink and keyword indexes) are blocked from the whole site: they bring no
 * visitors, and each sweep keeps the API and its database awake (ADR
 * 2026-12-25-public-reads-served-from-api-memory). Search engines and the AI crawlers are unaffected.
 */
export const BLOCKED_SEO_CRAWLER_USER_AGENTS = [
  'serpstatbot',
  'AhrefsBot',
  'SemrushBot',
  'MJ12bot',
  'DotBot',
] as const;

const AI_CRAWLER_USER_AGENTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'GPTBot',
  'Claude-SearchBot',
  'Claude-User',
  'ClaudeBot',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'CCBot',
] as const;

const DISALLOWED_PATHS = [
  '/dashboard',
  '/collection',
  '/want-list',
  '/settings',
  '/admin',
  '/sets/new',
  '/sets/*/missing',
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: [...DISALLOWED_PATHS] },
      ...AI_CRAWLER_USER_AGENTS.map((bot) => ({
        userAgent: bot,
        allow: '/',
        disallow: [...DISALLOWED_PATHS],
      })),
      { userAgent: [...BLOCKED_SEO_CRAWLER_USER_AGENTS], disallow: '/' },
    ],
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
