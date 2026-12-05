/**
 * Tests for: SettingsPage
 * Contract source: runs/run_20260802_172836/plan.md § Interface Contract → Page: SettingsPage (CREATE)
 *                   runs/run_20260802_183303/plan.md § Interface Contract → Component: ChangePasswordForm (CREATE, inline)
 *                   runs/run_20260804_165504/plan.md § Interface Contract → Page: SettingsPage (Account tab) — apps/web/src/app/settings/page.tsx (MODIFY)
 *                   runs/run_20261001_214421/plan.md § Interface Contract → Page: SettingsPage (MODIFY)
 *                   runs/run_20261202_211025/plan.md § Interface Contract → Settings
 * Covers criteria: #5, #6, #9 (from run_20260802_172836's prd.md), #6, #7, #9 (from run_20260802_183303's prd.md), #1 (from run_20260804_165504's prd.md),
 *                  #10 (from run_20261001_214421's prd.md),
 *                  #21 (from run_20261202_211025's prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * useCurrentUser (apps/web/src/lib/hooks/use-current-user.ts) is mocked entirely, following
 * collection/page.test.tsx's established convention of mocking a page's data hook directly
 * rather than rendering through a real QueryClientProvider — this file only proves the page
 * renders the right testid/content for each query state, not react-query's own internals.
 *
 * RequireAuth itself is not mocked — real localStorage token presence/absence (via
 * setStoredToken/localStorage.clear, same as collection/page.test.tsx) drives its
 * authorized/redirecting behavior, exercising criterion #6 (run_20260802_172836) end-to-end
 * through the real guard.
 *
 * run_20260802_183303: adds changePassword coverage. `changePassword` from '@/lib/auth-api' is
 * mocked — no real network call.
 *
 * run_20260804_165504: SettingsPage renders <SettingsTabs />, which calls usePathname(), so the
 * next/navigation mock exports it too.
 *
 * run_20261001_214421: SettingsPage renders <DeleteAccountSection />, stubbed via vi.mock.
 *
 * run_20261202_211025: the auth-api mock also exports setPassword; the useCurrentUser mock returns a
 * `refetch`; the DeleteAccountSection stub echoes its hasPassword prop in a data attribute (the
 * testid is unchanged, so every older test is unaffected). New describe blocks at the end cover
 * the Google-linked line and the set-a-password mode.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPage from '@/app/settings/page';
import { useCurrentUser } from '@/lib/hooks/use-current-user';
import { changePassword, setPassword } from '@/lib/auth-api';
import { ApiError } from '@/lib/api-client';
import { setStoredToken } from '@/lib/auth-token';

const replaceMock = vi.fn();
const refetchMock = vi.fn();
const usePathnameMock = vi.fn(() => '/settings');

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
  usePathname: () => usePathnameMock(),
}));

vi.mock('@/lib/hooks/use-current-user', () => ({
  useCurrentUser: vi.fn(),
}));

vi.mock('@/lib/auth-api', () => ({
  changePassword: vi.fn(),
  setPassword: vi.fn(),
}));

vi.mock('@/components/settings/delete-account-section', () => ({
  DeleteAccountSection: ({ hasPassword }: { hasPassword?: boolean }) => (
    <section data-testid="settings-delete-account" data-has-password={String(hasPassword)} />
  ),
}));

const useCurrentUserMock = vi.mocked(useCurrentUser);
const changePasswordMock = vi.mocked(changePassword);
const setPasswordMock = vi.mocked(setPassword);

function queryResult(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, refetch: refetchMock, ...overrides } as never;
}

const CURRENT_USER = {
  id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  email: 'collector@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
  hasPassword: true,
  providers: [],
};

const GOOGLE_ONLY_USER = { ...CURRENT_USER, hasPassword: false, providers: ['google'] };
const LINKED_USER = { ...CURRENT_USER, hasPassword: true, providers: ['google'] };

async function fillAndSubmitChangePassword(
  currentPassword: string,
  newPassword: string,
  confirmNewPassword: string = newPassword,
) {
  const user = userEvent.setup();
  const currentPasswordInput = document.getElementById('currentPassword') as HTMLInputElement;
  const newPasswordInput = document.getElementById('newPassword') as HTMLInputElement;
  const confirmNewPasswordInput = document.getElementById('confirmNewPassword') as HTMLInputElement;
  await user.type(currentPasswordInput, currentPassword);
  await user.type(newPasswordInput, newPassword);
  await user.type(confirmNewPasswordInput, confirmNewPassword);
  await user.click(screen.getByTestId('settings-change-password-submit'));
}

async function fillAndSubmitSetPassword(newPassword: string, confirmNewPassword: string = newPassword) {
  const user = userEvent.setup();
  await user.type(document.getElementById('newPassword') as HTMLInputElement, newPassword);
  await user.type(document.getElementById('confirmNewPassword') as HTMLInputElement, confirmNewPassword);
  await user.click(screen.getByTestId('settings-change-password-submit'));
}

describe('SettingsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockClear();
    refetchMock.mockClear();
    usePathnameMock.mockClear();
    usePathnameMock.mockReturnValue('/settings');
    useCurrentUserMock.mockReset();
    useCurrentUserMock.mockReturnValue(queryResult());
    changePasswordMock.mockReset();
    setPasswordMock.mockReset();
  });

  describe('criterion 6: auth gating', () => {
    it('does not render settings-page and redirects to /login when no token is present', async () => {
      render(<SettingsPage />);

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/login');
      });
      expect(screen.queryByTestId('settings-page')).not.toBeInTheDocument();
    });
  });

  describe('criterion 5: loading and error states', () => {
    it('renders settings-loading while the query is loading', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ isLoading: true }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-loading')).toBeInTheDocument();
      });
    });

    it('renders settings-error when the query fails', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ isError: true }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-error')).toBeInTheDocument();
      });
    });
  });

  describe('criteria #5, #9: account-info block renders the email and member-since date', () => {
    it('renders settings-account-info with the email and member-since date from getCurrentUser', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-account-info')).toBeInTheDocument();
      });
      const emailEl = screen.getByTestId('settings-email');
      const memberSinceEl = screen.getByTestId('settings-member-since');
      expect(emailEl).toHaveTextContent('collector@example.com');
      expect(memberSinceEl).toHaveTextContent(new Date(CURRENT_USER.createdAt).toLocaleDateString());
    });

    it('does not render the account-info block while loading or on error', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ isLoading: true }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-loading')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('settings-account-info')).not.toBeInTheDocument();
    });
  });

  describe('criterion 5: renders the settings-page root once authenticated', () => {
    it('renders the settings-page testid when a token is present', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-page')).toBeInTheDocument();
      });
    });
  });

  describe('criterion 6 (run_20260802_183303): change-password form renders below account-info', () => {
    it('renders the settings-change-password-form once authenticated', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-form')).toBeInTheDocument();
      });
      expect(document.getElementById('currentPassword')).toBeInTheDocument();
      expect(document.getElementById('newPassword')).toBeInTheDocument();
      expect(document.getElementById('confirmNewPassword')).toBeInTheDocument();
    });
  });

  describe('criteria #7, #9 (run_20260802_183303): change-password happy path', () => {
    it('calls changePassword with the entered values and shows a success message', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      changePasswordMock.mockResolvedValue(undefined);
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-form')).toBeInTheDocument();
      });

      await fillAndSubmitChangePassword('oldpassword123', 'newpassword123');

      expect(changePasswordMock).toHaveBeenCalledWith('oldpassword123', 'newpassword123');
      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-success')).toBeInTheDocument();
      });
    });

    it('does not throw an unhandled exception on a successful submission', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      changePasswordMock.mockResolvedValue(undefined);
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-form')).toBeInTheDocument();
      });

      await expect(fillAndSubmitChangePassword('oldpassword123', 'newpassword123')).resolves.not.toThrow();
    });
  });

  describe('criteria #2, #7, #9 (run_20260802_183303): wrong current password shows an inline error', () => {
    it('shows a form-level error and does NOT redirect to /login on a 401 rejection', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      changePasswordMock.mockRejectedValue(
        new ApiError(401, 'Current password is incorrect', ['Current password is incorrect']),
      );
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-form')).toBeInTheDocument();
      });

      await fillAndSubmitChangePassword('wrongpassword', 'newpassword123');

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-error')).toHaveTextContent('Current password is incorrect');
      });
      expect(replaceMock).not.toHaveBeenCalledWith('/login');
      expect(screen.queryByTestId('settings-change-password-success')).not.toBeInTheDocument();
    });

    it('does not clear the account-info block when the change-password submission fails', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      changePasswordMock.mockRejectedValue(
        new ApiError(401, 'Current password is incorrect', ['Current password is incorrect']),
      );
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-form')).toBeInTheDocument();
      });

      await fillAndSubmitChangePassword('wrongpassword', 'newpassword123');

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-error')).toBeInTheDocument();
      });
      expect(screen.getByTestId('settings-account-info')).toBeInTheDocument();
    });
  });

  describe('confirm-new-password mismatch', () => {
    it('shows a mismatch error on both fields and does not call changePassword', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-form')).toBeInTheDocument();
      });

      await fillAndSubmitChangePassword('oldpassword123', 'newpassword123', 'somethingelse123');

      await waitFor(() => {
        expect(document.getElementById('confirmNewPassword-error')?.textContent).toBe('Passwords do not match');
      });
      expect(document.getElementById('newPassword-error')?.textContent).toBe('Passwords do not match');
      expect(document.getElementById('newPassword')).toHaveAttribute('aria-invalid', 'true');
      expect(document.getElementById('confirmNewPassword')).toHaveAttribute('aria-invalid', 'true');
      expect(changePasswordMock).not.toHaveBeenCalled();
    });
  });

  describe('criterion #1 (run_20260804_165504): renders SettingsTabs with the account tab active', () => {
    it('renders settings-tabs with both tab links once authenticated', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-tabs')).toBeInTheDocument();
      });
      expect(screen.getByTestId('settings-tab-account')).toBeInTheDocument();
      expect(screen.getByTestId('settings-tab-feedback')).toBeInTheDocument();
    });

    it('marks the account tab as the current page via aria-current, not the feedback tab', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-tab-account')).toHaveAttribute('aria-current', 'page');
      });
      expect(screen.getByTestId('settings-tab-feedback')).not.toHaveAttribute('aria-current');
    });
  });

  describe('criterion #10 (run_20261001_214421): delete-account section renders at the bottom', () => {
    it('renders settings-delete-account inside settings-page after the change-password form', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);

      await waitFor(() => {
        expect(screen.getByTestId('settings-delete-account')).toBeInTheDocument();
      });
      const page = screen.getByTestId('settings-page');
      const deleteSection = screen.getByTestId('settings-delete-account');
      const changePasswordForm = screen.getByTestId('settings-change-password-form');

      expect(page).toContainElement(deleteSection);
      expect(
        changePasswordForm.compareDocumentPosition(deleteSection) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(page.lastElementChild).toBe(deleteSection);
    });
  });

  describe('run_20261202_211025: "Signed in with Google" line', () => {
    it('shows settings-google-linked inside the account info after member-since when google is linked', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: LINKED_USER }));
      render(<SettingsPage />);

      const linked = await screen.findByTestId('settings-google-linked');
      expect(linked).toHaveTextContent('Signed in with Google');
      const info = screen.getByTestId('settings-account-info');
      expect(info).toContainElement(linked);
      expect(
        screen.getByTestId('settings-member-since').compareDocumentPosition(linked) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('does not show it for a password-only account', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);

      await screen.findByTestId('settings-account-info');
      expect(screen.queryByTestId('settings-google-linked')).not.toBeInTheDocument();
      expect(screen.queryByText('Signed in with Google')).not.toBeInTheDocument();
    });

    it('does not break when an older response has no providers field', async () => {
      setStoredToken('tok-abc');
      const withoutProviders: Partial<typeof CURRENT_USER> = { ...CURRENT_USER };
      delete withoutProviders.providers;
      useCurrentUserMock.mockReturnValue(queryResult({ data: withoutProviders }));
      render(<SettingsPage />);

      await screen.findByTestId('settings-account-info');
      expect(screen.queryByTestId('settings-google-linked')).not.toBeInTheDocument();
    });
  });

  describe('run_20261202_211025: Set a password mode (hasPassword false)', () => {
    it('shows "Set a password" with no current-password field, and keeps the form testids', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: GOOGLE_ONLY_USER }));
      render(<SettingsPage />);

      const form = await screen.findByTestId('settings-change-password-form');
      expect(within(form).getByText('Set a password')).toBeInTheDocument();
      expect(screen.queryByText('Change password')).not.toBeInTheDocument();
      expect(document.getElementById('currentPassword')).toBeNull();
      expect(document.getElementById('newPassword')).toBeInTheDocument();
      expect(document.getElementById('confirmNewPassword')).toBeInTheDocument();
      expect(screen.getByTestId('settings-change-password-submit')).toHaveTextContent('Set password');
    });

    it('calls setPassword (not changePassword) with the new password, shows the success text and refetches the user', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: GOOGLE_ONLY_USER }));
      setPasswordMock.mockResolvedValue(undefined);
      render(<SettingsPage />);
      await screen.findByTestId('settings-change-password-form');

      await fillAndSubmitSetPassword('first-password-123');

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-success')).toHaveTextContent(
          'Password set. You can now also log in with your email and this password.',
        );
      });
      expect(setPasswordMock).toHaveBeenCalledTimes(1);
      expect(setPasswordMock).toHaveBeenCalledWith('first-password-123');
      expect(changePasswordMock).not.toHaveBeenCalled();
      expect(refetchMock).toHaveBeenCalledTimes(1);
    });

    it('sends whatever password was typed (a second distinct input)', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: GOOGLE_ONLY_USER }));
      setPasswordMock.mockResolvedValue(undefined);
      render(<SettingsPage />);
      await screen.findByTestId('settings-change-password-form');

      await fillAndSubmitSetPassword('another-secret-456');

      await waitFor(() => expect(setPasswordMock).toHaveBeenCalledWith('another-secret-456'));
    });

    it('does not call setPassword or refetch when the confirmation does not match', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: GOOGLE_ONLY_USER }));
      render(<SettingsPage />);
      await screen.findByTestId('settings-change-password-form');

      await fillAndSubmitSetPassword('first-password-123', 'different-password-1');

      await waitFor(() => {
        expect(document.getElementById('confirmNewPassword-error')?.textContent).toBe('Passwords do not match');
      });
      expect(setPasswordMock).not.toHaveBeenCalled();
      expect(refetchMock).not.toHaveBeenCalled();
    });

    it('shows the form error and does not refetch when setPassword fails', async () => {
      setStoredToken('tok-abc');
      useCurrentUserMock.mockReturnValue(queryResult({ data: GOOGLE_ONLY_USER }));
      setPasswordMock.mockRejectedValue(new ApiError(400, 'Bad request', ['newPassword is too short']));
      render(<SettingsPage />);
      await screen.findByTestId('settings-change-password-form');

      await fillAndSubmitSetPassword('first-password-123');

      await waitFor(() => {
        expect(screen.getByTestId('settings-change-password-error')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('settings-change-password-success')).not.toBeInTheDocument();
      expect(refetchMock).not.toHaveBeenCalled();
    });

    it('stays in change-password mode for a user with a password and for an older response without hasPassword', async () => {
      setStoredToken('tok-abc');
      const withoutFlag: Partial<typeof CURRENT_USER> = { ...CURRENT_USER };
      delete withoutFlag.hasPassword;

      useCurrentUserMock.mockReturnValue(queryResult({ data: withoutFlag }));
      const { unmount } = render(<SettingsPage />);
      await screen.findByTestId('settings-change-password-form');
      expect(document.getElementById('currentPassword')).toBeInTheDocument();
      expect(screen.queryByText('Set a password')).not.toBeInTheDocument();
      unmount();

      useCurrentUserMock.mockReturnValue(queryResult({ data: LINKED_USER }));
      render(<SettingsPage />);
      await screen.findByTestId('settings-change-password-form');
      expect(document.getElementById('currentPassword')).toBeInTheDocument();
      expect(screen.queryByText('Set a password')).not.toBeInTheDocument();
    });
  });

  describe('run_20261202_211025: the delete-account section is told whether the account has a password', () => {
    it('passes hasPassword false for a Google-only account and true for a password account', async () => {
      setStoredToken('tok-abc');

      useCurrentUserMock.mockReturnValue(queryResult({ data: GOOGLE_ONLY_USER }));
      const { unmount } = render(<SettingsPage />);
      expect((await screen.findByTestId('settings-delete-account')).getAttribute('data-has-password')).toBe('false');
      unmount();

      useCurrentUserMock.mockReturnValue(queryResult({ data: CURRENT_USER }));
      render(<SettingsPage />);
      expect((await screen.findByTestId('settings-delete-account')).getAttribute('data-has-password')).toBe('true');
    });
  });
});
