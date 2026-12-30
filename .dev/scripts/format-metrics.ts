import type { AutonomyMetrics } from './autonomy-metrics';

export function formatMetrics(m: AutonomyMetrics): string {
  const pct = (r: number) => `${(r * 100).toFixed(1)}%`;
  const lines = [
    `autonomy metrics — ${m.ref}, last ${m.days}d`,
    `  commits ${m.commits}, merges ${m.merges} (${m.mergesPerDay.toFixed(1)}/day, ${m.branchesMerged} branches)`,
    `  reverts ${m.reverts} (${pct(m.revertRate)} of merges), fixes ${m.fixes} (${pct(m.fixRate)} of non-merge), conflict repairs ${m.conflictRepairs} (${pct(m.conflictRepairRate)})`,
  ];
  if (m.unmergedBranches !== null)
    lines.push(`  unmerged local branches ${m.unmergedBranches} (integration backlog)`);
  for (const warning of m.warnings) lines.push(`  WARN ${warning}`);
  if (m.warnings.length === 0) lines.push('  no warning thresholds tripped');
  return lines.join('\n');
}
