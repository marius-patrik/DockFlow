/**
 * Requirements state behaviour, not implementation history (issue #1816).
 *
 * A requirement row carries the behaviour and, for an open row, what
 * remains and what subset exists. It does not carry the slice/batch that
 * landed it, the date, the branch, a restated checkbox count, or a source
 * path: counts derive from `parity-count.ts`, code location derives from
 * the module contracts and the generated inventories (#1817), and history
 * is git. The same history rule binds prose and headings outside the
 * preserved detail: no slice/batch/PLAN-row/re-audit references and no
 * restated parity or section counts there either (a `parity N/M` header
 * is stale the moment a box flips; the checklist is the record and
 * `parity-count.ts` is the count). Prose contracts may name source
 * paths, but a named source path
 * must exist — a moved file is rewritten to its current location when the
 * basename is unique, and an unresolvable source path is dropped rather
 * than left dead. Runtime data paths (`data/…`, `.data/…`) are behaviour
 * and stay.
 *
 * Re-run with --write after rebasing onto the plans-conversion contracts
 * (#1597-#1602): the strip is a derivation over whatever text lands.
 *
 * Generated evidence surfaces are exempt: `live-work.md` and
 * `plans-coverage.md` are rendered from the open-issue snapshot and
 * the former-plan map, so their slice/PLAN references are the issue
 * record verbatim, not a requirement restating history; editing
 * them here would only make the generator stale.
 *
 * Preserved contract detail is exempt: from a
 * `disposition: preserved` marker to the end of the file, the text is
 * the former plan contract carried verbatim (evidence that deleting
 * the plans directory lost nothing), so its historical counts and
 * paths are part of the preserved record, not a current row
 * restating them. Preserved detail is therefore a terminal section;
 * current rows above the marker stay fully gated.
 *
 *   bun .dev/scripts/requirements-detail.ts          # gate (check only)
 *   bun .dev/scripts/requirements-detail.ts --write  # strip in place
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface DetailFinding {
  file: string;
  line: number;
  kind: string;
  text: string;
}

const ROW = /^\s*- \[[ x]\] /;
const SOURCE_PATH = /`((?:packages|plugins|apps|\.dev|\.agents)\/[^`\s]+)`/g;

const HISTORY_PATTERNS: { kind: string; pattern: RegExp }[] = [
  { kind: 'slice-ref', pattern: /\b(?:slices?(?:[\s-]\d|\s+through\s+\d)|next\d+\b)/i },
  { kind: 'batch-ref', pattern: /\bbatch\s+\d/i },
  { kind: 'plan-row-ref', pattern: /\bPLAN rows?\s+\d/i },
  { kind: 'reaudit-ref', pattern: /\bre-audit\b/i },
];

const ROW_PATTERNS: { kind: string; pattern: RegExp }[] = [
  ...HISTORY_PATTERNS,
  { kind: 'date', pattern: /\b20\d\d-\d\d-\d\d\b/ },
  { kind: 'branch-ref', pattern: /\bagent\/[a-z0-9]/i },
  { kind: 'source-path', pattern: /`(?:packages|plugins|apps|\.dev)\// },
  {
    kind: 'restated-count',
    pattern:
      /\b\d+\s+checked\b|\b\d+\s+open\s+(?:boxes|items|clauses)\b|\b\d+\s*\/\s*\d+\s+(?:checked|open)\b|\b\d{2,}\s+(?:[a-z-]+ )?(?:keys|tables|menu items)\b/i,
  },
];

const PROSE_COUNT =
  /\b\d+\s+(?:checked|open|items|boxes)\b|\b\d+\s*\/\s*\d+\s+(?:checked|open)\b|parity\s+\d+\s*(?:→|\/)\s*\d+(?:\s+checked)?\b|§\d+\s+\d+\s*\/\s*\d+\b/i;

const PRESERVED_MARKER = /disposition: preserved\b/;

/** First line index of the preserved contract detail, or Infinity. */
function preservedStart(lines: string[]): number {
  const index = lines.findIndex((line) => PRESERVED_MARKER.test(line));
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}

