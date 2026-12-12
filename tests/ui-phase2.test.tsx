import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../src/ui/App';

describe('QuoteTrail Phase 2 UI (Highlights & Verifier)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('supports two-way click-to-prove highlighting and expands collapsed sections', () => {
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

    render(<App />);

    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a modern website quickly.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    // Highlights render with tooltip "Exact words from the client"
    const surface = screen.getByTestId('highlighter-surface');
    const modernHighlight = within(surface).getByRole('button', { name: /modern/i });
    expect(modernHighlight).toHaveAttribute('title', 'Exact words from the client');

    // Click "Show in message" on the "modern" ItemCard -> activates highlight and scrolls
    const modernCard = screen.getByRole('article', { name: 'UNCLEAR: modern' });
    fireEvent.click(within(modernCard).getByRole('button', { name: 'Show in message' }));
    expect(modernHighlight).toHaveAttribute('aria-pressed', 'true');
    expect(scrollIntoViewMock).toHaveBeenCalled();

    // Collapse Confirmed section, then click "website" highlight -> re-expands and activates card
    const confirmedToggle = screen.getByRole('button', { name: /1\. Confirmed requirements/i });
    fireEvent.click(confirmedToggle);
    expect(confirmedToggle).toHaveAttribute('aria-expanded', 'false');

    const websiteHighlight = within(surface).getByRole('button', { name: /website/i });
    fireEvent.click(websiteHighlight);
    expect(confirmedToggle).toHaveAttribute('aria-expanded', 'true');
    const websiteCard = screen.getByRole('article', { name: 'CONFIRMED: website' });
    expect(websiteCard).toHaveClass('item-card-active');
  });
});
