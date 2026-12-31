import type { EvidenceBundle } from './evidence-bundle';

export function formatBundle(bundle: EvidenceBundle): string {
  const lines = [
    `# Evidence bundle — ${bundle.branch} vs ${bundle.base}`,
    '',
    `Risk tier ${bundle.tier}: ${bundle.gate}`,
    ...bundle.tierReasons.map((r) => `- ${r}`),
    '',
    `Commits (${bundle.commits.length}):`,
    ...bundle.commits.map((c) => `- ${c}`),
    '',
    `Diff: ${bundle.fileCount} files, +${bundle.added}/-${bundle.deleted}`,
    ...Object.entries(bundle.areas)
      .sort((a, b) => b[1].added + b[1].deleted - (a[1].added + a[1].deleted))
      .map(([area, s]) => `- ${area}: ${s.files} files, +${s.added}/-${s.deleted}`),
    '',
    'Checks:',
    ...bundle.checks.map(
      (c) =>
        `- [${c.status === 'ok' ? 'x' : c.status === 'warn' ? '!' : ' '}] ${c.name} — ${c.detail}`,
    ),
    '',
    bundle.mergeReady
      ? 'Verdict: no blockers in evidence checks (verify still decides).'
      : 'Verdict: BLOCKED by evidence checks above.',
  ];
  return lines.join('\n');
}
