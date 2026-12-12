import { describe, expect, it } from 'vitest';
import {
  analyze,
  assignMessageRoles,
  clientRegions,
  defaultLexicon,
  parseMessages,
  verifyBrief,
} from '../src/engine/index.ts';

const WHATSAPP = [
  '12/12/2026, 10:01 - Priya: Hey, we need a landing page for our launch.',
  '12/12/2026, 10:02 - Priya: Also add a blog and a contact form please.',
  '12/12/2026, 10:03 - Aaqil: By when do you need it?',
  '12/12/2026, 10:04 - Priya: ASAP, and make it look modern.',
].join('\n');

const EMAIL = [
  'From: Priya Sharma <priya@example.com>',
  'Sent: 12 December 2026 10:01',
  'To: Aaqil <aqil@example.com>',
  'Subject: Bakery website',
  '',
  'Hi, we want a 3-page site for our bakery, launch by 15 January.',
  "I'll send the photos and text.",
  '',
  'On Fri, 11 Dec 2026 at 18:00, Aaqil wrote:',
  '> Can you confirm the deadline?',
].join('\n');

describe('parseMessages', () => {
  it('splits a WhatsApp export without changing the raw text', () => {
    const parsed = parseMessages(WHATSAPP);
    expect(parsed.format).toBe('whatsapp');
    expect(parsed.messages).toHaveLength(4);
    expect(parsed.messages.map((m) => m.speaker)).toEqual(['Priya', 'Priya', 'Aaqil', 'Priya']);
    for (const message of parsed.messages) {
      const body = WHATSAPP.slice(message.bodySpan[0], message.bodySpan[1]);
      expect(body.length).toBeGreaterThan(0);
      expect(message.quotable).toBe(true);
    }
  });

  it('splits an email thread and excludes quoted replies from client regions', () => {
    const parsed = parseMessages(EMAIL);
    expect(parsed.format).toBe('email');
    expect(parsed.messages).toHaveLength(1);
    const message = parsed.messages[0]!;
    expect(message.speaker).toBe('Priya Sharma');
    expect(message.quotedReplySpans?.length).toBeGreaterThan(0);
    expect(message.bodySpan[1]).toBeLessThanOrEqual(EMAIL.length);

    const roles = assignMessageRoles(parsed.messages, { 'Priya Sharma': 'client' }, 'email');
    const regions = clientRegions(roles);
    expect(regions.length).toBeGreaterThan(0);
    for (const [start, end] of regions) {
      const text = EMAIL.slice(start, end);
      expect(text).not.toContain('Can you confirm the deadline?');
    }
  });

  it('keeps plain pastes as a single unlabelled client message', () => {
    const parsed = parseMessages('Build a modern website quickly.');
    expect(parsed.format).toBe('plain');
    expect(parsed.messages).toHaveLength(1);
    expect(parsed.messages[0]?.role).toBe('client');
  });
});

describe('speaker-aware analysis (I9)', () => {
  it('never quotes a line written by me or an ignored speaker', () => {
    const parsed = parseMessages(WHATSAPP);
    const speakerRoles = { Priya: 'client' as const, Aaqil: 'me' as const };
    const brief = analyze(WHATSAPP, defaultLexicon, {
      messages: parsed,
      speakerRoles,
      now: '2026-12-12T00:00:00.000Z',
    });

    expect(brief.format).toBe('whatsapp');
    expect(brief.items.some((item) => item.quote?.includes('By when'))).toBe(false);
    expect(brief.items.some((item) => item.quote?.includes('ASAP'))).toBe(true);
    for (const item of brief.items) {
      if (item.quote && item.span) {
        expect(WHATSAPP.slice(item.span[0], item.span[1])).toBe(item.quote);
      }
    }
    expect(verifyBrief(brief).dropped).toEqual([]);
  });

  it('drops quotes from an unknown or non-client speaker when re-verified', () => {
    const parsed = parseMessages(WHATSAPP);
    const brief = analyze(WHATSAPP, defaultLexicon, {
      messages: parsed,
      speakerRoles: { Priya: 'me', Aaqil: 'client' },
      now: '2026-12-12T00:00:00.000Z',
    });
    expect(brief.items.some((item) => item.quote?.includes('ASAP'))).toBe(false);
  });
});
