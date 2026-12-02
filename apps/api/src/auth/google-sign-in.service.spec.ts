/**
 * Tests for: GoogleSignInService and its helpers (apps/api/src/auth/google-sign-in.service.ts)
 * Contract source: plan.md § Approach 3c, Interface Contract → Service: GoogleSignInService
 * Covers criteria: #7 (cookie attributes, start), #8 (returnTo rule), #9 (state check),
 *                  #10 (nonce check, code exchange), #11 (resolution order), #12 (success redirect,
 *                  new=1 only for a created user), #13 (failure codes), #14 (isEnabled)
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService, TokenService, ConfigService and the GoogleAuthClient are all fakes: no DB,
 * network or Google.
 */

import { createHash } from 'crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { TokenService } from './token.service';
import {
  GOOGLE_AUTH_CLIENT,
  type GoogleAuthClient,
  type GoogleAuthorizationParams,
  type GoogleIdTokenClaims,
} from './google-auth.client';
import {
  GOOGLE_STATE_COOKIE_NAME,
  GOOGLE_STATE_COOKIE_PATH,
  GOOGLE_STATE_COOKIE_TTL_MS,
  GoogleSignInService,
  clearedGoogleStateCookieOptions,
  googleStateCookieOptions,
  parseGoogleStateCookie,
  pkceChallenge,
} from './google-sign-in.service';

const FRONTEND = 'https://web.example';
const USER_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const OTHER_USER_ID = '9b2f1c3e-6a47-4d8e-8f10-2c5d7e9a1b34';

const ENV_ON: Record<string, string | undefined> = {
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
  GOOGLE_REDIRECT_URI: 'https://api.example/api/v1/auth/google/callback',
  FRONTEND_URL: FRONTEND,
};

describe('googleStateCookieOptions / clearedGoogleStateCookieOptions', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('exposes the cookie name, ttl and path', () => {
    expect(GOOGLE_STATE_COOKIE_NAME).toBe('googleOAuthState');
    expect(GOOGLE_STATE_COOKIE_TTL_MS).toBe(10 * 60 * 1000);
    expect(GOOGLE_STATE_COOKIE_PATH).toBe('/api/v1/auth');
  });

  it('is signed, httpOnly, SameSite=Lax, 10 minutes, scoped to the auth path', () => {
    expect(googleStateCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/v1/auth',
      maxAge: 600000,
      signed: true,
    });
  });

  it('is Secure only in production, read at call time', () => {
    process.env.NODE_ENV = 'production';
    expect(googleStateCookieOptions().secure).toBe(true);
    expect(clearedGoogleStateCookieOptions().secure).toBe(true);
    process.env.NODE_ENV = 'test';
    expect(googleStateCookieOptions().secure).toBe(false);
    expect(clearedGoogleStateCookieOptions().secure).toBe(false);
  });

  it('the cleared options match the set options except for maxAge (so the browser clears the same cookie)', () => {
    const set = googleStateCookieOptions();
    const cleared = clearedGoogleStateCookieOptions();
    expect(cleared).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/v1/auth',
      signed: true,
      secure: set.secure,
    });
    expect(cleared).not.toHaveProperty('maxAge');
  });
});

describe('parseGoogleStateCookie', () => {
  const payload = { state: 's', codeVerifier: 'v', nonce: 'n', returnTo: '/sets' };

  it('parses a JSON string holding the four fields', () => {
    expect(parseGoogleStateCookie(JSON.stringify(payload))).toEqual(payload);
  });

  it('parses a different payload to a different result', () => {
    const other = { state: 's2', codeVerifier: 'v2', nonce: 'n2', returnTo: '/dashboard' };
    expect(parseGoogleStateCookie(JSON.stringify(other))).toEqual(other);
  });

  it.each([
    ['undefined', undefined],
    ['false (bad signature)', false],
    ['an object', payload],
    ['not JSON', 'not-json'],
    ['a JSON array', '[]'],
    ['JSON null', 'null'],
    ['a missing field', JSON.stringify({ state: 's', codeVerifier: 'v', nonce: 'n' })],
    ['an empty field', JSON.stringify({ ...payload, nonce: '' })],
    ['a non-string field', JSON.stringify({ ...payload, state: 5 })],
  ])('returns null for %s', (_label, raw) => {
    expect(parseGoogleStateCookie(raw)).toBeNull();
  });
});

