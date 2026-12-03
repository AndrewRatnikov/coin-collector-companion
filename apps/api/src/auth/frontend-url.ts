import { ConfigService } from '@nestjs/config';
import { parseCorsOrigins } from '../configure-app';

/**
 * The web app's origin, used for password reset links and the Google sign-in redirects.
 * FRONTEND_URL, else the first CORS_ORIGIN entry (never the raw comma-separated list), else the
 * local web dev server; trailing slashes are trimmed.
 */
export function resolveFrontendUrl(config: ConfigService): string {
  const url =
    config.get<string>('FRONTEND_URL') || parseCorsOrigins(config.get<string>('CORS_ORIGIN'))[0] || 'http://localhost:3000';
  return url.replace(/\/+$/, '');
}
