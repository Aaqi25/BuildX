import { describe, expect, it } from 'vitest';
import {
  NUDGE_NOTHING_OPEN,
  PUSHBACK_REPLY,
  analyze,
  buildNudgeMessage,
  buildPushbackReply,
} from '../src/engine/index.ts';

const FORBIDDEN =
  /out of scope|extra charge|\bcost\b|\bprice\b|\bfee\b|\bhours?\b|\bdays?\b|\bweeks?\b|\$|guarantee|legally|contract|authority|entitled/i;

describe('nudge and pushback templates (Phase G)', () => {
  it('lists open questions in ranking order without cost or time claims', () => {
    const brief = analyze('Build a modern website quickly.');
    const nudge = buildNudgeMessage(brief);
    expect(nudge).toContain('1)');
    expect(nudge).toContain('2)');
    expect(nudge.split('\n')).toHaveLength(1);
    expect(nudge).not.toMatch(FORBIDDEN);
  });

  it('returns a calm message when nothing is open', () => {
    const brief = analyze('Build a website.');
    expect(buildNudgeMessage({ ...brief, items: [] })).toBe(NUDGE_NOTHING_OPEN);
  });

  it('answers pushback with a neutral request for the exact change', () => {
    const reply = buildPushbackReply();
    expect(reply).toBe(PUSHBACK_REPLY);
    expect(reply.toLowerCase()).toContain('not pushing back');
    expect(reply).not.toMatch(FORBIDDEN);
  });
});
