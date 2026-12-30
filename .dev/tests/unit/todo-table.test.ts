import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { mergeTodoTables } from '../../scripts/merge-todo-tables';
import { scanTodoTable } from '../../scripts/scan-todo-table';
import { todoFileForRow } from '../../scripts/todo-file-for-row';
import { todoItemName } from '../../scripts/todo-item-name';
import { todoRowIsBacklog } from '../../scripts/todo-row-is-backlog';
import { todoRowIsBacklogLater } from '../../scripts/todo-row-is-backlog-later';
import { todoRowIsEditorParity } from '../../scripts/todo-row-is-editor-parity';
import { todoRowNeedsMaintainerApproval } from '../../scripts/todo-row-needs-maintainer-approval';
import { todoRowNotAgentClosable } from '../../scripts/todo-row-not-agent-closable';
import { todoRowNumber } from '../../scripts/todo-row-number';
import { todoSectionForRow } from '../../scripts/todo-section-for-row';
import {
  BACKLOG_LATER_MARKER,
  EDITOR_PARITY_MARKER,
  NEEDS_MAINTAINER_APPROVAL_MARKER,
  NOT_AGENT_CLOSABLE_MARKER,
} from '../../scripts/todo-table';
import { parseTodoRows } from '../../scripts/todo-table-parse-todo-rows';

