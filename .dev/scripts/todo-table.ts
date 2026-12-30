/**
 * Canonical PLAN table merge (`.agents/PLAN.md`, symlinked `PLAN.md`):
 * TODO, BACKLOG and DECISIONS are sections in one file, each section
 * containing only its table, all frontmatter at the top (2026-12-28). Legacy split files (`.agents/TODO.md`,
 * `.agents/BACKLOG.md`, `.agents/DECISIONS.md`) stay recognised so old
 * branches merge cleanly into PLAN sections.
 *
 * Format (2026-12-28): Item | Priority | Active | Branch | Files |
 * Status/counts — the row number is merged into Item (`1. Name`), there
 * is no Section column (the PLAN section is the section), and Related
 * artefacts is called Files. The parser also accepts the legacy 8-cell
 * format (# | Item | Section | Priority | Active | Branch | Related
 * artefacts | Status/counts) and always emits 6 cells.
 *
 * Root cause of the 332-row duplication (2026-12-28): land-all unioned
 * markdown table rows keyed by row NUMBER only, numbers collided across
 * distinct items, and whole older copies of the table/checklist fused in
 * as extra lines. Rows are therefore keyed by ITEM (normalised title),
 * variants merge field-wise (status/branch/files union, issue links
 * preserved), and the output is one
 * table under the ours header. Used by land-all conflict resolution and
 * the git merge driver (`.dev/scripts/todo-merge-driver.ts`); the
 * merge-artefacts gate fails CI if duplicates ever land anyway.
 *
 * The three-text form is a real 3-way merge (ours, base, theirs), never
 * a union of all three: a row deleted on one side and unchanged on the
 * other stays deleted (completed rows never resurrect from the base or
 * a stale branch), a row deleted on one side and changed on the other
 * keeps the changed variant, and a cell changed on one side only takes
 * that side's value instead of unioning the stale base value back in.
 */
export interface TodoRow {
  cells: string[]; // [Item ("88. Name"), Priority, Active, Branch, Files, Status]
  line: number;
  section: PlanSection;
}

