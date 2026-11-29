/**
 * Keep-warm worker (growth backlog 1.5): a Cloudflare Worker cron trigger that GETs the API's
 * public health route every 10 minutes, so the Render free web service never reaches its
 * 15-minute idle limit. It serves no routes, so there is no fetch() handler.
 */

export interface Env {
  HEALTH_URL: string;
}

/** The parts of the Workers ExecutionContext the handler uses. */
export interface ScheduledContext {
  waitUntil(promise: Promise<unknown>): void;
}

/** The parts of the Workers ScheduledController the handler may read (it reads none). */
export interface ScheduledControllerLike {
  cron?: string;
  scheduledTime?: number;
}

export const USER_AGENT = 'coin-companion-keep-warm';
export const TIMEOUT_MS = 60_000;

/** GETs url once; resolves after exactly one log line; never rejects. */
export async function ping(url: string): Promise<void> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    const ms = Date.now() - started;
    if (response.status === 200) {
      console.log(`keep-warm: GET ${url} -> ${response.status} in ${ms} ms`);
    } else {
      console.error(`keep-warm: GET ${url} -> ${response.status} in ${ms} ms (expected 200)`);
    }
  } catch (err) {
    if (controller.signal.aborted) {
      console.error(`keep-warm: GET ${url} timed out after ${TIMEOUT_MS} ms`);
    } else {
      const ms = Date.now() - started;
      const message = err instanceof Error ? err.message : String(err);
      console.error(`keep-warm: GET ${url} failed after ${ms} ms: ${message}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

const worker = {
  scheduled(_controller: ScheduledControllerLike, env: Env, ctx: ScheduledContext): Promise<void> {
    const pending = ping(env.HEALTH_URL);
    ctx.waitUntil(pending);
    return pending;
  },
};

export default worker;
