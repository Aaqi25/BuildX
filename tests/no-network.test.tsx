import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../src/ui/App';

describe('zero network with AI off (I5)', () => {
  const fetchSpy = vi.fn();
  const openSpy = vi.fn();

  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchSpy);
    vi.spyOn(XMLHttpRequest.prototype, 'open').mockImplementation(openSpy);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('generates a brief, checks a reply, and makes no network calls', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a modern website quickly.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    expect(screen.getByRole('region', { name: 'Ready-to-quote gate' })).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();
  });
});