describe('pkceChallenge', () => {
  it('is base64url(sha256(verifier))', () => {
    const verifier = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';
    const expected = createHash('sha256').update(verifier).digest('base64url');
    expect(pkceChallenge(verifier)).toBe(expected);
  });

  it('differs for different verifiers', () => {
    expect(pkceChallenge('verifier-one')).not.toBe(pkceChallenge('verifier-two'));
  });
});

describe('GoogleSignInService', () => {
  let service: GoogleSignInService;
  let prisma: {
    userIdentity: { findUnique: jest.Mock; create: jest.Mock };
    user: { findFirst: jest.Mock; create: jest.Mock };
  };
  let tokenService: { issue: jest.Mock };
  let env: Record<string, string | undefined>;
  let authParams: GoogleAuthorizationParams[];
  let claimsToReturn: (nonce: string) => GoogleIdTokenClaims;
  let exchangeCode: jest.Mock;
  let fakeClient: GoogleAuthClient;

  const verifiedClaims = (overrides: Partial<GoogleIdTokenClaims> = {}) => (nonce: string): GoogleIdTokenClaims => ({
    sub: 'google-sub-1',
    email: 'Collector@Example.com',
    emailVerified: true,
    nonce,
    ...overrides,
  });

  beforeEach(async () => {
    prisma = {
      userIdentity: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({}) },
      user: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: USER_ID }) },
    };
    tokenService = {
      issue: jest.fn().mockResolvedValue({
        rawToken: 'raw-refresh-token',
        familyId: 'family-1',
        expiresAt: new Date('2027-01-01T00:00:00.000Z'),
      }),
    };
    env = { ...ENV_ON };
    authParams = [];
    claimsToReturn = verifiedClaims();
    exchangeCode = jest.fn(async () => claimsToReturn(authParams[authParams.length - 1]?.nonce ?? 'no-start'));
    fakeClient = {
      authorizationUrl: jest.fn((params: GoogleAuthorizationParams) => {
        authParams.push(params);
        return `https://accounts.google.com/auth?state=${params.state}`;
      }),
      exchangeCode,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GoogleSignInService,
        { provide: PrismaService, useValue: prisma },
        { provide: TokenService, useValue: tokenService },
        { provide: ConfigService, useValue: { get: jest.fn((k: string) => env[k]) } },
        { provide: GOOGLE_AUTH_CLIENT, useValue: fakeClient },
      ],
    }).compile();

    service = module.get(GoogleSignInService);
  });

  async function begin(returnTo: unknown = '/sets') {
    const started = await service.start(returnTo);
    const cookie = JSON.parse(started.cookieValue) as { state: string; codeVerifier: string; nonce: string; returnTo: string };
    return { started, cookie };
  }

  describe('isEnabled', () => {
    it('is true when all three vars are set', () => {
      expect(service.isEnabled()).toBe(true);
    });

    it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'])('is false when %s is unset', (key) => {
      env[key] = undefined;
      expect(service.isEnabled()).toBe(false);
    });
  });

  describe('start', () => {
    it('redirects to the client URL and builds the cookie from the same state, verifier and nonce', async () => {
      const { started, cookie } = await begin('/sets');

      expect(authParams).toHaveLength(1);
      expect(started.redirectUrl).toBe(`https://accounts.google.com/auth?state=${authParams[0].state}`);
      expect(cookie.state).toBe(authParams[0].state);
      expect(cookie.nonce).toBe(authParams[0].nonce);
      expect(authParams[0].codeChallenge).toBe(pkceChallenge(cookie.codeVerifier));
      expect(cookie.returnTo).toBe('/sets');
    });

    it('generates fresh random state, verifier and nonce on every call (not equal to each other)', async () => {
      const a = (await begin()).cookie;
      const b = (await begin()).cookie;

      expect(a.state).not.toBe(b.state);
      expect(a.codeVerifier).not.toBe(b.codeVerifier);
      expect(a.nonce).not.toBe(b.nonce);
      expect(new Set([a.state, a.codeVerifier, a.nonce]).size).toBe(3);
      expect(a.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    });

    it('keeps a safe relative returnTo and drops everything else to /dashboard', async () => {
      expect((await begin('/sets/abc?view=album')).cookie.returnTo).toBe('/sets/abc?view=album');
      for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'http://evil.com/x', 'javascript:alert(1)', 'sets', undefined, ['/x']]) {
        expect((await begin(bad)).cookie.returnTo).toBe('/dashboard');
      }
    });

    it('does not touch the database', async () => {
      await begin();
      expect(prisma.userIdentity.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('resolveUser (criterion #11)', () => {
    const claims = (overrides: Partial<GoogleIdTokenClaims> = {}): GoogleIdTokenClaims => ({
      sub: 'google-sub-1',
      email: 'Collector@Example.com',
      emailVerified: true,
      nonce: 'n',
      ...overrides,
    });

    it('(a) signs in the user whose identity matches the sub, without any write', async () => {
      prisma.userIdentity.findUnique.mockResolvedValue({ userId: USER_ID });

      const result = await service.resolveUser(claims());

      expect(prisma.userIdentity.findUnique).toHaveBeenCalledWith({
        where: { provider_providerUserId: { provider: 'google', providerUserId: 'google-sub-1' } },
        select: { userId: true },
      });
      expect(result).toEqual({ kind: 'signed-in', userId: USER_ID, created: false });
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
      expect(prisma.userIdentity.create).not.toHaveBeenCalled();
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('(a) resolves the user matching the given sub, not a fixed one', async () => {
      prisma.userIdentity.findUnique.mockImplementation(
        async ({ where }: { where: { provider_providerUserId: { providerUserId: string } } }) =>
          where.provider_providerUserId.providerUserId === 'sub-other' ? { userId: OTHER_USER_ID } : { userId: USER_ID },
      );

      expect(await service.resolveUser(claims({ sub: 'sub-other' }))).toEqual({
        kind: 'signed-in',
        userId: OTHER_USER_ID,
        created: false,
      });
      expect(await service.resolveUser(claims({ sub: 'sub-main' }))).toEqual({
        kind: 'signed-in',
        userId: USER_ID,
        created: false,
      });
    });

    it('(a) still signs in when Google now says the email is unverified', async () => {
      prisma.userIdentity.findUnique.mockResolvedValue({ userId: USER_ID });

      expect(await service.resolveUser(claims({ emailVerified: false }))).toEqual({
        kind: 'signed-in',
        userId: USER_ID,
        created: false,
      });
    });

    it('(b) links to an existing user with the same email (case-insensitive) and signs in', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: USER_ID, identities: [] });

      const result = await service.resolveUser(claims());

      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { email: { equals: 'Collector@Example.com', mode: 'insensitive' } },
        select: { id: true, identities: { where: { provider: 'google' }, select: { id: true } } },
      });
      expect(prisma.userIdentity.create).toHaveBeenCalledWith({
        data: { userId: USER_ID, provider: 'google', providerUserId: 'google-sub-1', email: 'Collector@Example.com' },
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(result).toEqual({ kind: 'signed-in', userId: USER_ID, created: false });
    });

    it('(b) refuses with "failed" and writes nothing when that user already has another Google identity', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: USER_ID, identities: [{ id: 'identity-1' }] });

      const result = await service.resolveUser(claims({ sub: 'second-google-account' }));

      expect(result).toEqual({ kind: 'refused', code: 'failed' });
      expect(prisma.userIdentity.create).not.toHaveBeenCalled();
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('(c) creates a user with a null passwordHash, a lowercased email and the identity, flagged as created', async () => {
      const result = await service.resolveUser(claims());

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          email: 'collector@example.com',
          passwordHash: null,
          identities: {
            create: { provider: 'google', providerUserId: 'google-sub-1', email: 'Collector@Example.com' },
          },
        },
        select: { id: true },
      });
      expect(result).toEqual({ kind: 'signed-in', userId: USER_ID, created: true });
      expect(prisma.userIdentity.create).not.toHaveBeenCalled();
    });

    it('(c) uses the sub and email it was given', async () => {
      await service.resolveUser(claims({ sub: 'sub-zzz', email: '  Other@Example.org ' }));

      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data.email).toBe('other@example.org');
      expect(data.identities.create.providerUserId).toBe('sub-zzz');
    });

    it('(d) refuses an unverified email with "unverified" and writes nothing', async () => {
      const result = await service.resolveUser(claims({ emailVerified: false }));

      expect(result).toEqual({ kind: 'refused', code: 'unverified' });
      expect(prisma.userIdentity.create).not.toHaveBeenCalled();
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('(d) does not link an existing account when the email is unverified', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: USER_ID, identities: [] });

      const result = await service.resolveUser(claims({ emailVerified: false }));

      expect(result).toEqual({ kind: 'refused', code: 'unverified' });
      expect(prisma.userIdentity.create).not.toHaveBeenCalled();
    });

    it('propagates a database error (e.g. a unique-constraint race) for complete() to map', async () => {
      prisma.user.create.mockRejectedValue(new Error('P2002'));

      await expect(service.resolveUser(claims())).rejects.toThrow('P2002');
    });
  });

  describe('complete', () => {
    const failure = (code: string) => ({ redirectUrl: `${FRONTEND}/login?error=${code}`, refreshToken: null });

    it('on success: issues the refresh token and redirects to the web callback with a new=1 flag for a created user', async () => {
      const { started, cookie } = await begin('/sets');

      const outcome = await service.complete({ code: 'auth-code', state: cookie.state }, started.cookieValue);

      expect(exchangeCode).toHaveBeenCalledWith({ code: 'auth-code', codeVerifier: cookie.codeVerifier });
      expect(tokenService.issue).toHaveBeenCalledWith(USER_ID);
      expect(outcome).toEqual({
        redirectUrl: 'https://web.example/auth/callback?returnTo=%2Fsets&new=1',
        refreshToken: 'raw-refresh-token',
      });
    });

    it('omits new=1 when the user already existed (identity match)', async () => {
      prisma.userIdentity.findUnique.mockResolvedValue({ userId: OTHER_USER_ID });
      const { started, cookie } = await begin('/sets');

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome.redirectUrl).toBe('https://web.example/auth/callback?returnTo=%2Fsets');
      expect(tokenService.issue).toHaveBeenCalledWith(OTHER_USER_ID);
      expect(outcome.refreshToken).toBe('raw-refresh-token');
    });

    it('omits new=1 when an existing account is linked by verified email', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: OTHER_USER_ID, identities: [] });
      const { started, cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome.redirectUrl).toBe('https://web.example/auth/callback?returnTo=%2Fdashboard');
      expect(prisma.userIdentity.create).toHaveBeenCalledTimes(1);
    });

    it('uses the /dashboard default in the success redirect when returnTo was invalid at start', async () => {
      const { started, cookie } = await begin('//evil.com');

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome.redirectUrl).toBe('https://web.example/auth/callback?returnTo=%2Fdashboard&new=1');
    });

    it('re-validates returnTo from the cookie before putting it in the redirect', async () => {
      const { cookie } = await begin();
      const tampered = JSON.stringify({ ...cookie, returnTo: '//evil.com' });

      const outcome = await service.complete({ code: 'c', state: cookie.state }, tampered);

      expect(outcome.redirectUrl).toBe('https://web.example/auth/callback?returnTo=%2Fdashboard&new=1');
    });

    it('never puts a token or the email in the success URL', async () => {
      const { started, cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome.redirectUrl).not.toContain('raw-refresh-token');
      expect(outcome.redirectUrl.toLowerCase()).not.toContain('example.com');
      expect(outcome.redirectUrl).not.toContain('google-sub-1');
    });

    it('uses the FRONTEND_URL fallback (first CORS_ORIGIN entry) for the redirect base', async () => {
      env.FRONTEND_URL = undefined;
      env.CORS_ORIGIN = 'https://cors-one.example/, https://cors-two.example';
      const { started, cookie } = await begin('/sets');

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome.redirectUrl).toBe('https://cors-one.example/auth/callback?returnTo=%2Fsets&new=1');
    });

    it('state: a missing cookie redirects to /login?error=state and never calls Google', async () => {
      const outcome = await service.complete({ code: 'c', state: 'whatever' }, undefined);

      expect(outcome).toEqual(failure('state'));
      expect(exchangeCode).not.toHaveBeenCalled();
      expect(tokenService.issue).not.toHaveBeenCalled();
    });

    it('state: a bad signature (cookie-parser gives false) is a state failure', async () => {
      const { cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: cookie.state }, false);

      expect(outcome).toEqual(failure('state'));
      expect(exchangeCode).not.toHaveBeenCalled();
    });

    it('state: a mismatching state is a state failure', async () => {
      const { started, cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: `${cookie.state}x` }, started.cookieValue);

      expect(outcome).toEqual(failure('state'));
      expect(exchangeCode).not.toHaveBeenCalled();
    });

    it('state: a state of a different length, empty, missing or non-string is a state failure', async () => {
      const { started, cookie } = await begin();

      for (const bad of ['', undefined, ['a', 'b'], 12345, cookie.state.slice(1)]) {
        const outcome = await service.complete({ code: 'c', state: bad }, started.cookieValue);
        expect(outcome).toEqual(failure('state'));
      }
      expect(exchangeCode).not.toHaveBeenCalled();
    });

    it('state: a garbled cookie value is a state failure', async () => {
      const outcome = await service.complete({ code: 'c', state: 's' }, 'not-json');

      expect(outcome).toEqual(failure('state'));
    });

    it('cancelled: any error param redirects to /login?error=cancelled without exchanging a code', async () => {
      const { started, cookie } = await begin();

      const outcome = await service.complete({ error: 'access_denied', state: cookie.state }, started.cookieValue);

      expect(outcome).toEqual(failure('cancelled'));
      expect(exchangeCode).not.toHaveBeenCalled();
    });

    it('cancelled: also when the cookie is gone (an error param wins over a missing cookie)', async () => {
      const outcome = await service.complete({ error: 'access_denied' }, undefined);

      expect(outcome).toEqual(failure('cancelled'));
    });

    it('failed: a missing or empty code', async () => {
      const { started, cookie } = await begin();

      expect(await service.complete({ state: cookie.state }, started.cookieValue)).toEqual(failure('failed'));
      expect(await service.complete({ state: cookie.state, code: '' }, started.cookieValue)).toEqual(failure('failed'));
      expect(exchangeCode).not.toHaveBeenCalled();
    });

    it('failed: the code exchange or ID token verification throws', async () => {
      exchangeCode.mockRejectedValue(new Error('invalid_grant'));
      const { started, cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome).toEqual(failure('failed'));
      expect(tokenService.issue).not.toHaveBeenCalled();
    });

    it('failed: the ID token nonce does not match the cookie nonce, or is missing', async () => {
      claimsToReturn = verifiedClaims({ nonce: 'someone-elses-nonce' });
      const first = await begin();
      expect(await service.complete({ code: 'c', state: first.cookie.state }, first.started.cookieValue)).toEqual(
        failure('failed'),
      );

      claimsToReturn = verifiedClaims({ nonce: undefined });
      const second = await begin();
      expect(await service.complete({ code: 'c', state: second.cookie.state }, second.started.cookieValue)).toEqual(
        failure('failed'),
      );

      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(tokenService.issue).not.toHaveBeenCalled();
    });

    it('unverified: an unverified Google email is refused with /login?error=unverified and nothing is created', async () => {
      claimsToReturn = verifiedClaims({ emailVerified: false });
      const { started, cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome).toEqual(failure('unverified'));
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.userIdentity.create).not.toHaveBeenCalled();
      expect(tokenService.issue).not.toHaveBeenCalled();
    });

    it('failed: a database error while resolving the user (e.g. a unique race)', async () => {
      prisma.user.create.mockRejectedValue(new Error('P2002'));
      const { started, cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome).toEqual(failure('failed'));
    });

    it('failed: issuing the refresh token throws', async () => {
      tokenService.issue.mockRejectedValue(new Error('db down'));
      const { started, cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome).toEqual(failure('failed'));
    });

    it('failure redirects carry only a short code: no email, sub or detail', async () => {
      exchangeCode.mockRejectedValue(new Error('boom for collector@example.com'));
      const { started, cookie } = await begin();

      const outcome = await service.complete({ code: 'c', state: cookie.state }, started.cookieValue);

      expect(outcome.redirectUrl).toBe('https://web.example/login?error=failed');
      expect(outcome.redirectUrl).not.toContain('collector');
    });

    it('never throws, even for a nonsense query', async () => {
      await expect(service.complete({}, undefined)).resolves.toEqual(failure('state'));
    });
  });
});
