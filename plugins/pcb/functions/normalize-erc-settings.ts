import { defaultErcSettings, type ErcSettings } from './schematic';
import { type PinConflictVerdict, SEVERITIES, VERDICTS } from './schematic-annotation-erc';

/** Junk-tolerant repair of persisted ERC settings. */
export function normalizeErcSettings(input: unknown): ErcSettings {
  const base = defaultErcSettings();
  if (!input || typeof input !== 'object') return base;
  const raw = input as Record<string, unknown>;
  if (raw.severities && typeof raw.severities === 'object') {
    for (const [rule, severity] of Object.entries(raw.severities as Record<string, unknown>)) {
      if (typeof severity === 'string' && SEVERITIES.has(severity)) {
        base.severities[rule.slice(0, 64)] = severity as ErcSettings['severities'][string];
      }
    }
  }
  if (Array.isArray(raw.exclusions)) {
    base.exclusions = raw.exclusions
      .filter(
        (entry): entry is Record<string, unknown> =>
          Boolean(entry) && typeof entry === 'object' && typeof entry.rule === 'string',
      )
      .slice(0, 10000)
      .map((entry) => ({
        rule: String(entry.rule).slice(0, 64),
        ...(typeof entry.reference === 'string' ? { reference: entry.reference.slice(0, 64) } : {}),
        ...(typeof entry.message === 'string' ? { message: entry.message.slice(0, 500) } : {}),
        ...(typeof entry.sheetPath === 'string'
          ? { sheetPath: entry.sheetPath.slice(0, 500) }
          : {}),
        comment: typeof entry.comment === 'string' ? entry.comment.slice(0, 500) : '',
      }));
  }
  if (raw.pinConflicts && typeof raw.pinConflicts === 'object') {
    for (const [key, verdict] of Object.entries(raw.pinConflicts as Record<string, unknown>)) {
      if (typeof verdict === 'string' && VERDICTS.has(verdict)) {
        base.pinConflicts[key.slice(0, 64)] = verdict as PinConflictVerdict;
      }
    }
  }
  if (typeof raw.gridMm === 'number' && raw.gridMm >= 0.01 && raw.gridMm <= 100) {
    base.gridMm = raw.gridMm;
  }
  return base;
}
