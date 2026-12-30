/**
 * Test coverage (VS Code parity §13, PLAN 45 slice): the coverage
 * model behind gutter decorations, coverage in the test explorer and
 * the coverage summary. Parses LCOV reports (the format bun, vitest,
 * jest and node coverage runs emit), merges repeated runs, and
 * derives per-line decoration state, uncovered ranges and file /
 * directory rollups. Pure, shared client/server; running tests with
 * coverage and rendering decorations remain.
 *
 * Fail-closed with named issues: a record outside a file section, a
 * malformed line/branch/function entry or a section never closed by
 * `end_of_record` is reported, never silently counted. Percentages
 * are recomputed from the detailed records, not trusted from the
 * report's own LF/LH totals.
 */

export interface CoverageLine {
  /** 1-based source line. */
  line: number;
  /** Execution count; 0 means the line never ran. */
  hits: number;
}

export interface CoverageBranch {
  line: number;
  block: number;
  branch: number;
  /** Taken count, or undefined when the report marks it `-`. */
  taken?: number | undefined;
}

export interface CoverageFunction {
  name: string;
  line: number;
  hits: number;
}

export interface FileCoverage {
  path: string;
  lines: CoverageLine[];
  branches: CoverageBranch[];
  functions: CoverageFunction[];
}

export type CoverageIssueCode =
  | 'record-outside-file'
  | 'malformed-line-record'
  | 'malformed-branch-record'
  | 'malformed-function-record'
  | 'unterminated-file-section'
  | 'empty-report';

export interface CoverageIssue {
  code: CoverageIssueCode;
  message: string;
  /** 1-based line in the LCOV report, when known. */
  reportLine?: number | undefined;
}

export interface CoverageParseResult {
  files: FileCoverage[];
  issues: CoverageIssue[];
}

function parseCount(raw: string): number | undefined {
  if (!/^\d+$/.test(raw.trim())) return undefined;
  return Number(raw.trim());
}

interface ParseState {
  files: FileCoverage[];
  issues: CoverageIssue[];
  current?: FileCoverage | undefined;
  functionLines: Map<string, number>;
}

function malformed(
  state: ParseState,
  code: CoverageIssueCode,
  message: string,
  reportLine: number,
): void {
  state.issues.push({ code, message, reportLine });
}

function parseLineRecord(state: ParseState, payload: string, reportLine: number): void {
  const [lineRaw, hitsRaw] = payload.split(',');
  const line = lineRaw ? parseCount(lineRaw) : undefined;
  const hits = hitsRaw ? parseCount(hitsRaw) : undefined;
  if (line === undefined || line === 0 || hits === undefined) {
    malformed(
      state,
      'malformed-line-record',
      `DA record "${payload}" is not <line>,<hits>`,
      reportLine,
    );
    return;
  }
  state.current?.lines.push({ line, hits });
}

function parseBranchRecord(state: ParseState, payload: string, reportLine: number): void {
  const [lineRaw, blockRaw, branchRaw, takenRaw] = payload.split(',');
  const line = lineRaw ? parseCount(lineRaw) : undefined;
  const block = blockRaw ? parseCount(blockRaw) : undefined;
  const branch = branchRaw ? parseCount(branchRaw) : undefined;
  const taken = takenRaw === '-' ? undefined : takenRaw ? parseCount(takenRaw) : undefined;
  if (
    line === undefined ||
    block === undefined ||
    branch === undefined ||
    (takenRaw !== '-' && taken === undefined)
  ) {
    malformed(
      state,
      'malformed-branch-record',
      `BRDA record "${payload}" is not <line>,<block>,<branch>,<taken|->`,
      reportLine,
    );
    return;
  }
  state.current?.branches.push({ line, block, branch, taken });
}

function parseFunctionRecord(
  state: ParseState,
  kind: string,
  payload: string,
  reportLine: number,
): void {
  const comma = payload.indexOf(',');
  const count = comma > 0 ? parseCount(payload.slice(0, comma)) : undefined;
  const name = comma > 0 ? payload.slice(comma + 1) : '';
  if (count === undefined || name === '') {
    const shape = kind === 'FN' ? '<line>,<name>' : '<hits>,<name>';
    malformed(
      state,
      'malformed-function-record',
      `${kind} record "${payload}" is not ${shape}`,
      reportLine,
    );
    return;
  }
  if (kind === 'FN') state.functionLines.set(name, count);
  else
    state.current?.functions.push({ name, line: state.functionLines.get(name) ?? 0, hits: count });
}

