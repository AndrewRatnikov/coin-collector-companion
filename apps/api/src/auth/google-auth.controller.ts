import { Controller, Get, NotFoundException, Query, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiFoundResponse, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from './decorators/public.decorator';
import {
  GOOGLE_STATE_COOKIE_NAME,
  GoogleSignInService,
  clearedGoogleStateCookieOptions,
  googleStateCookieOptions,
  type GoogleCallbackQuery,
} from './google-sign-in.service';
import { REFRESH_TOKEN_COOKIE_NAME, refreshTokenCookieOptions } from './token.service';

// "Continue with Google". Both routes 404 while GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET or
// GOOGLE_REDIRECT_URI is unset, and are throttled like POST /auth/login.
@ApiTags('auth')
@Controller('auth')
export class GoogleAuthController {
  constructor(private readonly googleSignIn: GoogleSignInService) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Public()
  @Get('google')
  @ApiOperation({ summary: 'Start "Continue with Google": sets the state cookie and redirects to Google' })
  @ApiFoundResponse({ description: 'Redirect to Google' })
  @ApiNotFoundResponse({ description: 'Google sign-in is not configured' })
  async start(@Query('returnTo') returnTo: unknown, @Res() res: Response): Promise<void> {
    if (!this.googleSignIn.isEnabled()) {
      throw new NotFoundException();
    }
    const { redirectUrl, cookieValue } = await this.googleSignIn.start(returnTo);
    res.cookie(GOOGLE_STATE_COOKIE_NAME, cookieValue, googleStateCookieOptions());
    res.redirect(302, redirectUrl);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Public()
  @Get('google/callback')
  @ApiOperation({ summary: 'Google redirects back here: signs the user in and redirects to the web app' })
  @ApiFoundResponse({ description: 'Redirect to the web app (/auth/callback on success, /login?error=<code> otherwise)' })
  @ApiNotFoundResponse({ description: 'Google sign-in is not configured' })
  async callback(@Query() query: GoogleCallbackQuery, @Req() req: Request, @Res() res: Response): Promise<void> {
    if (!this.googleSignIn.isEnabled()) {
      throw new NotFoundException();
    }
    const rawCookie: unknown = req.signedCookies?.[GOOGLE_STATE_COOKIE_NAME];
    // Single use: cleared whatever the outcome, so a replayed callback fails the state check.
    res.clearCookie(GOOGLE_STATE_COOKIE_NAME, clearedGoogleStateCookieOptions());
    const outcome = await this.googleSignIn.complete(query, rawCookie);
    if (typeof outcome.refreshToken === 'string') {
      res.cookie(REFRESH_TOKEN_COOKIE_NAME, outcome.refreshToken, refreshTokenCookieOptions());
    }
    res.redirect(302, outcome.redirectUrl);
  }
}
