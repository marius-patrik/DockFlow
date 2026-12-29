/**
 * Docs drift checks (.agents/notes/plans/autonomy.md): stale docs are prompt
 * injection agents wrote themselves. Fails on: ADR files missing from
 * the index (or index entries with no file), ADR index lines without a
 * status, and broken relative links in .agents/AGENTS.md + .agents/notes/plans + ADR
 * index. AI checks; humans attest.
 *
 * Usage: bun .dev/scripts/docs-drift.ts
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');
const problems: string[] = [];

// ADR index completeness + status on every index line.
const adrFiles = globSync('.agents/notes/decisions/[0-9]*.md', { cwd: root }).map((f) =>
  path.basename(f),
);
const index = readFileSync(path.join(root, '.agents/notes/decisions/README.md'), 'utf8');
for (const f of adrFiles) {
  if (!index.includes(`(${f})`)) problems.push(`ADR not indexed: ${f}`);
}
for (const line of index.split('\n')) {
  const m = line.match(/^- \[ADR-\d+:.*\]\(([^)]+)\)\s*—\s*(.*)$/);
  if (line.startsWith('- [ADR-')) {
    if (!m) problems.push(`ADR index line malformed: ${line.slice(0, 80)}`);
    else {
      if (!existsSync(path.join(root, '.agents/notes/decisions', m[1]!)))
        problems.push(`ADR index points at missing file: ${m[1]}`);
      if (!/accepted|superseded|deprecated|proposed/i.test(m[2]!))
        problems.push(`ADR index line lacks status: ${line.slice(0, 80)}`);
    }
  }
}

// Broken relative links in the docs agents actually load.
const linkSources = [
  '.agents/AGENTS.md',
  '.agents/notes/decisions/README.md',
  ...globSync('.agents/notes/plans/*.md', { cwd: root }),
];
let linksChecked = 0;
for (const src of linkSources) {
  const text = readFileSync(path.join(root, src), 'utf8');
  for (const m of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const target = m[1]!.split('#')[0] ?? '';
    if (!target || /^(https?:|mailto:|sandbox:)/.test(target)) continue;
    linksChecked++;
    const resolved = target.startsWith('/')
      ? target
      : path.resolve(root, path.dirname(src), target);
    if (!existsSync(resolved)) problems.push(`broken link in ${src}: ${target}`);
  }
}

if (problems.length) {
  for (const p of problems.slice(0, 30)) console.log(`FAIL ${p}`);
  console.log(`docs-drift: ${problems.length} problem(s), ${linksChecked} links checked`);
  process.exit(1);
}
console.log(
  `docs-drift: ok (${adrFiles.length} ADRs indexed with status, ${linksChecked} links resolve)`,
);
