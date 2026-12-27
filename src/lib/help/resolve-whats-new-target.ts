import type { WhatsNewEntry, WhatsNewTarget } from './whats-new';

const HELP_SECTIONS = ['context', 'tour', 'setup', 'whats-new', 'about', 'report'];

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validate a what's-new deep-link target (UX phase 18). Returns the
 * target unchanged when well-formed, `null` when absent or malformed —
 * the dialog renders an Open button only for a resolved target, so a
 * bad entry degrades to plain text instead of a dead link.
 */
export function resolveWhatsNewTarget(
  entry: Pick<WhatsNewEntry, 'target'> | null | undefined,
): WhatsNewTarget | null {
  const target = entry?.target as WhatsNewTarget | undefined;
  if (!target || typeof target !== 'object') return null;
  switch (target.kind) {
    case 'panel':
      return nonEmpty(target.panelId) ? target : null;
    case 'settings':
      return nonEmpty(target.sectionId) && nonEmpty(target.fieldKey) ? target : null;
    case 'help':
      return HELP_SECTIONS.includes(target.section) ? target : null;
    default:
      return null;
  }
}
