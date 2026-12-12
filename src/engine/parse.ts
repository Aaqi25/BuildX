import { stableHash } from './hash.ts';
import type { Message, Role, SourceFormat } from './types.ts';

interface Line {
  start: number;
  end: number;
  text: string;
}

const DATE = String.raw`\d{1,2}[./-]\d{1,2}[./-]\d{2,4}`;
const TIME = String.raw`\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u202f]*[apAP]\.?[mM]\.?)?`;
const WA_ANDROID = new RegExp(
  String.raw`^(${DATE}),?[\s\u202f]+(${TIME})[\s\u202f]+-[\s\u202f]+([^:\n]{1,80}?):[\s\u202f]?(.*)$`,
  'u',
);
const WA_IOS = new RegExp(
  String.raw`^\[(${DATE}),[\s\u202f]+(${TIME})\][\s\u202f]+([^:\n]{1,80}?):[\s\u202f]?(.*)$`,
  'u',
);
const WA_ANY_HEADER = new RegExp(
  String.raw`^(?:\[?${DATE},[\s\u202f]+${TIME}\]?)[\s\u202f]+(?:-[\s\u202f]+)?`,
  'u',
);
const EMAIL_FROM = /^From:\s*(.+)$/iu;
const EMAIL_SENT = /^(?:Sent|Date):\s*(.+)$/iu;
const EMAIL_HEADER = /^(?:From|Sent|Date|To|Cc|Subject):\s*.+$/iu;
const QUOTED_MARKER = /^(?:On\s.+\swrote:|-----Original Message-----)\s*$/iu;

function getLines(raw: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (let index = 0; index <= raw.length; index += 1) {
    const char = raw[index];
    if (char === '\n' || index === raw.length) {
      const end = index > start && raw[index - 1] === '\r' ? index - 1 : index;
      if (index === raw.length && start === raw.length) {
        break;
      }
      lines.push({ start, end, text: raw.slice(start, end) });
      start = index + 1;
    }
  }
  return lines;
}

function cleanSpeaker(value: string): string {
  return value.replace(/[\u200e\u200f\u202a-\u202e]/gu, '').trim();
}

function whatsAppHeader(
  line: string,
): { date: string; time: string; speaker: string; bodyStartInLine: number } | null {
  const ios = WA_IOS.exec(line);
  if (ios && ios[1] && ios[2] && ios[3]) {
    return {
      date: ios[1],
      time: ios[2],
      speaker: cleanSpeaker(ios[3]),
      bodyStartInLine: ios[0].length - (ios[4]?.length ?? 0),
    };
  }
  const android = WA_ANDROID.exec(line);
  if (android && android[1] && android[2] && android[3]) {
    return {
      date: android[1],
      time: android[2],
      speaker: cleanSpeaker(android[3]),
      bodyStartInLine: android[0].length - (android[4]?.length ?? 0),
    };
  }
  return null;
}