export const PLAN_PATH = '.agents/PLAN.md';
export const PLAN_SECTIONS = ['TODO', 'BACKLOG', 'DECISIONS'] as const;
export type PlanSection = (typeof PLAN_SECTIONS)[number];
export const LEGACY_TODO_PATHS = new Set([
  '.agents/TODO.md',
  '.agents/BACKLOG.md',
  '.agents/DECISIONS.md',
]);
export const TODO_PATHS = new Set([PLAN_PATH, 'PLAN.md', ...LEGACY_TODO_PATHS]);
export const isTodoPath = (p: string) => TODO_PATHS.has(p.replace(/^\.\//, ''));
export const isPlanPath = (p: string) =>
  ['.agents/PLAN.md', 'PLAN.md'].includes(p.replace(/^\.\//, ''));

/**
 * Explicit approval marker in a row's Status/counts cell. Planning is
 * active TODO work only while the plan is being written; once the plan
 * is written and the remaining step is the owner's approval, the row
 * carries this marker and lives in DECISIONS (2026-12-28). The
 * marker is a structural field, so the gate checks
 * placement mechanically — approved direction with implementation
 * remaining carries no marker and stays in TODO.
 */
export const NEEDS_MAINTAINER_APPROVAL_MARKER =
  'Needs maintainer approval — do not implement until approved';

/**
 * Not-agent-closable marker (2026-12-30): anything that is not
 * agent-closable is a decision. A row whose remaining step is a
 * maintainer judgement or ceremony, a host flip or live-host run, a
 * live key or auth, or another exact blocker an agent cannot close
 * carries this marker, names the blocker in Status/counts, and lives
 * in DECISIONS. A partially closable row keeps its agent part in
 * TODO and its gated remainder as a DECISIONS row with this marker.
 */
export const NOT_AGENT_CLOSABLE_MARKER = 'Not agent-closable — DECISIONS';

export const EDITOR_PARITY_MARKER = 'Editor parity checklist — BACKLOG';
export const BACKLOG_LATER_MARKER = 'Later — BACKLOG';

/** Pre-2026-12-29 marker, recognised so old branches merge into BACKLOG. */
const LEGACY_BACKLOG_MARKER = 'New implementation — BACKLOG until TODO fixes clear';

export function todoRowIsEditorParity(cells: string[]): boolean {
  const status = cells[5] ?? '';
  return status.includes(EDITOR_PARITY_MARKER) || status.includes(LEGACY_BACKLOG_MARKER);
}

export function todoRowIsBacklogLater(cells: string[]): boolean {
  return (cells[5] ?? '').includes(BACKLOG_LATER_MARKER);
}

export function todoRowIsBacklog(cells: string[]): boolean {
  return todoRowIsEditorParity(cells) || todoRowIsBacklogLater(cells);
}

export function todoRowNotAgentClosable(cells: string[]): boolean {
  return (cells[5] ?? '').includes(NOT_AGENT_CLOSABLE_MARKER);
}

export function todoRowNeedsMaintainerApproval(cells: string[]): boolean {
  const status = cells[5] ?? '';
  return (
    status.includes(NEEDS_MAINTAINER_APPROVAL_MARKER) ||
    status.includes('needs-maintainer-approval')
  );
}

/**
 * Section rule (2026-12-30): TODO holds agent-closable work that is
 * not editor parity checklist work or explicitly later work,
 * whatever its priority. BACKLOG holds editor parity checklist rows
 * and explicitly later rows (marker rows).
 * DECISIONS holds decisions awaiting the owner plus anything that is
 * not agent-closable (every approval-marker and
 * not-agent-closable-marker row, whatever its priority). One row is
 * one task: checklist work explodes by section group with at most
 * PLAN_OPEN_BOX_CAP open boxes per row, stated in Status/counts; the
 * merge-artefacts gate refuses umbrella markers, larger open-box
 * counts and rows without an issue link. Numbers are sequential
 * position 1..N in
 * file order across all sections (2026-12-28): every
 * add/remove/move/reorder renumbers in the same change
 * (`bun run plan:renumber`); the merge-artefacts gate enforces it.
 */
export const PLAN_OPEN_BOX_CAP = 12;

/** Umbrella/programme title markers a one-task row never carries. */
export const PLAN_UMBRELLA_TITLE =
  /\b(remaining checklist|remaining sections|full parity|programme|program|checklist sections|compound clauses|long-tail)\b/i;

export function todoSectionForRow(cells: string[], _current: PlanSection = 'TODO'): PlanSection {
  if (todoRowNeedsMaintainerApproval(cells) || todoRowNotAgentClosable(cells)) return 'DECISIONS';
  if (todoRowIsBacklog(cells)) return 'BACKLOG';
  return 'TODO';
}

/** Legacy split-file home for a row, kept for old-branch merges. */
export function todoFileForRow(cells: string[], currentFile = PLAN_PATH): string {
  if (isPlanPath(currentFile)) return PLAN_PATH;
  const section = todoSectionForRow(
    cells,
    currentFile.includes('DECISIONS')
      ? 'DECISIONS'
      : currentFile.includes('BACKLOG')
        ? 'BACKLOG'
        : 'TODO',
  );
  return `.agents/${section}.md`;
}

export const todoRowNumber = (cells: string[]) => cells[0]!.match(/^(\d+)\.\s+/)?.[1] ?? '';
export const todoItemName = (cells: string[]) => cells[0]!.replace(/^\d+\.\s+/, '');
export const todoItemKey = (item: string) =>
  item
    .replace(/^\d+\.\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

export function parseTodoRows(text: string): TodoRow[] {
  const rows: TodoRow[] = [];
  let section: PlanSection = 'TODO';
  text.split('\n').forEach((line, i) => {
    const heading = line.match(/^## (TODO|BACKLOG|DECISIONS)\s*$/);
    if (heading) section = heading[1] as PlanSection;
    const cells = line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim());
    if (cells.length === 6 && /^\d+\.\s+/.test(cells[0]!))
      rows.push({ cells, line: i + 1, section });
    else if (cells.length === 8 && /^\d+$/.test(cells[0]!))
      // Legacy: drop Section, merge number into Item, artefacts -> Files.
      rows.push({
        cells: [`${cells[0]}. ${cells[1]}`, cells[3]!, cells[4]!, cells[5]!, cells[6]!, cells[7]!],
        line: i + 1,
        section,
      });
  });
  return rows;
}

/** Sequential position numbers 1..N in file order (2026-12-28). */
export function renumberPlanText(text: string): string {
  let next = 1;
  return text
    .split('\n')
    .map((line) => (/^\| \d+\.\s/.test(line) ? line.replace(/^\| \d+\./, `| ${next++}.`) : line))
    .join('\n');
}

function unionValues(values: string[], sep = '; '): string {
  const out: string[] = [];
  for (const v of values) {
    if (!v || v === '—' || out.some((o) => o === v || o.includes(v))) continue;
    for (let i = out.length - 1; i >= 0; i--) if (v.includes(out[i]!)) out.splice(i, 1);
    out.push(v);
  }
  return out.length ? out.join(sep) : '—';
}

export interface MergedTodoRow {
  cells: string[];
  section: PlanSection;
  first: number;
}

/** Status union with issue links collected once at the end. */
function mergeStatusValues(values: string[]): string {
  const issues: string[] = [];
  const statuses = values.map((value) => {
    for (const m of value.matchAll(/Issue #(\d+)/g))
      if (!issues.includes(m[1]!)) issues.push(m[1]!);
    return value.replace(/\s*·?\s*Issue #\d+/g, '').replace(/^[\s·]+|[\s·]+$/g, '');
  });
  let status = unionValues(statuses, ' · ');
  if (issues.length) status += ` · ${issues.map((i) => `Issue #${i}`).join(', ')}`;
  return status;
}

/** Collapse duplicate variants of one item (same side) into one row. */
function mergeVariantCells(cs: string[][]): string[] {
  const priorities = cs.map((c) => c[1] ?? '').filter((p) => /^P\d$/.test(p));
  return [
    cs[0]![0]!,
    priorities.sort()[0] ?? 'P2',
    cs.some((c) => c[2] === 'yes') ? 'yes' : 'no',
    unionValues(cs.map((c) => c[3] ?? '')),
    unionValues(cs.map((c) => c[4] ?? '')),
    mergeStatusValues(cs.map((c) => c[5] ?? '')),
  ];
}

function finaliseRow(cells: string[], first: number, sectionHint: PlanSection): MergedTodoRow {
  // Approval/gated/backlog marker rows are never active work.
  if (
    todoRowNeedsMaintainerApproval(cells) ||
    todoRowNotAgentClosable(cells) ||
    todoRowIsBacklog(cells)
  )
    cells[2] = 'no';
  return { first, section: todoSectionForRow(cells, sectionHint), cells };
}

const byPriorityThenFirst = (a: MergedTodoRow, b: MergedTodoRow) =>
  a.cells[1]!.localeCompare(b.cells[1]!) || a.first - b.first;

/** Merge every variant of each item across the given texts into unique rows with sections. */
export function mergeTodoRowsWithSections(texts: string[]): MergedTodoRow[] {
  const groups = new Map<string, { rows: TodoRow[]; first: number }>();
  let seq = 0;
  for (const text of texts)
    for (const row of parseTodoRows(text)) {
      const key = todoItemKey(row.cells[0]!);
      const group = groups.get(key) ?? { rows: [], first: seq++ };
      group.rows.push(row);
      groups.set(key, group);
    }
  const merged = [...groups.values()].map(({ rows, first }) =>
    finaliseRow(mergeVariantCells(rows.map((r) => r.cells)), first, rows[0]!.section),
  );
  merged.sort(byPriorityThenFirst);
  return merged;
}

/**
 * Real 3-way row merge (ours, base, theirs), keyed by item: deletions
 * win over an unchanged other side, a changed other side survives a
 * deletion, and each cell takes the side that changed it (both sides
 * changed differently: field-wise union). The base itself contributes
 * no rows or cell values to the output.
 */
export function mergeTodoRowsThreeWay(
  oursText: string,
  baseText: string,
  theirsTexts: string[],
): MergedTodoRow[] {
  const byKey = (texts: string[]) => {
    const map = new Map<string, TodoRow[]>();
    for (const text of texts)
      for (const row of parseTodoRows(text)) {
        const key = todoItemKey(row.cells[0]!);
        map.set(key, [...(map.get(key) ?? []), row]);
      }
    return map;
  };
  const ours = byKey([oursText]);
  const base = byKey([baseText]);
  const theirs = byKey(theirsTexts);
  const collapse = (rows: TodoRow[]) => mergeVariantCells(rows.map((r) => r.cells));
  // Row identity ignores the sequential number: renumbering alone is
  // not a change that can resurrect a deleted row.
  const signature = (cells: string[]) => [todoItemName(cells), ...cells.slice(1)].join('\0');
  const keys = [...ours.keys(), ...[...theirs.keys()].filter((k) => !ours.has(k))];
  const merged: MergedTodoRow[] = [];
  keys.forEach((key, first) => {
    const o = ours.get(key);
    const t = theirs.get(key);
    const b = base.get(key);
    const hint = (o ?? t)![0]!.section;
    if (b && (!o || !t)) {
      const survivor = o ?? t;
      if (!survivor) return;
      const cells = collapse(survivor);
      if (signature(cells) === signature(collapse(b))) return;
      merged.push(finaliseRow(cells, first, hint));
      return;
    }
    if (!o || !t) {
      merged.push(finaliseRow(collapse((o ?? t)!), first, hint));
      return;
    }
    const oc = collapse(o);
    const tc = collapse(t);
    const bc = b ? collapse(b) : null;
    const cells = oc.map((value, i) => {
      const other = tc[i]!;
      if (i === 0 || value === other) return value;
      if (bc && value === bc[i]) return other;
      if (bc && other === bc[i]) return value;
      if (i === 1) return [value, other].sort()[0]!;
      if (i === 2) return value === 'yes' || other === 'yes' ? 'yes' : 'no';
      if (i === 5) return mergeStatusValues([value, other]);
      return unionValues([value, other]);
    });
    merged.push(finaliseRow(cells, first, hint));
  });
  merged.sort(byPriorityThenFirst);
  return merged;
}

export function mergeTodoRows(texts: string[]): string[][] {
  return mergeTodoRowsWithSections(texts).map((m) => m.cells);
}

/** One canonical table: header (prose above the first table row) from
 * `headerText`. With base + theirs texts the rows merge 3-way (see
 * mergeTodoRowsThreeWay); with at most one extra text the rows are
 * canonicalised by item. Fused older tables and checklist tails below
 * the rows are dropped — their items survive as merged rows. */
export function mergeTodoTables(headerText: string, ...texts: string[]): string {
  const lines = headerText.split('\n');
  const tableHead = '| Item | Priority | Active | Branch | Files | Status/counts |';
  const tableSep = '|---|---|---|---|---|---|';
  const merged =
    texts.length >= 2
      ? mergeTodoRowsThreeWay(headerText, texts[0]!, texts.slice(1))
      : mergeTodoRowsWithSections([headerText, ...texts]);
  if (/^## TODO\s*$/m.test(headerText)) {
    const frontEnd = lines.findIndex((l) => /^## TODO\s*$/.test(l));
    const frontmatter = lines.slice(0, frontEnd).join('\n').trimEnd();
    const out = [frontmatter, ''];
    for (const section of PLAN_SECTIONS) {
      out.push(`## ${section}`, '', tableHead, tableSep);
      for (const m of merged.filter((r) => r.section === section))
        out.push(`| ${m.cells.join(' | ')} |`);
      out.push('');
    }
    return renumberPlanText(out.join('\n'));
  }
  const headerEnd = lines.findIndex((l) => /^\| (?:# \| )?Item \|/.test(l));
  const header = (headerEnd >= 0 ? lines.slice(0, headerEnd) : lines).join('\n').trimEnd();
  const rows = merged.map((m) => m.cells);
  return renumberPlanText(
    [header, '', tableHead, tableSep, ...rows.map((c) => `| ${c.join(' | ')} |`), ''].join('\n'),
  );
}
