import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../src/ui/App';

describe('QuoteTrail Phase 0 smoke test', () => {
  it('renders the application heading', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'QuoteTrail' })).toBeInTheDocument();
  });
});