const header = [
  '# TODO',
  '',
  '| Item | Priority | Active | Branch | Files | Status/counts |',
  '|---|---|---|---|---|---|',
].join('\n');
const row = (n: number, item: string, status: string) =>
  `| ${n}. ${item} | P1 | yes | \`agent/test\` | — | ${status} |`;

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
    // Numbers are sequential position 1..N in output order, link kept.
    expect(todoRowNumber(rows[2]!.cells)).toBe('3');
    expect(rows[2]!.cells[5]).toContain('Issue #11');
    expect(scanTodoTable('.agents/TODO.md', out)).toEqual([]);
  });

  test('3-way merge: a deleted row stays deleted against base and a stale side', () => {
    const base = `${header}\n${row(1, 'Alpha', 'open')}\n${row(2, 'Beta', 'open')}\n`;
    const oursDeleted = `${header}\n${row(1, 'Alpha', 'open')}\n`;
    // Theirs is the stale branch: Beta unchanged apart from renumbering.
    const theirsStale = `${header}\n${row(1, 'Alpha', 'open')}\n${row(7, 'Beta', 'open')}\n`;
    const names = (out: string) => parseTodoRows(out).map((r) => todoItemName(r.cells));
    expect(names(mergeTodoTables(oursDeleted, base, theirsStale))).toEqual(['Alpha']);
    expect(names(mergeTodoTables(theirsStale, base, oursDeleted))).toEqual(['Alpha']);
    expect(names(mergeTodoTables(oursDeleted, base, oursDeleted))).toEqual(['Alpha']);
    // Deleted on one side, changed on the other: the changed row survives.
    const theirsChanged = `${header}\n${row(1, 'Alpha', 'open')}\n${row(2, 'Beta', 'in progress')}\n`;
    const kept = parseTodoRows(mergeTodoTables(oursDeleted, base, theirsChanged));
    expect(kept.map((r) => todoItemName(r.cells))).toEqual(['Alpha', 'Beta']);
    expect(kept[1]!.cells[5]).toBe('in progress');
  });

  test('3-way merge: a cell changed on one side takes that value, no stale union', () => {
    const base = `${header}\n| 1. Alpha | P1 | yes | \`agent/old\` | — | open |\n`;
    const ours = `${header}\n| 1. Alpha | P1 | no | — | — | built |\n`;
    const rows = parseTodoRows(mergeTodoTables(ours, base, base));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.cells.slice(1)).toEqual(['P1', 'no', '—', '—', 'built']);
    // Both sides changed the status differently: both facts are kept.
    const theirs = `${header}\n| 1. Alpha | P1 | yes | \`agent/old\` | — | reviewed |\n`;
    const both = parseTodoRows(mergeTodoTables(ours, base, theirs));
    expect(both[0]!.cells[5]).toContain('built');
    expect(both[0]!.cells[5]).toContain('reviewed');
  });

  test('fused second table and checklist tail collapse to one table', () => {
    const fused = `${header}\n${row(1, 'Alpha', 'a')}\n\n${header}\n${row(1, 'Alpha', 'b')}\n\n## 🚨 Urgent\n\n- [ ] **1** Alpha\n`;
    const out = mergeTodoTables(fused, '', fused);
    expect(parseTodoRows(out)).toHaveLength(1);
    expect(out.split('\n').filter((l) => l.startsWith('## '))).toEqual([]);
  });

  test('gate flags duplicate item, number and table', () => {
    const bad = `${header}\n${row(1, 'Alpha', 'a')}\n${row(1, 'Alpha', 'b')}\n\n${header}\n`;
    const rules = scanTodoTable('.agents/TODO.md', bad).map((f) => f.rule);
    expect(rules).toContain('todo-duplicate-item');
    expect(rules).toContain('todo-duplicate-number');
    expect(rules).toContain('todo-duplicate-table');
  });

  test('section rule: everything not editor parity or approval-gated is TODO', () => {
    const cells = (priority: string) => ['1. X', priority, 'no', '—', '—', 'open'];
    expect(todoSectionForRow(cells('P2'))).toBe('TODO');
    expect(todoSectionForRow(cells('P3'), 'DECISIONS')).toBe('TODO');
    expect(todoSectionForRow(cells('P0'))).toBe('TODO');
    expect(todoSectionForRow(cells('P1'), 'BACKLOG')).toBe('TODO');
    expect(todoFileForRow(cells('P0'))).toBe('.agents/PLAN.md');
    const later = `${header}\n| 9. Later | P2 | no | — | — | open |\n`;
    expect(scanTodoTable('.agents/TODO.md', later)).toEqual([]);
    expect(scanTodoTable('.agents/BACKLOG.md', later).map((f) => f.rule)).toContain(
      'todo-wrong-file',
    );
  });

  test('approval-marker rows live in DECISIONS, inactive, whatever the priority', () => {
    const gated = [
      '1. Plan',
      'P0',
      'yes',
      '—',
      '—',
      `plan written · ${NEEDS_MAINTAINER_APPROVAL_MARKER}`,
    ];
    expect(todoRowNeedsMaintainerApproval(gated)).toBe(true);
    expect(todoSectionForRow(gated, 'TODO')).toBe('DECISIONS');
    expect(todoSectionForRow(gated, 'BACKLOG')).toBe('DECISIONS');
    expect(todoFileForRow(gated, '.agents/TODO.md')).toBe('.agents/DECISIONS.md');
    // Approved direction with implementation remaining: no marker, stays TODO.
    const approved = ['1. Build', 'P0', 'yes', '—', '—', 'Approved by owner · D1-D6 pending'];
    expect(todoRowNeedsMaintainerApproval(approved)).toBe(false);
    expect(todoSectionForRow(approved, 'TODO')).toBe('TODO');
    const plan = [
      '## TODO',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 1. Plan | P0 | yes | — | — | plan written · ${NEEDS_MAINTAINER_APPROVAL_MARKER} · Issue #1 |`,
      '',
      '## BACKLOG',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
      '## DECISIONS',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
    ].join('\n');
    expect(scanTodoTable('.agents/PLAN.md', plan).map((f) => f.rule)).toContain(
      'todo-approval-not-in-decisions',
    );
    // Merge driver placement: the row moves to DECISIONS and deactivates.
    const merged = parseTodoRows(mergeTodoTables(plan, '', plan));
    expect(merged).toHaveLength(1);
    expect(merged[0]?.section).toBe('DECISIONS');
    expect(merged[0]?.cells[2]).toBe('no');
    expect(scanTodoTable('.agents/PLAN.md', mergeTodoTables(plan, '', plan))).toEqual([]);
  });

  test('not-agent-closable rows live in DECISIONS, inactive, whatever the priority', () => {
    const gated = [
      '1. Host flip',
      'P1',
      'yes',
      '—',
      '—',
      `Blocker: live-host flip · ${NOT_AGENT_CLOSABLE_MARKER} · Issue #1`,
    ];
    expect(todoRowNotAgentClosable(gated)).toBe(true);
    expect(todoSectionForRow(gated, 'TODO')).toBe('DECISIONS');
    expect(todoSectionForRow(gated, 'BACKLOG')).toBe('DECISIONS');
    const plan = [
      '## TODO',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 1. Host flip | P1 | yes | — | — | Blocker: live-host flip · ${NOT_AGENT_CLOSABLE_MARKER} · Issue #1 |`,
      '',
      '## BACKLOG',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
      '## DECISIONS',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
    ].join('\n');
    expect(scanTodoTable('.agents/PLAN.md', plan).map((f) => f.rule)).toContain(
      'todo-gated-not-in-decisions',
    );
    const merged = parseTodoRows(mergeTodoTables(plan, '', plan));
    expect(merged[0]?.section).toBe('DECISIONS');
    expect(merged[0]?.cells[2]).toBe('no');
    expect(scanTodoTable('.agents/PLAN.md', mergeTodoTables(plan, '', plan))).toEqual([]);
  });

  test('programme rows are refused: umbrella markers, open-box cap, missing issue', () => {
    const plan = [
      '## TODO',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '| 1. Sheet remaining checklist sections | P2 | no | — | — | open · Issue #1 |',
      '',
      '## BACKLOG',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 2. Sheet: Charts parity | P2 | no | — | — | 0 checked 40 open · ${EDITOR_PARITY_MARKER} · Issue #1 |`,
      `| 3. Sheet: Tables parity | P2 | no | — | — | 0 checked 12 open · ${EDITOR_PARITY_MARKER} |`,
      '',
      '## DECISIONS',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
    ].join('\n');
    const rules = scanTodoTable('.agents/PLAN.md', plan).map((f) => f.rule);
    expect(rules).toContain('todo-umbrella-marker');
    expect(rules).toContain('todo-open-box-cap');
    expect(rules).toContain('todo-missing-issue');
    // A constituent row at the cap with an issue link passes clean.
    const clean = plan
      .replace('Sheet remaining checklist sections', 'Sheet: Sort parity')
      .replace('40 open', '12 open')
      .replace(`${EDITOR_PARITY_MARKER} |`, `${EDITOR_PARITY_MARKER} · Issue #1 |`);
    expect(scanTodoTable('.agents/PLAN.md', clean)).toEqual([]);
  });

  test('editor-parity marker rows live in BACKLOG, inactive, whatever the priority', () => {
    const row = ['1. Build', 'P0', 'yes', '—', '—', `planned · ${EDITOR_PARITY_MARKER}`];
    expect(todoRowIsEditorParity(row)).toBe(true);
    expect(todoSectionForRow(row, 'TODO')).toBe('BACKLOG');
    expect(todoSectionForRow(row, 'DECISIONS')).toBe('BACKLOG');
    const plan = [
      '## TODO',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 1. Build | P0 | yes | — | — | planned · ${EDITOR_PARITY_MARKER} · Issue #1 |`,
      '',
      '## BACKLOG',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
      '## DECISIONS',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
    ].join('\n');
    expect(scanTodoTable('.agents/PLAN.md', plan).map((f) => f.rule)).toContain(
      'todo-backlog-not-in-backlog',
    );
    const merged = parseTodoRows(mergeTodoTables(plan, '', plan));
    expect(merged[0]?.section).toBe('BACKLOG');
    expect(merged[0]?.cells[2]).toBe('no');
    expect(scanTodoTable('.agents/PLAN.md', mergeTodoTables(plan, '', plan))).toEqual([]);
  });

  test('later marker rows live in BACKLOG, inactive, whatever the priority', () => {
    const row = ['1. Extension', 'P3', 'yes', '—', '—', `future · ${BACKLOG_LATER_MARKER}`];
    expect(todoRowIsBacklogLater(row)).toBe(true);
    expect(todoRowIsBacklog(row)).toBe(true);
    expect(todoSectionForRow(row, 'TODO')).toBe('BACKLOG');
    const plan = [
      '## TODO',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 1. Extension | P3 | yes | — | — | future · ${BACKLOG_LATER_MARKER} · Issue #1 |`,
      '',
      '## BACKLOG',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
      '## DECISIONS',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      '',
    ].join('\n');
    expect(scanTodoTable('.agents/PLAN.md', plan).map((f) => f.rule)).toContain(
      'todo-backlog-not-in-backlog',
    );
    const merged = parseTodoRows(mergeTodoTables(plan, '', plan));
    expect(merged[0]?.section).toBe('BACKLOG');
    expect(merged[0]?.cells[2]).toBe('no');
    expect(scanTodoTable('.agents/PLAN.md', mergeTodoTables(plan, '', plan))).toEqual([]);
  });

  test('Active: yes needs a branch or PR link as live evidence', () => {
    const stale = `${header}\n| 1. Remote | P0 | yes | — | — | open · Issue #212 |\n`;
    expect(scanTodoTable('.agents/TODO.md', stale).map((f) => f.rule)).toContain(
      'todo-active-without-branch',
    );
    const branched = `${header}\n| 1. Remote | P0 | yes | \`agent/remote\` | — | open · Issue #212 |\n`;
    expect(scanTodoTable('.agents/TODO.md', branched)).toEqual([]);
    const prLinked = `${header}\n| 1. Remote | P0 | yes | — | — | slice in PR #402 · Issue #212 |\n`;
    expect(scanTodoTable('.agents/TODO.md', prLinked)).toEqual([]);
    const inactive = `${header}\n| 1. Remote | P0 | no | — | — | open · Issue #212 |\n`;
    expect(scanTodoTable('.agents/TODO.md', inactive)).toEqual([]);
  });

  test('PLAN merge keeps sections, frontmatter first, sections tables only', () => {
    const plan = [
      '---',
      'title: PLAN',
      '---',
      '',
      '# PLAN',
      '',
      'Frontmatter rules.',
      '',
      '## TODO',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      row(1, 'Alpha', 'a · Issue #10'),
      '',
      '## BACKLOG',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 2. Beta | P2 | no | — | — | open · ${EDITOR_PARITY_MARKER} · Issue #11 |`,
      '',
      '## DECISIONS',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 3. Gamma | P1 | no | — | — | open · ${NEEDS_MAINTAINER_APPROVAL_MARKER} · Issue #12 |`,
      '',
    ].join('\n');
    const out = mergeTodoTables(plan, '', plan);
    expect(parseTodoRows(out).map((r) => r.section)).toEqual(['TODO', 'BACKLOG', 'DECISIONS']);
    expect(scanTodoTable('.agents/PLAN.md', out)).toEqual([]);
    const prose = out.replace('## BACKLOG', '## BACKLOG\n\nstray prose');
    expect(scanTodoTable('.agents/PLAN.md', prose).map((f) => f.rule)).toContain(
      'plan-section-prose',
    );
  });

  test('gate flags non-sequential PLAN numbers; merge output renumbers 1..N', () => {
    const gapped = [
      '## TODO',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      row(194, 'Alpha', 'a · Issue #1'),
      row(88, 'Beta', 'b · Issue #1'),
      '',
      '## BACKLOG',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 27. Gamma | P2 | no | — | — | open · ${EDITOR_PARITY_MARKER} · Issue #1 |`,
      '',
      '## DECISIONS',
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      `| 91. Delta | P1 | no | — | — | d · ${NEEDS_MAINTAINER_APPROVAL_MARKER} · Issue #1 |`,
      '',
    ].join('\n');
    expect(scanTodoTable('.agents/PLAN.md', gapped).map((f) => f.rule)).toContain(
      'todo-nonsequential-number',
    );
    const out = mergeTodoTables(gapped, '', gapped);
    expect(parseTodoRows(out).map((r) => todoRowNumber(r.cells))).toEqual(['1', '2', '3', '4']);
    expect(scanTodoTable('.agents/PLAN.md', out)).toEqual([]);
  });

  test('one row is one task: short single-task titles pass, umbrella titles flag', () => {
    const single = `${header}\n${row(1, 'Land PR #638 strict-plus adoption', 'open · Issue #455')}\n`;
    expect(scanTodoTable('.agents/TODO.md', single)).toEqual([]);
    const umbrella = `${header}\n${row(1, 'Client fully working — health, sign-in, panels, console, layout, latency and cleanup', 'open')}\n`;
    expect(scanTodoTable('.agents/TODO.md', umbrella).map((f) => f.rule)).toContain(
      'todo-umbrella-row',
    );
    const listed = `${header}\n${row(1, 'Verify health; verify sign-in', 'open')}\n`;
    expect(scanTodoTable('.agents/TODO.md', listed).map((f) => f.rule)).toContain(
      'todo-umbrella-row',
    );
  });

  test('legacy 8-cell rows parse into the 6-cell format', () => {
    const legacy = '| 7 | Old item | ✨ Active | P1 | yes | — | `a.ts` | open · Issue #12 |';
    const rows = parseTodoRows(legacy);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.cells).toEqual(['7. Old item', 'P1', 'yes', '—', '`a.ts`', 'open · Issue #12']);
    const out = mergeTodoTables(header, '', legacy);
    expect(out).toContain('| Item | Priority | Active | Branch | Files | Status/counts |');
    expect(out.match(/Section|Related artefacts/g) ?? []).toEqual([]);
  });

  test('shipped PLAN sections are unique sequential tables', () => {
    const text = readFileSync(path.join(import.meta.dir, '../../..', '.agents/PLAN.md'), 'utf8');
    expect(scanTodoTable('.agents/PLAN.md', text)).toEqual([]);
    const all = parseTodoRows(text);
    expect(all.length).toBeGreaterThan(0);
    expect(all.map((r) => Number(todoRowNumber(r.cells)))).toEqual(all.map((_, i) => i + 1));
    expect(new Set(all.map((r) => todoItemName(r.cells).toLowerCase())).size).toBe(all.length);
  });
});
