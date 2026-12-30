import { isPlanPath } from './is-plan-path';
import type { ArtefactFinding } from './merge-artefacts';
import { todoFileForRow } from './todo-file-for-row';
import { todoItemKey } from './todo-item-key';
import { todoRowIsBacklog } from './todo-row-is-backlog';
import { todoRowNeedsMaintainerApproval } from './todo-row-needs-maintainer-approval';
import { todoRowNotAgentClosable } from './todo-row-not-agent-closable';
import { todoSectionForRow } from './todo-section-for-row';
import {
  PLAN_OPEN_BOX_CAP,
  PLAN_SECTIONS,
  PLAN_UMBRELLA_TITLE,
  type PlanSection,
} from './todo-table';

// dropped cell must be a finding, not invisible to the gate.
export function scanTodoTable(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const lines = text.split('\n');
  const headers = lines.filter((l) =>
    /^\|\s*(?:#\s*\|\s*)?Item\s*\|\s*(?:Section|Priority)\s*\|/.test(l),
  ).length;
  const expectedHeaders = isPlanPath(filePath) ? PLAN_SECTIONS.length : 1;
  if (headers !== expectedHeaders)
    findings.push({
      rule: 'todo-duplicate-table',
      path: filePath,
      line: 1,
      detail: `${headers} PLAN table headers, expected exactly ${expectedHeaders} (union merge fused copies?)`,
    });
  if (isPlanPath(filePath)) {
    for (const section of PLAN_SECTIONS) {
      const count = lines.filter((l) => l.trim() === `## ${section}`).length;
      if (count !== 1)
        findings.push({
          rule: 'todo-duplicate-table',
          path: filePath,
          line: 1,
          detail: `${count} ## ${section} sections, expected exactly 1`,
        });
    }
    // Exact columns, no Section column (AGENTS PLAN rule).
    lines.forEach((raw, index) => {
      if (
        /^\|\s*Item\s*\|/.test(raw) &&
        raw.trim() !== '| Item | Priority | Active | Branch | Files | Status/counts |'
      )
        findings.push({
          rule: 'plan-table-header',
          path: filePath,
          line: index + 1,
          detail:
            'PLAN table header is exactly Item | Priority | Active | Branch | Files | Status/counts',
        });
    });
    // Sections contain only their table: prose lives in frontmatter.
    let inSection = false;
    lines.forEach((raw, index) => {
      if (/^## (TODO|BACKLOG|DECISIONS)\s*$/.test(raw)) inSection = true;
      else if (inSection && raw.trim() && !raw.trim().startsWith('|'))
        findings.push({
          rule: 'plan-section-prose',
          path: filePath,
          line: index + 1,
          detail: 'PLAN sections contain only their table; prose belongs in the frontmatter',
        });
    });
  }
  const byNumber = new Map<string, number>();
  let expectedNumber = 1;
  const byItem = new Map<string, number>();
  let section: PlanSection = filePath.includes('DECISIONS')
    ? 'DECISIONS'
    : filePath.includes('BACKLOG')
      ? 'BACKLOG'
      : 'TODO';
  let lastPriorityBand = -1;
  lines.forEach((raw, index) => {
    const line = index + 1;
    const heading = raw.match(/^## (TODO|BACKLOG|DECISIONS)\s*$/);
    if (heading) {
      section = heading[1] as PlanSection;
      lastPriorityBand = -1;
    }
    // New rows: `| 88. Name | P0 | …` (6 cells). Legacy rows from
    // older branches: `| 88 | Name | Section | …` (8 cells).
    if (!/^\|\s*\d+(?:\.\s|\s*\|)/.test(raw)) return;
    const cells = raw
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());
    const legacy = /^\d+$/.test(cells[0]!);
    const expectedCells = legacy ? 8 : 6;
    if (cells.length !== expectedCells)
      findings.push({
        rule: 'todo-malformed-row',
        path: filePath,
        line,
        detail: `TODO row has ${cells.length} cells, expected ${expectedCells} (fused or split row?)`,
      });
    const num = legacy ? cells[0] : (cells[0]!.match(/^(\d+)\./)?.[1] ?? '');
    const item = legacy ? (cells[1] ?? '') : (cells[0] ?? '');
    if (num && isPlanPath(filePath) && Number(num) !== expectedNumber)
      findings.push({
        rule: 'todo-nonsequential-number',
        path: filePath,
        line,
        detail: `row number ${num}, expected ${expectedNumber} (PLAN numbers are sequential 1..N; run bun run plan:renumber)`,
      });
    if (num) expectedNumber++;
    if (num) {
      const firstNum = byNumber.get(num);
      if (firstNum !== undefined)
        findings.push({
          rule: 'todo-duplicate-number',
          path: filePath,
          line,
          detail: `row number ${num} also used at line ${firstNum} (numbers are sequential 1..N)`,
        });
      else byNumber.set(num, line);
    }
    if (item) {
      // Variants of one item across fused copies differ in markdown
      // dressing; compare the plain text.
      const plain = item
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[`*_]/g, '')
        .replace(/[\s.]+$/, '');
      const key = todoItemKey(plain);
      const firstItem = byItem.get(key);
      if (firstItem !== undefined)
        findings.push({
          rule: 'todo-duplicate-item',
          path: filePath,
          line,
          detail: `duplicate item also at line ${firstItem}: ${item.slice(0, 80)}`,
        });
      else byItem.set(key, line);
    }
    // One row is one task (2026-12-28 21:21 CET): the Item
    // title names one deliverable, so it stays short and list-free;
    // detail lives in Status/counts. Structural gate only — whether a
    // short title still hides an umbrella is same-change judgement.
    const title = item.replace(/^\d+\.\s*/, '');
    if (title.length > 72 || title.includes(';'))
      findings.push({
        rule: 'todo-umbrella-row',
        path: filePath,
        line,
        detail: `row ${num} title is ${title.length} chars${title.includes(';') ? ' with a semicolon list' : ''} (one row is one task; explode it)`,
      });
    // One row is one task (2026-12-30): programme/umbrella titles,
    // checklist rows stating more than PLAN_OPEN_BOX_CAP open boxes,
    // and rows without an issue link are refused mechanically, so a
    // programme row cannot return. Checklist work explodes by
    // section group at or under the cap, stated in Status/counts.
    if (isPlanPath(filePath) && PLAN_UMBRELLA_TITLE.test(title))
      findings.push({
        rule: 'todo-umbrella-marker',
        path: filePath,
        line,
        detail: `row ${num} title carries an umbrella marker (one row is one task; explode it into constituent rows)`,
      });
    if (cells.length === expectedCells) {
      // todoFileForRow reads the new format (priority at index 1).
      const normalized = legacy
        ? [
            `${cells[0]}. ${cells[1]}`,
            cells[3] ?? '',
            cells[4] ?? '',
            cells[5] ?? '',
            cells[6] ?? '',
            cells[7] ?? '',
          ]
        : cells;
      // Active: yes needs live evidence (2026-12-28 17:05 CET:
      // Remote sat Active on a deleted branch): an existing branch in
      // the Branch cell or an open PR linked in Status/counts. The
      // scan is offline, so it checks the evidence is recorded; the
      // audit that the branch/PR still exists is same-change upkeep.
      // Rows order within each section by priority band (AGENTS
      // PLAN rule); sequence inside a band is judgement.
      const band = /^P([0-3])$/.exec(normalized[1] ?? '');
      if (band) {
        const value = Number(band[1]);
        if (value < lastPriorityBand)
          findings.push({
            rule: 'plan-priority-band-order',
            path: filePath,
            line,
            detail: `row ${num} is ${normalized[1]} after a P${lastPriorityBand} row in ## ${section} (rows order by priority band)`,
          });
        lastPriorityBand = Math.max(lastPriorityBand, value);
      }
      // BACKLOG and DECISIONS rows are Active: no (AGENTS PLAN
      // rule): parity/later/approval work is not live work.
      if (isPlanPath(filePath) && section !== 'TODO' && normalized[2] !== 'no')
        findings.push({
          rule: 'plan-backlog-decisions-active',
          path: filePath,
          line,
          detail: `row ${num} in ## ${section} is Active: ${normalized[2]} (BACKLOG/DECISIONS rows are Active: no)`,
        });
      const branchCell = (normalized[3] ?? '').replace(/`/g, '').trim();
      if (
        normalized[2] === 'yes' &&
        (branchCell === '' || branchCell === '—' || branchCell === '-') &&
        !/\bPR #\d+/.test(normalized[5] ?? '')
      )
        findings.push({
          rule: 'todo-active-without-branch',
          path: filePath,
          line,
          detail: `row ${num} is Active: yes with no branch and no PR link (stale active flag?)`,
        });
      if (isPlanPath(filePath)) {
        const status = normalized[5] ?? '';
        const openBoxes = status.match(/(\d+) open(?: boxes)?\b/);
        if (openBoxes && Number(openBoxes[1]) > PLAN_OPEN_BOX_CAP)
          findings.push({
            rule: 'todo-open-box-cap',
            path: filePath,
            line,
            detail: `row ${num} states ${openBoxes[1]} open boxes, cap is ${PLAN_OPEN_BOX_CAP} (one row is one task; explode it by checklist section group)`,
          });
        if (!/Issue #\d+/.test(status))
          findings.push({
            rule: 'todo-missing-issue',
            path: filePath,
            line,
            detail: `row ${num} links no GitHub issue in Status/counts`,
          });
        const homeSection = todoSectionForRow(normalized, section);
        if (homeSection !== section)
          findings.push({
            // Approval-marker rows awaiting the owner live in DECISIONS,
            // never TODO/BACKLOG (2026-12-28 16:58 CET).
            rule: todoRowNeedsMaintainerApproval(normalized)
              ? 'todo-approval-not-in-decisions'
              : todoRowNotAgentClosable(normalized)
                ? 'todo-gated-not-in-decisions'
                : todoRowIsBacklog(normalized)
                  ? 'todo-backlog-not-in-backlog'
                  : 'todo-wrong-file',
            path: filePath,
            line,
            detail: `row ${num} (${normalized[1]}) belongs in PLAN ## ${homeSection} per the section rule`,
          });
      } else {
        const home = todoFileForRow(normalized, filePath);
        if (home !== filePath.replace(/^\.\//, ''))
          findings.push({
            rule: 'todo-wrong-file',
            path: filePath,
            line,
            detail: `row ${num} (${normalized[1]}) belongs in ${home} per the section rule`,
          });
      }
    }
  });
  return findings;
}
