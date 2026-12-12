export type Kind = 'confirmed' | 'unclear' | 'missing';
export type AnswerType = 'date' | 'count' | 'person' | 'criteria';
export type Status = 'open' | 'settled' | 'partial' | 'deflected' | 'conflicts';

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
}

export interface Deliverable {
  id: string;
  text: string;
  tbc: boolean;
  sourceItemId?: string;
  manual?: boolean;
}

export interface ReplyEntry {
  at: string;
  text: string;
}

export interface SnapshotEntry {
  version: number;
  at: string;
  text: string;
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
}

export interface RiskWordEntry {
  id: string;
  label: string;
  patterns: string[];
  severity: number; // 1 to 5
  reason: string;
  readings: string[];
  question: string;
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
  patterns: string[];
  impliedTbc: string[];
}

export interface Lexicon {
  riskWords: RiskWordEntry[];
  essentials: EssentialEntry[];
  deliverableNouns: DeliverableNounEntry[];
  deflectionPatterns: string[];
}

export interface AnswerEvaluation {
  itemId: string;
  status: Status;
  reason: string;
  matchedText?: string;
  matchedSpan?: [number, number];
}

export interface ScopeGuardItem {
  id: string;
  label: string;
  quote: string;
  span: [number, number];
  coveredBy?: { itemId: string; label: string; quote?: string; reason: string };
  differsFrom?: { itemId: string; label: string; quote?: string; detail: string };
}

export interface ScopeGuardResult {
  raw: string;
  uncovered: ScopeGuardItem[];
  covered: ScopeGuardItem[];
  differences: ScopeGuardItem[];
}
