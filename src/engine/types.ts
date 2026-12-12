export type Kind = 'confirmed' | 'unclear' | 'missing';
export type AnswerType = 'date' | 'count' | 'person' | 'criteria';
export type Status = 'open' | 'settled' | 'partial' | 'deflected' | 'conflicts';
export type Role = 'client' | 'me' | 'ignored' | 'unknown';
export type SourceFormat = 'plain' | 'whatsapp' | 'email';

export interface Option {
  key: 'A' | 'B' | 'C' | 'D' | 'E';
  text: string;
  other?: boolean;
}

export interface Message {
  id: string;
  speaker: string;
  role: Role;
  timestamp?: string;
  headerSpan: [number, number];
  bodySpan: [number, number];
  quotable: boolean;
  quotedReplySpans?: [number, number][];
  nonQuotableSpans?: [number, number][];
}

export type TrailEvent =
  | {
      type: 'quoted';
      at: string;
      source: 'request';
      messageId?: string;
      quote: string;
      span: [number, number];
    }
  | { type: 'asked'; at: string; askedNumber: number; question: string; options?: Option[] }
  | {
      type: 'answered';
      at: string;
      replyId: string;
      quote: string;
      span: [number, number];
      status: Status;
    }
  | { type: 'overridden'; at: string; from: Status; to: Status }
  | { type: 'snapshotted'; at: string; version: number }
  | {
      type: 'confirmed';
      at: string;
      version: number;
      replyId: string;
      quote: string;
      span: [number, number];
    }
  | {
      type: 'later';
      at: string;
      requestId: string;
      quote: string;
      span: [number, number];
      relation: 'covered' | 'not-covered' | 'differs';
    };

export interface Item {
  id: string;
  kind: Kind;
  label: string; // e.g. "modern", "Deadline"
  quote?: string; // verbatim from raw; absent for missing/manual
  span?: [number, number]; // offsets into raw
  matchCount?: number; // number of occurrences when merged
  allSpans?: [number, number][]; // all verbatim spans in raw when matched multiple times
  reason?: string;
  readings?: string[]; // 2-3, labelled "not facts" in UI
  question?: string;
  answerType?: AnswerType;
  status: Status; // confirmed items use "settled"
  answer?: { text: string; span: [number, number]; replyIndex?: number }; // quote from reply
  manual?: boolean;
  priority: number; // blocker weight, higher = ask first
  messageId?: string;
  options?: Option[];
  askedNumber?: number;
  askedAt?: string;
  chosen?: { key: string; replyId: string; span: [number, number]; quote: string };
  trail?: TrailEvent[];
  stale?: boolean;
}

export interface Deliverable {
  id: string;
  text: string;
  tbc: boolean;
  sourceItemId?: string;
  manual?: boolean;
}

export interface ReplyEntry {
  id?: string;
  at: string;
  text: string;
}

export interface SnapshotConfirmation {
  status: 'confirmed' | 'acknowledged' | 'conditional' | 'unclear' | 'changes';
  replyId: string;
  quote: string;
  span: [number, number];
  at: string;
}

export interface SnapshotEntry {
  version: number;
  at: string;
  text: string;
  includedItemIds?: string[];
  confirmation?: SnapshotConfirmation;
}

export interface LaterRequest {
  id: string;
  at: string;
  text: string;
  messages?: Message[];
}

export interface Brief {
  id: string;
  name?: string;
  raw: string;
  replyHistory: ReplyEntry[];
  items: Item[];
  deliverables: Deliverable[];
  snapshots: SnapshotEntry[];
  createdAt: string;
  updatedAt: string;
  format?: SourceFormat;
  messages?: Message[];
  speakerRoles?: Record<string, Role>;
  laterRequests?: LaterRequest[];
  enabledPackIds?: string[];
  customWords?: RiskWordEntry[];
  useChoiceQuestions?: boolean;
}

export interface RiskWordEntry {
  id: string;
  label: string;
  phrases: string[];
  patterns: string[]; // legacy alias of phrases, kept for existing scanner/tests
  severity: number; // 1 to 5
  reason: string;
  readings: string[];
  question: string;
  options?: string[];
  answerType?: AnswerType;
}

export interface EssentialEntry {
  id: string;
  label: string;
  answerType: AnswerType;
  severity: number;
  confirmPatterns: string[];
  question: string;
}

export interface DeliverableNounEntry {
  id: string;
  label: string;
  phrases: string[];
  patterns: string[]; // legacy alias of phrases
  impliedTbc: string[];
}

export interface CreepPhrase {
  id: string;
  phrase: string;
  kind: 'minimizer' | 'addition' | 'urgency' | 'reopen';
  requiresActionVerb?: boolean;
  note: string;
}

export interface LexiconPack {
  id: string;
  name: string;
  language: string;
  version: number;
  reviewed: boolean;
  reviewReason?: string;
  riskWords: RiskWordEntry[];
  deliverableNouns: DeliverableNounEntry[];
  creepPhrases: CreepPhrase[];
  deflectionPatterns: string[];
}

export interface Lexicon {
  packs: LexiconPack[];
  essentials: EssentialEntry[];
  riskWords: RiskWordEntry[];
  deliverableNouns: DeliverableNounEntry[];
  creepPhrases: CreepPhrase[];
  deflectionPatterns: string[];
}

export interface AnswerEvaluation {
  itemId: string;
  status: Status;
  reason: string;
  matchedText?: string;
  matchedSpan?: [number, number];
  note?: string;
  chosenKey?: string;
}

export interface ScopeGuardItem {
  id: string;
  label: string;
  quote: string;
  span: [number, number];
  coveredBy?: { itemId: string; label: string; quote?: string; reason: string };
  differsFrom?: { itemId: string; label: string; quote?: string; detail: string };
}

export interface WordingSignal {
  id: string;
  phrase: string;
  kind: CreepPhrase['kind'];
  note: string;
  quote: string;
  span: [number, number];
  sentenceSpan: [number, number];
}

export interface CombinedSignal {
  id: string;
  signals: WordingSignal[];
  item: ScopeGuardItem;
  itemKind: 'uncovered' | 'difference';
  note: string;
  reopenSettled?: { itemId: string; label: string };
}

export interface ScopeGuardResult {
  raw: string;
  uncovered: ScopeGuardItem[];
  covered: ScopeGuardItem[];
  differences: ScopeGuardItem[];
  signals: WordingSignal[];
  combined: CombinedSignal[];
}
