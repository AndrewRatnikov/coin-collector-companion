/**
 * Tests for: GET /auth/google, GET /auth/google/callback (Continue with Google), plus the
 * Google-only account behaviour of GET /auth/me, PATCH /auth/password and DELETE /auth/account.
 * Contract source: runs/run_20261202_211025/plan.md § Interface Contract →
 *                   API e2e: apps/api/test/google-sign-in.e2e-spec.ts,
 *                   Controller: GoogleAuthController, Service changes: AuthService
 * Covers criteria: #7, #9, #12, #13, #16, #17, #26
 *
 * CONTRACT_GAP: none.
 *
 * Hits a real Postgres DB via the app's real PrismaService/AppModule, like the other e2e suites;
 * only the Google side (GOOGLE_AUTH_CLIENT) is a fake. configureApp(app) installs
 * cookieParser(JWT_SECRET), which is what reads the signed state cookie. Each run uses a unique
 * email and sub, and deletes its users in afterAll (e2e suites share one database).
 * The Google routes are throttled at 5/min per route, so this file makes at most four calls to
 * each (the tests below share one sign-in for user A and run in order).
 */

import { Test, TestingModule } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  GOOGLE_AUTH_CLIENT,
  type GoogleAuthClient,
  type GoogleAuthorizationParams,
  type GoogleIdTokenClaims,
} from '../src/auth/google-auth.client';

const FRONTEND = 'https://web.e2e.example';
const stamp = Date.now();
const EMAIL_A = `e2e-google-a-${stamp}@example.com`;
const EMAIL_B = `e2e-google-b-${stamp}@example.com`;
const SUB_A = `e2e-sub-a-${stamp}`;
const SUB_B = `e2e-sub-b-${stamp}`;

const ENV_KEYS = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI', 'FRONTEND_URL'] as const;

