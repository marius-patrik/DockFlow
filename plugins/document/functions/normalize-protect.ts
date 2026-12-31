import { PROTECT_MODES, type ProtectMode, type ProtectSettings } from './review';
import { arr } from './review-arr';
import { bool } from './review-bool';
import { num } from './review-num';
import { str } from './review-str';

export function normalizeProtect(raw: unknown): ProtectSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    mode: PROTECT_MODES.includes(r.mode as ProtectMode) ? (r.mode as ProtectMode) : 'none',
    allowedStyles: arr(r.allowedStyles)
      .map((v) => str(v, 80))
      .filter(Boolean),
    editableRanges: arr(r.editableRanges).map((v) => {
      const range = (v ?? {}) as Record<string, unknown>;
      return { from: num(range.from), to: num(range.to), who: str(range.who, 120) };
    }),
    hasPassword: bool(r.hasPassword),
    trackChangesLocked: bool(r.trackChangesLocked),
  };
}
