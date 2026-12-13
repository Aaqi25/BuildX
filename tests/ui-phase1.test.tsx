import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../src/ui/App';

describe('QuoteTrail Phase 1 UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows a validation message on empty submit and does not create a brief', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));
    expect(
      screen.getByText('Please paste a client request before generating a brief.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy whole brief' })).not.toBeInTheDocument();
  });

  it('loads Demo Input 1, generates the 5-part brief, supports editing, manual items, copy, and autosave', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { unmount } = render(<App />);

    fireEvent.change(screen.getByLabelText('Load sample'), {
      target: { value: 'sample-1' },
    });
    expect(screen.getByLabelText(/Paste the client's message/i)).toHaveValue(
      'Build a modern website quickly.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    expect(screen.getByRole('button', { name: 'Copy whole brief' })).toBeInTheDocument();
    expect(screen.getByText(/1\. Confirmed requirements \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/2\. Unclear wording \(2\)/)).toBeInTheDocument();
    expect(screen.getByText(/3\. Missing decisions \(4\)/)).toBeInTheDocument();
    expect(screen.getByText(/4\. Deliverables checklist \(4\)/)).toBeInTheDocument();
    expect(screen.getByText(/5\. Questions for the client \(6\)/)).toBeInTheDocument();

    // Quotes are read-only blockquotes, never editable inputs
    const websiteCard = screen.getByRole('article', { name: 'CONFIRMED: website' });
    expect(within(websiteCard).getAllByText(/"website"|"website"/).length).toBeGreaterThan(0);

    // Edit an unclear item's question
    const modernCard = screen.getByRole('article', { name: 'UNCLEAR: modern' });
    const questionInput = within(modernCard).getByLabelText(/QUESTION/i);
    fireEvent.change(questionInput, {
      target: { value: 'Which 2 existing websites match your style?' },
    });
    expect(questionInput).toHaveValue('Which 2 existing websites match your style?');

    // Add a manual question
    fireEvent.change(screen.getByLabelText('Question topic'), {
      target: { value: 'Hosting' },
    });
    fireEvent.change(screen.getByLabelText('Question text'), {
      target: { value: 'Do you already have a domain and hosting account?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add question' }));
    expect(screen.getByText('added by you')).toBeInTheDocument();
    expect(screen.getByText(/5\. Questions for the client \(7\)/)).toBeInTheDocument();

    // Add a manual deliverable
    fireEvent.change(screen.getByLabelText('Add manual deliverable'), {
      target: { value: 'Brand kit: TBC' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add deliverable' }));
    expect(screen.getByText(/4\. Deliverables checklist \(5\)/)).toBeInTheDocument();

    // Copy questions section copies only the numbered questions
    const questionsSection = screen
      .getByRole('button', { name: /5\. Questions for the client/i })
      .closest('.brief-section') as HTMLElement;
    fireEvent.click(within(questionsSection).getByRole('button', { name: 'Copy section' }));
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedQuestions = writeText.mock.calls[0]?.[0] as string;
    expect(copiedQuestions).not.toContain('5. Questions for the client');
    expect(copiedQuestions).not.toContain('[QUESTION]');
    expect(copiedQuestions).not.toContain('(added by you)');
    expect(copiedQuestions).toMatch(/^1\. /);
    expect(copiedQuestions).toContain('7. Do you already have a domain and hosting account?');
    writeText.mockClear();

    // Copy whole brief triggers clipboard & toast announcement
    fireEvent.click(screen.getByRole('button', { name: 'Copy whole brief' }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Copied whole brief')).toBeInTheDocument();

    // Unmount and remount verifies autosave persistence
    unmount();
    render(<App />);
    expect(screen.getByRole('button', { name: 'Copy whole brief' })).toBeInTheDocument();
    expect(screen.getByText(/5\. Questions for the client \(7\)/)).toBeInTheDocument();
  });

  it('shows English-first notice when no risk words are matched', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Add a contact form to the existing site' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));
    expect(
      screen.getByText('No known risk words found. Language support is English-first.'),
    ).toBeInTheDocument();
  });
});
