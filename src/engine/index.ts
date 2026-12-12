export * from './types.ts';
export {
  scanRaw,
  extractExplicitCounts,
  extractExplicitDates,
  parseCountValue,
  normalizeCountUnit,
} from './scan.ts';
export type {
  ExplicitCountFact,
  ExplicitDateFact,
  EssentialConfirmation,
  MergedDeliverableMatch,
  MergedRiskMatch,
  RawSpanMatch,
  ScanResult,
} from './scan.ts';
export { verifyBrief, verifyQuote } from './verify.ts';
export { analyze, defaultLexicon, stableHash } from './analyze.ts';
export { computePriority, rankBlockers } from './rank.ts';
export {
  TOP5_EMPTY_MESSAGE,
  TOP5_PREFIX,
  TOP5_SUFFIX,
  buildTop5Message,
  formatTop5,
  getTop5Blockers,
} from './top5.ts';
export type { Top5Result } from './top5.ts';
export { checkAnswers, evaluateReply } from './answerCheck.ts';
export { blockers, formatGateLabel, isReadyToQuote } from './gate.ts';
export {
  SNAPSHOT_CLOSING,
  buildSnapshotMarkdown,
  buildSnapshotText,
  createSnapshot,
} from './snapshot.ts';
export {
  SCOPE_GUARD_HEADING,
  SCOPE_GUARD_LABEL,
  checkScope,
  formatScopeGuardText,
} from './scopeGuard.ts';
