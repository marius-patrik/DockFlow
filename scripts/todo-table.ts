/**
 * Canonical TODO/BACKLOG/DECISIONS table merge (`.agents/TODO.md`, `.agents/BACKLOG.md`, `.agents/DECISIONS.md`).
 *
 * Root cause of the 332-row duplication (2026-12-28): land-all unioned
 * markdown table rows keyed by row NUMBER only, numbers collided across
 * distinct items, and whole older copies of the table/checklist fused in
 * as extra lines. Rows are therefore keyed by ITEM (normalised title),
 * variants merge field-wise (status/branch/artefacts union, issue links
 * preserved), colliding numbers renumber fresh, and the output is one
 * table under the ours header. Used by land-all conflict resolution and
 * the git merge driver (`scripts/todo-merge-driver.ts`); the
 * merge-artefacts gate fails CI if duplicates ever land anyway.
 */
export interface TodoRow {
  cells: string[]; // [#, Item, Section, Priority, Active, Branch, Artefacts, Status]
  line: number;
}

export const TODO_PATHS = new Set([
  '.agents/TODO.md',
  '.agents/BACKLOG.md',
  '.agents/DECISIONS.md',
]);
export const isTodoPath = (p: string) => TODO_PATHS.has(p.replace(/^\.\//, ''));

/**
 * Split rule (Patrik 2026-12-28): DECISIONS holds the Decisions section,
 * BACKLOG holds the Backlog section plus every P2/P3 row, TODO holds the
 * rest (P0/P1 Urgent/Priority/Active/Integration/Infra). Numbers stay
 * globally unique across all three files.
 */
export function todoFileForRow(cells: string[]): string {
  const [, , section, priority] = cells;
  if (section === '🙋 Decisions') return '.agents/DECISIONS.md';
  if (section === '📦 Backlog' || priority === 'P2' || priority === 'P3')
    return '.agents/BACKLOG.md';
  return '.agents/TODO.md';
}

const SECTION_ORDER = [
  '🚨 Urgent',
  '🎯 Priority',
  '✨ Active',
  '📦 Backlog',
  '🔀 Integration',
  '🙋 Decisions',
  '🛠️ Infra',
  '✅ Done',
];

export const todoItemKey = (item: string) => item.replace(/\s+/g, ' ').trim().toLowerCase();

export function parseTodoRows(text: string): TodoRow[] {
  const rows: TodoRow[] = [];
  text.split('\n').forEach((line, i) => {
    if (!/^\| \d+ \|/.test(line)) return;
    const cells = line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim());
    if (cells.length === 8) rows.push({ cells, line: i + 1 });
  });
  return rows;
}

function unionValues(values: string[], sep = '; '): string {
  const out: string[] = [];
  for (const v of values) {
    if (!v || v === '—' || out.some((o) => o === v || o.includes(v))) continue;
    for (let i = out.length - 1; i >= 0; i--) if (v.includes(out[i])) out.splice(i, 1);
    out.push(v);
  }
  return out.length ? out.join(sep) : '—';
}

/** Merge every variant of each item across the given texts into unique rows. */
export function mergeTodoRows(texts: string[]): string[][] {
  const groups = new Map<string, { rows: TodoRow[]; first: number }>();
  let seq = 0;
  for (const text of texts)
    for (const row of parseTodoRows(text)) {
      const key = todoItemKey(row.cells[1]);
      const group = groups.get(key) ?? { rows: [], first: seq++ };
      group.rows.push(row);
      groups.set(key, group);
    }
  const merged = [...groups.values()].map(({ rows, first }) => {
    const cs = rows.map((r) => r.cells);
    const done = cs.some((c) => c[2] === '✅ Done');
    const section = done ? '✅ Done' : cs[0][2];
    const priorities = cs.map((c) => c[3]).filter((p) => /^P\d$/.test(p));
    const issues: string[] = [];
    const statuses = cs.map((c) => {
      for (const m of c[7].matchAll(/Issue #(\d+)/g)) if (!issues.includes(m[1])) issues.push(m[1]);
      return c[7].replace(/\s*·?\s*Issue #\d+/g, '').replace(/^[\s·]+|[\s·]+$/g, '');
    });
    let status = unionValues(statuses, ' · ');
    if (issues.length) status += ` · ${issues.map((i) => `Issue #${i}`).join(', ')}`;
    return {
      first,
      cells: [
        cs[0][0],
        cs[0][1],
        section,
        done ? '—' : (priorities.sort()[0] ?? 'P2'),
        done ? 'no' : cs.some((c) => c[4] === 'yes') ? 'yes' : 'no',
        unionValues(cs.map((c) => c[5])),
        unionValues(cs.map((c) => c[6])),
        status,
      ],
    };
  });
  // Numbers must be globally unique: later distinct items sharing a
  // number renumber to fresh numbers past the current maximum.
  let next = Math.max(0, ...merged.map((m) => Number(m.cells[0]))) + 1;
  const seen = new Set<string>();
  for (const m of merged) {
    if (seen.has(m.cells[0])) {
      m.cells[7] += ` · renumbered ${m.cells[0]}→${next} (number collision in union-merged table)`;
      m.cells[0] = String(next++);
    }
    seen.add(m.cells[0]);
  }
  const rank = (s: string) => {
    const i = SECTION_ORDER.indexOf(s);
    return i < 0 ? SECTION_ORDER.length : i;
  };
  merged.sort(
    (a, b) =>
      rank(a.cells[2]) - rank(b.cells[2]) ||
      a.cells[3].localeCompare(b.cells[3]) ||
      a.first - b.first,
  );
  return merged.map((m) => m.cells);
}

/** One canonical table: header (prose above the first table row) from
 * `headerText`, rows merged from every text. Fused older tables and
 * checklist tails below the rows are dropped — their items survive as
 * merged rows. */
export function mergeTodoTables(headerText: string, ...texts: string[]): string {
  const lines = headerText.split('\n');
  const headerEnd = lines.findIndex((l) => /^\| # \|/.test(l));
  const header = (headerEnd >= 0 ? lines.slice(0, headerEnd) : lines).join('\n').trimEnd();
  const rows = mergeTodoRows([headerText, ...texts]);
  return [
    header,
    '',
    '| # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map((c) => `| ${c.join(' | ')} |`),
    '',
  ].join('\n');
}