const NAMED_EVIDENCE =
  /test|smoke|procedure|catalogue|gate|unit|auto-MCP|registry|inventory|consumer|\bvar\b/i;

/** Evidence suffix of a checked row: the annotation after the last
 * ` — `, or a trailing parenthetical naming evidence. */
function evidenceSuffix(body: string): string {
  const parts = body.split(' — ');
  if (parts.length >= 2) return parts[parts.length - 1] ?? '';
  const paren = body.match(/\(([^()]*)\)\s*$/)?.[1] ?? '';
  return NAMED_EVIDENCE.test(paren) ? `(${paren})` : '';
}

/** Identical evidence suffixes shared by >=3 checked rows in one file
 * must carry the `shared evidence:` marker and name the test, smoke,
 * procedure or catalogue covering each row (README rule); generic
 * wording or a bare batch label cannot distinguish which clause of
 * which row was verified (#1773). */
export function sharedEvidenceFindings(file: string, text: string): DetailFinding[] {
  const groups = new Map<string, number[]>();
  const lines = text.split('\n');
  const preserved = preservedStart(lines);
  lines.forEach((line, index) => {
    if (index >= preserved || !line.startsWith('- [x]')) return;
    const body = line.replace(/\s*<!-- req:[^>]+-->/, '');
    const suffix = evidenceSuffix(body);
    if (suffix) groups.set(suffix, [...(groups.get(suffix) ?? []), index + 1]);
  });
  const findings: DetailFinding[] = [];
  for (const [suffix, group] of groups) {
    if (group.length < 3) continue;
    const marker = suffix.match(/^shared evidence:\s*(.+)$/i)?.[1] ?? '';
    if (marker && NAMED_EVIDENCE.test(marker)) continue;
    findings.push({
      file,
      line: group[0] ?? 0,
      kind: 'shared-evidence',
      text: `${group.length} checked rows share unmarked evidence suffix: ${suffix.slice(0, 120)}`,
    });
  }
  return findings;
}

/** Derivation for the marker rule: identical evidence suffixes gain
 * the `shared evidence:` marker (batch labels stripped); a trailing
 * evidence parenthetical becomes the marked annotation. */
