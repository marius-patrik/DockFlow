import { type DiffHunk, HUNK_RE } from '@dockflow/plugin-forge/functions/github-diff';

/** Parse a GitHub `patch` string (hunks only, no file headers) into hunks. */
export function parsePatch(patch: string): DiffHunk[] {
  if (!patch.trim()) return [];
  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;
  let oldLine = 0;
  let newLine = 0;
  for (const raw of patch.split('\n')) {
    const match = HUNK_RE.exec(raw);
    if (match) {
      oldLine = Number(match[1]);
      newLine = Number(match[3]);
      current = { header: raw, lines: [{ kind: 'hunk', text: raw, oldLine: null, newLine: null }] };
      hunks.push(current);
      continue;
    }
    if (!current) {
      current = { header: '', lines: [] };
      hunks.push(current);
    }
    if (raw.startsWith('\\')) {
      current.lines.push({ kind: 'meta', text: raw, oldLine: null, newLine: null });
    } else if (raw.startsWith('+')) {
      current.lines.push({ kind: 'add', text: raw.slice(1), oldLine: null, newLine: newLine++ });
    } else if (raw.startsWith('-')) {
      current.lines.push({
        kind: 'delete',
        text: raw.slice(1),
        oldLine: oldLine++,
        newLine: null,
      });
    } else {
      const text = raw.startsWith(' ') ? raw.slice(1) : raw;
      current.lines.push({ kind: 'context', text, oldLine: oldLine++, newLine: newLine++ });
    }
  }
  return hunks.filter((hunk) => hunk.lines.length > 0);
}
