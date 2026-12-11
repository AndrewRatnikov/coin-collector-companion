/**
 * Tests for: CatalogValueCombobox
 * Contract source: runs/run_20261211_063437/plan.md § Interface Contract (Component: CatalogValueCombobox)
 * Covers criteria: #15 (from runs/run_20261211_063437/prd.md)
 *
 * CONTRACT_GAP: none.
 */

import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CatalogValueCombobox,
  type CatalogValueComboboxProps,
} from '@/components/collection-import/catalog-value-combobox';

function renderCombo(overrides: Partial<CatalogValueComboboxProps> = {}) {
  const onChange = vi.fn();

  function Harness() {
    const [value, setValue] = useState(overrides.value ?? '');
    return (
      <CatalogValueCombobox
        kind="country"
        rawValue="Kanada"
        catalogValues={['Ukraine', 'USA']}
        catalogStatus="ready"
        newValues={[{ value: 'Canada', groupCount: 2 }]}
        label="Country, Kanada · 1c"
        testId="test-combo"
        {...overrides}
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }

  render(<Harness />);
  return { onChange, user: userEvent.setup(), input: screen.getByTestId('test-combo') };
}

const optionValues = () => screen.queryAllByTestId('test-combo-option').map((el) => el.getAttribute('data-value'));

describe('CatalogValueCombobox', () => {
  it('is a labelled, collapsed combobox until opened', async () => {
    const { user, input } = renderCombo();

    expect(input).toHaveAttribute('role', 'combobox');
    expect(input).toHaveAccessibleName('Country, Kanada · 1c');
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.click(input);

    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls', screen.getByTestId('test-combo-listbox').id);
    expect(screen.getByTestId('test-combo-listbox')).toHaveTextContent('In the catalog');
    expect(screen.getByTestId('test-combo-listbox')).toHaveTextContent('New in this import');
    expect(screen.getByTestId('test-combo-listbox')).toHaveTextContent('2 groups');
    expect(optionValues()).toEqual(['Ukraine', 'USA', 'Canada']);
    expect(screen.getByTestId('test-combo-add')).toHaveTextContent('Add "Kanada" as a new country');
  });

  it('filters by a case-insensitive substring and offers the typed text as new', async () => {
    const { user, input } = renderCombo();

    await user.type(input, 'ukr');

    expect(optionValues()).toEqual(['Ukraine']);
    expect(screen.getByTestId('test-combo-add')).toHaveTextContent('Add "ukr" as a new country');
  });

  it('does not offer to add a value that is already listed', async () => {
    const { user, input } = renderCombo();

    await user.type(input, 'usa');

    expect(screen.queryByTestId('test-combo-add')).not.toBeInTheDocument();
  });

  it('says when no catalog value matches, and words the add option per kind', async () => {
    const { user, input } = renderCombo({ kind: 'denomination', newValues: [] });

    await user.type(input, 'zzz');

    expect(screen.getByTestId('test-combo-no-match')).toBeInTheDocument();
    expect(screen.getByTestId('test-combo-add')).toHaveTextContent('Add "zzz" as a new denomination');
  });

  it('picks an option with the keyboard and uses the catalog spelling', async () => {
    const { user, input, onChange } = renderCombo();

    await user.type(input, 'usa');
    await user.keyboard('{ArrowDown}{Enter}');

    expect(onChange).toHaveBeenLastCalledWith('USA');
    expect(input).toHaveValue('USA');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('test-combo-new-tag')).not.toBeInTheDocument();
  });

  it('adds a new value with collapsed spaces and tags it as New', async () => {
    const { user, input, onChange } = renderCombo();

    await user.type(input, '  Costa   Rica ');
    await user.click(screen.getByTestId('test-combo-add'));

    expect(onChange).toHaveBeenLastCalledWith('Costa Rica');
    expect(screen.getByTestId('test-combo-new-tag')).toHaveTextContent('New');
  });

  it('marks a value that another group already added', async () => {
    const { user, input, onChange } = renderCombo();

    await user.click(input);
    await user.click(screen.getAllByTestId('test-combo-option')[2]);

    expect(onChange).toHaveBeenLastCalledWith('Canada');
    expect(screen.getByTestId('test-combo-new-in-import')).toBeInTheDocument();
    expect(screen.queryByTestId('test-combo-new-tag')).not.toBeInTheDocument();
  });

  it('restores the chosen value on Escape without calling onChange', async () => {
    const { user, input, onChange } = renderCombo({ value: 'USA' });

    await user.click(input);
    await user.type(input, 'xx');
    await user.keyboard('{Escape}');

    expect(input).toHaveValue('USA');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows the loading state', async () => {
    const { user, input } = renderCombo({ catalogStatus: 'loading', catalogValues: [] });

    await user.click(input);

    expect(screen.getByTestId('test-combo-loading')).toHaveTextContent('Loading catalog values…');
  });

  it('still lets a new value be added when the catalog values failed to load', async () => {
    const { user, input, onChange } = renderCombo({ catalogStatus: 'error', catalogValues: [], newValues: [] });

    await user.click(input);
    expect(screen.getByTestId('test-combo-error')).toHaveTextContent("Couldn't load catalog values.");
    await user.click(screen.getByTestId('test-combo-add'));

    expect(onChange).toHaveBeenLastCalledWith('Kanada');
  });

  it('can be disabled', () => {
    const { input } = renderCombo({ disabled: true });
    expect(input).toBeDisabled();
  });
});
