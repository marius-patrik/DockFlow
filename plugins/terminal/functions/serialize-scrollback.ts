import { capScrollbackLines } from './cap-scrollback-lines';

/** Serialise plain-text scrollback lines for localStorage. */
export function serializeScrollback(lines: string[], now: number): string | null {
  const capped = capScrollbackLines(lines);
  if (capped.length === 0) return null;
  return JSON.stringify({ lines: capped, savedAt: now });
}
