import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { scanTodoTable } from '../../scripts/merge-artefacts';
import { mergeTodoTables, parseTodoRows } from '../../scripts/todo-table';

const header = [
  '# TODO',
  '',
  '| # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts |',
  '|---|---|---|---|---|---|---|---|',
].join('\n');
const row = (n: number, item: string, status: string) =>
  `| ${n} | ${item} | ✨ Active | P1 | yes | — | — | ${status} |`;

describe('todo-table merge', () => {
  test('duplicate items merge, issue links and statuses preserved', () => {
    const ours = `${header}\n${row(1, 'Alpha', 'built · Issue #10')}\n${row(2, 'Beta', 'open')}\n`;
    const theirs = `${header}\n${row(1, 'Alpha', 'merged · Issue #10')}\n${row(2, 'Gamma', 'new · Issue #11')}\n`;
    const out = mergeTodoTables(ours, '', theirs);
    const rows = parseTodoRows(out);
    expect(rows.map((r) => r.cells[1])).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(rows[0].cells[7]).toContain('built');
    expect(rows[0].cells[7]).toContain('merged');
    expect(rows[0].cells[7]).toContain('Issue #10');
    // Gamma collided on number 2 with Beta: renumbered fresh, link kept.
    expect(rows[2].cells[0]).toBe('3');
    expect(rows[2].cells[7]).toContain('Issue #11');
    expect(scanTodoTable('.agents/TODO.md', out)).toEqual([]);
  });

  test('fused second table and checklist tail collapse to one table', () => {
    const fused = `${header}\n${row(1, 'Alpha', 'a')}\n\n${header}\n${row(1, 'Alpha', 'b')}\n\n## 🚨 Urgent\n\n- [ ] **1** Alpha\n`;
    const out = mergeTodoTables(fused, '', fused);
    expect(parseTodoRows(out)).toHaveLength(1);
    expect(out).not.toContain('## 🚨 Urgent');
  });

  test('gate flags duplicate item, number and table', () => {
    const bad = `${header}\n${row(1, 'Alpha', 'a')}\n${row(1, 'Alpha', 'b')}\n\n${header}\n`;
    const rules = scanTodoTable('.agents/TODO.md', bad).map((f) => f.rule);
    expect(rules).toContain('todo-duplicate-item');
    expect(rules).toContain('todo-duplicate-number');
    expect(rules).toContain('todo-duplicate-table');
  });

  test('shipped TODO is one unique table with issue links', () => {
    const text = readFileSync(path.join(import.meta.dir, '../../.agents/TODO.md'), 'utf8');
    expect(scanTodoTable('.agents/TODO.md', text)).toEqual([]);
    const rows = parseTodoRows(text);
    expect(rows.length).toBeGreaterThan(100);
    for (const r of rows) if (r.cells[2] !== '✅ Done') expect(r.cells[7]).toContain('Issue #');
  });
});
