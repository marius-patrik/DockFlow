import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { scanTodoTable } from '../../scripts/merge-artefacts';
import { mergeTodoTables, parseTodoRows, todoFileForRow } from '../../scripts/todo-table';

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

  test('split rule: decisions, backlog section and P2/P3 leave TODO', () => {
    const cells = (section: string, priority: string) => [
      '1',
      'X',
      section,
      priority,
      'no',
      '—',
      '—',
      'open',
    ];
    expect(todoFileForRow(cells('🙋 Decisions', 'P1'))).toBe('.agents/DECISIONS.md');
    expect(todoFileForRow(cells('📦 Backlog', 'P0'))).toBe('.agents/BACKLOG.md');
    expect(todoFileForRow(cells('✨ Active', 'P2'))).toBe('.agents/BACKLOG.md');
    expect(todoFileForRow(cells('✨ Active', 'P3'))).toBe('.agents/BACKLOG.md');
    expect(todoFileForRow(cells('✨ Active', 'P0'))).toBe('.agents/TODO.md');
    expect(todoFileForRow(cells('🛠️ Infra', 'P1'))).toBe('.agents/TODO.md');
    const misplaced = `${header}\n| 9 | Later | ✨ Active | P2 | no | — | — | open |\n`;
    expect(scanTodoTable('.agents/TODO.md', misplaced).map((f) => f.rule)).toContain(
      'todo-wrong-file',
    );
    expect(scanTodoTable('.agents/BACKLOG.md', misplaced)).toEqual([]);
  });

  test('shipped TODO/BACKLOG/DECISIONS are unique tables with issue links', () => {
    const files = ['.agents/TODO.md', '.agents/BACKLOG.md', '.agents/DECISIONS.md'];
    const all = files.flatMap((f) => {
      const text = readFileSync(path.join(import.meta.dir, '../..', f), 'utf8');
      expect(scanTodoTable(f, text)).toEqual([]);
      return parseTodoRows(text);
    });
    expect(all.length).toBeGreaterThan(100);
    expect(new Set(all.map((r) => r.cells[0])).size).toBe(all.length);
    expect(new Set(all.map((r) => r.cells[1].toLowerCase())).size).toBe(all.length);
    for (const r of all) if (r.cells[2] !== '✅ Done') expect(r.cells[7]).toContain('Issue #');
  });
});
