import type { Brief } from '../engine/types';

export const AI_SYSTEM_PROMPT =
  'You are given a client request. Return only JSON. Add items only with an exact verbatim quote from the request. Never add requirements, prices, times or technologies. Every item needs a question.';

export const AI_CONSENT_NOTICE =
  'Your pasted text will be sent to the model provider you configure. Turn this off to keep everything in your browser.';

export const AI_REJECTED_NOTICE = 'AI result rejected; using rule-based result';

export function buildEnhancerUserPrompt(raw: string, base: Brief): string {
  const existingSummary = base.items.map((item) => ({
    id: item.id,
    kind: item.kind,
    label: item.label,
    quote: item.quote,
    question: item.question,
  }));

  return [
    'Client request (verbatim):',
    '"""',
    raw,
    '"""',
    '',
    'Existing rule-based items (for context; you may improve questions/readings or add unclear items with exact verbatim quotes from the client request):',
    JSON.stringify(existingSummary),
    '',
    'Return JSON with shape: { "items": [ { "id"?: string, "kind": "unclear" | "missing" | "confirmed", "label": string, "quote"?: string, "span"?: [number, number], "reason"?: string, "readings"?: string[], "question": string } ] }',
  ].join('\n');
}
