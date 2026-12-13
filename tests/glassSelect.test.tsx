import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GlassSelect } from '../src/ui/GlassSelect';

describe('GlassSelect frosted glass dropdown', () => {
  it('opens portal listbox on trigger click, selects clicked option, and closes', () => {
    const onChange = vi.fn();
    render(
      <GlassSelect
        id="sample-glass"
        ariaLabel="Sample picker"
        value="a"
        options={[
          { value: 'a', label: 'Option A' },
          { value: 'b', label: 'Option B' },
        ]}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Option A' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const listbox = screen.getByRole('listbox', { name: 'Sample picker' });
    expect(listbox).toBeInTheDocument();

    fireEvent.click(within(listbox).getByRole('option', { name: 'Option B' }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('closes menu cleanly on Escape', () => {
    render(
      <GlassSelect
        id="escape-glass"
        ariaLabel="Escape picker"
        value=""
        placeholder="Choose one…"
        options={[{ value: 'x', label: 'Item X' }]}
        onChange={vi.fn()}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Choose one…' });
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
