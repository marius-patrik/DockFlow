import type { ProtectMode, ProtectSettings } from './review';

export function canEdit(
  settings: ProtectSettings,
  action: 'edit' | 'comment' | 'revise' | 'fill-form' | 'format',
  context: { pos?: number; author?: string; styleId?: string } = {},
): { allowed: boolean; reason: string } {
  if (settings.mode === 'none') return { allowed: true, reason: 'unprotected' };
  if (
    context.pos !== undefined &&
    settings.editableRanges.some(
      (range) =>
        (context.pos ?? -1) >= range.from &&
        (context.pos ?? -1) <= range.to &&
        (!range.who || range.who === context.author),
    )
  )
    return { allowed: true, reason: 'editable-range' };
  if (action === 'format' && context.styleId && settings.allowedStyles.includes(context.styleId))
    return { allowed: true, reason: 'allowed-style' };
  const allowedByMode: Record<ProtectMode, string[]> = {
    none: ['edit', 'comment', 'revise', 'fill-form', 'format'],
    'read-only': [],
    comments: ['comment'],
    revisions: ['revise', 'comment'],
    'form-filling': ['fill-form'],
  };
  const allowed = allowedByMode[settings.mode].includes(action);
  return { allowed, reason: allowed ? settings.mode : `blocked-by-${settings.mode}` };
}
