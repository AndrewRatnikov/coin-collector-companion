'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { DEFAULT_RETURN_TO } from '@coin-collector/shared';
import { FormField } from '@/components/auth/form-field';
import { GoogleSignInLink } from '@/components/auth/google-sign-in-link';
import { ACCENT_BUTTON_CLASS, AUTH_LINK_CLASS } from '@/components/ui/button-styles';
import { login } from '@/lib/auth-api';
import { readReturnTo, signupHref } from '@/lib/auth-flow';
import { ApiError } from '@/lib/api-client';
import { fieldErrorsFrom } from '@/lib/form-errors';
import { googleErrorMessageKey } from '@/lib/google-sign-in';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

const FIELDS = ['email', 'password'];

// The accent button stretched to the form's width.
const SUBMIT_CLASS = ACCENT_BUTTON_CLASS.replace('w-fit', 'w-full');

export default function LoginPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [showResetNotice, setShowResetNotice] = useState(false);
  const [googleErrorKey, setGoogleErrorKey] = useState<MessageKey | null>(null);
  const [returnTo, setReturnTo] = useState<string>(DEFAULT_RETURN_TO);

  // /reset-password sends users here with ?reset=success, and GET /auth/google/callback with
  // ?error=<code>. Read in an effect (not useSearchParams) so the page needs no Suspense
  // boundary and server/client markup match. The code is mapped to a fixed message, never echoed.
  // ?returnTo= is read the same way and always passes through sanitizeReturnTo.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('reset') === 'success') {
      setShowResetNotice(true);
    }
    setGoogleErrorKey(googleErrorMessageKey(params.get('error')));
    setReturnTo(readReturnTo(window.location.search));
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError('');

    try {
      await login({ email, password });
      router.push(returnTo);
    } catch (error) {
      if (error instanceof ApiError) {
        // Only a 400 (Nest's ValidationPipe) actually carries an array of class-validator's
        // per-field-prefixed messages ("email must be an email"). Every other status (401
        // wrong-credentials, 409 conflict, ...) is a single human-readable message that must
        // never be run through fieldErrorsFrom — its prefix match is calibrated for
        // class-validator's literal message shape, not prose, and would false-positive on
        // ordinary text that happens to start with a field name (e.g. a 409 "Email already
        // registered").
        if (error.status === 400) {
          setFieldErrors(fieldErrorsFrom(error.details, FIELDS));
          const unmatched = error.details.filter(
            (detail) => !FIELDS.some((field) => detail.toLowerCase().startsWith(field.toLowerCase())),
          );
          setFormError(unmatched.join(', '));
        } else {
          setFormError(error.details.join(', '));
        }
      } else {
        setFormError(t('common.somethingWentWrong'));
      }
    }
  }

  return (
    <main
      data-testid="login-page"
      className="mx-auto flex w-full max-w-[420px] flex-1 flex-col items-stretch justify-center gap-8 px-6 py-16 text-[var(--color-text)]"
    >
      <div className="flex flex-col items-center gap-4 border-b border-[var(--color-divider)] pb-6">
        <span className="text-[22px] font-semibold [font-family:var(--font-heading)]">{t('nav.brand')}</span>
      </div>

      <form data-testid="login-form" onSubmit={handleSubmit} className="flex w-full flex-col gap-5">
        <h1 className="text-[24px] font-normal [font-family:var(--font-heading)]">{t('login.title')}</h1>
        {showResetNotice && (
          <p data-testid="login-reset-notice" role="status" className="text-sm">
            {t('login.passwordResetNotice')}
          </p>
        )}
        {googleErrorKey && (
          <p data-testid="login-google-error" role="alert" className="text-sm text-danger">
            {t(googleErrorKey)}
          </p>
        )}
        <FormField
          id="email"
          label={t('common.email')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          error={fieldErrors.email}
        />
        <FormField
          id="password"
          label={t('common.password')}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          error={fieldErrors.password}
        />
        <Link
          href="/forgot-password"
          data-testid="login-forgot-password-link"
          className="-mt-3 self-end text-sm underline"
        >
          {t('login.forgotPasswordLink')}
        </Link>
        {formError && (
          <p data-testid="login-form-error" className="text-sm text-danger">
            {formError}
          </p>
        )}
        <button
          type="submit"
          data-testid="login-submit"
          className={SUBMIT_CLASS}
        >
          {t('login.submit')}
        </button>
      </form>

      <p className="text-center text-sm">
        <Link data-testid="login-signup-link" href={signupHref(returnTo)} className={AUTH_LINK_CLASS}>
          {t('login.signupLink')}
        </Link>
      </p>

      <GoogleSignInLink returnTo={returnTo} />
    </main>
  );
}