function emailSpeaker(fromValue: string): string {
  const withoutBrackets = fromValue.replace(/<[^>]*>/g, '').trim();
  if (withoutBrackets.length > 0) {
    return cleanSpeaker(withoutBrackets.replace(/^["']|["']$/g, ''));
  }
  const address = /<([^>]+)>/.exec(fromValue)?.[1]?.trim();
  return relaxAddress(address ?? fromValue);
}

function relaxAddress(value: string): string {
  return cleanSpeaker(value.replace(/^mailto:/i, ''));
}

function markerSpans(raw: string, start: number, end: number): [number, number][] {
  const body = raw.slice(start, end);
  const spans: [number, number][] = [];
  const regex =
    /(?:<Media omitted>|<This message was edited>|This message was deleted|\bimage omitted\b|\bvideo omitted\b|\baudio omitted\b|\bdocument omitted\b)/giu;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    spans.push([start + match.index, start + match.index + match[0].length]);
  }
  return spans;
}

function isEntirelyNonQuotable(raw: string, start: number, end: number): boolean {
  const trimmed = raw.slice(start, end).trim();
  return (
    /^(?:<Media omitted>|<This message was edited>|This message was deleted|image omitted|video omitted|audio omitted|document omitted)$/iu.test(
      trimmed,
    ) || trimmed.length === 0
  );
}

function parseWhatsApp(raw: string, lines: Line[]): { format: SourceFormat; messages: Message[] } {
  const messages: Message[] = [];
  let current: {
    startLine: number;
    headerStart: number;
    bodyStart: number;
    bodyEnd: number;
    speaker: string;
    timestamp: string;
  } | null = null;

  const closeCurrent = (endOffset: number) => {
    if (!current) return;
    const bodyEnd = Math.max(current.bodyStart, endOffset);
    const nonQuotable = markerSpans(raw, current.bodyStart, bodyEnd);
    const base = isEntirelyNonQuotable(raw, current.bodyStart, bodyEnd);
    messages.push({
      id: `msg-${stableHash(`whatsapp:${messages.length}:${current.headerStart}-${current.bodyStart}`)}`,
      speaker: current.speaker,
      role: 'unknown',
      timestamp: current.timestamp,
      headerSpan: [current.headerStart, current.bodyStart],
      bodySpan: [current.bodyStart, bodyEnd],
      quotable: !base && current.speaker.length > 0,
      ...(nonQuotable.length > 0 ? { nonQuotableSpans: nonQuotable } : {}),
    });
    current = null;
  };

  for (const line of lines) {
    const header = whatsAppHeader(line.text);
    if (header) {
      closeCurrent(line.start);
      current = {
        startLine: line.start,
        headerStart: line.start,
        bodyStart: line.start + header.bodyStartInLine,
        bodyEnd: line.end,
        speaker: header.speaker,
        timestamp: `${header.date}, ${header.time}`,
      };
      continue;
    }
    // A timestamped system line (no "Name:") ends the previous message body.
    if (WA_ANY_HEADER.test(line.text)) {
      closeCurrent(line.start);
      continue;
    }
    if (current) {
      current.bodyEnd = line.end;
    }
  }
  closeCurrent(raw.length);

  return { format: messages.length >= 2 ? 'whatsapp' : 'plain', messages };
}

function parseEmail(raw: string, lines: Line[]): { format: SourceFormat; messages: Message[] } {
  interface Draft {
    headerStart: number;
    bodyStart: number;
    bodyEnd: number;
    speaker: string;
    timestamp?: string;
    headerOpen: boolean;
  }
  const drafts: Draft[] = [];
  let current: Draft | null = null;

  for (const line of lines) {
    const from = EMAIL_FROM.exec(line.text);
    if (from && from[1]) {
      if (current) current.bodyEnd = line.start;
      const next: Draft = {
        headerStart: line.start,
        bodyStart: line.end,
        bodyEnd: line.end,
        speaker: emailSpeaker(from[1]),
        headerOpen: true,
      };
      current = next;
      drafts.push(next);
      continue;
    }
    if (!current) continue;

    const draft = current;
    if (draft.headerOpen) {
      if (line.text.trim().length === 0) {
        draft.headerOpen = false;
        draft.bodyStart = line.end + (raw[line.end] === '\r' ? 2 : 1);
        draft.bodyEnd = draft.bodyStart;
        continue;
      }
      const sent = EMAIL_SENT.exec(line.text);
      if (sent && sent[1]) {
        draft.timestamp = sent[1].trim();
        draft.bodyStart = line.end;
        continue;
      }
      if (EMAIL_HEADER.test(line.text)) {
        draft.bodyStart = line.end;
        continue;
      }
      draft.headerOpen = false;
      draft.bodyStart = line.start;
    }

    draft.bodyEnd = line.end;
  }

  const messages: Message[] = [];
  for (const draft of drafts) {
    const bodyStart = Math.min(draft.bodyStart, raw.length);
    const bodyEnd = Math.max(bodyStart, Math.min(draft.bodyEnd, raw.length));
    const quotedSpans: [number, number][] = [];
    let quotedToEnd = false;
    const bodyLines = lines.filter((line) => line.start >= bodyStart && line.start < bodyEnd);
    for (const line of bodyLines) {
      if (quotedToEnd || /^\s*>/u.test(line.text) || QUOTED_MARKER.test(line.text.trim())) {
        if (QUOTED_MARKER.test(line.text.trim())) {
          quotedToEnd = true;
        }
        quotedSpans.push([line.start, line.end]);
      }
    }
    const nonQuotable = markerSpans(raw, bodyStart, bodyEnd);
    const covered = new Set<number>();
    for (const [start, end] of quotedSpans) {
      for (let index = start; index < end; index += 1) covered.add(index);
    }
    let visibleChars = 0;
    for (let index = bodyStart; index < bodyEnd; index += 1) {
      if (!covered.has(index) && !/\s/u.test(raw[index] ?? '')) visibleChars += 1;
    }
    messages.push({
      id: `msg-${stableHash(`email:${messages.length}:${draft.headerStart}-${bodyStart}`)}`,
      speaker: draft.speaker,
      role: 'unknown',
      ...(draft.timestamp ? { timestamp: draft.timestamp } : {}),
      headerSpan: [draft.headerStart, bodyStart],
      bodySpan: [bodyStart, bodyEnd],
      quotable: visibleChars > 0,
      ...(quotedSpans.length > 0 ? { quotedReplySpans: quotedSpans } : {}),
      ...(nonQuotable.length > 0 ? { nonQuotableSpans: nonQuotable } : {}),
    });
  }

  return { format: messages.length > 0 ? 'email' : 'plain', messages };
}

/**
 * Splits a paste into messages without modifying the original text.
 * All spans are UTF-16 offsets into `raw`. Timestamps stay raw strings.
 */
export function parseMessages(raw: string): { format: SourceFormat; messages: Message[] } {
  if (raw.length === 0) {
    return { format: 'plain', messages: [] };
  }
  const lines = getLines(raw);

  let whatsAppHeaders = 0;
  for (const line of lines) {
    if (whatsAppHeader(line.text)) whatsAppHeaders += 1;
  }
  if (whatsAppHeaders >= 2) {
    const parsed = parseWhatsApp(raw, lines);
    if (parsed.format === 'whatsapp') {
      return parsed;
    }
  }

  const firstFrom = lines.find((line) => EMAIL_FROM.test(line.text));
  const hasEmailMarker = lines.some(
    (line) =>
      QUOTED_MARKER.test(line.text.trim()) || /-----Original Message-----/iu.test(line.text),
  );
  if ((firstFrom && firstFrom.start < 3000) || hasEmailMarker) {
    const parsed = parseEmail(raw, lines);
    if (parsed.format === 'email') {
      return parsed;
    }
  }

  const id = `msg-${stableHash(`plain:0:0-${raw.length}`)}`;
  return {
    format: 'plain',
    messages: [
      {
        id,
        speaker: '(unlabelled)',
        role: 'client',
        headerSpan: [0, 0],
        bodySpan: [0, raw.length],
        quotable: true,
      },
    ],
  };
}

function subtractSpan(base: [number, number], excluded: [number, number][]): [number, number][] {
  let regions: [number, number][] = [base];
  for (const [start, end] of excluded) {
    const next: [number, number][] = [];
    for (const [regionStart, regionEnd] of regions) {
      if (end <= regionStart || start >= regionEnd) {
        next.push([regionStart, regionEnd]);
        continue;
      }
      if (start > regionStart) next.push([regionStart, start]);
      if (end < regionEnd) next.push([end, regionEnd]);
    }
    regions = next;
  }
  return regions.filter(([start, end]) => end > start);
}

/**
 * Client-only quotable regions (I9): client bodies minus quoted replies and markers.
 */
export function clientRegions(messages: readonly Message[] | undefined): [number, number][] {
  if (!messages || messages.length === 0) return [];
  const regions: [number, number][] = [];
  for (const message of messages) {
    if (!message.quotable || message.role !== 'client') continue;
    const excluded = [...(message.quotedReplySpans ?? []), ...(message.nonQuotableSpans ?? [])];
    regions.push(...subtractSpan(message.bodySpan, excluded));
  }
  return regions.sort((a, b) => a[0] - b[0]);
}

export function isSpanInsideRegions(
  span: [number, number],
  regions: readonly [number, number][],
): boolean {
  return regions.some(([start, end]) => span[0] >= start && span[1] <= end);
}

export function messageIdForSpan(
  messages: readonly Message[] | undefined,
  span: [number, number],
): string | undefined {
  return messages?.find(
    (message) => span[0] >= message.bodySpan[0] && span[1] <= message.bodySpan[1],
  )?.id;
}

export function assignMessageRoles(
  messages: readonly Message[],
  roles: Record<string, Role> | undefined,
  format: SourceFormat,
): Message[] {
  return messages.map((message) => {
    const role: Role = format === 'plain' ? 'client' : (roles?.[message.speaker] ?? 'unknown');
    return { ...message, role };
  });
}
