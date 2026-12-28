/**
 * Canonical TODO/BACKLOG/DECISIONS table merge (`.agents/TODO.md`,
 * `.agents/BACKLOG.md`, `.agents/DECISIONS.md`).
 *
 * Format (Patrik 2026-12-28): Item | Priority | Active | Branch | Files |
 * Status/counts — the row number is merged into Item (`88. Name`), there
 * is no Section column (the file is the section), and Related artefacts
 * is called Files. The parser also accepts the legacy 8-cell format
 * (# | Item | Section | Priority | Active | Branch | Related artefacts |
 * Status/counts) so old branches merge cleanly, and always emits 6 cells.
 *
 * Root cause of the 332-row duplication (2026-12-28): land-all unioned
 * markdown table rows keyed by row NUMBER only, numbers collided across
 * distinct items, and whole older copies of the table/checklist fused in
 * as extra lines. Rows are therefore keyed by ITEM (normalised title),
 * variants merge field-wise (status/branch/files union, issue links
 * preserved), colliding numbers renumber fresh, and the output is one
 * table under the ours header. Used by land-all conflict resolution and
 * the git merge driver (`scripts/todo-merge-driver.ts`); the
 * merge-artefacts gate fails CI if duplicates ever land anyway.
 */
export interface TodoRow {
  cells: string[]; // [Item ("88. Name"), Priority, Active, Branch, Files, Status]
  line: number;
}

export const TODO_PATHS = new Set([
  '.agents/TODO.md',
  '.agents/BACKLOG.md',
  '.agents/DECISIONS.md',
]);
export const isTodoPath = (p: string) => TODO_PATHS.has(p.replace(/^\.\//, ''));

/**
 * Split rule (Patrik 2026-12-28): DECISIONS holds decisions awaiting
 * Patrik, BACKLOG holds backlog plus every P2/P3 row, TODO holds the
 * rest (P0/P1 active/priority work). With no Section column, a P0/P1
 * row's home is whichever file it already lives in; only P2/P3 rows
 * are forced to BACKLOG. Numbers stay globally unique across all three.
 */
export function todoFileForRow(cells: string[], currentFile = '.agents/TODO.md'): string {
  const priority = cells[1];
  if (priority === 'P2' || priority === 'P3') return '.agents/BACKLOG.md';
  return isTodoPath(currentFile) ? currentFile.replace(/^\.\//, '') : '.agents/TODO.md';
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
  text.split('\n').forEach((line, i) => {
    const cells = line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim());
    if (cells.length === 6 && /^\d+\.\s+/.test(cells[0]!)) rows.push({ cells, line: i + 1 });
    else if (cells.length === 8 && /^\d+$/.test(cells[0]!))
      // Legacy: drop Section, merge number into Item, artefacts -> Files.
      rows.push({
        cells: [`${cells[0]}. ${cells[1]}`, cells[3]!, cells[4]!, cells[5]!, cells[6]!, cells[7]!],
        line: i + 1,
      });
  });
  return rows;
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

/** Merge every variant of each item across the given texts into unique rows. */
export function mergeTodoRows(texts: string[]): string[][] {
  const groups = new Map<string, { rows: TodoRow[]; first: number }>();
  let seq = 0;
  for (const text of texts)
    for (const row of parseTodoRows(text)) {
      const key = todoItemKey(row.cells[0]!);
      const group = groups.get(key) ?? { rows: [], first: seq++ };
      group.rows.push(row);
      groups.set(key, group);
    }
  const merged = [...groups.values()].map(({ rows, first }) => {
    const cs = rows.map((r) => r.cells);
    const priorities = cs.map((c) => c[1] ?? '').filter((p) => /^P\d$/.test(p));
    const issues: string[] = [];
    const statuses = cs.map((c) => {
      for (const m of c[5]!.matchAll(/Issue #(\d+)/g))
        if (!issues.includes(m[1]!)) issues.push(m[1]!);
      return c[5]!.replace(/\s*·?\s*Issue #\d+/g, '').replace(/^[\s·]+|[\s·]+$/g, '');
    });
    let status = unionValues(statuses, ' · ');
    if (issues.length) status += ` · ${issues.map((i) => `Issue #${i}`).join(', ')}`;
    return {
      first,
      cells: [
        cs[0]![0]!,
        priorities.sort()[0] ?? 'P2',
        cs.some((c) => c[2] === 'yes') ? 'yes' : 'no',
        unionValues(cs.map((c) => c[3] ?? '')),
        unionValues(cs.map((c) => c[4] ?? '')),
        status,
      ],
    };
  });
  // Numbers must be globally unique: later distinct items sharing a
  // number renumber to fresh numbers past the current maximum.
  let next = Math.max(0, ...merged.map((m) => Number(todoRowNumber(m.cells)))) + 1;
  const seen = new Set<string>();
  for (const m of merged) {
    const num = todoRowNumber(m.cells);
    if (seen.has(num)) {
      m.cells[5] += ` · renumbered ${num}→${next} (number collision in union-merged table)`;
      m.cells[0] = `${next++}. ${todoItemName(m.cells)}`;
    }
    seen.add(todoRowNumber(m.cells));
  }
  merged.sort((a, b) => a.cells[1]!.localeCompare(b.cells[1]!) || a.first - b.first);
  return merged.map((m) => m.cells);
}

/** One canonical table: header (prose above the first table row) from
 * `headerText`, rows merged from every text. Fused older tables and
 * checklist tails below the rows are dropped — their items survive as
 * merged rows. */
export function mergeTodoTables(headerText: string, ...texts: string[]): string {
  const lines = headerText.split('\n');
  const headerEnd = lines.findIndex((l) => /^\| (?:# \| )?Item \|/.test(l));
  const header = (headerEnd >= 0 ? lines.slice(0, headerEnd) : lines).join('\n').trimEnd();
  const rows = mergeTodoRows([headerText, ...texts]);
  return [
    header,
    '',
    '| Item | Priority | Active | Branch | Files | Status/counts |',
    '|---|---|---|---|---|---|',
    ...rows.map((c) => `| ${c.join(' | ')} |`),
    '',
  ].join('\n');
}
