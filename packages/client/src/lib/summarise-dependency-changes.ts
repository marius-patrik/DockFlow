import type { DependencyChangeSummary } from '@dockflow/lib/github-security';

/** Summarise a dependency-review diff (dependencyGraph.diffRange). */
export function summariseDependencyChanges(
  changes: Array<{
    change_type?: string | undefined;
    name?: string | undefined;
    vulnerabilities?: unknown[] | undefined;
  }>,
): DependencyChangeSummary {
  let added = 0;
  let removed = 0;
  let vulnerable = 0;
  const vulnerableAdded: string[] = [];
  for (const change of changes) {
    const vulns = Array.isArray(change.vulnerabilities) ? change.vulnerabilities.length : 0;
    if (vulns > 0) vulnerable += 1;
    if (change.change_type === 'added') {
      added += 1;
      if (vulns > 0 && change.name) vulnerableAdded.push(change.name);
    } else if (change.change_type === 'removed') {
      removed += 1;
    }
  }
  return { added, removed, vulnerable, vulnerableAdded };
}
