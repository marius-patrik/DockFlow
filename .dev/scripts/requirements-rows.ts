/**
 * Requirements row identity + enumerable schema (issue #1814).
 *
 * This module is the ONE canonical definition of a requirements row.
 * Every `.agents/requirements/*.md` file (README included) parses into
 * rows; every non-blank line belongs to exactly one row, classified by
 * kind, so prose outside checkbox rows is enumerated instead of being
 * invisible to counters. Each row carries a stable id in the source:
 *
 *   - [ ] Some requirement <!-- req:shell-0042 -->
 *
 * The id is allocated once (`--assign`) and then travels with the row:
 * editing text, flipping checkbox state, moving the row to another
 * file, or renaming the file never changes it, and the validator does
 * not require the id prefix to match the current file name. New rows
 * get the next free number for their file's slug. Deleted ids leave
 * gaps; gaps are fine, reuse and duplicates are not.
 *
 * Rows whose first line cannot carry an HTML comment (fenced code,
 * table headers, horizontal rules) take a standalone carrier line
 * directly before the block; frontmatter takes a `# req:<id>` YAML
 * comment. A table is one `table` row (header + separator) plus one
 * `table-row` row per body line, each carrying its id inline at the
 * end of its line, so generated inventory entries are enumerable
 * rows with stable ids instead of one opaque table block. Both
 * carrier forms are defined here and nowhere else.
 *
 * Derived artefacts, never hand-maintained:
 *   - `.agents/requirements/index.json` (this script, `--write-index`)
 *   - checkbox counts (`.dev/scripts/parity-count.ts` reads rows here)
 *
 * Usage:
 *   bun .dev/scripts/requirements-rows.ts            report counts
 *   bun .dev/scripts/requirements-rows.ts --check    gate: validate +
 *                                                    index must be current
 *   bun .dev/scripts/requirements-rows.ts --assign   insert missing ids
 *                                                    (mechanical, preserves
 *                                                    text and checkbox state)
 *   bun .dev/scripts/requirements-rows.ts --write-index
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const REQUIREMENTS_DIR = '.agents/requirements';
export const REQUIREMENTS_INDEX = '.agents/requirements/index.json';

/**
 * The canonical schema. Kinds, states, the id pattern, the frontmatter
 * shape and the generated-index row fields are defined here once; the
 * parser, validator, assigner, index renderer and counters all derive
 * from this object. Adding a kind or state means editing this object
 * and teaching the parser to classify it — nothing else restates it.
 */
export const REQUIREMENTS_SCHEMA = {
  version: 2,
  kinds: [
    'frontmatter',
    'heading',
    'checkbox',
    'bullet',
    'numbered',
    'prose',
    'quote',
    'table',
    'table-row',
    'code',
    'rule',
  ],
  states: ['done', 'open', 'none'],
  /** Only checkbox rows are done/open; every other kind (table rows
   * included) is `none` — a table row's domain status, when it has
   * one, is a column in the row, not checkbox state. */
  statefulKind: 'checkbox',
  /** `<slug>-<number>`, number zero-padded to at least 4 digits. */
  idPattern: '^[a-z0-9]+(?:-[a-z0-9]+)*-\\d{4,}$',
  /** Inline carrier on the row's first line. */
  inlineCarrier: '<!-- req:{id} -->',
  /** Standalone carrier line before code/table/rule blocks. */
  blockCarrier: '<!-- req:{id} -->',
  /** YAML comment carrier inside frontmatter. */
  frontmatterCarrier: '# req:{id}',
  /** Frontmatter is optional; when present it has exactly these keys. */
  frontmatterKeys: ['title', 'status', 'updated'],
  /** Fields of each generated-index row tuple, in order. */
  indexRowFields: ['id', 'kind', 'state', 'line', 'section', 'level'],
} as const;

export type RequirementRowKind = (typeof REQUIREMENTS_SCHEMA.kinds)[number];
export type RequirementRowState = (typeof REQUIREMENTS_SCHEMA.states)[number];

