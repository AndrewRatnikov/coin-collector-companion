import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import type { CodeChallengeMethod } from 'google-auth-library';

/** Nest injection token for the GoogleAuthClient (tests and the e2e override it with a fake). */
export const GOOGLE_AUTH_CLIENT = 'GoogleAuthClient';

export const GOOGLE_SCOPES = ['openid', 'email', 'profile'] as const;

export interface GoogleAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/** The three env vars, trimmed; null when any is unset or empty (the feature's off switch). */
export function readGoogleAuthConfig(config: ConfigService): GoogleAuthConfig | null {
  const clientId = config.get<string>('GOOGLE_CLIENT_ID')?.trim();
  const clientSecret = config.get<string>('GOOGLE_CLIENT_SECRET')?.trim();
  const redirectUri = config.get<string>('GOOGLE_REDIRECT_URI')?.trim();
  if (!clientId || !clientSecret || !redirectUri) {
    return null;
  }
  return { clientId, clientSecret, redirectUri };
}

export interface GoogleAuthorizationParams {
  state: string;
  codeChallenge: string;
  nonce: string;
}

/** Claims of a Google ID token whose signature, audience, issuer and expiry were verified. */
export interface GoogleIdTokenClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  /** Compared with the state cookie's nonce by GoogleSignInService. */
  nonce: string | undefined;
}

export interface GoogleAuthClient {
  /** Google's authorization URL for this request. */
  authorizationUrl(params: GoogleAuthorizationParams): string;
  /** Exchanges the code (with the PKCE verifier) and verifies the ID token. Throws on any failure. */
  exchangeCode(params: { code: string; codeVerifier: string }): Promise<GoogleIdTokenClaims>;
}

/**
 * The real GoogleAuthClient, backed by google-auth-library. Google is used only to prove who
 * the user is: no Google access or refresh token is requested for later use or stored.
 * Never logs the code, a token or the email.
 */
@Injectable()
export class GoogleLibraryAuthClient implements GoogleAuthClient {
  constructor(private readonly config: ConfigService) {}

  authorizationUrl(params: GoogleAuthorizationParams): string {
    const client = this.client().client;
    return client.generateAuthUrl({
      scope: [...GOOGLE_SCOPES],
      state: params.state,
      code_challenge: params.codeChallenge,
      code_challenge_method: 'S256' as CodeChallengeMethod,
      nonce: params.nonce,
      prompt: 'select_account',
    });
  }

  async exchangeCode(params: { code: string; codeVerifier: string }): Promise<GoogleIdTokenClaims> {
    const { client, clientId } = this.client();
    const { tokens } = await client.getToken({ code: params.code, codeVerifier: params.codeVerifier });
    if (!tokens.id_token) {
      throw new Error('Google returned no ID token');
    }
    // Checks the signature against Google's certs, the audience, the issuer and the expiry.
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) {
      throw new Error('Google ID token has no subject or email');
    }
    return {
      sub: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified === true,
      nonce: payload.nonce,
    };
  }

  private client(): { client: OAuth2Client; clientId: string } {
    const google = readGoogleAuthConfig(this.config);
    if (!google) {
      throw new Error('Google sign-in is not configured');
    }
    return {
      client: new OAuth2Client({
        clientId: google.clientId,
        clientSecret: google.clientSecret,
        redirectUri: google.redirectUri,
      }),
      clientId: google.clientId,
    };
  }
}
