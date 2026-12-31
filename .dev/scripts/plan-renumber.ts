/** Renumber .agents/PLAN.md rows sequential 1..N in file order. */
import { readFileSync, writeFileSync } from 'node:fs';
import { renumberPlanText } from './renumber-plan-text';
import { PLAN_PATH } from './todo-table';
import { parseTodoRows } from './todo-table-parse-todo-rows';

const text = readFileSync(PLAN_PATH, 'utf8');
const out = renumberPlanText(text);
if (out !== text) writeFileSync(PLAN_PATH, out);
console.log(
  `PLAN rows renumbered 1..${parseTodoRows(out).length}${out === text ? ' (already sequential)' : ''}`,
);