function markSharedEvidence(lines: string[], preserved: number): string[] {
  // Repair marked suffixes whose parenthetical lost its closing paren.
  lines = lines.map((line, index) => {
    if (index >= preserved || !line.startsWith('- [x]') || !line.includes('shared evidence:'))
      return line;
    const carrier = line.match(/\s*<!-- req:[a-z0-9-]+ -->\s*$/)?.[0] ?? '';
    const body = carrier ? line.slice(0, -carrier.length) : line;
    const opens = (body.match(/\(/g) ?? []).length;
    const closes = (body.match(/\)/g) ?? []).length;
    return opens > closes ? `${body}${')'.repeat(opens - closes)}${carrier}` : line;
  });
  const groups = new Map<string, number[]>();
  lines.forEach((line, index) => {
    if (index >= preserved || !line.startsWith('- [x]')) return;
    const body = line.replace(/\s*<!-- req:[^>]+-->/, '');
    const suffix = evidenceSuffix(body);
    if (suffix) groups.set(suffix, [...(groups.get(suffix) ?? []), index]);
  });
  const out = [...lines];
  for (const [suffix, group] of groups) {
    if (group.length < 3 || /^shared evidence:/i.test(suffix)) continue;
    const cleaned = suffix
      .replace(/^\(|\)$/g, '')
      .replace(/\s+-\d+(?=\s*(?:\(|,|$))/g, '')
      .replace(/\s+slice-\d+ checks\b/g, '')
      .trim();
    for (const index of group) {
      const line = out[index] ?? '';
      const carrier = line.match(/\s*<!-- req:[a-z0-9-]+ -->\s*$/)?.[0] ?? '';
      const body = carrier ? line.slice(0, -carrier.length) : line;
      const marked = body.includes(' — ')
        ? `${body.slice(0, body.lastIndexOf(' — '))} — shared evidence: ${cleaned}`
        : `${body.replace(/\s*\([^()]*\)\s*$/, '')} — shared evidence: ${cleaned}`;
      out[index] = `${marked}${carrier}`;
    }
  }
  return out;
}

export function detailFindings(
  file: string,
  text: string,
  pathExists: (candidate: string) => boolean,
): DetailFinding[] {
  const findings: DetailFinding[] = [];
  const lines = text.split('\n');
  const preserved = preservedStart(lines);
  lines.forEach((line, index) => {
    if (index >= preserved) return;
    if (ROW.test(line)) {
      for (const { kind, pattern } of ROW_PATTERNS) {
        if (pattern.test(line))
          findings.push({ file, line: index + 1, kind, text: line.slice(0, 160) });
      }
    } else {
      for (const { kind, pattern } of HISTORY_PATTERNS) {
        if (pattern.test(line))
          findings.push({ file, line: index + 1, kind, text: line.slice(0, 160) });
      }
      if (PROSE_COUNT.test(line) && !line.includes('parity-count'))
        findings.push({ file, line: index + 1, kind: 'restated-count', text: line.slice(0, 160) });
    }
    for (const match of line.matchAll(SOURCE_PATH)) {
      const candidate = (match[1] ?? '').replace(/[:#].*$/, '').replace(/\/$/, '');
      if (
        candidate &&
        !candidate.includes('*') &&
        !candidate.includes('<') &&
        !pathExists(candidate)
      )
        findings.push({ file, line: index + 1, kind: 'dead-path', text: candidate });
    }
  });
  return findings;
}

function cleanup(text: string): string {
  return text
    .replace(/\(\s*[,;:]?\s*\)/g, '')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+([,;:])/g, '$1')
    .replace(/,\s*\)/g, ')')
    .replace(/\(\s*,/g, '(')
    .replace(/([,;])\s*([,;])/g, '$1')
    .replace(/—\s*[,;:]\s*/g, '— ')
    .replace(/:\s*[,;]\s*/g, ': ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\*\*—\s*/g, '**')
    .replace(/\*\*\*\*:\s*/g, '')
    .replace(/\s+\.(?=\s|$)/g, '.')
    .replace(/\s+—\s*$/, '')
    .replace(/[,;]\s*$/, '')
    .replace(/\(\s*$/, '')
    .replace(/\s+\($/, '')
    .trimEnd();
}

/** Strip slice/batch/PLAN-row/re-audit references, keeping the
 * behaviour around them: parenthetical and clause forms first, then
 * the bare label. */
export function stripHistoryRefs(text: string): string {
  let out = text;
  // Whole parentheticals that are only history: `(slice 44)`,
  // `(slices 1-5)`, `(PLAN rows 25 + 61, issue #275)` keeps the issue.
  out = out.replace(/\(\s*slices?[\s-]\d+(?:\s*[-–/+]\s*\d+)*\s*\)\s*/gi, '');
  out = out.replace(/\(\s*next\d+\s*\)\s*/gi, '');
  // History inside a kept parenthetical: `(parity §13, slice 31)`,
  // `(slice 27, parity §9)`, `(batch 2 vs chrome-2, same semantics)`.
  out = out.replace(/,\s*slices?[\s-]\d+(?:\s*[-–/]\s*\d+)?(?=\s*\))/gi, '');
  out = out.replace(/\(\s*slices?[\s-]\d+(?:\s*[-–/]\s*\d+)?\s*,\s*/gi, '(');
  out = out.replace(/,\s*batch\s+\d+(?=\s*\))/gi, '');
  out = out.replace(/\(\s*batch\s+\d+\s*,\s*/gi, '(');
  // `slices through 36` / `slice-21 status history` clause labels.
  out = out.replace(/\bslices?\s+through\s+\d+\s*/gi, '');
  out = out.replace(/\bslice-\d+\s+status(?:\s+history)?\b\s*/gi, '');
  // Bare labels: `slice 13:`, `slice-35 depth`, `settings batch 5`,
  // `next21`, `PLAN rows 25 + 61`, `re-audit`.
  out = out.replace(/\bslices?[\s-]\d+(?:\s*[-–/]\s*\d+)*\s*[:;,]?\s*/gi, '');
  out = out.replace(/\bslices?\d+\b\s*/gi, '');
  out = out.replace(/\bnext\d+(?:\/\d+(?:-\d+)?)*(?:[:\s,]+|$)/gi, '');
  out = out.replace(/\bbatch\s+\d+(?:\s*\/\s*\d+)?\s*[:;,]?\s*/gi, '');
  out = out.replace(/\bPLAN rows?\s+\d+(?:\s*[+/]\s*\d+)*\s*[:;,]?\s*/gi, '');
  out = out.replace(/\(?\bre-audit\)?\s*:?\s*/gi, '');
  out = out.replace(/\bPLAN\s+\d+(?:\+\d+)?\s*[:;,]?\s*/gi, '');
  return out;
}

/** Strip history references and restated counts from a prose or
 * heading line, preserving its leading indentation. */
export function stripProseDetail(line: string): string {
  const indent = line.match(/^\s*/)?.[0] ?? '';
  let text = stripHistoryRefs(line.slice(indent.length));
  // Restated parity / section counts derive from parity-count.ts.
  text = text.replace(/\bparity\s+\d+\s*(?:→|\/)\s*\d+(?:\s+checked)?\b\s*/gi, '');
  text = text.replace(/§\d+\s+\d+\s*\/\s*\d+\s*·?\s*/g, '');
  text = text.replace(
    /\(?\b\d+\s*(?:items|boxes|checked|open)(?:\s*\/\s*\d+\s*(?:checked|open))?\)?\s*/gi,
    '',
  );
  return indent + cleanup(text);
}

/** Strip implementation-history detail from one requirement row. */
export function stripRowDetail(line: string): string {
  let text = line;
  // Source paths and test/smoke file tokens: location is derived elsewhere.
  text = text.replace(/`(?:packages|plugins|apps|\.dev)\/[^`]*`/g, '');
  text = text.replace(/`[^`]*\.(?:test|spec)\.tsx?`/g, '');
  text = text.replace(/`[^`]*-smoke\.ts`/g, '');
  text = text.replace(/\bverified in\s*$/i, '');
  text = stripHistoryRefs(text);
  // Dates, branches, issue/PR changelog refs.
  text = text.replace(/\b20\d\d-\d\d-\d\d\b\s*[:;,]?\s*/g, '');
  text = text.replace(/\bon branch\s+`?agent\/[a-z0-9/_-]+`?\s*/gi, '');
  text = text.replace(/`?agent\/[a-z0-9/_-]+`?\s*/gi, '');
  text = text.replace(/\(#\d+\)\s*/g, '');
  // Restated checkbox counts.
  text = text.replace(/\(?\b\d+\s*\/\s*\d+\s+(?:checked|open)\)?\s*/gi, '');
  text = text.replace(/\(?\b\d+\s+checked\)?\s*/gi, '');
  text = text.replace(/\(?\b\d+\s+open\s+(?:boxes|items|clauses)\)?\s*/gi, '');
  // Measured inventory counts (keys/tables/menu items) derive from
  // the generated inventories, never restated in a row.
  text = text.replace(/\b\d+ of the \d+ menu items\b/g, 'some menu items');
  text = text.replace(/\(\d{2,} tables, \d+ errors\)\s*/g, '');
  text = text.replace(/\(\d{2,} tables\)\s*/g, '');
  text = text.replace(/\(\d{2,} keys,\s*/g, '(');
  text = text.replace(/\b\d{2,}\s+(?=(?:[a-z-]+ )?(?:keys|tables|menu items)\b)/gi, '');
  return cleanup(text);
}

/**
 * Rewrite dead source paths in prose to the unique current location of
 * the same basename, or drop the token when it cannot be resolved.
 */
export function fixDeadPaths(text: string, resolve: (candidate: string) => string | null): string {
  return text.replace(SOURCE_PATH, (whole, candidate: string) => {
    const clean = candidate.replace(/[:#].*$/, '').replace(/\/$/, '');
    if (clean.includes('*') || clean.includes('<')) return whole;
    const resolved = resolve(clean);
    if (resolved === clean) return whole;
    return resolved ? `\`${resolved}\`` : '';
  });
}

export function stripChecklistDetail(
  text: string,
  resolve: (candidate: string) => string | null,
): string {
  const sourceLines = text.split('\n');
  const preserved = preservedStart(sourceLines);
  const lines = sourceLines.map((line, index) => {
    if (index >= preserved) return line;
    if (ROW.test(line)) return stripRowDetail(line);
    // Slice-log prose (photoshop header): keep the honest scope, drop
    // the slice/date/count framing.
    if (/^- Slice\b/.test(line))
      return cleanup(
        line
          .replace(/^- Slice [^:]+:\s*/, '- ')
          .replace(/\b20\d\d-\d\d-\d\d\b\s*/g, '')
          .replace(/\(?\b\d+\s+(?:checked|open|items|boxes)\)?\s*/gi, '')
          .replace(/\b\d+ image tools\b/g, 'image tools'),
      );
    // Header count restatements derive from parity-count.ts instead.
    if (/^\*\*Counts \(measured/.test(line) || /^Per section \(checked\/open\)/.test(line))
      return '';
    if (
      HISTORY_PATTERNS.some(({ pattern }) => pattern.test(line)) ||
      (PROSE_COUNT.test(line) && !line.includes('parity-count'))
    )
      return stripProseDetail(line);
    return line;
  });
  const marked = markSharedEvidence(lines, preserved);
  const head = fixDeadPaths(marked.slice(0, preserved).join('\n'), resolve);
  const tail = lines.slice(preserved).join('\n');
  return (tail ? `${head}\n${tail}` : head).replace(/\n{3,}/g, '\n\n');
}

function buildResolver(root: string): (candidate: string) => string | null {
  const byBasename = new Map<string, string[]>();
  const tracked = execFileSync(
    'git',
    ['ls-files', 'packages', 'plugins', 'apps', '.dev', '.agents'],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  ).split('\n');
  for (const rel of tracked) {
    if (!rel) continue;
    const list = byBasename.get(path.basename(rel)) ?? [];
    list.push(rel);
    byBasename.set(path.basename(rel), list);
    // Directory candidates resolve to the directory holding the file.
    const dir = path.dirname(rel);
    const dirList = byBasename.get(path.basename(dir)) ?? [];
    if (!dirList.includes(dir)) dirList.push(dir);
    byBasename.set(path.basename(dir), dirList);
  }
  return (candidate) => {
    if (existsSync(path.join(root, candidate))) return candidate;
    const matches = (byBasename.get(path.basename(candidate)) ?? []).filter(
      (rel) => rel.startsWith('packages/') || rel.startsWith('plugins/') || rel.startsWith('apps/'),
    );
    return matches.length === 1 ? (matches[0] ?? null) : null;
  };
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const dir = path.join(root, '.agents/requirements');
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .sort();
  const resolve = buildResolver(root);
  const write = process.argv.includes('--write');
  let findings = 0;
  let changed = 0;
  const generatedEvidence = new Set(['live-work.md', 'plans-coverage.md']);
  for (const name of files) {
    if (generatedEvidence.has(name)) continue;
    const file = `.agents/requirements/${name}`;
    const text = readFileSync(path.join(dir, name), 'utf8');
    if (write) {
      const next = stripChecklistDetail(text, resolve);
      if (next !== text) {
        writeFileSync(path.join(dir, name), next);
        changed++;
      }
    } else {
      for (const finding of [
        ...detailFindings(file, text, (c) => resolve(c) === c),
        ...sharedEvidenceFindings(file, text),
      ]) {
        findings++;
        console.error(
          `requirements-detail: FAIL ${finding.file}:${finding.line} ${finding.kind}: ${finding.text}`,
        );
      }
    }
  }
  if (write) console.log(`requirements-detail: stripped ${changed} files`);
  else if (findings === 0)
    console.log(
      `requirements-detail: ok — no implementation detail in ${files.length - generatedEvidence.size} files`,
    );
  process.exit(write || findings === 0 ? 0 : 1);
}
