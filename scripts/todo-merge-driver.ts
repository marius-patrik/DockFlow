/**
 * Git merge driver for `.agents/TODO.md` / `BACKLOG.md` / `DECISIONS.md` (see `.gitattributes`):
 * `bun scripts/todo-merge-driver.ts %O %A %B` — merges rows by item
 * instead of line union, so parallel TODO edits cannot duplicate rows.
 * Installed by scripts/install-hooks.ts (merge.todo.driver config);
 * GitHub-side merges cannot run it, so the merge-artefacts gate is the
 * backstop there. Exit 0 = clean merge written into %A.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { mergeTodoTables } from './todo-table';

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
