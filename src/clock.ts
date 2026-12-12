/**
 * Injectable clock for UI and storage code.
 * The engine never reads a clock; callers pass ISO strings into it.
 */
export interface Clock {
  nowIso(): string;
}

export const systemClock: Clock = {
  nowIso: () => new Date().toISOString(),
};

export function fixedClock(iso: string): Clock {
  return { nowIso: () => iso };
}
