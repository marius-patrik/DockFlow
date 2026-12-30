import type { AuditEntrySummary } from '@dockflow/lib/github-org-settings';

/** Flatten one audit-log entry (shape varies by action) for display. */
export function summariseAuditEntry(entry: Record<string, unknown>): AuditEntrySummary {
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const created = entry['@timestamp'] ?? entry.created_at;
  const detailParts = [
    text(entry.op_type),
    text(entry.old_value) && text(entry.new_value)
      ? `${text(entry.old_value)} \u2192 ${text(entry.new_value)}`
      : '',
    text(entry.user) && text(entry.user) !== text(entry.actor) ? `user ${text(entry.user)}` : '',
    text(entry.team),
  ].filter(Boolean);
  return {
    action: text(entry.action) || 'unknown',
    actor: text(entry.actor) || text(entry.user) || 'system',
    createdAt:
      typeof created === 'number'
        ? new Date(created).toISOString()
        : text(created) || new Date(0).toISOString(),
    repo: text(entry.repo),
    detail: detailParts.join(' \u00b7 '),
  };
}
