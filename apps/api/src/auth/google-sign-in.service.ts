import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sanitizeReturnTo, type GoogleSignInErrorCode } from '@coin-collector/shared';
import { PrismaService } from '../prisma/prisma.service';
import { resolveFrontendUrl } from './frontend-url';
import {
  GOOGLE_AUTH_CLIENT,
  readGoogleAuthConfig,
  type GoogleAuthClient,
  type GoogleIdTokenClaims,
} from './google-auth.client';
import { TokenService } from './token.service';

export const GOOGLE_STATE_COOKIE_NAME = 'googleOAuthState';
export const GOOGLE_STATE_COOKIE_TTL_MS = 10 * 60 * 1000;
// The auth controller lives under the global api/v1 prefix, so the cookie only travels to
// /api/v1/auth/* (the start and callback routes), never to the rest of the API.
export const GOOGLE_STATE_COOKIE_PATH = '/api/v1/auth';

/** Signed (cookie-parser with JWT_SECRET), httpOnly, SameSite=Lax, 10 minutes. Secure in production. */
export function googleStateCookieOptions() {
  return {
    httpOnly: true as const,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: GOOGLE_STATE_COOKIE_PATH,
    maxAge: GOOGLE_STATE_COOKIE_TTL_MS,
    signed: true as const,
  };
}

/** The same attributes without maxAge, so res.clearCookie clears exactly the cookie that was set. */
export function clearedGoogleStateCookieOptions() {
  return {
    httpOnly: true as const,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: GOOGLE_STATE_COOKIE_PATH,
    signed: true as const,
  };
}

export interface GoogleStatePayload {
  state: string;
  codeVerifier: string;
  nonce: string;
  returnTo: string;
}

const STATE_PAYLOAD_FIELDS = ['state', 'codeVerifier', 'nonce', 'returnTo'] as const;

/**
 * JSON.parse of the signed cookie's value; null for anything that is not a string holding an
 * object with four non-empty string fields (cookie-parser gives `false` for a bad signature).
 */
export function parseGoogleStateCookie(raw: unknown): GoogleStatePayload | null {
  if (typeof raw !== 'string') {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  for (const field of STATE_PAYLOAD_FIELDS) {
    const value = record[field];
    if (typeof value !== 'string' || value === '') {
      return null;
    }
  }
  return {
    state: record.state as string,
    codeVerifier: record.codeVerifier as string,
    nonce: record.nonce as string,
    returnTo: record.returnTo as string,
  };
}

/** base64url(sha256(verifier)), the PKCE S256 challenge. */
export function pkceChallenge(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier).digest('base64url');
}

export type GoogleUserResolution =
  | { kind: 'signed-in'; userId: string; created: boolean }
  | { kind: 'refused'; code: 'unverified' | 'failed' };

export interface GoogleCallbackQuery {
  code?: unknown;
  state?: unknown;
  error?: unknown;
}

export interface GoogleCallbackOutcome {
  redirectUrl: string;
  refreshToken: string | null;
}

