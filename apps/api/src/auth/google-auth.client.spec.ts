/**
 * Tests for: readGoogleAuthConfig, GoogleLibraryAuthClient (apps/api/src/auth/google-auth.client.ts)
 * Contract source: plan.md § Approach 3b, Interface Contract → Module: google-auth.client.ts
 * Covers criteria: #10 (code exchange, ID token verification), #14 (off switch)
 *
 * CONTRACT_GAP: none.
 *
 * google-auth-library is mocked entirely: no network, no real Google certs.
 */

import type { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { GOOGLE_SCOPES, GoogleLibraryAuthClient, readGoogleAuthConfig } from './google-auth.client';

jest.mock('google-auth-library');

const MockedOAuth2Client = OAuth2Client as unknown as jest.Mock;

const FULL_ENV = {
  GOOGLE_CLIENT_ID: 'client-id-123',
  GOOGLE_CLIENT_SECRET: 'client-secret-456',
  GOOGLE_REDIRECT_URI: 'https://api.example.com/api/v1/auth/google/callback',
};

function configWith(values: Record<string, string | undefined>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('readGoogleAuthConfig', () => {
  it('returns the three values when all are set', () => {
    expect(readGoogleAuthConfig(configWith(FULL_ENV))).toEqual({
      clientId: 'client-id-123',
      clientSecret: 'client-secret-456',
      redirectUri: 'https://api.example.com/api/v1/auth/google/callback',
    });
  });

  it('trims the values', () => {
    expect(
      readGoogleAuthConfig(
        configWith({ ...FULL_ENV, GOOGLE_CLIENT_ID: '  client-id-123  ', GOOGLE_REDIRECT_URI: ' https://x.example/cb ' }),
      ),
    ).toEqual({
      clientId: 'client-id-123',
      clientSecret: 'client-secret-456',
      redirectUri: 'https://x.example/cb',
    });
  });

  it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'])(
    'returns null when %s is unset',
    (key) => {
      expect(readGoogleAuthConfig(configWith({ ...FULL_ENV, [key]: undefined }))).toBeNull();
    },
  );

  it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'])(
    'returns null when %s is blank',
    (key) => {
      expect(readGoogleAuthConfig(configWith({ ...FULL_ENV, [key]: '   ' }))).toBeNull();
    },
  );

  it('returns null when nothing is set', () => {
    expect(readGoogleAuthConfig(configWith({}))).toBeNull();
  });
});

describe('GOOGLE_SCOPES', () => {
  it('is openid, email, profile', () => {
    expect([...GOOGLE_SCOPES]).toEqual(['openid', 'email', 'profile']);
  });
});

