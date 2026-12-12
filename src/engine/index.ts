export * from './types.ts';
export {
  scanRaw,
  extractExplicitCounts,
  extractExplicitDates,
  parseCountValue,
  normalizeCountUnit,
  compileLiteralPattern,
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
export { verifyBrief, verifyQuote, verifyTrailEvent } from './verify.ts';
export {
  analyze,
  buildChoiceOptions,
  defaultLexicon,
  mergeReanalysis,
  stableHash,
} from './analyze.ts';
export {
  defaultPacks,
  getPack,
  loadLexicon,
  PACK_CATALOGUE,
  PACK_LIMITS,
  validateCustomWord,
  validateLexiconPack,
} from './lexicon.ts';
export type { PackValidationResult } from './lexicon.ts';
export {
  assignMessageRoles,
  clientRegions,
  isSpanInsideRegions,
  messageIdForSpan,
  parseMessages,
} from './parse.ts';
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
export {
  NUDGE_NOTHING_OPEN,
  NUDGE_PREFIX,
  NUDGE_SUFFIX,
  PUSHBACK_REPLY,
  buildBlockerNudge,
  buildNudgeMessage,
  buildPushbackReply,
} from './templates.ts';
export { blockers, formatGateLabel, isReadyToQuote } from './gate.ts';
export {
  SNAPSHOT_CLOSING,
  SNAPSHOT_FOLLOW_UP,
  SNAPSHOT_THANKS,
  buildSnapshotFollowUp,
  buildSnapshotMarkdown,
  buildSnapshotText,
  classifySnapshotConfirmation,
  confirmSnapshot,
  createSnapshot,
} from './snapshot.ts';
export {
  SCOPE_GUARD_HEADING,
  SCOPE_GUARD_LABEL,
  SCOPE_REPLY_DRAFT_HEADING,
  buildScopeReplyDraft,
  checkScope,
  extractWordingSignals,
  formatScopeGuardText,
} from './scopeGuard.ts';
