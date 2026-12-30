import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  isDatabaseRequirementsPath,
  mergeDatabaseRequirements,
} from './database-requirements-merge';
import { isAppendOnlyPath } from './is-append-only-path';
import { isTodoPath } from './is-todo-path';
import { type JsonMerge, MISSING, type ResolveResult } from './landing-merge';
import { conflict } from './landing-merge-conflict';
import { eq } from './landing-merge-eq';
import { resolved } from './landing-merge-resolved';
import { mergeTodoTables } from './merge-todo-tables';

/** `git merge-file` over the three stages; exit > 0 means conflicts remain. */
function mergeFile(ours: string, base: string, theirs: string): ResolveResult {
  const dir = path.join(tmpdir(), `dockflow-land-merge-${process.pid}-${Math.random()}`);
  mkdirSync(dir, { recursive: true });
  try {
    const [o, b, t] = ['ours', 'base', 'theirs'].map((n) => path.join(dir, n));
    writeFileSync(o!, ours);
    writeFileSync(b!, base);
    writeFileSync(t!, theirs);
    let out: string;
    try {
      out = execFileSync('git', ['merge-file', '-p', o!, b!, t!], {
        encoding: 'utf8',
      });
    } catch {
      return conflict('both sides changed the same lines differently (3-way conflict)');
    }
    // Exit 0 means git merged cleanly; marker-looking lines in the
    // result are content (docs/tests quoting a conflict), kept as-is.
    return resolved(out, '3-way merge');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Pure additions only: every base line survives, in order, at least as often. */
function isPureAddition(base: string, side: string): boolean {
  const baseLines = base.split('\n');
  const sideLines = side.split('\n');
  const counts = new Map<string, number>();
  for (const line of sideLines) counts.set(line, (counts.get(line) ?? 0) + 1);
  for (const line of baseLines) {
    const left = counts.get(line) ?? 0;
    if (left === 0) return false;
    counts.set(line, left - 1);
  }
  let at = 0;
  for (const line of sideLines) {
    if (at < baseLines.length && line === baseLines[at]) at++;
  }
  return at === baseLines.length;
}

/**
 * Append-only union at block level: each side's added lines are
 * insertions anchored between base lines; both sides' blocks are
 * kept intact (ours first at a shared anchor, an identical block
 * kept once). Line-level union would fuse two entries inserted
 * at the same spot into one corrupt entry.
 */
function appendUnion(base: string, ours: string, theirs: string): string {
  const split = (text: string) => (text === '' ? [] : text.replace(/\n$/, '').split('\n'));
  const baseLines = split(base);
  const insertions = (side: string): Map<number, string[]> => {
    const map = new Map<number, string[]>();
    let at = 0;
    for (const line of split(side)) {
      if (at < baseLines.length && line === baseLines[at]) {
        at++;
      } else {
        map.set(at, [...(map.get(at) ?? []), line]);
      }
    }
    return map;
  };
  const oursAt = insertions(ours);
  const theirsAt = insertions(theirs);
  const out: string[] = [];
  for (let anchor = 0; anchor <= baseLines.length; anchor++) {
    const oursBlock = oursAt.get(anchor) ?? [];
    const theirsBlock = theirsAt.get(anchor) ?? [];
    out.push(...oursBlock);
    if (JSON.stringify(theirsBlock) !== JSON.stringify(oursBlock)) out.push(...theirsBlock);
    if (anchor < baseLines.length) out.push(baseLines[anchor]!);
  }
  return `${out.join('\n')}\n`;
}

/**
 * Structured JSON 3-way merge: objects merge key by key (a key
 * deleted on one side and changed on the other conflicts);
 * scalars and arrays changed differently on both sides conflict.
 * Arrays are never unioned — order and duplicates are meaning.
 */
function mergeJsonValues(base: unknown, ours: unknown, theirs: unknown): JsonMerge {
  if (eq(ours, theirs)) return { ok: true, value: ours };
  if (eq(base, ours)) return { ok: true, value: theirs };
  if (eq(base, theirs)) return { ok: true, value: ours };
  const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  if (isObject(ours) && isObject(theirs)) {
    const b: Record<string, unknown> = isObject(base) ? base : {};
    const out: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(b), ...Object.keys(ours), ...Object.keys(theirs)]);
    for (const key of keys) {
      const merged = mergeJsonValues(
        key in b ? b[key] : MISSING,
        key in ours ? ours[key] : MISSING,
        key in theirs ? theirs[key] : MISSING,
      );
      if (!merged.ok) return merged;
      if (merged.value !== MISSING) out[key] = merged.value;
    }
    return { ok: true, value: out };
  }
  return { ok: false };
}

/**
 * Resolve one conflicted file from its three stages. Only the
 * named append-only files union (pure additions on both sides);
 * the PLAN table merges by item; the database checklist merges
 * by checkbox clauses with counts recomputed; JSON merges
 * structurally;
 * everything else is a plain 3-way merge. Anything that cannot
 * merge cleanly that way is a conflict for the integrator.
 */
export function resolveConflict(
  file: string,
  base: string,
  ours: string,
  theirs: string,
): ResolveResult {
  if (ours === theirs) return resolved(ours, 'identical sides');
  if (ours === base) return resolved(theirs, 'only theirs changed');
  if (theirs === base) return resolved(ours, 'only ours changed');
  if (isTodoPath(file)) return resolved(mergeTodoTables(ours, base, theirs), 'PLAN table merge');
  if (isDatabaseRequirementsPath(file)) {
    const merged = mergeDatabaseRequirements(base, ours, theirs);
    return merged.kind === 'resolved'
      ? resolved(merged.text, 'database checklist semantic merge')
      : conflict(merged.reason);
  }
  if (isAppendOnlyPath(file)) {
    if (base === '') {
      if (!file.endsWith('.md')) {
        return conflict(
          `${file} was created on both sides; code is never unioned, integrator merges the entries once`,
        );
      }
      return resolved(appendUnion(base, ours, theirs), 'append-only union');
    }
    if (!isPureAddition(base, ours) || !isPureAddition(base, theirs)) {
      return conflict(
        `${file} is append-only, but a side edited or deleted existing lines; union refused`,
      );
    }
    return resolved(appendUnion(base, ours, theirs), 'append-only union');
  }
  if (file.endsWith('.json')) {
    let parsed: [unknown, unknown, unknown];
    try {
      parsed = [base ? JSON.parse(base) : undefined, JSON.parse(ours), JSON.parse(theirs)];
    } catch {
      return conflict(`${file} does not parse as JSON on every side; integrator resolves it`);
    }
    const merged = mergeJsonValues(parsed[0], parsed[1], parsed[2]);
    if (!merged.ok) {
      return conflict(`${file}: both sides changed the same JSON value differently`);
    }
    return resolved(`${JSON.stringify(merged.value, null, 2)}\n`, 'JSON 3-way merge');
  }
  return mergeFile(ours, base, theirs);
}