function parseRecord(state: ParseState, trimmed: string, reportLine: number): void {
  if (trimmed.startsWith('SF:')) {
    if (state.current) {
      malformed(
        state,
        'unterminated-file-section',
        `File section for ${state.current.path} was not closed before a new one started`,
        reportLine,
      );
      state.files.push(state.current);
    }
    state.current = { path: trimmed.slice(3), lines: [], branches: [], functions: [] };
    state.functionLines = new Map();
    return;
  }
  if (trimmed === 'end_of_record') {
    if (state.current) state.files.push(state.current);
    state.current = undefined;
    return;
  }
  const kind = trimmed.slice(0, trimmed.indexOf(':'));
  if (!['DA', 'BRDA', 'FN', 'FNDA'].includes(kind)) return;
  if (!state.current) {
    malformed(
      state,
      'record-outside-file',
      `${kind} record appears before any SF file section`,
      reportLine,
    );
    return;
  }
  const payload = trimmed.slice(kind.length + 1);
  if (kind === 'DA') parseLineRecord(state, payload, reportLine);
  else if (kind === 'BRDA') parseBranchRecord(state, payload, reportLine);
  else parseFunctionRecord(state, kind, payload, reportLine);
}

/**
 * Parse an LCOV report. Unknown record types (TN, VER, ...) are
 * ignored as LCOV consumers do; known detailed records that do not
 * parse are named issues and contribute nothing.
 */
export function parseLcov(report: string): CoverageParseResult {
  const state: ParseState = { files: [], issues: [], functionLines: new Map() };
  report.split(/\r?\n/).forEach((row, index) => {
    const trimmed = row.trim();
    if (trimmed !== '') parseRecord(state, trimmed, index + 1);
  });
  if (state.current) {
    state.issues.push({
      code: 'unterminated-file-section',
      message: `File section for ${state.current.path} has no end_of_record`,
    });
    state.files.push(state.current);
  }
  if (state.files.length === 0 && state.issues.length === 0) {
    state.issues.push({ code: 'empty-report', message: 'Report contains no file sections' });
  }
  for (const file of state.files) file.lines.sort((a, b) => a.line - b.line);
  return { files: state.files, issues: state.issues };
}

/**
 * Merge coverage from repeated runs of the same files: hit counts
 * add, so a line covered by any run is covered in the merge. Files
 * keep first-seen order; lines, branches and functions union by
 * identity.
 */
export function mergeFileCoverage(runs: readonly (readonly FileCoverage[])[]): FileCoverage[] {
  const byPath = new Map<string, FileCoverage>();
  for (const run of runs) {
    for (const file of run) {
      let merged = byPath.get(file.path);
      if (!merged) {
        merged = { path: file.path, lines: [], branches: [], functions: [] };
        byPath.set(file.path, merged);
      }
      const lineHits = new Map(merged.lines.map((entry) => [entry.line, entry]));
      for (const entry of file.lines) {
        const existing = lineHits.get(entry.line);
        if (existing) existing.hits += entry.hits;
        else {
          const copy = { ...entry };
          merged.lines.push(copy);
          lineHits.set(entry.line, copy);
        }
      }
      const branchKey = (b: CoverageBranch) => `${b.line}:${b.block}:${b.branch}`;
      const branches = new Map(merged.branches.map((b) => [branchKey(b), b]));
      for (const entry of file.branches) {
        const existing = branches.get(branchKey(entry));
        if (existing) {
          existing.taken = (existing.taken ?? 0) + (entry.taken ?? 0);
        } else {
          const copy = { ...entry };
          merged.branches.push(copy);
          branches.set(branchKey(entry), copy);
        }
      }
      const functions = new Map(merged.functions.map((f) => [f.name, f]));
      for (const entry of file.functions) {
        const existing = functions.get(entry.name);
        if (existing) existing.hits += entry.hits;
        else {
          const copy = { ...entry };
          merged.functions.push(copy);
          functions.set(entry.name, copy);
        }
      }
    }
  }
  const files = [...byPath.values()];
  for (const file of files) file.lines.sort((a, b) => a.line - b.line);
  return files;
}

export interface CoverageTotals {
  covered: number;
  total: number;
  /** 0–100, one decimal; 100 when there is nothing to cover. */
  percent: number;
}

function totals(covered: number, total: number): CoverageTotals {
  return {
    covered,
    total,
    percent: total === 0 ? 100 : Math.round((covered / total) * 1000) / 10,
  };
}

export interface FileCoverageSummary {
  path: string;
  lines: CoverageTotals;
  branches: CoverageTotals;
  functions: CoverageTotals;
}

export function summarizeFileCoverage(file: FileCoverage): FileCoverageSummary {
  return {
    path: file.path,
    lines: totals(file.lines.filter((entry) => entry.hits > 0).length, file.lines.length),
    branches: totals(
      file.branches.filter((entry) => (entry.taken ?? 0) > 0).length,
      file.branches.length,
    ),
    functions: totals(
      file.functions.filter((entry) => entry.hits > 0).length,
      file.functions.length,
    ),
  };
}

export interface CoverageSummary {
  files: FileCoverageSummary[];
  lines: CoverageTotals;
  branches: CoverageTotals;
  functions: CoverageTotals;
}

