/**
 * Tests for: DeleteAccountSection
 * Contract source: runs/run_20261001_214421/plan.md § Interface Contract → Component: DeleteAccountSection
 *                   runs/run_20261202_211025/plan.md § Interface Contract → Settings
 *                   runs/run_20261215_071823/plan.md § Approach › i18n (settings.deleteAccountWhatIsDeleted)
 * Covers criteria: #11, #12, #13, #14, #18 (from run_20261001_214421's prd.md),
 *                  #21 (from run_20261202_211025's prd.md),
 *                  #22, #24 (from run_20261215_071823's prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * `deleteAccount` and `deleteAccountWithEmail` from '@/lib/auth-api' are mocked (no network).
 * next/navigation's useRouter is mocked. The component is rendered inside a real
 * QueryClientProvider so queryClient.clear can be spied on.
 *
 * run_20261202_211025: the auth-api mock gains deleteAccountWithEmail and `renderSection` takes an
 * optional hasPassword; a new describe block covers the email-confirmation mode. Every existing
 * test is unchanged (the prop defaults to true).
 *
 * run_20261215_071823: settings.deleteAccountWhatIsDeleted now also names the data reports, so the "explains what is
 * deleted" test expects the new first sentence (an expected change). The second sentence is unchanged.
 *
 * run_20261223_071218: a new block at the end checks that deleting the account clears its recent sets.
 * Every existing test is unchanged.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DeleteAccountSection } from '@/components/settings/delete-account-section';
import { deleteAccount, deleteAccountWithEmail } from '@/lib/auth-api';
import { ApiError } from '@/lib/api-client';
import { getStoredToken, setStoredToken } from '@/lib/auth-token';
import { readRecentSets, recordRecentSet } from '@/lib/quick-add-recent-sets';
import { saveWantList } from '@/lib/saved-lists';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock('@/lib/auth-api', () => ({
  deleteAccount: vi.fn(),
  deleteAccountWithEmail: vi.fn(),
}));

const deleteAccountMock = vi.mocked(deleteAccount);
const deleteAccountWithEmailMock = vi.mocked(deleteAccountWithEmail);

let qc: QueryClient;
let clearSpy: ReturnType<typeof vi.spyOn>;

function renderSection(hasPassword?: boolean) {
  return render(
    <QueryClientProvider client={qc}>
      {hasPassword === undefined ? <DeleteAccountSection /> : <DeleteAccountSection hasPassword={hasPassword} />}
    </QueryClientProvider>,
  );
}

async function openStep() {
  const user = userEvent.setup();
  await user.click(screen.getByTestId('settings-delete-account-open'));
  return user;
}

describe('DeleteAccountSection', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    replaceMock.mockClear();
    deleteAccountMock.mockReset();
    deleteAccountWithEmailMock.mockReset();
    qc = new QueryClient();
    clearSpy = vi.spyOn(qc, 'clear');
  });

  describe('initial state', () => {
    it('renders the section and open button but not the confirmation step', () => {
      renderSection();

      expect(screen.getByTestId('settings-delete-account')).toBeInTheDocument();
      expect(screen.getByTestId('settings-delete-account-open')).toBeInTheDocument();
      expect(screen.queryByTestId('settings-delete-account-confirm-step')).not.toBeInTheDocument();
      expect(screen.queryByTestId('settings-delete-account-error')).not.toBeInTheDocument();
    });
  });

  describe('criterion 11: confirmation step', () => {
    it('opens the step with explanation, password input and checkbox', async () => {
      renderSection();
      await openStep();

      expect(screen.getByTestId('settings-delete-account-confirm-step')).toBeInTheDocument();
      expect(screen.getByTestId('settings-delete-account-explanation')).toBeInTheDocument();
      expect(screen.getByTestId('settings-delete-account-password')).toHaveAttribute('type', 'password');
      expect(screen.getByTestId('settings-delete-account-acknowledge')).toHaveAttribute('type', 'checkbox');
      expect(screen.getByTestId('settings-delete-account-submit')).toBeInTheDocument();
      expect(screen.getByTestId('settings-delete-account-cancel')).toBeInTheDocument();
    });

    it('explains what is deleted and what stays', async () => {
      renderSection();
      await openStep();

      const text = screen.getByTestId('settings-delete-account-explanation').textContent ?? '';
      expect(text).toContain(
        'This permanently deletes your sets, your collection, your feedback and your data reports.',
      );
      expect(text).toContain('Coins you submitted to the catalog stay in the catalog, no longer linked to you.');
    });

    it('no longer uses the old sentence that left the data reports out', async () => {
      renderSection();
      await openStep();

      const text = screen.getByTestId('settings-delete-account-explanation').textContent ?? '';
      expect(text).not.toContain('your collection and your feedback.');
    });
  });

  describe('criterion 12: submit is blocked until checkbox ticked AND password non-empty', () => {
    it('is disabled initially', async () => {
      renderSection();
      await openStep();

      expect(screen.getByTestId('settings-delete-account-submit')).toBeDisabled();
    });

    it('stays disabled with a password but no checkbox', async () => {
      renderSection();
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-password'), 'secret-pass-1');

      expect(screen.getByTestId('settings-delete-account-submit')).toBeDisabled();
    });

    it('stays disabled with the checkbox but an empty password', async () => {
      renderSection();
      const user = await openStep();
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));

      expect(screen.getByTestId('settings-delete-account-submit')).toBeDisabled();
    });

    it('is enabled with both, and disabled again when the checkbox is unticked', async () => {
      renderSection();
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-password'), 'secret-pass-1');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));

      expect(screen.getByTestId('settings-delete-account-submit')).toBeEnabled();

      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      expect(screen.getByTestId('settings-delete-account-submit')).toBeDisabled();
      expect(deleteAccountMock).not.toHaveBeenCalled();
    });
  });

  describe('cancel', () => {
    it('collapses the step and resets the fields when reopened', async () => {
      renderSection();
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-password'), 'secret-pass-1');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));

      await user.click(screen.getByTestId('settings-delete-account-cancel'));
      expect(screen.queryByTestId('settings-delete-account-confirm-step')).not.toBeInTheDocument();

      await user.click(screen.getByTestId('settings-delete-account-open'));
      expect(screen.getByTestId('settings-delete-account-password')).toHaveValue('');
      expect(screen.getByTestId('settings-delete-account-acknowledge')).not.toBeChecked();
      expect(deleteAccountMock).not.toHaveBeenCalled();
    });
  });

  describe('criterion 13: wrong password (401)', () => {
    it('shows the inline error, does not redirect, keeps the token and does not clear caches', async () => {
      setStoredToken('tok-abc');
      deleteAccountMock.mockRejectedValue(new ApiError(401, 'Password is incorrect'));
      renderSection();
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-password'), 'wrong-pass-1');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      await user.click(screen.getByTestId('settings-delete-account-submit'));

      await waitFor(() => {
        expect(screen.getByTestId('settings-delete-account-error')).toHaveTextContent('Password is incorrect.');
      });
      expect(deleteAccountMock).toHaveBeenCalledWith('wrong-pass-1');
      expect(replaceMock).not.toHaveBeenCalled();
      expect(getStoredToken()).toBe('tok-abc');
      expect(clearSpy).not.toHaveBeenCalled();
      expect(sessionStorage.getItem('ccc-account-deleted')).toBeNull();
    });

    it('shows a generic error (not the wrong-password text) for a non-401 failure', async () => {
      deleteAccountMock.mockRejectedValue(new ApiError(500, 'Internal error'));
      renderSection();
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-password'), 'secret-pass-1');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      await user.click(screen.getByTestId('settings-delete-account-submit'));

      await waitFor(() => {
        expect(screen.getByTestId('settings-delete-account-error')).toHaveTextContent(
          'Something went wrong deleting your account. Please try again.',
        );
      });
      expect(screen.getByTestId('settings-delete-account-error')).not.toHaveTextContent('Password is incorrect.');
      expect(replaceMock).not.toHaveBeenCalled();
    });
  });

  describe('criterion 14: success', () => {
    it('clears the token, clears the query cache, sets the one-shot flag and redirects to /', async () => {
      setStoredToken('tok-abc');
      deleteAccountMock.mockResolvedValue(undefined);
      renderSection();
      await openStep();
      fireEvent.change(screen.getByTestId('settings-delete-account-password'), { target: { value: 'right-pass-1' } });
      await userEvent.setup().click(screen.getByTestId('settings-delete-account-acknowledge'));
      await userEvent.setup().click(screen.getByTestId('settings-delete-account-submit'));

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/');
      });
      expect(deleteAccountMock).toHaveBeenCalledWith('right-pass-1');
      expect(getStoredToken()).toBeNull();
      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem('ccc-account-deleted')).toBe('1');
      expect(screen.queryByTestId('settings-delete-account-error')).not.toBeInTheDocument();
    });
  });

  describe('run_20261202_211025: accounts without a password confirm with their email', () => {
    it('with hasPassword true (explicit) it still asks for the password, not the email', async () => {
      renderSection(true);
      await openStep();

      expect(screen.getByTestId('settings-delete-account-password')).toBeInTheDocument();
      expect(screen.queryByTestId('settings-delete-account-email')).not.toBeInTheDocument();
    });

    it('with hasPassword false it shows an email input and no password input', async () => {
      renderSection(false);
      await openStep();

      const email = screen.getByTestId('settings-delete-account-email');
      expect(email).toHaveAttribute('type', 'email');
      expect(email).toHaveAttribute('id', 'deleteAccountEmail');
      expect(screen.getByText('Your account email')).toBeInTheDocument();
      expect(screen.queryByTestId('settings-delete-account-password')).not.toBeInTheDocument();
      expect(screen.getByTestId('settings-delete-account-acknowledge')).toHaveAttribute('type', 'checkbox');
    });

    it('keeps submit disabled until the email is non-empty AND the box is ticked', async () => {
      renderSection(false);
      const user = await openStep();
      expect(screen.getByTestId('settings-delete-account-submit')).toBeDisabled();

      await user.type(screen.getByTestId('settings-delete-account-email'), 'collector@example.com');
      expect(screen.getByTestId('settings-delete-account-submit')).toBeDisabled();

      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      expect(screen.getByTestId('settings-delete-account-submit')).toBeEnabled();

      await user.clear(screen.getByTestId('settings-delete-account-email'));
      expect(screen.getByTestId('settings-delete-account-submit')).toBeDisabled();
      expect(deleteAccountWithEmailMock).not.toHaveBeenCalled();
    });

    it('calls deleteAccountWithEmail (never deleteAccount) and then runs the usual success path', async () => {
      setStoredToken('tok-abc');
      deleteAccountWithEmailMock.mockResolvedValue(undefined);
      renderSection(false);
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-email'), 'collector@example.com');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      await user.click(screen.getByTestId('settings-delete-account-submit'));

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/');
      });
      expect(deleteAccountWithEmailMock).toHaveBeenCalledWith('collector@example.com');
      expect(deleteAccountMock).not.toHaveBeenCalled();
      expect(getStoredToken()).toBeNull();
      expect(clearSpy).toHaveBeenCalledTimes(1);
      expect(sessionStorage.getItem('ccc-account-deleted')).toBe('1');
    });

    it('shows the wrong-email message on a 401 and keeps the session', async () => {
      setStoredToken('tok-abc');
      deleteAccountWithEmailMock.mockRejectedValue(new ApiError(401, 'Email does not match'));
      renderSection(false);
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-email'), 'wrong@example.com');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      await user.click(screen.getByTestId('settings-delete-account-submit'));

      await waitFor(() => {
        expect(screen.getByTestId('settings-delete-account-error')).toHaveTextContent(
          "That email doesn't match your account.",
        );
      });
      expect(replaceMock).not.toHaveBeenCalled();
      expect(getStoredToken()).toBe('tok-abc');
      expect(clearSpy).not.toHaveBeenCalled();
    });

    it('shows the generic error, not the wrong-email text, for a non-401 failure', async () => {
      deleteAccountWithEmailMock.mockRejectedValue(new ApiError(500, 'Internal error'));
      renderSection(false);
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-email'), 'collector@example.com');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      await user.click(screen.getByTestId('settings-delete-account-submit'));

      await waitFor(() => {
        expect(screen.getByTestId('settings-delete-account-error')).toHaveTextContent(
          'Something went wrong deleting your account. Please try again.',
        );
      });
      expect(screen.getByTestId('settings-delete-account-error')).not.toHaveTextContent("doesn't match");
    });
  });

  describe('run_20261223_071218 criterion 15: recent sets are cleared on account deletion', () => {
    function signIn() {
      const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
      setStoredToken(`h.${payload}.s`);
      recordRecentSet('user-1', 'set-a');
      recordRecentSet('user-2', 'set-b');
    }

    async function submit() {
      renderSection();
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-password'), 'right-pass-1');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      await user.click(screen.getByTestId('settings-delete-account-submit'));
    }

    it('clears only the deleted account’s list', async () => {
      signIn();
      deleteAccountMock.mockResolvedValue(undefined);

      await submit();

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/');
      });
      expect(readRecentSets('user-1')).toEqual([]);
      expect(readRecentSets('user-2')).toEqual(['set-b']);
    });

    it('keeps the list when deletion fails', async () => {
      signIn();
      deleteAccountMock.mockRejectedValue(new ApiError(500, 'Internal error'));

      await submit();

      await waitFor(() => {
        expect(screen.getByTestId('settings-delete-account-error')).toBeInTheDocument();
      });
      expect(readRecentSets('user-1')).toEqual(['set-a']);
    });
  });

  describe('run_20261225_144813 criterion 31: saved want lists are deleted with the account', () => {
    const SAVED_KEY = 'ccc-saved-list:user-1:all';
    const OTHER_KEY = 'ccc-saved-list:user-2:all';

    function signInWithSavedLists() {
      for (const account of ['user-2', 'user-1']) {
        const payload = btoa(JSON.stringify({ sub: account })).replace(/=+$/, '');
        setStoredToken(`h.${payload}.s`);
        saveWantList({ setCount: 1, missing: [], upgrades: [] }, 1);
      }
    }

    async function submit() {
      renderSection();
      const user = await openStep();
      await user.type(screen.getByTestId('settings-delete-account-password'), 'right-pass-1');
      await user.click(screen.getByTestId('settings-delete-account-acknowledge'));
      await user.click(screen.getByTestId('settings-delete-account-submit'));
    }

    it('deletes only the deleted account’s lists', async () => {
      signInWithSavedLists();
      deleteAccountMock.mockResolvedValue(undefined);

      await submit();

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/');
      });
      expect(localStorage.getItem(SAVED_KEY)).toBeNull();
      expect(localStorage.getItem(OTHER_KEY)).not.toBeNull();
    });

    it('keeps the lists when deletion fails', async () => {
      signInWithSavedLists();
      deleteAccountMock.mockRejectedValue(new ApiError(500, 'Internal error'));

      await submit();

      await waitFor(() => {
        expect(screen.getByTestId('settings-delete-account-error')).toBeInTheDocument();
      });
      expect(localStorage.getItem(SAVED_KEY)).not.toBeNull();
    });
  });
});
