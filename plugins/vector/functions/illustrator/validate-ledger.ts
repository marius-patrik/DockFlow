import type { LedgerEntry } from './verification';

export function validateLedger(entries: LedgerEntry[]) {
  const invalid = entries.filter(
    (e) => !e.box?.trim() || !e.method?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(e.date ?? ''),
  );
  return { entries: entries.length, invalid: invalid.length, ok: invalid.length === 0 };
}