export interface RequirementRow {
  /** Stable id, or null before `--assign` has run on this row. */
  id: string | null;
  kind: RequirementRowKind;
  state: RequirementRowState;
  /** Repo-relative path, e.g. .agents/requirements/shell.md */
  file: string;
  /** 1-based line of the row's first content line. */
  line: number;
  /** 1-based line of the row's last content line. */
  endLine: number;
  /** Id of the nearest preceding heading row, or null. */
  section: string | null;
  /** Heading level 1-6, null for other kinds. */
  level: number | null;
  /** Row text with the id carrier stripped, lines joined by \n. */
  text: string;
  /** Frontmatter keys in source order; only for kind=frontmatter. */
  frontmatterKeys?: string[];
}

export interface RequirementDiagnostic {
  file: string;
  line: number;
  code: string;
  message: string;
}

export interface ParsedRequirementsFile {
  file: string;
  rows: RequirementRow[];
  diagnostics: RequirementDiagnostic[];
  /** Non-blank source lines; every one is classified into a row. */
  nonBlankLines: number;
  /** Non-blank lines accounted for by rows and id carriers. */
  classifiedLines: number;
}

const ID_RE = new RegExp(REQUIREMENTS_SCHEMA.idPattern);
const INLINE_ID_RE = /<!-- req:([a-z0-9-]+) -->/g;
const CARRIER_LINE_RE = /^<!-- req:([a-z0-9-]+) -->$/;
const LIST_ITEM_RE = /^([ \t]*)([-*+]|\d+[.)])[ \t]+(.*)$/;
const HEADING_RE = /^(#{1,6})[ \t]+(.*)$/;
const RULE_RE = /^[ \t]*(-{3,}|\*{3,}|_{3,})[ \t]*$/;
/** Derived doc-index block (generate-doc-indexes.ts owns it): its rows
 * are a projection of the directory, not requirements, so they carry
 * no req ids and are not enumerated here. */
const GENERATED_INDEX_START = '<!-- generated-index:start -->';
const GENERATED_INDEX_END = '<!-- generated-index:end -->';

function isBlank(line: string): boolean {
  return line.trim() === '';
}

function indentOf(line: string): number {
  let n = 0;
  for (const ch of line) {
    if (ch === ' ') n += 1;
    else if (ch === '\t') n += 2;
    else break;
  }
  return n;
}

/** True when a line starts a new block (so prose/continuation ends). */
function startsBlock(line: string): boolean {
  return (
    HEADING_RE.test(line) ||
    RULE_RE.test(line) ||
    LIST_ITEM_RE.test(line) ||
    line.startsWith('```') ||
    line.startsWith('>') ||
    line.trimStart().startsWith('|') ||
    CARRIER_LINE_RE.test(line.trim()) ||
    line.trim() === GENERATED_INDEX_START
  );
}

export function parseRequirementsFile(file: string, source: string): ParsedRequirementsFile {
  const lines = source.split('\n');
  // A trailing newline yields a final empty element that is not a line.
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  const rows: RequirementRow[] = [];
  const diagnostics: RequirementDiagnostic[] = [];
  let classifiedLines = 0;
  let section: string | null = null;
  let pendingCarrier: { id: string; line: number } | null = null;

  const diag = (line: number, code: string, message: string) =>
    diagnostics.push({ file, line, code, message });

  const finishRow = (row: RequirementRow, carrierLine: number | null) => {
    if (carrierLine !== null) classifiedLines += 1;
    classifiedLines += lines.slice(row.line - 1, row.endLine).filter((l) => !isBlank(l)).length;
    rows.push(row);
    if (row.kind === 'heading') section = row.id;
  };

  /** Extract and validate the id carrier(s) for one row. */
  const extractId = (
    firstLine: string,
    restLines: string[],
    lineNo: number,
    frontmatterId: string | null,
  ): { id: string | null; carrierLine: number | null } => {
    const inline = [...firstLine.matchAll(INLINE_ID_RE)].map((m) => m[1] ?? '');
    if (/<!--\s*req:/.test(firstLine) && inline.length === 0)
      diag(lineNo, 'malformed-id', `malformed req id carrier: ${firstLine.trim()}`);
    if (inline.length > 1) diag(lineNo, 'multiple-ids', 'row carries more than one req id');
    for (const [offset, rest] of restLines.entries()) {
      if (/<!--\s*req:|^# req:/.test(rest.trim()))
        diag(lineNo + 1 + offset, 'misplaced-id', 'req id carrier is not on the row first line');
    }
    const carriers = [
      ...(pendingCarrier ? [pendingCarrier.id] : []),
      ...inline,
      ...(frontmatterId ? [frontmatterId] : []),
    ];
    if (carriers.length > 1)
      diag(lineNo, 'multiple-ids', `row carries ${carriers.length} req id carriers`);
    const carrierLine = pendingCarrier?.line ?? null;
    pendingCarrier = null;
    return { id: carriers[0] ?? null, carrierLine };
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (isBlank(line)) {
      i += 1;
      continue;
    }
    const lineNo = i + 1;

    if (line.trim() === GENERATED_INDEX_START) {
      let end = i + 1;
      while (end < lines.length && (lines[end] ?? '').trim() !== GENERATED_INDEX_END) end += 1;
      if (end >= lines.length) {
        diag(lineNo, 'unclosed-generated-index', 'generated-index block has no closing marker');
        end = lines.length - 1;
      }
      classifiedLines += lines.slice(i, end + 1).filter((l) => !isBlank(l)).length;
      i = end + 1;
      continue;
    }

    const carrier = CARRIER_LINE_RE.exec(line.trim());
    if (carrier) {
      if (pendingCarrier)
        diag(pendingCarrier.line, 'orphan-carrier', 'req id carrier with no following row');
      pendingCarrier = { id: carrier[1] ?? '', line: lineNo };
      i += 1;
      continue;
    }
    if (/^<!--\s*req:/.test(line.trim())) {
      diag(lineNo, 'malformed-id', `malformed req id carrier: ${line.trim()}`);
    }

    // Frontmatter: only as the very first block.
    if (i === 0 && line === '---') {
      let end = i + 1;
      while (end < lines.length && lines[end] !== '---') end += 1;
      if (end >= lines.length) {
        diag(lineNo, 'unclosed-frontmatter', 'frontmatter has no closing ---');
        end = lines.length - 1;
      }
      const body = lines.slice(i + 1, end);
      const keys = body
        .map((l) => /^([A-Za-z0-9_-]+):/.exec(l)?.[1])
        .filter((k): k is string => k !== undefined);
      const fmId =
        body.map((l) => /^# req:([a-z0-9-]+)$/.exec(l.trim())?.[1]).find(Boolean) ?? null;
      const { id, carrierLine } = extractId(line, [], lineNo, fmId);
      finishRow(
        {
          id,
          kind: 'frontmatter',
          state: 'none',
          file,
          line: lineNo,
          endLine: end + 1,
          section,
          level: null,
          text: body.filter((l) => !/^# req:/.test(l.trim())).join('\n'),
          frontmatterKeys: keys,
        },
        carrierLine,
      );
      i = end + 1;
      continue;
    }

    // Fenced code block.
    if (line.startsWith('```')) {
      let end = i + 1;
      while (end < lines.length && !(lines[end] ?? '').startsWith('```')) end += 1;
      if (end >= lines.length) {
        diag(lineNo, 'unclosed-code', 'fenced code block has no closing fence');
        end = lines.length - 1;
      }
      const { id, carrierLine } = extractId(line, lines.slice(i + 1, end + 1), lineNo, null);
      finishRow(
        {
          id,
          kind: 'code',
          state: 'none',
          file,
          line: lineNo,
          endLine: end + 1,
          section,
          level: null,
          text: lines.slice(i, end + 1).join('\n'),
        },
        carrierLine,
      );
      i = end + 1;
      continue;
    }

    const heading = HEADING_RE.exec(line);
    if (heading) {
      const { id, carrierLine } = extractId(line, [], lineNo, null);
      finishRow(
        {
          id,
          kind: 'heading',
          state: 'none',
          file,
          line: lineNo,
          endLine: lineNo,
          section,
          level: (heading[1] ?? '').length,
          text: (heading[2] ?? '').replace(INLINE_ID_RE, '').trim(),
        },
        carrierLine,
      );
      i += 1;
      continue;
    }

    if (RULE_RE.test(line)) {
      const { id, carrierLine } = extractId(line, [], lineNo, null);
      finishRow(
        {
          id,
          kind: 'rule',
          state: 'none',
          file,
          line: lineNo,
          endLine: lineNo,
          section,
          level: null,
          text: line.trim(),
        },
        carrierLine,
      );
      i += 1;
      continue;
    }

    const item = LIST_ITEM_RE.exec(line);
    if (item) {
      const indent = indentOf(item[1] ?? '');
      const marker = item[2] ?? '';
      const rest = item[3] ?? '';
      let end = i;
      // Continuation lines: indented past the marker, not a new item or
      // block. A blank line followed by an indented continuation is part
      // of the row (loose list); otherwise the row ends at the blank.
      for (;;) {
        const next = lines[end + 1];
        if (next === undefined) break;
        if (isBlank(next)) {
          const after = lines[end + 2];
          if (
            after !== undefined &&
            !isBlank(after) &&
            indentOf(after) > indent &&
            !LIST_ITEM_RE.test(after) &&
            !startsBlock(after.trimStart() === after ? after : after.trimStart())
          ) {
            end += 2;
            continue;
          }
          break;
        }
        if (indentOf(next) > indent && !LIST_ITEM_RE.test(next)) {
          end += 1;
          continue;
        }
        break;
      }
      let kind: RequirementRowKind = /^\d/.test(marker) ? 'numbered' : 'bullet';
      let state: RequirementRowState = 'none';
      let text = rest;
      const box = /^\[([ xX])\][ \t]+(.*)$/.exec(rest);
      if (box && !/^\d/.test(marker)) {
        kind = 'checkbox';
        if (box[1] === 'x') state = 'done';
        else if (box[1] === ' ') state = 'open';
        // [X] and friends stay state=none; the validator names them.
        text = box[2] ?? '';
      } else if (/^(\[\]|\[[^\]]\](?![([]))/.test(rest) && !/^\d/.test(marker)) {
        kind = 'checkbox';
        diag(lineNo, 'invalid-checkbox-state', `malformed checkbox: ${line.trim()}`);
      }
      const continuation = lines.slice(i + 1, end + 1).filter((l) => !isBlank(l));
      const { id, carrierLine } = extractId(line, lines.slice(i + 1, end + 1), lineNo, null);
      finishRow(
        {
          id,
          kind,
          state,
          file,
          line: lineNo,
          endLine: end + 1,
          section,
          level: null,
          text: [text.replace(INLINE_ID_RE, '').trim(), ...continuation.map((l) => l.trim())]
            .filter(Boolean)
            .join('\n'),
        },
        carrierLine,
      );
      i = end + 1;
      continue;
    }

    if (line.startsWith('>')) {
      let end = i;
      while (end + 1 < lines.length && (lines[end + 1] ?? '').startsWith('>')) end += 1;
      const { id, carrierLine } = extractId(line, lines.slice(i + 1, end + 1), lineNo, null);
      finishRow(
        {
          id,
          kind: 'quote',
          state: 'none',
          file,
          line: lineNo,
          endLine: end + 1,
          section,
          level: null,
          text: lines
            .slice(i, end + 1)
            .map((l) =>
              l
                .replace(/^>[ \t]?/, '')
                .replace(INLINE_ID_RE, '')
                .trim(),
            )
            .filter(Boolean)
            .join('\n'),
        },
        carrierLine,
      );
      i = end + 1;
      continue;
    }

    if (line.trimStart().startsWith('|')) {
      let end = i;
      while (end + 1 < lines.length && (lines[end + 1] ?? '').trimStart().startsWith('|')) end += 1;
      const separator = lines[i + 1] ?? '';
      const hasSeparator =
        end > i && /^\|?[\s:|-]+\|?$/.test(separator.trim()) && separator.includes('---');
      if (!hasSeparator) {
        // Not a headed table: the whole block stays one table row.
        const { id, carrierLine } = extractId(line, lines.slice(i + 1, end + 1), lineNo, null);
        finishRow(
          {
            id,
            kind: 'table',
            state: 'none',
            file,
            line: lineNo,
            endLine: end + 1,
            section,
            level: null,
            text: lines.slice(i, end + 1).join('\n'),
          },
          carrierLine,
        );
        i = end + 1;
        continue;
      }
      const header = extractId(line, [separator], lineNo, null);
      finishRow(
        {
          id: header.id,
          kind: 'table',
          state: 'none',
          file,
          line: lineNo,
          endLine: lineNo + 1,
          section,
          level: null,
          text: [line, separator].join('\n'),
        },
        header.carrierLine,
      );
      for (let body = i + 2; body <= end; body++) {
        const bodyLine = lines[body] ?? '';
        const { id, carrierLine } = extractId(bodyLine, [], body + 1, null);
        finishRow(
          {
            id,
            kind: 'table-row',
            state: 'none',
            file,
            line: body + 1,
            endLine: body + 1,
            section,
            level: null,
            text: bodyLine.replace(INLINE_ID_RE, '').trim(),
          },
          carrierLine,
        );
      }
      i = end + 1;
      continue;
    }

    // Prose paragraph: consecutive lines that start no other block.
    let end = i;
    while (end + 1 < lines.length) {
      const next = lines[end + 1] ?? '';
      if (isBlank(next) || startsBlock(next)) break;
      end += 1;
    }
    const { id, carrierLine } = extractId(line, lines.slice(i + 1, end + 1), lineNo, null);
    finishRow(
      {
        id,
        kind: 'prose',
        state: 'none',
        file,
        line: lineNo,
        endLine: end + 1,
        section,
        level: null,
        text: lines
          .slice(i, end + 1)
          .map((l) => l.replace(INLINE_ID_RE, '').trim())
          .filter(Boolean)
          .join('\n'),
      },
      carrierLine,
    );
    i = end + 1;
  }

  if (pendingCarrier)
    diag(pendingCarrier.line, 'orphan-carrier', 'req id carrier with no following row');

  return {
    file,
    rows,
    diagnostics,
    nonBlankLines: lines.filter((l) => !isBlank(l)).length,
    classifiedLines,
  };
}

/** Validate a parsed corpus against the canonical schema. */
export function validateRequirements(parsed: ParsedRequirementsFile[]): RequirementDiagnostic[] {
  const diagnostics: RequirementDiagnostic[] = [];
  const seen = new Map<string, RequirementRow>();
  for (const file of parsed) {
    diagnostics.push(...file.diagnostics);
    if (file.classifiedLines !== file.nonBlankLines) {
      diagnostics.push({
        file: file.file,
        line: 1,
        code: 'unclassified-lines',
        message: `${file.nonBlankLines - file.classifiedLines} non-blank line(s) not classified into a row`,
      });
    }
    for (const row of file.rows) {
      const at = { file: row.file, line: row.line };
      if (row.id === null) {
        diagnostics.push({
          ...at,
          code: 'missing-id',
          message: `${row.kind} row has no req id (run --assign)`,
        });
      } else if (!ID_RE.test(row.id)) {
        diagnostics.push({
          ...at,
          code: 'invalid-id',
          message: `req id ${row.id} does not match ${REQUIREMENTS_SCHEMA.idPattern}`,
        });
      } else {
        const prior = seen.get(row.id);
        if (prior)
          diagnostics.push({
            ...at,
            code: 'duplicate-id',
            message: `req id ${row.id} already used at ${prior.file}:${prior.line}`,
          });
        else seen.set(row.id, row);
      }
      if (row.kind === REQUIREMENTS_SCHEMA.statefulKind && row.state === 'none')
        diagnostics.push({
          ...at,
          code: 'invalid-state',
          message: 'checkbox row state is not done or open',
        });
      if (row.kind !== REQUIREMENTS_SCHEMA.statefulKind && row.state !== 'none')
        diagnostics.push({
          ...at,
          code: 'invalid-state',
          message: `${row.kind} row must have state none`,
        });
      if (row.text.trim() === '' && row.kind !== 'rule')
        diagnostics.push({ ...at, code: 'empty-row', message: `${row.kind} row has no text` });
      if (row.kind === 'frontmatter') {
        const keys = row.frontmatterKeys ?? [];
        const expected = [...REQUIREMENTS_SCHEMA.frontmatterKeys];
        if (keys.join(',') !== expected.join(','))
          diagnostics.push({
            ...at,
            code: 'frontmatter-schema',
            message: `frontmatter keys [${keys.join(', ')}] are not exactly [${expected.join(', ')}]`,
          });
        const updated = /^updated:[ \t]*(\S+)$/m.exec(row.text)?.[1] ?? '';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(updated))
          diagnostics.push({
            ...at,
            code: 'frontmatter-schema',
            message: `frontmatter updated is not YYYY-MM-DD: ${updated}`,
          });
      }
    }
  }
  return diagnostics;
}

export function listRequirementsFiles(root: string): string[] {
  const dir = path.join(root, REQUIREMENTS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => `${REQUIREMENTS_DIR}/${f}`);
}

export function loadRequirements(root: string): ParsedRequirementsFile[] {
  return listRequirementsFiles(root).map((file) =>
    parseRequirementsFile(file, readFileSync(path.join(root, file), 'utf8')),
  );
}

export interface RequirementsTotals {
  files: number;
  rows: number;
  byKind: Record<string, number>;
  checkbox: { done: number; open: number; total: number };
  filesWithCheckboxes: number;
  filesWithoutCheckboxes: number;
}

export function requirementsTotals(parsed: ParsedRequirementsFile[]): RequirementsTotals {
  const byKind: Record<string, number> = {};
  for (const kind of REQUIREMENTS_SCHEMA.kinds) byKind[kind] = 0;
  let done = 0;
  let open = 0;
  let filesWithCheckboxes = 0;
  for (const file of parsed) {
    let hasCheckbox = false;
    for (const row of file.rows) {
      byKind[row.kind] = (byKind[row.kind] ?? 0) + 1;
      if (row.kind === 'checkbox') {
        hasCheckbox = true;
        if (row.state === 'done') done += 1;
        if (row.state === 'open') open += 1;
      }
    }
    if (hasCheckbox) filesWithCheckboxes += 1;
  }
  return {
    files: parsed.length,
    rows: parsed.reduce((n, f) => n + f.rows.length, 0),
    byKind,
    checkbox: { done, open, total: done + open },
    filesWithCheckboxes,
    filesWithoutCheckboxes: parsed.length - filesWithCheckboxes,
  };
}

/** Render the generated index. Derived only; never hand-edit the output. */
export function renderRequirementsIndex(parsed: ParsedRequirementsFile[]): string {
  const index = {
    generatedBy: 'bun .dev/scripts/requirements-rows.ts --write-index',
    schemaVersion: REQUIREMENTS_SCHEMA.version,
    rowFields: [...REQUIREMENTS_SCHEMA.indexRowFields],
    totals: requirementsTotals(parsed),
    files: parsed.map((file) => ({
      file: file.file,
      rows: file.rows.map((row) => [row.id, row.kind, row.state, row.line, row.section, row.level]),
    })),
  };
  // One row tuple per line: diffs stay local to the rows that moved.
  const head = JSON.stringify(
    {
      generatedBy: index.generatedBy,
      schemaVersion: index.schemaVersion,
      rowFields: index.rowFields,
      totals: index.totals,
    },
    null,
    2,
  ).slice(0, -2);
  const files = index.files
    .map(
      (f) =>
        `    {\n      "file": ${JSON.stringify(f.file)},\n      "rows": [\n` +
        f.rows.map((r) => `        [${r.map((v) => JSON.stringify(v)).join(', ')}]`).join(',\n') +
        '\n      ]\n    }',
    )
    .join(',\n');
  return `${head},\n  "files": [\n${files}\n  ]\n}\n`;
}

/**
 * Mechanical migration: insert a stable id into every row that lacks
 * one. Existing ids are reserved corpus-wide; new ids take the next
 * free number for the row file's slug. Only id carriers are added —
 * row text and checkbox state are preserved byte for byte, and a
 * second run is a no-op. Returns the rewritten source per changed file.
 */
export function assignMissingIds(sources: Map<string, string>): {
  changed: Map<string, string>;
  assigned: number;
} {
  const parsed = [...sources.entries()].map(([file, text]) => parseRequirementsFile(file, text));
  const used = new Set<string>();
  const nextBySlug = new Map<string, number>();
  for (const file of parsed)
    for (const row of file.rows)
      if (row.id) {
        used.add(row.id);
        const match = /^(.*)-(\d+)$/.exec(row.id);
        if (match) {
          const slug = match[1] ?? '';
          const n = Number(match[2]);
          if (n >= (nextBySlug.get(slug) ?? 1)) nextBySlug.set(slug, n + 1);
        }
      }

  const changed = new Map<string, string>();
  let assigned = 0;
  for (const file of parsed) {
    const missing = file.rows.filter((row) => row.id === null);
    if (missing.length === 0) continue;
    const slug = path.basename(file.file, '.md').toLowerCase();
    const lines = (sources.get(file.file) ?? '').split('\n');
    // Allocate in document order so ids read top to bottom, then insert
    // from the bottom up so earlier line numbers stay valid.
    const allocated = new Map<RequirementRow, string>();
    for (const row of missing) {
      let n = nextBySlug.get(slug) ?? 1;
      let id = `${slug}-${String(n).padStart(4, '0')}`;
      while (used.has(id)) {
        n += 1;
        id = `${slug}-${String(n).padStart(4, '0')}`;
      }
      used.add(id);
      nextBySlug.set(slug, n + 1);
      allocated.set(row, id);
      assigned += 1;
    }
    for (const row of [...missing].sort((a, b) => b.line - a.line)) {
      const id = allocated.get(row) ?? '';
      if (row.kind === 'frontmatter') {
        // Last line before the closing --- (row.endLine is the --- line).
        lines.splice(row.endLine - 1, 0, `# req:${id}`);
      } else if (row.kind === 'code' || row.kind === 'table' || row.kind === 'rule') {
        lines.splice(row.line - 1, 0, `<!-- req:${id} -->`, '');
      } else {
        lines[row.line - 1] = `${lines[row.line - 1]} <!-- req:${id} -->`;
      }
    }
    changed.set(file.file, lines.join('\n'));
  }
  return { changed, assigned };
}

function main(): void {
  const root = path.resolve(import.meta.dir, '../..');
  const args = process.argv.slice(2);

  if (args.includes('--assign')) {
    const sources = new Map(
      listRequirementsFiles(root).map((file) => [
        file,
        readFileSync(path.join(root, file), 'utf8'),
      ]),
    );
    const { changed, assigned } = assignMissingIds(sources);
    for (const [file, text] of changed) writeFileSync(path.join(root, file), text);
    console.log(`assigned ${assigned} req id(s) across ${changed.size} file(s)`);
  }

  const parsed = loadRequirements(root);
  const diagnostics = validateRequirements(parsed);
  const totals = requirementsTotals(parsed);

  if (args.includes('--write-index')) {
    if (diagnostics.length > 0) {
      for (const d of diagnostics) console.error(`${d.file}:${d.line} ${d.code}: ${d.message}`);
      console.error('index not written: corpus does not validate');
      process.exit(1);
    }
    writeFileSync(path.join(root, REQUIREMENTS_INDEX), renderRequirementsIndex(parsed));
    console.log(`wrote ${REQUIREMENTS_INDEX}: ${totals.rows} rows in ${totals.files} files`);
    return;
  }

  console.log(
    `${totals.files} files, ${totals.rows} rows ` +
      `(${Object.entries(totals.byKind)
        .filter(([, n]) => n > 0)
        .map(([kind, n]) => `${kind} ${n}`)
        .join(', ')}); ` +
      `checkbox ${totals.checkbox.done}/${totals.checkbox.total} done; ` +
      `${totals.filesWithoutCheckboxes} files without checkboxes, all enumerated`,
  );

  if (args.includes('--check')) {
    const indexPath = path.join(root, REQUIREMENTS_INDEX);
    const current = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : null;
    if (current !== renderRequirementsIndex(parsed))
      diagnostics.push({
        file: REQUIREMENTS_INDEX,
        line: 1,
        code: 'index-drift',
        message:
          'generated index is stale; run bun .dev/scripts/requirements-rows.ts --write-index',
      });
  }

  if (diagnostics.length > 0) {
    for (const d of diagnostics.slice(0, 50))
      console.error(`${d.file}:${d.line} ${d.code}: ${d.message}`);
    if (diagnostics.length > 50) console.error(`… and ${diagnostics.length - 50} more`);
    if (args.includes('--check')) process.exit(1);
  }
  if (args.includes('--check')) console.log('requirements rows: valid, index current');
}

if (import.meta.main) main();