function setCookies(res: request.Response): string[] {
  return (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
}

function findSetCookie(res: request.Response, name: string): string {
  const raw = setCookies(res).find((c) => c.startsWith(`${name}=`));
  if (!raw) {
    throw new Error(`No ${name} cookie in Set-Cookie header`);
  }
  return raw;
}

function cookiePair(raw: string): string {
  return raw.split(';')[0];
}

describe('Continue with Google (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
  let refreshCookieA = '';
  let accessTokenA = '';
  const authParams: GoogleAuthorizationParams[] = [];
  const claimsByCode: Record<string, { sub: string; email: string }> = {
    'code-a': { sub: SUB_A, email: EMAIL_A },
    'code-b': { sub: SUB_B, email: EMAIL_B },
  };

  const fakeClient: GoogleAuthClient = {
    authorizationUrl: (params: GoogleAuthorizationParams) => {
      authParams.push(params);
      return `https://accounts.google.test/auth?state=${encodeURIComponent(params.state)}`;
    },
    exchangeCode: async ({ code }): Promise<GoogleIdTokenClaims> => {
      const who = claimsByCode[code];
      if (!who) {
        throw new Error('invalid_grant');
      }
      return { sub: who.sub, email: who.email, emailVerified: true, nonce: authParams[authParams.length - 1]?.nonce };
    },
  };

  async function startFlow(returnTo?: string) {
    const url = returnTo === undefined ? '/api/v1/auth/google' : `/api/v1/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
    const res = await request(app.getHttpServer()).get(url).expect(302);
    return { res, stateCookie: cookiePair(findSetCookie(res, 'googleOAuthState')), params: authParams[authParams.length - 1] };
  }

  async function signInWithCode(code: string, returnTo = '/sets') {
    const { stateCookie, params } = await startFlow(returnTo);
    const res = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=${code}&state=${encodeURIComponent(params.state)}`)
      .set('Cookie', stateCookie)
      .expect(302);
    return res;
  }

  async function accessTokenFrom(callbackRes: request.Response): Promise<string> {
    const refreshCookie = cookiePair(findSetCookie(callbackRes, 'refreshToken'));
    const refreshRes = await request(app.getHttpServer()).post('/api/v1/auth/refresh').set('Cookie', refreshCookie).expect(200);
    return refreshRes.body.accessToken as string;
  }

  beforeAll(async () => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
    }
    process.env.GOOGLE_CLIENT_ID = 'e2e-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'e2e-client-secret';
    process.env.GOOGLE_REDIRECT_URI = 'http://localhost:4000/api/v1/auth/google/callback';
    process.env.FRONTEND_URL = FRONTEND;

    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GOOGLE_AUTH_CLIENT)
      .useValue(fakeClient)
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
    await app.close();
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it('GET /auth/google redirects to Google and sets a signed, httpOnly, SameSite=Lax, 10-minute state cookie scoped to the auth path', async () => {
    const { res, params } = await startFlow('/sets');

    expect(res.headers.location).toBe(`https://accounts.google.test/auth?state=${encodeURIComponent(params.state)}`);
    const cookie = findSetCookie(res, 'googleOAuthState');
    expect(cookie).toMatch(/^googleOAuthState=s%3A/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth(;|$)/);
    expect(cookie).toMatch(/Max-Age=600/);
    expect(params.state).toBeTruthy();
    expect(params.nonce).toBeTruthy();
    expect(params.codeChallenge).toBeTruthy();
  });

  it('the callback creates a new Google user, sets the refresh cookie, clears the state cookie, and redirects with new=1', async () => {
    const res = await signInWithCode('code-a', '/sets');

    expect(res.headers.location).toBe(`${FRONTEND}/auth/callback?returnTo=%2Fsets&new=1`);
    expect(res.headers.location).not.toContain(EMAIL_A);
    refreshCookieA = cookiePair(findSetCookie(res, 'refreshToken'));
    expect(refreshCookieA).toMatch(/^refreshToken=.+/);
    const cleared = findSetCookie(res, 'googleOAuthState');
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
    expect(cleared).toMatch(/Path=\/api\/v1\/auth/);

    const user = await prisma.user.findFirst({ where: { email: EMAIL_A }, include: { identities: true } });
    expect(user?.passwordHash).toBeNull();
    expect(user?.identities).toHaveLength(1);
    expect(user?.identities[0].providerUserId).toBe(SUB_A);
  });

  it('POST /auth/refresh works with the cookie the callback set, and returns an access token', async () => {
    const refreshRes = await request(app.getHttpServer()).post('/api/v1/auth/refresh').set('Cookie', refreshCookieA).expect(200);

    expect(refreshRes.body.accessToken).toEqual(expect.any(String));
    accessTokenA = refreshRes.body.accessToken as string;
  });

  it('a state mismatch redirects to /login?error=state and sets no refresh cookie', async () => {
    const { stateCookie } = await startFlow('/sets');

    const res = await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback?code=code-a&state=not-the-state')
      .set('Cookie', stateCookie)
      .expect(302);

    expect(res.headers.location).toBe(`${FRONTEND}/login?error=state`);
    expect(setCookies(res).some((c) => c.startsWith('refreshToken='))).toBe(false);
  });

  it('a callback with no state cookie redirects to /login?error=state', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/auth/google/callback?code=code-a&state=whatever').expect(302);

    expect(res.headers.location).toBe(`${FRONTEND}/login?error=state`);
  });

  it('GET /auth/me shows hasPassword false and providers ["google"] for a Google-only user', async () => {
    const me = await request(app.getHttpServer()).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessTokenA}`).expect(200);

    expect(me.body.email).toBe(EMAIL_A);
    expect(me.body.hasPassword).toBe(false);
    expect(me.body.providers).toEqual(['google']);
    expect(me.body).not.toHaveProperty('passwordHash');
    expect(me.body).not.toHaveProperty('identities');
  });

  it('POST /auth/login with a Google-only user\'s email returns the generic invalid-credentials 401', async () => {
    const unknown = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: `nobody-${stamp}@example.com`, password: 'some-password-123' })
      .expect(401);
    const googleOnly = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: EMAIL_A, password: 'some-password-123' })
      .expect(401);

    expect(googleOnly.body).toEqual(unknown.body);
  });

  it('PATCH /auth/password with only { newPassword } sets a first password (204) and /auth/me then shows hasPassword true', async () => {
    await request(app.getHttpServer())
      .patch('/api/v1/auth/password')
      .set('Authorization', `Bearer ${accessTokenA}`)
      .send({ newPassword: 'first-password-123' })
      .expect(204);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: EMAIL_A, password: 'first-password-123' })
      .expect(200);
    expect(login.body.accessToken).toEqual(expect.any(String));

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken as string}`)
      .expect(200);
    expect(me.body.hasPassword).toBe(true);
    expect(me.body.providers).toEqual(['google']);

    // Now that a password exists, changing it without currentPassword is a 400.
    await request(app.getHttpServer())
      .patch('/api/v1/auth/password')
      .set('Authorization', `Bearer ${login.body.accessToken as string}`)
      .send({ newPassword: 'second-password-123' })
      .expect(400);
  });

  it('DELETE /auth/account with { confirmEmail } deletes a Google-only user (204); a wrong email is 401 first', async () => {
    const callback = await signInWithCode('code-b');
    expect(callback.headers.location).toContain('new=1');
    const accessToken = await accessTokenFrom(callback);

    await request(app.getHttpServer())
      .delete('/api/v1/auth/account')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ confirmEmail: `wrong-${stamp}@example.com` })
      .expect(401);
    expect(await prisma.user.count({ where: { email: EMAIL_B } })).toBe(1);

    await request(app.getHttpServer())
      .delete('/api/v1/auth/account')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ confirmEmail: EMAIL_B })
      .expect(204);

    expect(await prisma.user.count({ where: { email: EMAIL_B } })).toBe(0);
    expect(await prisma.userIdentity.count({ where: { providerUserId: SUB_B } })).toBe(0);
  });
});
