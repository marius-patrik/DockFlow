/**
 * Audit-log search phrase: GitHub's audit API takes a `phrase` of
 * space-separated qualifiers (actor:, action:, repo:, created:).
 * Build it from structured filters, dropping empties; free text is
 * passed through with qualifier-looking tokens kept verbatim.
 */
export function buildAuditPhrase(filters: {
  actor?: string | undefined;
  action?: string | undefined;
  repo?: string | undefined;
  text?: string | undefined;
}): string {
  const parts: string[] = [];
  const clean = (value: string | undefined) => value?.trim().replace(/\s+/g, ' ') ?? '';
  const actor = clean(filters.actor);
  const action = clean(filters.action);
  const repo = clean(filters.repo);
  const text = clean(filters.text);
  if (actor) parts.push(`actor:${actor.replace(/\s/g, '')}`);
  if (action) parts.push(`action:${action.replace(/\s/g, '')}`);
  if (repo) parts.push(`repo:${repo.replace(/\s/g, '')}`);
  if (text) parts.push(text);
  return parts.join(' ').slice(0, 500);
}
