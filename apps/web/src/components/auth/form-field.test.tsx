/**
 * Tests for: FormField hint
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Component: FormField
 * Covers criteria: #12 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormField } from '@/components/auth/form-field';

function renderField(props: { id?: string; hint?: string; error?: string }) {
  const { id = 'password', ...rest } = props;
  return render(<FormField id={id} label="Password" type="password" value="" onChange={() => {}} {...rest} />);
}

describe('FormField hint and aria-describedby', () => {
  it('has no description without a hint or an error', () => {
    renderField({});

    expect(screen.getByLabelText('Password')).not.toHaveAttribute('aria-describedby');
    expect(document.getElementById('password-hint')).toBeNull();
    expect(document.getElementById('password-error')).toBeNull();
  });

  it('describes the input with the hint', () => {
    renderField({ hint: 'At least 8 characters' });

    const input = screen.getByLabelText('Password');
    expect(document.getElementById('password-hint')).toHaveTextContent('At least 8 characters');
    expect(input).toHaveAttribute('aria-describedby', 'password-hint');
    expect(input).toHaveAccessibleDescription('At least 8 characters');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('describes the input with the error alone', () => {
    renderField({ error: 'Too short' });

    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-describedby', 'password-error');
  });

  it('shows both, hint first', () => {
    renderField({ id: 'secret', hint: 'A rule', error: 'A problem' });

    const input = screen.getByLabelText('Password');
    expect(screen.getByText('A rule')).toHaveAttribute('id', 'secret-hint');
    expect(screen.getByText('A problem')).toHaveAttribute('id', 'secret-error');
    expect(input).toHaveAttribute('aria-describedby', 'secret-hint secret-error');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });
});
