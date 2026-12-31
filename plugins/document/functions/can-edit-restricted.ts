import { canEdit } from './can-edit';
import { editableRangesFor } from './editable-ranges-for';
import {
  RANGE_ACTIONS,
  type RestrictAction,
  type RestrictEditingSettings,
} from './restrict-editing';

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
