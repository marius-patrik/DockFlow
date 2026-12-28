import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { scanTodoTable } from '../../scripts/merge-artefacts';
import {
  mergeTodoTables,
  parseTodoRows,
  todoFileForRow,
  todoItemName,
  todoRowNumber,
} from '../../scripts/todo-table';

const header = [
  '# TODO',
  '',
  '| Item | Priority | Active | Branch | Files | Status/counts |',
  '|---|---|---|---|---|---|',
].join('\n');
const row = (n: number, item: string, status: string) =>
  `| ${n}. ${item} | P1 | yes | — | — | ${status} |`;

describe('todo-table merge', () => {
  test('duplicate items merge, issue links and statuses preserved', () => {
    const ours = `${header}\n${row(1, 'Alpha', 'built · Issue #10')}\n${row(2, 'Beta', 'open')}\n`;
    const theirs = `${header}\n${row(1, 'Alpha', 'merged · Issue #10')}\n${row(2, 'Gamma', 'new · Issue #11')}\n`;
    const out = mergeTodoTables(ours, '', theirs);
    const rows = parseTodoRows(out);
    expect(rows.map((r) => todoItemName(r.cells))).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(rows[0]!.cells[5]).toContain('built');
    expect(rows[0]!.cells[5]).toContain('merged');
    expect(rows[0]!.cells[5]).toContain('Issue #10');
    // Gamma collided on number 2 with Beta: renumbered fresh, link kept.
    expect(todoRowNumber(rows[2]!.cells)).toBe('3');
    expect(rows[2]!.cells[5]).toContain('Issue #11');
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

  test('split rule: P2/P3 leave TODO, P0/P1 stay in their file', () => {
    const cells = (priority: string) => ['1. X', priority, 'no', '—', '—', 'open'];
    expect(todoFileForRow(cells('P2'))).toBe('.agents/BACKLOG.md');
    expect(todoFileForRow(cells('P3'), '.agents/DECISIONS.md')).toBe('.agents/BACKLOG.md');
    expect(todoFileForRow(cells('P0'))).toBe('.agents/TODO.md');
    expect(todoFileForRow(cells('P1'), '.agents/DECISIONS.md')).toBe('.agents/DECISIONS.md');
    expect(todoFileForRow(cells('P0'), '.agents/BACKLOG.md')).toBe('.agents/BACKLOG.md');
    const misplaced = `${header}\n| 9. Later | P2 | no | — | — | open |\n`;
    expect(scanTodoTable('.agents/TODO.md', misplaced).map((f) => f.rule)).toContain(
      'todo-wrong-file',
    );
    expect(scanTodoTable('.agents/BACKLOG.md', misplaced)).toEqual([]);
  });

  test('legacy 8-cell rows parse into the 6-cell format', () => {
    const legacy = '| 7 | Old item | ✨ Active | P1 | yes | — | `a.ts` | open · Issue #12 |';
    const rows = parseTodoRows(legacy);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.cells).toEqual(['7. Old item', 'P1', 'yes', '—', '`a.ts`', 'open · Issue #12']);
    const out = mergeTodoTables(header, '', legacy);
    expect(out).toContain('| Item | Priority | Active | Branch | Files | Status/counts |');
    expect(out).not.toContain('Section');
    expect(out).not.toContain('Related artefacts');
  });

  test('shipped TODO/BACKLOG/DECISIONS are unique tables with issue links', () => {
    const files = ['.agents/TODO.md', '.agents/BACKLOG.md', '.agents/DECISIONS.md'];
    const all = files.flatMap((f) => {
      const text = readFileSync(path.join(import.meta.dir, '../..', f), 'utf8');
      expect(scanTodoTable(f, text)).toEqual([]);
      return parseTodoRows(text);
    });
    expect(all.length).toBeGreaterThan(50); // 89 after 2026-12-28 backlog audit (86→31)
    expect(new Set(all.map((r) => todoRowNumber(r.cells))).size).toBe(all.length);
    expect(new Set(all.map((r) => todoItemName(r.cells).toLowerCase())).size).toBe(all.length);
    for (const r of all) expect(r.cells[5]).toContain('Issue #');
  });
});
