import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../src/ui/App';

describe('QuoteTrail Phase 4 UI (Answer Check & Ready-to-quote Gate)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps gate blocked on deflected reply and turns green when all blockers are settled', () => {
    render(<App />);

    // Generate brief from Demo Input 3 (missing only Definition of done)
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: {
        value:
          "Hi! We want a 3-page site for our bakery, launch by 15 January. I'll send the photos and text.",
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    const dodCard = screen.getByRole('article', { name: 'MISSING: Definition of done' });
    expect(within(dodCard).getByLabelText('Status for Definition of done')).toHaveValue('open');

    // Switch to Reply tab
    fireEvent.click(screen.getByRole('tab', { name: 'Reply' }));

    // Paste a deflected reply -> blocker stays open
    fireEvent.change(screen.getByLabelText(/Paste the client's reply/i), {
      target: { value: 'ASAP, you decide.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check reply' }));
    expect(screen.getByText(/Deflected with/i)).toBeInTheDocument();

    // Paste a concrete Definition of done reply -> blocker settles and Top-5 clears
    fireEvent.change(screen.getByLabelText(/Paste the client's reply/i), {
      target: { value: 'Done when all 3 pages are live and approved by the owner.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check reply' }));
    expect(screen.getByText(/Reply history \(2\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^Messages/i }));
    expect(screen.getByTestId('top5-empty')).toHaveTextContent('No blocking questions');
  });

  it('allows manual status override on ItemCard to settle or reopen blockers', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: {
        value: "We want a 3-page site by 15 January. I'll send the photos and text.",
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    const dodCard = screen.getByRole('article', { name: 'MISSING: Definition of done' });
    expect(within(dodCard).getByLabelText('Status for Definition of done')).toHaveValue('open');

    fireEvent.change(within(dodCard).getByLabelText('Status for Definition of done'), {
      target: { value: 'settled' },
    });
    expect(within(dodCard).getByLabelText('Status for Definition of done')).toHaveValue('settled');
  });
});
