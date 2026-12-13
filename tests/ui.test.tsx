import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AI_CONSENT_NOTICE, AI_REJECTED_NOTICE } from '../src/ai/prompt';
import { DEFAULT_STORAGE_KEY, STORAGE_FALLBACK_NOTICE } from '../src/storage/local';
import { App } from '../src/ui/App';

describe('QuoteTrail full UI suite', () => {
  let clipboardWriteText: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    window.localStorage.clear();
    clipboardWriteText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: clipboardWriteText },
      configurable: true,
    });
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('pastes, validates empty & >20,000-char inputs, loads samples, and generates a 5-part brief', () => {
    render(<App />);

    // Empty submit shows friendly message and creates nothing
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));
    expect(
      screen.getByText('Please paste a client request before generating a brief.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy whole brief' })).not.toBeInTheDocument();

    // >20,000-char notice still works
    const longRequest = `Build a modern website quickly. ${'x'.repeat(20005)}`;
    const textarea = screen.getByLabelText(/Paste the client's message/i);
    fireEvent.change(textarea, { target: { value: longRequest } });
    expect(screen.getByText(/Notice: input is over 20,000 characters/i)).toBeInTheDocument();

    // Load Hinglish sample from menu, then sample 1
    fireEvent.change(screen.getByLabelText('Load sample'), {
      target: { value: 'sample-hinglish' },
    });
    expect(textarea).toHaveValue(
      'Ek simple sa modern website chahiye, jaldi bana do please.',
    );

    // Load sample 1 from menu
    fireEvent.change(screen.getByLabelText('Load sample'), { target: { value: 'sample-1' } });
    expect(textarea).toHaveValue('Build a modern website quickly.');

    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    expect(screen.getByText(/1\. Confirmed requirements \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/2\. Unclear wording \(2\)/)).toBeInTheDocument();
    expect(screen.getByText(/3\. Missing decisions \(4\)/)).toBeInTheDocument();
    expect(screen.getByText(/4\. Deliverables checklist \(4\)/)).toBeInTheDocument();
    expect(screen.getByText(/5\. Questions for the client \(6\)/)).toBeInTheDocument();
  });

  it('supports bidirectional click-to-prove highlighting, edits, deletes, and Reading Spread', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a modern website quickly.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    const surface = screen.getByTestId('highlighter-surface');
    const modernHighlight = within(surface).getByRole('button', { name: /modern/i });
    expect(modernHighlight).toHaveAttribute('title', 'Exact words from the client');

    // Card -> Message
    const modernCard = screen.getByRole('article', { name: 'UNCLEAR: modern' });
    fireEvent.click(within(modernCard).getByRole('button', { name: 'Show in message' }));
    expect(modernHighlight).toHaveAttribute('aria-pressed', 'true');

    // Reading spread is labelled "Possible readings (not facts)"
    expect(within(modernCard).getByText('Possible readings (not facts)')).toBeInTheDocument();

    // Message -> Card (even when section is collapsed)
    const confirmedToggle = screen.getByRole('button', { name: /1\. Confirmed requirements/i });
    fireEvent.click(confirmedToggle);
    expect(confirmedToggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(within(surface).getByRole('button', { name: /website/i }));
    expect(confirmedToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('article', { name: 'CONFIRMED: website' })).toHaveClass(
      'item-card-active',
    );

    // Edit reason & question on unclear item
    const reasonInput = within(modernCard).getByLabelText('Why unclear');
    fireEvent.change(reasonInput, { target: { value: 'Visual style is subjective' } });
    expect(reasonInput).toHaveValue('Visual style is subjective');

    // Delete unclear item removes it and its highlight
    fireEvent.click(within(modernCard).getByRole('button', { name: 'Delete modern' }));
    expect(screen.queryByRole('article', { name: 'UNCLEAR: modern' })).not.toBeInTheDocument();
    expect(within(surface).queryByRole('button', { name: /modern/i })).not.toBeInTheDocument();
  });

  it('shows "Copied" for 2 seconds on copy buttons and builds Top-5 single paragraph', () => {
    vi.useFakeTimers();
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a modern website quickly.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    // Top-5 has 5 numbered questions in a single paragraph
    fireEvent.click(screen.getByRole('tab', { name: /^Messages/i }));
    const top5Input = screen.getByLabelText(/Single-paragraph message/i) as HTMLTextAreaElement;
    expect(top5Input.value).toContain('Hi, before I start I need to confirm a few things:');
    expect(top5Input.value).toContain('1)');
    expect(top5Input.value).toContain('5)');
    expect(top5Input.value).toContain(
      "Thanks, once I have these I'll send you a short summary to confirm.",
    );

    const copyTop5Btn = screen.getByRole('button', { name: 'Copy Top-5' });
    fireEvent.click(copyTop5Btn);
    expect(clipboardWriteText).toHaveBeenCalledWith(top5Input.value);
    expect(copyTop5Btn).toHaveTextContent('Copied');

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyTop5Btn).toHaveTextContent('Copy Top-5');
  });

  it('checks replies, updates GateBar to Ready to quote, preserves history, and detects conflicts', () => {
    render(<App />);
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
    const replyInput = screen.getByLabelText("Paste the client's reply");

    // Vague / deflected reply keeps blocker open
    fireEvent.change(replyInput, { target: { value: 'ASAP, you decide.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check reply' }));
    expect(screen.getByText(/Deflected with/i)).toBeInTheDocument();

    // Concrete verifiable definition of done settles last blocker -> Top-5 has no blocking questions
    fireEvent.change(replyInput, {
      target: { value: 'Done when all 3 pages are live and approved by the bakery owner.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check reply' }));
    fireEvent.click(screen.getByRole('tab', { name: /^Messages/i }));
    expect(screen.getByTestId('top5-empty')).toHaveTextContent('No blocking questions');
    expect(screen.getByText('Reply history (2)')).toBeInTheDocument();

    // Conflicting reply flags Pages as Conflicts
    fireEvent.change(replyInput, { target: { value: 'Actually 8 pages, not 3.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check reply' }));
    expect(screen.getAllByText(/Conflicts/i).length).toBeGreaterThan(0);
  });

  it('creates versioned Agreement Snapshots ending with "Reply YES if this matches." and runs Scope Guard', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: {
        value:
          "Hi! We want a 3-page site for our bakery, launch by 15 January. I'll send the photos and text.",
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    // Snapshot preview ends with exact required sentence
    fireEvent.click(screen.getByRole('tab', { name: /^Snapshot/i }));
    const preview = screen.getByTestId('snapshot-preview') as HTMLTextAreaElement;
    expect(preview.value.trim().endsWith('Reply YES if this matches.')).toBe(true);

    // Save v1 snapshot
    fireEvent.click(screen.getByRole('button', { name: 'Save snapshot (v1)' }));
    expect(screen.getByText('Saved versions (1)')).toBeInTheDocument();
    const snapshotPanel = screen.getByRole('tabpanel', { name: /^Snapshot/i });
    expect(within(snapshotPanel).getByText('v1')).toBeInTheDocument();

    // Scope Guard tab
    fireEvent.click(screen.getByRole('tab', { name: 'Later request' }));
    const scopeInput = screen.getByLabelText('Paste a later request');
    fireEvent.change(scopeInput, {
      target: { value: 'Also add a blog and make it 5 pages.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check later request' }));

    const scopeResults = screen.getByTestId('scope-guard-results');
    expect(
      within(scopeResults).getByRole('heading', { name: 'Not covered by any confirmed line' }),
    ).toBeInTheDocument();
    expect(within(scopeResults).getAllByText('suggestions').length).toBeGreaterThan(0);
    expect(within(scopeResults).getByText(/differs from confirmed line/i)).toBeInTheDocument();
    expect(scopeResults.textContent?.toLowerCase()).not.toMatch(
      /out of scope|extra charge|\$\d+|\bhours?\b/,
    );
  });

  it('manages projects, export/import JSON, storage round-trip, and in-page Clear all confirmation', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    const createObjectUrlMock = vi.fn(() => 'blob:mock-url');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectUrlMock,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectUrlMock,
      configurable: true,
    });

    const { unmount } = render(<App />);

    // Generate a brief in default project
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a modern website quickly.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    // Open Projects drawer, create a second project, rename it
    fireEvent.click(screen.getByRole('button', { name: /Projects \(/i }));
    fireEvent.change(screen.getByLabelText('New project name'), {
      target: { value: 'Bakery Redesign' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
    expect(screen.getByTestId('active-project-name')).toHaveTextContent('Bakery Redesign');

    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Add a contact form to the existing site' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    // Export .txt, .md, .json
    fireEvent.click(screen.getByRole('button', { name: 'Export .txt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export .md' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export .json' }));
    expect(createObjectUrlMock).toHaveBeenCalledTimes(3);

    // Grab stored JSON to re-import after Clear all data
    const savedRaw = window.localStorage.getItem(DEFAULT_STORAGE_KEY);
    expect(savedRaw).toBeTruthy();
    const parsedStore = JSON.parse(savedRaw!);
    const bakeryProject = parsedStore.projects.find(
      (p: { name: string }) => p.name === 'Bakery Redesign',
    );
    expect(bakeryProject).toBeTruthy();

    // Unmount and remount verifies storage round-trip
    unmount();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Projects \(/i }));
    expect(screen.getByTestId('active-project-name')).toHaveTextContent('Bakery Redesign');

    // Clear all data uses in-page confirmation, never window.confirm
    fireEvent.click(screen.getByRole('button', { name: 'Clear all data' }));
    expect(screen.getByRole('alertdialog', { name: 'Confirm clear all data' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm clear all' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Copy whole brief' })).not.toBeInTheDocument();

    // Import exported JSON with a tampered quote -> tampered quote is dropped by verifyBrief
    const tamperedPayload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      project: {
        ...bakeryProject,
        brief: {
          ...bakeryProject.brief,
          items: [
            ...bakeryProject.brief.items,
            {
              id: 'tampered-item',
              kind: 'confirmed',
              label: 'Invented Feature',
              quote: 'NOT IN RAW TEXT',
              span: [0, 5],
              status: 'settled',
              priority: 0,
            },
          ],
        },
      },
    };

    const fileInput = screen.getByLabelText('Import project JSON');
    const jsonFile = new File([JSON.stringify(tamperedPayload)], 'bakery.json', {
      type: 'application/json',
    });
    fireEvent.change(fileInput, { target: { files: [jsonFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('active-project-name')).toHaveTextContent('Bakery Redesign');
    });
    expect(screen.queryByRole('article', { name: /Invented Feature/i })).not.toBeInTheDocument();
  });

  it('shows storage fallback notice when localStorage fails, has no theme toggle, and omits voice input', () => {
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });

    render(<App />);
    expect(screen.getByText(STORAGE_FALLBACK_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Voice input/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Voice unavailable')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Theme:/i })).not.toBeInTheDocument();
  });

  it('keeps AI enhancer off by default, requires Section 10 consent, keeps key in memory, and falls back on bad quotes', async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  items: [
                    {
                      kind: 'unclear',
                      label: 'hallucinated',
                      quote: 'totally invented words not in input',
                      span: [0, 10],
                      question: 'What does this mean?',
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    render(<App aiFetchImpl={fetchSpy} />);

    const aiCheckbox = screen.getByRole('checkbox', { name: 'AI enhancer' });
    expect(aiCheckbox).not.toBeChecked();

    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a modern website quickly.' },
    });

    // Enable AI toggle -> shows consent notice, zero calls before consent
    fireEvent.click(aiCheckbox);
    expect(screen.getByText(AI_CONSENT_NOTICE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));
    expect(fetchSpy).not.toHaveBeenCalled();

    // Accept consent and supply in-memory API key
    fireEvent.click(screen.getByRole('button', { name: 'I understand and accept' }));
    fireEvent.change(screen.getByLabelText('API key (memory only)'), {
      target: { value: 'sk-test-secret-in-memory' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    // Rejected AI output falls back to rule-based brief and shows notice
    await waitFor(() => {
      expect(screen.getAllByText(AI_REJECTED_NOTICE).length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/1\. Confirmed requirements \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/2\. Unclear wording \(2\)/)).toBeInTheDocument();

    // API key is never written to localStorage
    const storedJson = window.localStorage.getItem(DEFAULT_STORAGE_KEY) ?? '';
    expect(storedJson).not.toContain('sk-test-secret-in-memory');
  });
});
