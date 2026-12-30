/**
 * Git merge driver for `.agents/PLAN.md` (see `.gitattributes`):
 * `bun .dev/scripts/todo-merge-driver.ts %O %A %B` — merges TODO/BACKLOG/
 * DECISIONS section rows by item instead of line union, so parallel
 * PLAN edits keep every row unique.
 * Installed by .dev/scripts/install-hooks.ts (merge.todo.driver config);
 * GitHub-side merges cannot run it, so the merge-artefacts gate is the
 * backstop there. Exit 0 = clean merge written into %A.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { mergeTodoTables } from './merge-todo-tables';

const [base, ours, theirs] = process.argv.slice(2);
if (!base || !ours || !theirs) {
  console.error('usage: todo-merge-driver.ts %O %A %B');
  process.exit(2);
}
const oursText = readFileSync(ours, 'utf8');
writeFileSync(
  ours,
  mergeTodoTables(oursText, readFileSync(base, 'utf8'), readFileSync(theirs, 'utf8')),
);
