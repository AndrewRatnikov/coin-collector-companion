'use client';

import Link from 'next/link';
import { ACCENT_BUTTON_CLASS, AUTH_LINK_CLASS } from '@/components/ui/button-styles';
import { track, type SignupCtaPage } from '@/lib/analytics';
import { loginHref, signupHref } from '@/lib/auth-flow';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface SignupCtaProps {
  /** The analytics property: which kind of page the button sits on. */
  page: SignupCtaPage;
  /** The in-app path to land on after sign-up or log-in, unencoded. */
  returnTo: string;
  /** The button text, already translated. */
  label: string;
  /** 'canonical-set' | 'public-set' | 'coin-detail' */
  testIdPrefix: string;
  /** Added to the root's classes (e.g. a page's own layout under 600px). */
  className?: string;
  /** Added to the sign-up button's classes. */
  buttonClassName?: string;
}

// A signed-out visitor's way in: the sign-up button plus a small log-in link, both carrying the
// same checked returnTo. It reads no token, so the server HTML and the first client render match.
export function SignupCta({ page, returnTo, label, testIdPrefix, className, buttonClassName }: SignupCtaProps) {
  const { t } = useTranslation();

  return (
    <div
      data-testid={`${testIdPrefix}-visitor-cta`}
      className={`flex flex-col items-start gap-2${className ? ` ${className}` : ''}`}
    >
      <Link
        data-testid={`${testIdPrefix}-signup-cta`}
        href={signupHref(returnTo)}
        onClick={() => track('signup_cta_clicked', { page })}
        className={buttonClassName ? `${ACCENT_BUTTON_CLASS} ${buttonClassName}` : ACCENT_BUTTON_CLASS}
      >
        {label}
      </Link>
      <Link data-testid={`${testIdPrefix}-login-link`} href={loginHref(returnTo)} className={AUTH_LINK_CLASS}>
        {t('signup.logInLink')}
      </Link>
    </div>
  );
}
