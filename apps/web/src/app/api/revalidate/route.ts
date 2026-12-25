import { revalidateTag } from 'next/cache';
import {
  REVALIDATE_LIMIT,
  REVALIDATE_WINDOW_MS,
  createRateLimiter,
  handleRevalidate,
} from '@/lib/revalidate-request';

// Node runtime (node:crypto), never cached or prerendered.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const allow = createRateLimiter(REVALIDATE_LIMIT, REVALIDATE_WINDOW_MS);

/** See lib/revalidate-request.ts. */
export function POST(request: Request): Response {
  const outcome = handleRevalidate(request.headers.get('authorization'), {
    secret: process.env.CACHE_REFRESH_SECRET,
    allow,
    // { expire: 0 }: the next request refetches instead of being served the old data.
    expire: (tag) => revalidateTag(tag, { expire: 0 }),
  });
  if (outcome.status === 200) return Response.json({ revalidated: outcome.revalidated });
  return new Response(null, { status: outcome.status });
}
