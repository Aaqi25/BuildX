import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AI_CONSENT_NOTICE } from '../src/ai/prompt';
import { SCOPE_GUARD_HEADING } from '../src/engine/scopeGuard';
import { SNAPSHOT_CLOSING } from '../src/engine/snapshot';
import { exportProjectToJson } from '../src/storage/export';
import { App } from '../src/ui/App';

describe('QuoteTrail Full UI Integration (Phases 5–9)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('saves versioned Agreement Snapshots ending with "Reply YES if this matches."', async () => {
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

    const preview = screen.getByTestId('snapshot-preview') as HTMLTextAreaElement;
    expect(preview.value.trim().endsWith(SNAPSHOT_CLOSING)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Save snapshot (v1)' }));
    expect(screen.getByText('Saved versions (1)')).toBeInTheDocument();
    expect(await screen.findByText('Saved snapshot v1')).toBeInTheDocument();

    const copyTextBtn = screen.getByRole('button', { name: 'Copy text' });
    fireEvent.click(copyTextBtn);
    expect(writeText).toHaveBeenCalled();
    expect(copyTextBtn).toHaveTextContent('Copied');
  });

  it('runs Scope Guard on Later request tab and labels uncovered items without cost/time words', () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a 3 pages website with a contact form.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));

    fireEvent.click(screen.getByRole('tab', { name: 'Later request' }));
    fireEvent.change(screen.getByLabelText('Paste a later request'), {
      target: { value: 'Can we also add a blog and make it 5 pages?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check later request' }));

    const results = screen.getByTestId('scope-guard-results');
    expect(within(results).getByText(SCOPE_GUARD_HEADING)).toBeInTheDocument();
    expect(within(results).getAllByText('suggestions').length).toBeGreaterThan(0);
    expect(within(results).getByText('blog')).toBeInTheDocument();
    expect(within(results).getByText(/differs from confirmed line/i)).toBeInTheDocument();
    expect(results.textContent?.toLowerCase()).not.toMatch(/out of scope|extra charge|\$/);
  });

  it('manages projects, JSON import, theme toggle, and Clear all data confirmation dialog', async () => {
    render(<App />);

    // Theme toggle cycles system -> light -> dark -> system
    const themeBtn = screen.getByRole('button', { name: /Theme: system/i });
    fireEvent.click(themeBtn);
    expect(document.documentElement.dataset.theme).toBe('light');
    fireEvent.click(screen.getByRole('button', { name: /Theme: light/i }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    // Open Projects drawer and create a project
    fireEvent.click(screen.getByRole('button', { name: /Projects \(0\)/i }));
    fireEvent.change(screen.getByLabelText('New project name'), {
      target: { value: 'Bakery Redesign' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
    expect(screen.getByRole('button', { name: /Projects \(1\)/i })).toBeInTheDocument();

    // Import valid project JSON
    fireEvent.change(screen.getByLabelText(/Paste the client's message/i), {
      target: { value: 'Build a website.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Generate brief' }));
    const exportedJson = exportProjectToJson({
      id: 'imported-proj',
      name: 'Imported Client',
      raw: 'Build a landing page.',
      replyHistory: [],
      items: [
        {
          id: 'c1',
          kind: 'confirmed',
          label: 'landing page',
          quote: 'landing page',
          span: [8, 20],
          status: 'settled',
          priority: 0,
        },
      ],
      deliverables: [{ id: 'd1', text: 'landing page', tbc: false, sourceItemId: 'c1' }],
      snapshots: [],
      createdAt: '2026-12-12T00:00:00Z',
      updatedAt: '2026-12-12T00:00:00Z',
    });

    const fileInput = screen.getByLabelText('Import project JSON');
    const file = new File([exportedJson], 'project.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [file] } });
    expect(await screen.findByText(/Imported Imported Client/)).toBeInTheDocument();

    // Clear all data uses in-page alertdialog
    fireEvent.click(screen.getByRole('button', { name: 'Clear all data' }));
    expect(screen.getByRole('alertdialog', { name: 'Confirm clear all data' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm clear all' }));
    expect(screen.getByRole('button', { name: /Projects \(0\)/i })).toBeInTheDocument();
  });

  it('shows AI consent notice when toggled on and hides voice button with note when unsupported', () => {
    render(<App />);

    // Voice unavailable note reveals on focus
    const voiceTrigger = screen.getByText('Voice unavailable');
    fireEvent.focus(voiceTrigger);
    expect(screen.getByRole('tooltip')).toHaveTextContent(/Chrome and Edge/i);

    // AI enhancer is OFF by default; turning on requires consent before key inputs appear
    const aiCheckbox = screen.getByRole('checkbox', { name: 'AI enhancer' });
    expect(aiCheckbox).not.toBeChecked();
    fireEvent.click(aiCheckbox);
    expect(screen.getByText(AI_CONSENT_NOTICE)).toBeInTheDocument();
    expect(screen.queryByLabelText(/API key/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'I understand and accept' }));
    expect(screen.getByLabelText(/API key/i)).toBeInTheDocument();
  });
});
