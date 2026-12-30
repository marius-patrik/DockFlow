/**
 * Document Review restrict-editing depth (Word parity §9 Protect):
 * editable ranges with per-user/group exceptions and blocked authors,
 * layered over the protect modes in `review.ts`. Pure functions; the
 * panel and the `document.review.restrictEditing` procedure (auto-MCP)
 * share this module. Editor enforcement and the restrict-editing pane
 * remain separate checklist work.
 */
import { canEdit, normalizeProtect, type ProtectSettings } from './review';

export interface EditableRange {
  from: number;
  to: number;
  /** User names, `group:<name>` group exceptions, or `*` for everyone.
   * An empty list is also everyone (Word's default exception). */
  principals: string[];
}

export interface RestrictEditingSettings extends Omit<ProtectSettings, 'editableRanges'> {
  editableRanges: EditableRange[];
  /** Authors locked out of editing entirely (range locking). */
  blockedAuthors: string[];
}

export interface RestrictEditingIssue {
  code: string;
  message: string;
  index?: number;
}

export type RestrictAction = 'edit' | 'comment' | 'revise' | 'fill-form' | 'format';

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const cleanList = (values: unknown[], maxItems: number): string[] =>
  [
    ...new Set(
      values
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim().slice(0, 120))
        .filter(Boolean),
    ),
  ].slice(0, maxItems);
const position = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;

function rangePrincipals(range: Record<string, unknown>): string[] {
  const listed = cleanList(arr(range.principals), 50);
  if (listed.length > 0) return listed;
  // Legacy single-principal shape from review.ts (`who`), comma-split so
  // a stored "ada, group:editors" keeps working as two exceptions.
  return typeof range.who === 'string' ? cleanList(range.who.split(','), 50) : [];
}

export function normalizeRestrictEditing(raw: unknown): RestrictEditingSettings {
  const r = (raw ?? {}) as Record<string, unknown>;
  const base = normalizeProtect(raw);
  const editableRanges = arr(r.editableRanges)
    .slice(0, 500)
    .map((v) => {
      const range = (v ?? {}) as Record<string, unknown>;
      return {
        from: position(range.from),
        to: position(range.to),
        principals: rangePrincipals(range),
      };
    })
    .sort((a, b) => a.from - b.from || a.to - b.to);
  return {
    ...base,
    allowedStyles: cleanList(base.allowedStyles, 200),
    editableRanges,
    blockedAuthors: cleanList(arr(r.blockedAuthors), 200),
  };
}

export function principalMatches(
  principal: string,
  author: string | undefined,
  groups: readonly string[] = [],
): boolean {
  if (principal === '*') return true;
  if (principal.startsWith('group:')) return groups.includes(principal.slice('group:'.length));
  return author !== undefined && author !== '' && principal === author;
}

export function rangeAppliesTo(
  range: EditableRange,
  author: string | undefined,
  groups: readonly string[] = [],
): boolean {
  return (
    range.principals.length === 0 ||
    range.principals.some((principal) => principalMatches(principal, author, groups))
  );
}

/** Ranges the given author (with group memberships) may edit. */
export function editableRangesFor(
  settings: RestrictEditingSettings,
  author?: string,
  groups: readonly string[] = [],
): EditableRange[] {
  if (author && settings.blockedAuthors.includes(author)) return [];
  return settings.editableRanges.filter(
    (range) => range.from <= range.to && rangeAppliesTo(range, author, groups),
  );
}

export function validateRestrictEditing(settings: RestrictEditingSettings): RestrictEditingIssue[] {
  const issues: RestrictEditingIssue[] = [];
  const seen = new Set<string>();
  settings.editableRanges.forEach((range, index) => {
    if (range.from > range.to)
      issues.push({
        code: 'inverted-range',
        message:
          `Editable range ${index} starts after it ends (${range.from} > ${range.to}); ` +
          'it grants nothing.',
        index,
      });
    if (range.principals.length === 0)
      issues.push({
        code: 'range-open-to-everyone',
        message: `Editable range ${index} names no user or group, so everyone may edit it.`,
        index,
      });
    const key = `${range.from}:${range.to}:${[...range.principals].sort().join(',')}`;
    if (seen.has(key))
      issues.push({
        code: 'duplicate-range',
        message: `Editable range ${index} duplicates an earlier range.`,
        index,
      });
    seen.add(key);
    for (const principal of range.principals) {
      if (settings.blockedAuthors.includes(principal))
        issues.push({
          code: 'blocked-author-has-range',
          message: `Blocked author ${principal} is named on editable range ${index}; the block wins.`,
          index,
        });
    }
  });
  for (let i = 0; i < settings.editableRanges.length; i++) {
    for (let j = i + 1; j < settings.editableRanges.length; j++) {
      const a = settings.editableRanges[i];
      const b = settings.editableRanges[j];
      if (!a || !b) continue;
      const shared = a.principals.filter((p) => b.principals.includes(p));
      if (shared.length > 0 && a.from <= b.to && b.from <= a.to)
        issues.push({
          code: 'overlapping-ranges',
          message: `Editable ranges ${i} and ${j} overlap for ${shared.join(', ')}.`,
          index: j,
        });
    }
  }
  if (settings.mode === 'none' && settings.allowedStyles.length > 0)
    issues.push({
      code: 'allowed-styles-without-protection',
      message: 'Allowed styles only restrict formatting while a protect mode is on.',
    });
  return issues;
}

const RANGE_ACTIONS: readonly RestrictAction[] = ['edit', 'comment', 'revise', 'format'];

/**
 * Full restrict-editing decision: blocked authors first (the block wins
 * over every exception), then per-user/group editable ranges, then the
 * protect-mode rules from review.ts.
 */
export function canEditRestricted(
  settings: RestrictEditingSettings,
  action: RestrictAction,
  context: { pos?: number; author?: string; groups?: readonly string[]; styleId?: string } = {},
): { allowed: boolean; reason: string } {
  if (context.author && settings.blockedAuthors.includes(context.author))
    return { allowed: false, reason: 'blocked-author' };
  const groups = context.groups ?? [];
  if (
    context.pos !== undefined &&
    RANGE_ACTIONS.includes(action) &&
    editableRangesFor(settings, context.author, groups).some(
      (range) => (context.pos ?? -1) >= range.from && (context.pos ?? -1) <= range.to,
    )
  )
    return { allowed: true, reason: 'editable-range' };
  // Delegate mode/allowed-style rules with ranges stripped: range access
  // was decided above with group exceptions review.ts cannot express.
  return canEdit({ ...settings, editableRanges: [] }, action, context);
}

export function restrictEditingSummary(settings: RestrictEditingSettings) {
  return {
    mode: settings.mode,
    editableRangeCount: settings.editableRanges.length,
    blockedAuthorCount: settings.blockedAuthors.length,
    allowedStyleCount: settings.allowedStyles.length,
    groupExceptions: [
      ...new Set(
        settings.editableRanges.flatMap((range) =>
          range.principals.filter((p) => p.startsWith('group:')).map((p) => p.slice(6)),
        ),
      ),
    ].sort(),
  };
}
