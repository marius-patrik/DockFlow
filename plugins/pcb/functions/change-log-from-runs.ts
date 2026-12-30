import type { CheckRunRecord } from './project-lifecycle';
import { sanitizeProjectName } from './sanitize-project-name';

/** Change log generated from annotation/ERC/DRC runs (markdown). */
export function changeLogFromRuns(projectName: string, runs: CheckRunRecord[]): string {
  const sorted = [...runs].sort((a, b) => a.at - b.at);
  const lines = [`# ${sanitizeProjectName(projectName)} — change log`, ''];
  for (const run of sorted) {
    const when = new Date(run.at).toISOString().slice(0, 16).replace('T', ' ');
    const label = run.kind === 'annotation' ? 'Annotation' : run.kind.toUpperCase();
    lines.push(
      `- ${when} — ${label}: ${run.errors} error(s), ${run.warnings} warning(s)` +
        (run.note ? ` — ${run.note}` : ''),
    );
  }
  if (sorted.length === 0) lines.push('- No annotation/ERC/DRC runs recorded yet.');
  return `${lines.join('\n')}\n`;
}
