import type { ArtefactFinding } from './merge-artefacts';
import { topLevelObjects } from './top-level-objects';

/** Blank string-literal contents so key counting sees structure only
 * (single-line entries count the same as multi-line ones, and a title
 * containing `surface:` is not a key). */
function stripStringLiterals(text: string): string {
  return text.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");
}

export function scanWhatsNew(filePath: string, text: string): ArtefactFinding[] {
  const arrayAt = text.indexOf('WHATS_NEW');
  if (arrayAt < 0) return [];
  // '= [' skips the `WhatsNewEntry[]` type annotation brackets.
  const bracketAt = text.indexOf('= [', arrayAt) + 2;
  if (bracketAt < 2) return [];
  const findings: ArtefactFinding[] = [];
  // Bare title lines: a fused entry keeps the next entry's title as a
  // bare string after `surface:`/`target:` (invalid syntax, and the
  // key counts can still look right). Title continuations follow a
  // lone `title:` line and are legal.
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s{6}['"]/.test(lines[i]!)) continue;
    const prev = lines[i - 1]?.trim() ?? '';
    if (prev === 'title:' || prev.startsWith('title:')) continue;
    if (/^(surface|target):/.test(prev) || /^\s{6}['"]/.test(lines[i - 1] ?? '')) {
      findings.push({
        rule: 'whats-new-fused',
        path: filePath,
        line: i + 1,
        detail: 'bare title string inside entry — fused merge entry, split it into its own entry',
      });
    }
  }
  for (const entry of topLevelObjects(text, bracketAt)) {
    const structure = stripStringLiterals(entry.body);
    for (const key of ['date', 'title', 'surface'] as const) {
      const count = structure.match(new RegExp(`\\b${key}:`, 'g'))?.length ?? 0;
      if (count !== 1) {
        findings.push({
          rule: 'whats-new-fused',
          path: filePath,
          line: entry.line,
          detail: `entry has ${count} \`${key}:\` keys (expected exactly 1) — fused or split merge entry`,
        });
      }
    }
    const targets = structure.match(/\btarget:/g)?.length ?? 0;
    if (targets > 1) {
      findings.push({
        rule: 'whats-new-fused',
        path: filePath,
        line: entry.line,
        detail: `entry has ${targets} \`target:\` keys (expected at most 1) — fused merge entry`,
      });
    }
  }
  return findings;
}