/** Whole-report summary, files sorted worst line coverage first. */
export function summarizeCoverage(files: readonly FileCoverage[]): CoverageSummary {
  const summaries = files
    .map(summarizeFileCoverage)
    .sort((a, b) => a.lines.percent - b.lines.percent || a.path.localeCompare(b.path));
  const sum = (pick: (s: FileCoverageSummary) => CoverageTotals) =>
    totals(
      summaries.reduce((acc, s) => acc + pick(s).covered, 0),
      summaries.reduce((acc, s) => acc + pick(s).total, 0),
    );
  return {
    files: summaries,
    lines: sum((s) => s.lines),
    branches: sum((s) => s.branches),
    functions: sum((s) => s.functions),
  };
}

export type CoverageLineState = 'covered' | 'uncovered' | 'partial';

export interface CoverageGutterDecoration {
  line: number;
  state: CoverageLineState;
  /** Hover text, e.g. "Not covered" or "Partially covered (1/2 branches)". */
  hover: string;
}

/**
 * Gutter decoration per instrumented line. A line that ran but has a
 * branch that was never taken is partial, matching VS Code's
 * partial-coverage gutter marker.
 */
export function coverageGutterDecorations(file: FileCoverage): CoverageGutterDecoration[] {
  const branchesByLine = new Map<number, CoverageBranch[]>();
  for (const branch of file.branches) {
    const list = branchesByLine.get(branch.line) ?? [];
    list.push(branch);
    branchesByLine.set(branch.line, list);
  }
  return file.lines.map((entry) => {
    if (entry.hits === 0) {
      return { line: entry.line, state: 'uncovered' as const, hover: 'Not covered' };
    }
    const branches = branchesByLine.get(entry.line) ?? [];
    const taken = branches.filter((b) => (b.taken ?? 0) > 0).length;
    if (branches.length > 0 && taken < branches.length) {
      return {
        line: entry.line,
        state: 'partial' as const,
        hover: `Partially covered (${taken}/${branches.length} branches)`,
      };
    }
    return {
      line: entry.line,
      state: 'covered' as const,
      hover: `Covered (${entry.hits} ${entry.hits === 1 ? 'hit' : 'hits'})`,
    };
  });
}

export interface UncoveredRange {
  startLine: number;
  endLine: number;
}

/** Consecutive uncovered lines collapsed into ranges for navigation. */
export function uncoveredRanges(file: FileCoverage): UncoveredRange[] {
  const ranges: UncoveredRange[] = [];
  for (const entry of file.lines) {
    if (entry.hits > 0) continue;
    const last = ranges[ranges.length - 1];
    if (last && entry.line === last.endLine + 1) last.endLine = entry.line;
    else ranges.push({ startLine: entry.line, endLine: entry.line });
  }
  return ranges;
}

/** Next uncovered line after `fromLine`, wrapping to the first. */
export function nextUncoveredLine(file: FileCoverage, fromLine: number): number | undefined {
  const uncovered = file.lines.filter((entry) => entry.hits === 0).map((entry) => entry.line);
  return uncovered.find((line) => line > fromLine) ?? uncovered[0];
}

export interface DirectoryCoverage {
  directory: string;
  lines: CoverageTotals;
  fileCount: number;
}

/** Per-directory line coverage for the explorer tree. */
export function directoryCoverage(files: readonly FileCoverage[]): DirectoryCoverage[] {
  const byDirectory = new Map<string, { covered: number; total: number; fileCount: number }>();
  for (const file of files) {
    const slash = file.path.lastIndexOf('/');
    const directory = slash >= 0 ? file.path.slice(0, slash) : '.';
    const entry = byDirectory.get(directory) ?? { covered: 0, total: 0, fileCount: 0 };
    entry.covered += file.lines.filter((line) => line.hits > 0).length;
    entry.total += file.lines.length;
    entry.fileCount += 1;
    byDirectory.set(directory, entry);
  }
  return [...byDirectory.entries()]
    .map(([directory, entry]) => ({
      directory,
      lines: totals(entry.covered, entry.total),
      fileCount: entry.fileCount,
    }))
    .sort((a, b) => a.directory.localeCompare(b.directory));
}

/** Explorer badge text for a file, e.g. "82.5%". */
export function coverageBadge(file: FileCoverage): string {
  return `${summarizeFileCoverage(file).lines.percent.toFixed(1)}%`;
}

export interface CoverageThresholdVerdict {
  ok: boolean;
  /** Files under the line threshold, worst first. */
  failing: FileCoverageSummary[];
  overall: CoverageTotals;
}

/**
 * Threshold check over line coverage: the whole report and every
 * file must reach `minLinePercent` for the verdict to pass.
 */
export function coverageThresholdVerdict(
  files: readonly FileCoverage[],
  minLinePercent: number,
): CoverageThresholdVerdict {
  const summary = summarizeCoverage(files);
  const failing = summary.files.filter(
    (file) => file.lines.total > 0 && file.lines.percent < minLinePercent,
  );
  return {
    ok: failing.length === 0 && summary.lines.percent >= minLinePercent,
    failing,
    overall: summary.lines,
  };
}