function randomToken(): string {
  // 32 random bytes -> 43 base64url characters (a valid PKCE verifier length).
  return randomBytes(32).toString('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * "Continue with Google". Google only proves who the user is; the session is the app's own
 * (TokenService's rotating refresh token, as after POST /auth/login). State, PKCE verifier and
 * nonce live in a short-lived signed cookie, not a server session. No token or email is ever
 * put in a URL or a log line.
 */
@Injectable()
export class GoogleSignInService {
  private readonly logger = new Logger(GoogleSignInService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
    private readonly config: ConfigService,
    @Inject(GOOGLE_AUTH_CLIENT) private readonly googleClient: GoogleAuthClient,
  ) {}

  /** The off switch: false unless all three GOOGLE_* vars are set. */
  isEnabled(): boolean {
    return readGoogleAuthConfig(this.config) !== null;
  }

  async start(rawReturnTo: unknown): Promise<{ redirectUrl: string; cookieValue: string }> {
    const state = randomToken();
    const codeVerifier = randomToken();
    const nonce = randomToken();
    const returnTo = sanitizeReturnTo(rawReturnTo);

    const redirectUrl = this.googleClient.authorizationUrl({
      state,
      codeChallenge: pkceChallenge(codeVerifier),
      nonce,
    });
    const payload: GoogleStatePayload = { state, codeVerifier, nonce, returnTo };
    return { redirectUrl, cookieValue: JSON.stringify(payload) };
  }

  /** Handles GET /auth/google/callback. Never throws: every failure becomes /login?error=<code>. */
  async complete(query: GoogleCallbackQuery, rawCookie: unknown): Promise<GoogleCallbackOutcome> {
    const frontend = resolveFrontendUrl(this.config);
    const fail = (code: GoogleSignInErrorCode): GoogleCallbackOutcome => {
      this.logger.warn(`Google sign-in failed: ${code}`);
      return { redirectUrl: `${frontend}/login?error=${code}`, refreshToken: null };
    };

    try {
      const cookie = parseGoogleStateCookie(rawCookie);

      if (query.error !== undefined) {
        return fail('cancelled');
      }
      if (
        cookie === null ||
        typeof query.state !== 'string' ||
        query.state === '' ||
        !safeEqual(query.state, cookie.state)
      ) {
        return fail('state');
      }
      if (typeof query.code !== 'string' || query.code === '') {
        return fail('failed');
      }

      let claims: GoogleIdTokenClaims;
      try {
        claims = await this.googleClient.exchangeCode({ code: query.code, codeVerifier: cookie.codeVerifier });
      } catch {
        return fail('failed');
      }
      if (claims.nonce !== cookie.nonce) {
        return fail('failed');
      }

      const resolution = await this.resolveUser(claims);
      if (resolution.kind === 'refused') {
        return fail(resolution.code);
      }

      const { rawToken } = await this.tokenService.issue(resolution.userId);
      const returnTo = encodeURIComponent(sanitizeReturnTo(cookie.returnTo));
      return {
        redirectUrl: `${frontend}/auth/callback?returnTo=${returnTo}${resolution.created ? '&new=1' : ''}`,
        refreshToken: rawToken,
      };
    } catch {
      return fail('failed');
    }
  }

  /**
   * In order: (a) an identity with this sub signs its user in; (d) otherwise an unverified email
   * is refused; (b) a user with the same email (case-insensitive) gets the identity linked,
   * unless they already have a Google identity; (c) otherwise a new user with a null
   * passwordHash is created with the identity. Database errors propagate.
   */
  async resolveUser(claims: GoogleIdTokenClaims): Promise<GoogleUserResolution> {
    const identity = await this.prisma.userIdentity.findUnique({
      where: { provider_providerUserId: { provider: 'google', providerUserId: claims.sub } },
      select: { userId: true },
    });
    if (identity) {
      return { kind: 'signed-in', userId: identity.userId, created: false };
    }

    if (!claims.emailVerified) {
      return { kind: 'refused', code: 'unverified' };
    }

    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: claims.email, mode: 'insensitive' } },
      select: { id: true, identities: { where: { provider: 'google' }, select: { id: true } } },
    });
    if (existing) {
      if (existing.identities.length > 0) {
        // A second Google account for the same email: refuse rather than relink.
        return { kind: 'refused', code: 'failed' };
      }
      await this.prisma.userIdentity.create({
        data: { userId: existing.id, provider: 'google', providerUserId: claims.sub, email: claims.email },
      });
      return { kind: 'signed-in', userId: existing.id, created: false };
    }

    const created = await this.prisma.user.create({
      data: {
        email: claims.email.trim().toLowerCase(),
        passwordHash: null,
        identities: { create: { provider: 'google', providerUserId: claims.sub, email: claims.email } },
      },
      select: { id: true },
    });
    return { kind: 'signed-in', userId: created.id, created: true };
  }
}
