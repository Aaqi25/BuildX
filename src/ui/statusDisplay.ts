import type { Status } from '../engine/types';

export interface StatusMeta {
  value: Status;
  label: string;
  icon: string;
  chipClass: string;
}

export const STATUS_OPTIONS: readonly StatusMeta[] = [
  { value: 'open', label: 'Open', icon: '○', chipClass: 'chip chip-neutral' },
  { value: 'settled', label: 'Settled', icon: '✓', chipClass: 'chip chip-confirmed' },
  { value: 'partial', label: 'Partial', icon: '◐', chipClass: 'chip chip-unclear' },
  { value: 'deflected', label: 'Deflected', icon: '↷', chipClass: 'chip chip-unclear' },
  { value: 'conflicts', label: 'Conflicts', icon: '⚠', chipClass: 'chip chip-missing' },
];

export function getStatusMeta(status: Status): StatusMeta {
  return STATUS_OPTIONS.find((opt) => opt.value === status) ?? STATUS_OPTIONS[0]!;
}