describe('GoogleLibraryAuthClient', () => {
  let generateAuthUrl: jest.Mock;
  let getToken: jest.Mock;
  let verifyIdToken: jest.Mock;

  beforeEach(() => {
    generateAuthUrl = jest.fn().mockReturnValue('https://accounts.google.com/o/oauth2/v2/auth?x=1');
    getToken = jest.fn();
    verifyIdToken = jest.fn();
    MockedOAuth2Client.mockReset();
    MockedOAuth2Client.mockImplementation(() => ({ generateAuthUrl, getToken, verifyIdToken }));
  });

  function makeClient(values: Record<string, string | undefined> = FULL_ENV): GoogleLibraryAuthClient {
    return new GoogleLibraryAuthClient(configWith(values));
  }

  describe('authorizationUrl', () => {
    it('asks the library for a URL with scope, state, S256 challenge and nonce, and returns it', () => {
      const url = makeClient().authorizationUrl({ state: 'st-1', codeChallenge: 'ch-1', nonce: 'no-1' });

      expect(url).toBe('https://accounts.google.com/o/oauth2/v2/auth?x=1');
      expect(MockedOAuth2Client).toHaveBeenCalledWith({
        clientId: 'client-id-123',
        clientSecret: 'client-secret-456',
        redirectUri: 'https://api.example.com/api/v1/auth/google/callback',
      });
      const args = generateAuthUrl.mock.calls[0][0];
      expect(args.scope).toEqual(['openid', 'email', 'profile']);
      expect(args.state).toBe('st-1');
      expect(args.code_challenge).toBe('ch-1');
      expect(args.code_challenge_method).toBe('S256');
      expect(args.nonce).toBe('no-1');
    });

    it('passes through different params (state/challenge/nonce are not hard-coded)', () => {
      makeClient().authorizationUrl({ state: 'st-2', codeChallenge: 'ch-2', nonce: 'no-2' });

      const args = generateAuthUrl.mock.calls[0][0];
      expect(args.state).toBe('st-2');
      expect(args.code_challenge).toBe('ch-2');
      expect(args.nonce).toBe('no-2');
    });

    it('throws when the feature is not configured', () => {
      expect(() =>
        makeClient({ ...FULL_ENV, GOOGLE_CLIENT_SECRET: undefined }).authorizationUrl({
          state: 's',
          codeChallenge: 'c',
          nonce: 'n',
        }),
      ).toThrow('Google sign-in is not configured');
    });
  });

  describe('exchangeCode', () => {
    it('exchanges the code with the PKCE verifier, verifies the ID token for our audience, and maps the claims', async () => {
      getToken.mockResolvedValue({ tokens: { id_token: 'the-id-token' } });
      verifyIdToken.mockResolvedValue({
        getPayload: () => ({ sub: 'sub-1', email: 'a@example.com', email_verified: true, nonce: 'no-1' }),
      });

      const claims = await makeClient().exchangeCode({ code: 'code-1', codeVerifier: 'ver-1' });

      expect(getToken).toHaveBeenCalledWith({ code: 'code-1', codeVerifier: 'ver-1' });
      expect(verifyIdToken).toHaveBeenCalledWith({ idToken: 'the-id-token', audience: 'client-id-123' });
      expect(claims).toEqual({ sub: 'sub-1', email: 'a@example.com', emailVerified: true, nonce: 'no-1' });
    });

    it('maps email_verified false and a missing nonce', async () => {
      getToken.mockResolvedValue({ tokens: { id_token: 'tok' } });
      verifyIdToken.mockResolvedValue({
        getPayload: () => ({ sub: 'sub-2', email: 'b@example.com', email_verified: false }),
      });

      const claims = await makeClient().exchangeCode({ code: 'c', codeVerifier: 'v' });

      expect(claims.emailVerified).toBe(false);
      expect(claims.nonce).toBeUndefined();
      expect(claims.sub).toBe('sub-2');
    });

    it('treats a non-true email_verified value as unverified', async () => {
      getToken.mockResolvedValue({ tokens: { id_token: 'tok' } });
      verifyIdToken.mockResolvedValue({
        getPayload: () => ({ sub: 'sub-3', email: 'c@example.com', email_verified: 'true' }),
      });

      const claims = await makeClient().exchangeCode({ code: 'c', codeVerifier: 'v' });

      expect(claims.emailVerified).toBe(false);
    });

    it('throws when Google returns no id_token and never verifies', async () => {
      getToken.mockResolvedValue({ tokens: {} });

      await expect(makeClient().exchangeCode({ code: 'c', codeVerifier: 'v' })).rejects.toThrow();
      expect(verifyIdToken).not.toHaveBeenCalled();
    });

    it('throws when the payload has no sub or no email', async () => {
      getToken.mockResolvedValue({ tokens: { id_token: 'tok' } });

      verifyIdToken.mockResolvedValueOnce({ getPayload: () => ({ email: 'a@example.com' }) });
      await expect(makeClient().exchangeCode({ code: 'c', codeVerifier: 'v' })).rejects.toThrow();

      verifyIdToken.mockResolvedValueOnce({ getPayload: () => ({ sub: 'sub-1' }) });
      await expect(makeClient().exchangeCode({ code: 'c', codeVerifier: 'v' })).rejects.toThrow();

      verifyIdToken.mockResolvedValueOnce({ getPayload: () => undefined });
      await expect(makeClient().exchangeCode({ code: 'c', codeVerifier: 'v' })).rejects.toThrow();
    });

    it('propagates a verification failure from the library', async () => {
      getToken.mockResolvedValue({ tokens: { id_token: 'tok' } });
      verifyIdToken.mockRejectedValue(new Error('Wrong recipient'));

      await expect(makeClient().exchangeCode({ code: 'c', codeVerifier: 'v' })).rejects.toThrow('Wrong recipient');
    });

    it('throws when the feature is not configured, without calling Google', async () => {
      await expect(
        makeClient({ ...FULL_ENV, GOOGLE_CLIENT_ID: undefined }).exchangeCode({ code: 'c', codeVerifier: 'v' }),
      ).rejects.toThrow('Google sign-in is not configured');
      expect(getToken).not.toHaveBeenCalled();
    });
  });
});
