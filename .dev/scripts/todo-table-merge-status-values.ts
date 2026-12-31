import { unionValues } from './todo-table-union-values';

/** Status union with issue links collected once at the end. */
export function mergeStatusValues(values: string[]): string {
  const issues: string[] = [];
  const statuses = values.map((value) => {
    for (const m of value.matchAll(/Issue #(\d+)/g))
      if (!issues.includes(m[1]!)) issues.push(m[1]!);
    return value.replace(/\s*·?\s*Issue #\d+/g, '').replace(/^[\s·]+|[\s·]+$/g, '');
  });
  let status = unionValues(statuses, ' · ');
  if (issues.length) status += ` · ${issues.map((i) => `Issue #${i}`).join(', ')}`;
  return status;
}
