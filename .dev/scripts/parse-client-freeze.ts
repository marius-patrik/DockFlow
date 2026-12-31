import { type ClientFreeze, NO_FREEZE } from './client-freeze';

const numbers = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((n): n is number => Number.isInteger(n)) : [];

/** Parse freeze config text; malformed/missing config = no freeze. */
export function parseClientFreeze(text: string | null | undefined): ClientFreeze {
  if (!text) return NO_FREEZE;
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    return {
      active: raw.active === true,
      allowedPrNumbers: numbers(raw.allowedPrNumbers),
      heldPrNumbers: numbers(raw.heldPrNumbers),
      ...(typeof raw.reason === 'string' ? { reason: raw.reason } : {}),
    };
  } catch {
    return NO_FREEZE;
  }
}
