/** Renumber .agents/PLAN.md rows sequential 1..N in file order. */
import { readFileSync, writeFileSync } from 'node:fs';
import { PLAN_PATH, parseTodoRows, renumberPlanText } from './todo-table';

const text = readFileSync(PLAN_PATH, 'utf8');
const out = renumberPlanText(text);
if (out !== text) writeFileSync(PLAN_PATH, out);
console.log(
  `PLAN rows renumbered 1..${parseTodoRows(out).length}${out === text ? ' (already sequential)' : ''}`,
);
