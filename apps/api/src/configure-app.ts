import { Logger, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

export interface TrustProxyHopsResult {
  hops: number;
  invalid: boolean;
}

const logger = new Logger('ConfigureApp');

/**
 * Parses TRUST_PROXY_HOPS: the number of reverse-proxy hops whose X-Forwarded-For entries are
 * trusted when Express computes req.ip. Unset/empty means 0 (trust nothing). Anything that is
 * not a non-negative integer is invalid and falls back to 0. Never returns `true`, which would
 * let clients spoof X-Forwarded-For to dodge rate limits.
 */
export function parseTrustProxyHops(raw: string | undefined): TrustProxyHopsResult {
  if (raw === undefined) {
    return { hops: 0, invalid: false };
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { hops: 0, invalid: false };
  }
  if (/^\d+$/.test(trimmed)) {
    const hops = Number(trimmed);
    if (Number.isSafeInteger(hops)) {
      return { hops, invalid: false };
    }
  }
  return { hops: 0, invalid: true };
}

/**
 * Parses CORS_ORIGIN: a comma-separated list of browser origins allowed in addition to
 * http://localhost:3000. Each entry is trimmed and empty entries are dropped; entries are
 * otherwise kept exactly as given and in order (the reset-link fallback uses the first one).
 */
export function parseCorsOrigins(raw: string | undefined): string[] {
  if (raw === undefined) {
    return [];
  }
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '');
}

const IMPORT_CONFIRM_PATH = '/api/v1/collection/import/confirm';
const IMPORT_CONFIRM_JSON_LIMIT = '5mb';
const JSON_MEDIA_TYPE = /^application\/(?:[\w.!#$%&'*^`|~-]+\+)?json$/i;

interface BodyParserRequest {
  originalUrl?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
}

/** True only for a JSON body sent to the import confirm path (query string ignored). */
function isImportConfirmJson(req: unknown): boolean {
  const { originalUrl, url, headers } = req as BodyParserRequest;
  const path = (originalUrl ?? url ?? '').split('?')[0];
  if (path !== IMPORT_CONFIRM_PATH) {
    return false;
  }
  const contentType = headers['content-type'];
  if (typeof contentType !== 'string') {
    return false;
  }
  return JSON_MEDIA_TYPE.test(contentType.split(';')[0].trim());
}

/**
 * Shared app setup used by main.ts and the e2e tests: trust proxy, security headers (helmet),
 * cookie parsing (signed cookies verified with JWT_SECRET), credentialed CORS, a 1 MB JSON body limit (5 MB for the import confirm only), the api/v1 prefix and the validation pipe.
 */
export function configureApp(app: NestExpressApplication): void {
  const raw = process.env.TRUST_PROXY_HOPS;
  const { hops, invalid } = parseTrustProxyHops(raw);
  if (invalid) {
    logger.warn(`Invalid TRUST_PROXY_HOPS value "${raw}"; expected a non-negative integer. Falling back to 0.`);
  }
  app.set('trust proxy', hops);

  // Security headers with helmet's defaults on purpose (see the security-headers ADR in docs/adr/):
  // Swagger UI at /api/docs (mounted by main.ts after this call) works under the default CSP, and
  // CORP/COOP same-origin don't affect the web app's CORS-mode fetch calls.
  app.use(helmet());

  // The secret lets cookie-parser verify signed cookies (the short-lived Google sign-in state
  // cookie, read from req.signedCookies). The refresh cookie stays unsigned (req.cookies).
  app.use(cookieParser(process.env.JWT_SECRET));

  app.enableCors({
    origin: [...parseCorsOrigins(process.env.CORS_ORIGIN), 'http://localhost:3000'],
    credentials: true,
  });

  // The import confirm (2,000 ids with grades and details, plus up to 200 submissions) may send
  // up to 5 MB of JSON; every other route keeps 1 MB, since bodies are parsed before
  // authentication. body-parser skips a request whose body the first parser already read.
  // Registered before init, so Nest skips its own default JSON parser.
  app.useBodyParser('json', { limit: IMPORT_CONFIRM_JSON_LIMIT, type: isImportConfirmJson });
  app.useBodyParser('json', { limit: '1mb' });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
}
