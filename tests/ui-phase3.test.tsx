import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { TOP5_EMPTY_MESSAGE, TOP5_PREFIX, TOP5_SUFFIX } from '../src/engine/top5';
import { App } from '../src/ui/App';

describe('QuoteTrail Phase 3 UI (Reading Spread & Top-5)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders Reading Spread under "Possible readings (not facts)" and Top-5 copyable paragraph', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<App />);

    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a modern website quickly.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    const modernCard = screen.getByRole('article', { name: 'UNCLEAR: modern' });
    const summary = within(modernCard).getByText('Possible readings (not facts)');
    expect(summary).toBeInTheDocument();
    expect(within(modernCard).getAllByText('Clean, minimal template look').length).toBeGreaterThan(
      0,
    );

    fireEvent.click(screen.getByRole('tab', { name: /^Messages/i }));
    const top5Textarea = screen.getByLabelText(/Single-paragraph message ready to edit/i);
    const initialVal = (top5Textarea as HTMLTextAreaElement).value;
    expect(initialVal.startsWith(TOP5_PREFIX)).toBe(true);
    expect(initialVal.endsWith(TOP5_SUFFIX)).toBe(true);
    expect(initialVal).toContain('5) ');
    expect(initialVal).not.toContain('6) ');

    fireEvent.change(top5Textarea, { target: { value: `${initialVal} (Edited)` } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy Top-5' }));
    expect(writeText).toHaveBeenCalledWith(`${initialVal} (Edited)`);
    expect(await screen.findByText('Copied Top-5 message')).toBeInTheDocument();
  });

  it('shows "No blocking questions" when all blockers are already confirmed', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: {
        value:
          "We want a 3-page site by 15 January. I'll send the photos and text. Done when approved by client.",
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    fireEvent.click(screen.getByRole('tab', { name: /^Messages/i }));
    expect(screen.getByText(TOP5_EMPTY_MESSAGE)).toBeInTheDocument();
  });
});
