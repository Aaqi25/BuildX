import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../src/ui/App';

const whatsAppSample = [
  '12/12/2026, 10:01 - Priya: Hey, we need a landing page for our launch.',
  '12/12/2026, 10:02 - Priya: Also add a blog and a contact form please.',
  '12/12/2026, 10:03 - Aaqil: By when do you need it?',
  '12/12/2026, 10:04 - Priya: ASAP, and make it look modern.',
].join('\n');

describe('speaker-aware paste UI (Phase B)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    Element.prototype.scrollIntoView = () => undefined;
  });

  it('shows chat bubbles and only quotes client messages', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: whatsAppSample },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    const bubbles = screen.getAllByTestId('message-bubble');
    expect(bubbles).toHaveLength(4);
    expect(screen.getByText('Who said what?')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'UNCLEAR: modern' })).toBeInTheDocument();
    expect(within(bubbles[2]!).getByText(/By when do you need it\?/)).toBeInTheDocument();
  });

  it('re-checks quotes after the user corrects speaker roles', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: whatsAppSample },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    const priyaRole = screen.getByLabelText('Role for Priya');
    fireEvent.change(priyaRole, { target: { value: 'me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply speaker roles' }));

    expect(screen.queryByRole('article', { name: 'UNCLEAR: modern' })).not.toBeInTheDocument();
    const bubbles = screen.getAllByTestId('message-bubble');
    expect(within(bubbles[0]!).getByText('You')).toBeInTheDocument();
  });
});
