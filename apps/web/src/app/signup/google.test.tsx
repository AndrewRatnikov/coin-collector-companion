/**
 * Tests for: SignupPage Google sign-in button visibility
 * Contract source: plan.md § Interface Contract → Pages: /login, /signup (MODIFY)
 * Covers criteria: #18
 *
 * CONTRACT_GAP: none.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import SignupPage from '@/app/signup/page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/auth-api', () => ({
  register: vi.fn(),
}));

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
  getFirstTouchChannel: vi.fn(() => 'direct'),
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('SignupPage: Continue with Google button', () => {
  it('is hidden when NEXT_PUBLIC_GOOGLE_LOGIN is unset', () => {
    delete process.env.NEXT_PUBLIC_GOOGLE_LOGIN;
    render(<SignupPage />);

    expect(screen.getByTestId('signup-page')).toBeInTheDocument();
    expect(screen.queryByTestId('google-sign-in')).not.toBeInTheDocument();
    expect(screen.queryByTestId('google-sign-in-link')).not.toBeInTheDocument();
  });

  it.each(['0', 'true', ''])('is hidden when NEXT_PUBLIC_GOOGLE_LOGIN is %j', (value) => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', value);
    render(<SignupPage />);

    expect(screen.queryByTestId('google-sign-in')).not.toBeInTheDocument();
  });

  it('is shown after the form, inside the page, when the variable is "1"', () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
    render(<SignupPage />);

    const wrapper = within(screen.getByTestId('signup-page')).getByTestId('google-sign-in');
    expect(wrapper).toHaveTextContent('Continue with Google');
    expect(screen.getByTestId('google-sign-in-link')).toHaveAttribute(
      'href',
      'http://localhost:4000/api/auth/google?returnTo=%2Fdashboard',
    );
    expect(screen.getByTestId('signup-form').compareDocumentPosition(wrapper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
