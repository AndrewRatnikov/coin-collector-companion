/**
 * Tests for: GoogleAuthController (apps/api/src/auth/google-auth.controller.ts)
 * Contract source: plan.md § Approach 3d, Interface Contract → Controller: GoogleAuthController
 * Covers criteria: #7 (start sets the state cookie and redirects), #9 (callback clears the cookie),
 *                  #12 (refresh cookie on success), #14 (404 when off)
 *
 * CONTRACT_GAP: none.
 *
 * GoogleSignInService is mocked, and `res` / `req` are plain fakes.
 */

import { NotFoundException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';
import { GoogleAuthController } from './google-auth.controller';
import type { GoogleSignInService } from './google-sign-in.service';
import {
  GOOGLE_STATE_COOKIE_NAME,
  clearedGoogleStateCookieOptions,
  googleStateCookieOptions,
} from './google-sign-in.service';
import { REFRESH_TOKEN_COOKIE_NAME, refreshTokenCookieOptions } from './token.service';

describe('GoogleAuthController', () => {
  let service: { isEnabled: jest.Mock; start: jest.Mock; complete: jest.Mock };
  let controller: GoogleAuthController;
  let res: { cookie: jest.Mock; clearCookie: jest.Mock; redirect: jest.Mock };

  const asRes = () => res as unknown as Response;
  const reqWith = (signedCookies?: Record<string, unknown>) => ({ signedCookies }) as unknown as Request;

  beforeEach(() => {
    service = {
      isEnabled: jest.fn().mockReturnValue(true),
      start: jest.fn().mockResolvedValue({ redirectUrl: 'https://accounts.google.com/auth?x=1', cookieValue: '{"state":"s"}' }),
      complete: jest.fn(),
    };
    res = { cookie: jest.fn(), clearCookie: jest.fn(), redirect: jest.fn() };
    controller = new GoogleAuthController(service as unknown as GoogleSignInService);
  });

  describe('metadata', () => {
    it.each(['start', 'callback'] as const)('%s is @Public()', (method) => {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, GoogleAuthController.prototype[method])).toBe(true);
    });
  });

  describe('start', () => {
    it('passes returnTo to the service, sets the signed state cookie, and redirects 302 to Google', async () => {
      await controller.start('/sets', asRes());

      expect(service.start).toHaveBeenCalledWith('/sets');
      expect(res.cookie).toHaveBeenCalledWith(GOOGLE_STATE_COOKIE_NAME, '{"state":"s"}', googleStateCookieOptions());
      expect(res.redirect).toHaveBeenCalledWith(302, 'https://accounts.google.com/auth?x=1');
    });

    it('forwards an untrusted returnTo untouched (validation is the service\'s job)', async () => {
      await controller.start('//evil.com', asRes());

      expect(service.start).toHaveBeenCalledWith('//evil.com');
    });

    it('uses whatever redirect and cookie the service returned', async () => {
      service.start.mockResolvedValue({ redirectUrl: 'https://accounts.google.com/other', cookieValue: 'other-cookie' });

      await controller.start(undefined, asRes());

      expect(res.cookie).toHaveBeenCalledWith(GOOGLE_STATE_COOKIE_NAME, 'other-cookie', expect.anything());
      expect(res.redirect).toHaveBeenCalledWith(302, 'https://accounts.google.com/other');
    });

    it('404s when Google sign-in is off and touches nothing', async () => {
      service.isEnabled.mockReturnValue(false);

      await expect(controller.start('/sets', asRes())).rejects.toBeInstanceOf(NotFoundException);

      expect(service.start).not.toHaveBeenCalled();
      expect(res.cookie).not.toHaveBeenCalled();
      expect(res.redirect).not.toHaveBeenCalled();
    });
  });

  describe('callback', () => {
    const query = { code: 'auth-code', state: 'st' };

    it('reads the signed cookie, always clears it, and redirects 302 to the outcome URL', async () => {
      service.complete.mockResolvedValue({ redirectUrl: 'https://web.example/login?error=state', refreshToken: null });

      await controller.callback(query, reqWith({ [GOOGLE_STATE_COOKIE_NAME]: '{"state":"st"}' }), asRes());

      expect(service.complete).toHaveBeenCalledWith(query, '{"state":"st"}');
      expect(res.clearCookie).toHaveBeenCalledWith(GOOGLE_STATE_COOKIE_NAME, clearedGoogleStateCookieOptions());
      expect(res.redirect).toHaveBeenCalledWith(302, 'https://web.example/login?error=state');
    });

    it('sets the refresh cookie with the usual options only when the outcome has a refresh token', async () => {
      service.complete.mockResolvedValue({
        redirectUrl: 'https://web.example/auth/callback?returnTo=%2Fsets',
        refreshToken: 'raw-refresh',
      });

      await controller.callback(query, reqWith({ [GOOGLE_STATE_COOKIE_NAME]: 'x' }), asRes());

      expect(res.cookie).toHaveBeenCalledTimes(1);
      expect(res.cookie).toHaveBeenCalledWith(REFRESH_TOKEN_COOKIE_NAME, 'raw-refresh', refreshTokenCookieOptions());
      expect(res.redirect).toHaveBeenCalledWith(302, 'https://web.example/auth/callback?returnTo=%2Fsets');
    });

    it('does not set a refresh cookie on a failure outcome', async () => {
      service.complete.mockResolvedValue({ redirectUrl: 'https://web.example/login?error=failed', refreshToken: null });

      await controller.callback(query, reqWith({}), asRes());

      expect(res.cookie).not.toHaveBeenCalled();
    });

    it('passes undefined to the service when there is no signed cookie (and no signedCookies object)', async () => {
      service.complete.mockResolvedValue({ redirectUrl: 'https://web.example/login?error=state', refreshToken: null });

      await controller.callback(query, reqWith(undefined), asRes());

      expect(service.complete).toHaveBeenCalledWith(query, undefined);
      expect(res.clearCookie).toHaveBeenCalledTimes(1);
    });

    it('passes a false signed cookie (bad signature) through for the service to reject', async () => {
      service.complete.mockResolvedValue({ redirectUrl: 'https://web.example/login?error=state', refreshToken: null });

      await controller.callback(query, reqWith({ [GOOGLE_STATE_COOKIE_NAME]: false }), asRes());

      expect(service.complete).toHaveBeenCalledWith(query, false);
    });

    it('404s when Google sign-in is off and touches nothing', async () => {
      service.isEnabled.mockReturnValue(false);

      await expect(controller.callback(query, reqWith({}), asRes())).rejects.toBeInstanceOf(NotFoundException);

      expect(service.complete).not.toHaveBeenCalled();
      expect(res.clearCookie).not.toHaveBeenCalled();
      expect(res.cookie).not.toHaveBeenCalled();
      expect(res.redirect).not.toHaveBeenCalled();
    });
  });
});
