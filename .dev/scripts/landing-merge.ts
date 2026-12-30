/**
 * Shared landing mechanics for land-all.ts and merge-queue.ts
 * (.agents/AGENTS.md § Landing): one designated integrator merges
 * slice branches into `dev` locally, serially, 3-way, verifies the
 * batch once, then pushes `dev` directly. Pull requests serve
 * `dev`->`main` promotion, external contributions and risky
 * changes needing review; external PRs are never auto-merged, so
 * this module creates no PR and arms no auto-merge — flags asking
 * for PR landing are refused with the route that applies.
 *
 * Conflict resolution is a real 3-way merge. Union is reserved for
 * the named append-only files below and only when both sides are
 * pure additions against the merge base; every other conflict
 * (code, YAML, JSON scalars/arrays, Markdown, delete/modify,
 * binary) stays a conflict: that tip is held, the merge is
 * aborted, and the integrator resolves it once in the batch.
 * The PLAN table merges by item (todo-table.ts, keyed by item),
 * never a line union, and the database requirements checklist
 * merges semantically by checkbox title/clauses with counts
 * recomputed (database-requirements-merge.ts). A migration-number
 * collision (parallel slices claiming the same next number) is
 * renumbered mechanically inside the merge instead of holding
 * the tip for a manual renumber round (migration-renumber.ts).
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  isDatabaseRequirementsPath,
  mergeDatabaseRequirements,
} from './database-requirements-merge';
import { mergeFileText } from './merge-file';
import {
  isMigrationCollisionPath,
  MIGRATIONS_DIR,
  type MigrationRenumberPlan,
  mergeFinalSnapshot,
  mergeMigrationJournal,
  planMigrationRenumber,
  rechainSnapshot,
  rewriteTagReferences,
} from './migration-renumber';
import {
  isTodoPath,
  mergeTodoTables,
  parseTodoRows,
  todoItemKey,
  todoRowNumber,
} from './todo-table';

/** Repo the integrator lands in (temp repos in tests override). */
export function landingRoot(): string {
  return process.env.DOCKFLOW_LAND_ROOT ?? path.resolve(import.meta.dir, '../..');
}

/** Remote `dev` is pushed to directly. */
export function landingRemote(): string {
  return process.env.DOCKFLOW_LAND_REMOTE ?? 'origin';
}

/**
 * The named append-only files union may touch: the requests log
 * (one append-only file per day) and the what's-new entry parts
 * (entries only ever added). Everything else merges 3-way.
 */
export function isAppendOnlyPath(file: string): boolean {
  return (
    /^\.agents\/notes\/requests\/\d{4}-\d{2}-\d{2}\.md$/.test(file) ||
    /^packages\/client\/src\/lib\/help\/whats-new\/part-\d+\.ts$/.test(file)
  );
}

/**
 * Paths whose conflicts the landing rules resolve mechanically
 * (PLAN table merge, append-only union, database checklist
 * semantic merge, migration renumber). The land-queue forecast
 * passes a tip conflicting only here, and a tip held only here
 * requeues when dev advances (land-queue-state.ts) instead of
 * waiting for a new commit on its own branch.
 */
export function isRuleResolvedConflictPath(file: string): boolean {
  return (
    isTodoPath(file) ||
    isAppendOnlyPath(file) ||
    isDatabaseRequirementsPath(file) ||
    isMigrationCollisionPath(file)
  );
}

const PR_LANDING_FLAGS = [
  '--pr',
  '--create-pr',
  '--open-pr',
  '--auto-merge',
  '--batches',
  '--parallel',
  '--speculative',
  '--no-speculative',
  '--serial',
  '--force-serial',
  '--squash',
  '--rebase',
  '--merge-method',
  '--head',
];

/**
 * Refusal for arguments that ask this tooling to land through a
 * PR (or a parallel/speculative batch train): `dev` lands by
 * serial integrator direct-push; PRs are promotion, external and
 * risky-review only, and external PRs merge only with the
 * maintainer\'s approval. Returns null when the args are clean.
 */
export function prLandingRefusal(args: string[]): string | null {
  const baseArg = args.find((a) => a === '--base' || a.startsWith('--base='));
  const baseValue = baseArg?.startsWith('--base=')
    ? baseArg.slice('--base='.length)
    : baseArg
      ? args[args.indexOf(baseArg) + 1]
      : undefined;
  if (baseArg && baseValue !== 'dev') {
    return (
      `--base ${baseValue ?? ''} refused: this tooling lands into dev only, by direct push. ` +
      'main is promotion-only (PR dev -> main, maintainer merges); external and risky-review PRs ' +
      'are merged by the maintainer, never auto-merged here.'
    );
  }
  const flag = args.find((a) => PR_LANDING_FLAGS.some((f) => a === f || a.startsWith(`${f}=`)));
  if (flag) {
    return (
      `${flag} refused: dev lands by serial integrator direct-push, not PR landing. ` +
      'PRs serve dev->main promotion, external contributions and risky changes needing review; ' +
      "external PRs are never auto-merged and merge only with the maintainer's approval."
    );
  }
  return null;
}

// ---------- pure conflict resolution ----------

export type ResolveResult =
  { kind: 'resolved'; text: string; via: string } | { kind: 'conflict'; reason: string };

const conflict = (reason: string): ResolveResult => ({ kind: 'conflict', reason });
const resolved = (text: string, via: string): ResolveResult => ({ kind: 'resolved', text, via });

function mergeFile(ours: string, base: string, theirs: string): ResolveResult {
  const result = mergeFileText(ours, base, theirs);
  return result.kind === 'resolved'
    ? resolved(result.text, '3-way merge')
    : conflict('both sides changed the same lines differently (3-way conflict)');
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

const MISSING = Symbol('missing');
type JsonMerge = { ok: true; value: unknown } | { ok: false };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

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
 * structurally; everything else is a plain 3-way merge.
 * Anything that cannot merge cleanly that way is a conflict for
 * the integrator.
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

// ---------- git plumbing ----------

export interface GitResult {
  code: number;
  out: string;
}

export async function git(args: string[], cwd: string): Promise<GitResult> {
  const proc = Bun.spawn(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  return { code: await proc.exited, out };
}

const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/**
 * Integration lock: one serial integrator across coordinators.
 * Returns the release function, or null while another integration
 * holds it. A lock whose owner died is stolen.
 */
export function acquireIntegrationLock(): (() => void) | null {
  const lockDir =
    process.env.DOCKFLOW_LAND_LOCK ?? path.join(tmpdir(), 'dockflow-merge-queue.lock');
  mkdirSync(path.dirname(lockDir), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      mkdirSync(lockDir);
      writeFileSync(path.join(lockDir, 'pid'), String(process.pid));
      const release = () => rmSync(lockDir, { recursive: true, force: true });
      process.on('exit', release);
      return release;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      let ownerAlive = true;
      let pid: number | null = null;
      try {
        const parsed = Number(readFileSync(path.join(lockDir, 'pid'), 'utf8'));
        if (Number.isInteger(parsed) && parsed > 0) pid = parsed;
      } catch {
        pid = null;
      }
      if (pid !== null) {
        try {
          process.kill(pid, 0);
        } catch (err) {
          ownerAlive = (err as NodeJS.ErrnoException).code === 'EPERM';
        }
      } else {
        // No readable pid yet: a fresh lock is an owner between
        // mkdir and writing its pid, not a dead owner. Only an old
        // pid-less lock is abandoned and stealable, so two
        // integrators starting together cannot both take the lock.
        try {
          ownerAlive = Date.now() - statSync(lockDir).mtimeMs < 10_000;
        } catch {
          ownerAlive = false;
        }
      }
      if (ownerAlive) return null;
      rmSync(lockDir, { recursive: true, force: true });
    }
  }
  return null;
}

/** A clean textual PLAN merge can still fuse duplicate rows; canonicalise. */
async function canonicalisePlan(dir: string): Promise<void> {
  const file = '.agents/PLAN.md';
  const full = path.join(dir, file);
  if (!existsSync(full)) return;
  const text = readFileSync(full, 'utf8');
  const rows = parseTodoRows(text);
  const numbers = new Set(rows.map((r) => todoRowNumber(r.cells)));
  const items = new Set(rows.map((r) => todoItemKey(r.cells[0]!)));
  if (numbers.size === rows.length && items.size === rows.length) return;
  const canonical = mergeTodoTables(text);
  if (canonical === text) return;
  writeFileSync(full, canonical);
  await git(['add', file], dir);
  await git(['commit', '--no-edit', '-m', 'docs(plan): canonicalise PLAN rows after merge'], dir);
}

async function showFile(dir: string, ref: string, file: string): Promise<string | null> {
  const result = await git(['show', `${ref}:${file}`], dir);
  return result.code === 0 ? result.out : null;
}

const snapshotPath = (idx: number): string =>
  `${MIGRATIONS_DIR}/meta/${String(idx).padStart(4, '0')}_snapshot.json`;

async function migrationTagsAt(dir: string, ref: string): Promise<string[]> {
  const listed = await git(['ls-tree', '--name-only', ref, `${MIGRATIONS_DIR}/`], dir);
  if (listed.code !== 0) return [];
  return lines(listed.out)
    .filter((f) => f.endsWith('.sql'))
    .map((f) => path.basename(f, '.sql'));
}

/**
 * Renumber plan for merging `theirsRef` into `oursRef`, or null
 * when the incoming migrations already start after ours' last
 * (or shifting them is not provably safe). The land-queue
 * forecast uses the same plan: journal/snapshot conflicts a plan
 * covers are clean, not held.
 */
export async function migrationRenumberPlanFor(
  dir: string,
  oursRef: string,
  theirsRef: string,
): Promise<{ plan: MigrationRenumberPlan; base: string } | null> {
  const base = (await git(['merge-base', oursRef, theirsRef], dir)).out.trim();
  if (!base) return null;
  const added = lines(
    (
      await git(
        ['diff', '--name-only', '--diff-filter=A', `${base}..${theirsRef}`, '--', MIGRATIONS_DIR],
        dir,
      )
    ).out,
  )
    .filter((f) => f.endsWith('.sql') && path.dirname(f) === MIGRATIONS_DIR)
    .map((f) => path.basename(f, '.sql'));
  const plan = planMigrationRenumber(await migrationTagsAt(dir, oursRef), added);
  return plan ? { plan, base } : null;
}

/**
 * Apply a renumber plan inside an in-progress merge: shift the
 * incoming SQL/snapshot files to their new numbers (reverse
 * order, so a shift by one never overwrites the next file),
 * rebuild the journal, re-chain snapshot prevIds, 3-way merge
 * the final snapshot, restore dev's own snapshots at colliding
 * paths, and rewrite exact tag references. Returns the resolved
 * paths, or null when a piece is missing/incompatible and the
 * merge must abort and hold the tip.
 */
async function applyMigrationRenumber(
  dir: string,
  ref: string,
  base: string,
  plan: MigrationRenumberPlan,
): Promise<string[] | null> {
  const oursTags = await migrationTagsAt(dir, 'HEAD');
  const baseTags = await migrationTagsAt(dir, base);
  const idxOf = (tag: string) => Number(tag.slice(0, 4));
  const oursTipIdx = Math.max(...oursTags.map(idxOf));
  const oursTipSnapshot = await showFile(dir, 'HEAD', snapshotPath(oursTipIdx));
  const baseTipSnapshot =
    baseTags.length > 0
      ? await showFile(dir, base, snapshotPath(Math.max(...baseTags.map(idxOf))))
      : null;
  const oursJournal = await showFile(dir, 'HEAD', `${MIGRATIONS_DIR}/meta/_journal.json`);
  const theirsJournal = await showFile(dir, ref, `${MIGRATIONS_DIR}/meta/_journal.json`);
  if (!oursTipSnapshot || !baseTipSnapshot || !oursJournal || !theirsJournal) return null;
  const journal = mergeMigrationJournal(oursJournal, theirsJournal, plan);
  if (!journal) return null;
  let prevId: string;
  try {
    prevId = (JSON.parse(oursTipSnapshot) as { id: string }).id;
  } catch {
    return null;
  }
  // Forward pass: build every renumbered snapshot text first, so
  // a failure leaves the merge untouched for the abort.
  const snapshotWrites = new Map<string, string>();
  for (const [i, step] of plan.mapping.entries()) {
    const theirsSnapshot = await showFile(dir, ref, snapshotPath(step.fromIdx));
    if (!theirsSnapshot) continue;
    const isFinal = i === plan.mapping.length - 1;
    const text = isFinal
      ? mergeFinalSnapshot(baseTipSnapshot, oursTipSnapshot, theirsSnapshot, prevId)
      : rechainSnapshot(theirsSnapshot, prevId);
    if (!text) return null;
    snapshotWrites.set(snapshotPath(step.toIdx), text);
    try {
      prevId = (JSON.parse(theirsSnapshot) as { id: string }).id;
    } catch {
      return null;
    }
  }
  for (const step of plan.mapping) {
    if (!existsSync(path.join(dir, MIGRATIONS_DIR, `${step.fromTag}.sql`))) return null;
  }
  for (const step of [...plan.mapping].reverse()) {
    const from = path.join(dir, MIGRATIONS_DIR, `${step.fromTag}.sql`);
    const to = path.join(dir, MIGRATIONS_DIR, `${step.toTag}.sql`);
    renameSync(from, to);
    const staleSnapshot = path.join(dir, snapshotPath(step.fromIdx));
    if (existsSync(staleSnapshot)) rmSync(staleSnapshot);
  }
  for (const [file, text] of snapshotWrites) writeFileSync(path.join(dir, file), text);
  // Dev's own snapshots at paths the incoming block also claimed.
  for (const step of plan.mapping) {
    if (step.fromIdx > oursTipIdx) continue;
    const oursSnapshot = await showFile(dir, 'HEAD', snapshotPath(step.fromIdx));
    if (oursSnapshot) writeFileSync(path.join(dir, snapshotPath(step.fromIdx)), oursSnapshot);
  }
  writeFileSync(path.join(dir, MIGRATIONS_DIR, 'meta/_journal.json'), journal);
  await git(['add', '-A', MIGRATIONS_DIR], dir);
  const resolved = plan.mapping.flatMap((s) => [
    `${MIGRATIONS_DIR}/${s.toTag}.sql`,
    snapshotPath(s.toIdx),
  ]);
  resolved.push(`${MIGRATIONS_DIR}/meta/_journal.json`);
  for (const step of plan.mapping) {
    const referencing = lines(
      (await git(['grep', '-I', '-l', '-F', '--', step.fromTag], dir)).out,
    ).filter((f) => !isMigrationCollisionPath(f));
    for (const file of referencing) {
      const full = path.join(dir, file);
      if (!existsSync(full)) continue;
      writeFileSync(full, rewriteTagReferences(readFileSync(full, 'utf8'), plan));
      await git(['add', file], dir);
      resolved.push(file);
    }
  }
  return resolved;
}

export interface MergeOutcome {
  ok: boolean;
  /** Files auto-resolved by the rules above. */
  resolvedFiles: string[];
  /** Files left in conflict (merge aborted, tree untouched). */
  conflictFiles: string[];
}

/**
 * Merge one ref into the current branch of `dir`, 3-way. Clean
 * merges and rule-resolved conflicts commit; any other conflict
 * aborts the merge so the tree is exactly as before.
 */
export async function mergeRef(dir: string, ref: string): Promise<MergeOutcome> {
  const renumber = await migrationRenumberPlanFor(dir, 'HEAD', ref);
  const merge = await git(
    renumber ? ['merge', '--no-commit', '--no-ff', ref] : ['merge', '--no-edit', ref],
    dir,
  );
  if (merge.code === 0 && !renumber) {
    await canonicalisePlan(dir);
    return { ok: true, resolvedFiles: [], conflictFiles: [] };
  }
  const conflicted = lines((await git(['diff', '--name-only', '--diff-filter=U'], dir)).out);
  const mergeInProgress =
    (await git(['rev-parse', '--verify', '--quiet', 'MERGE_HEAD'], dir)).code === 0;
  if (!mergeInProgress) {
    await git(['merge', '--abort'], dir);
    return { ok: false, resolvedFiles: [], conflictFiles: [merge.out.trim().slice(-300)] };
  }
  const stage = (n: number, file: string): string | null => {
    try {
      const buf = execFileSync('git', ['show', `:${n}:${file}`], { cwd: dir });
      if (buf.includes(0)) return null;
      return new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      return null;
    }
  };
  const writes: { file: string; text: string }[] = [];
  const unresolved: string[] = [];
  for (const file of conflicted) {
    // Journal/snapshot conflicts from a migration-number collision
    // are resolved by the renumber below, not by text merging.
    if (renumber && isMigrationCollisionPath(file)) continue;
    const [base, ours, theirs] = [stage(1, file), stage(2, file), stage(3, file)];
    if (ours === null || theirs === null) {
      // Delete/modify (or binary): a real decision, never auto-kept.
      unresolved.push(file);
      continue;
    }
    const result = resolveConflict(file, base ?? '', ours, theirs);
    if (result.kind === 'conflict') unresolved.push(file);
    else writes.push({ file, text: result.text });
  }
  if (unresolved.length > 0) {
    await git(['merge', '--abort'], dir);
    return { ok: false, resolvedFiles: [], conflictFiles: unresolved };
  }
  for (const { file, text } of writes) {
    writeFileSync(path.join(dir, file), text);
    await git(['add', file], dir);
  }
  const resolvedFiles = writes.map((w) => w.file);
  if (renumber) {
    const applied = await applyMigrationRenumber(dir, ref, renumber.base, renumber.plan);
    if (!applied) {
      await git(['merge', '--abort'], dir);
      return {
        ok: false,
        resolvedFiles: [],
        conflictFiles: [
          `migration renumber ${renumber.plan.mapping.map((s) => `${s.fromTag} -> ${s.toTag}`).join(', ')} could not be applied safely; integrator renumbers once in the batch`,
        ],
      };
    }
    resolvedFiles.push(...applied);
  }
  const commit = await git(['commit', '--no-edit'], dir);
  if (commit.code !== 0) {
    await git(['merge', '--abort'], dir);
    return { ok: false, resolvedFiles: [], conflictFiles: [commit.out.trim().slice(-300)] };
  }
  await canonicalisePlan(dir);
  return { ok: true, resolvedFiles, conflictFiles: [] };
}

/** Batch verification: no conflict markers, JSON parses, Biome parses changed files. */
export async function verifyTree(dir: string, fromRef: string): Promise<string | null> {
  const changed = lines((await git(['diff', '--name-only', `${fromRef}..HEAD`], dir)).out);
  for (const file of changed) {
    const full = path.join(dir, file);
    if (!existsSync(full)) continue;
    const text = readFileSync(full, 'utf8');
    if (/^(<{7}|={7}|>{7}) /m.test(text)) return `conflict markers left in ${file}`;
    if (file.endsWith('.json')) {
      try {
        JSON.parse(text);
      } catch {
        return `invalid JSON in ${file}`;
      }
    }
  }
  const checkable = changed.filter(
    (f) => /\.(ts|tsx|js|json|css)$/.test(f) && existsSync(path.join(dir, f)),
  );
  const biome = path.join(dir, 'node_modules', '.bin', 'biome');
  if (checkable.length > 0 && existsSync(biome)) {
    const proc = Bun.spawn(
      [biome, 'check', '--no-errors-on-unmatched', ...checkable.slice(0, 200)],
      {
        cwd: dir,
        stdout: 'pipe',
        stderr: 'pipe',
      },
    );
    const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
    if ((await proc.exited) !== 0 && /parse|syntax/i.test(out)) {
      return `biome parse failure:\n${out.slice(0, 2000)}`;
    }
  }
  return null;
}

/**
 * Batch verification gate shared by the manual integrators: run
 * the checkout's own preflight (changed-files format/lint/marker
 * checks) against the remote dev base, exactly as the land-queue
 * daemon does, so `bun run land` and merge-queue verify the batch
 * once before the direct push instead of pushing unverified.
 * Checkouts without a preflight script (temp repos) pass.
 */
export function batchPreflightGate(remote: string): (dir: string) => Promise<string | null> {
  return async (dir) => {
    const pkgPath = path.join(dir, 'package.json');
    if (!existsSync(pkgPath)) return null;
    let scripts: Record<string, string> | undefined;
    try {
      scripts = (JSON.parse(readFileSync(pkgPath, 'utf8')) as { scripts?: typeof scripts }).scripts;
    } catch {
      return 'package.json does not parse; batch held unpushed';
    }
    if (!scripts?.preflight) return null;
    const proc = Bun.spawn(['bun', 'run', 'preflight', '--', '--base', `${remote}/dev`], {
      cwd: dir,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
    return (await proc.exited) === 0 ? null : `batch preflight failed:\n${out.slice(-3000)}`;
  };
}

/**
 * Delete a merged branch on the remote only when the remote tip is
 * still the exact commit that landed. A remote branch that gained
 * commits after landing is kept and reported, never force-deleted
 * out from under its owner.
 */
export async function deleteRemoteBranchIfUnchanged(
  root: string,
  remote: string,
  branch: string,
  expectedSha: string,
): Promise<'deleted' | 'kept' | 'absent'> {
  const ls = await git(['ls-remote', remote, `refs/heads/${branch}`], root);
  if (ls.code !== 0) return 'kept';
  const tip = ls.out.trim().split(/\s+/)[0];
  if (!tip) return 'absent';
  if (tip !== expectedSha) return 'kept';
  const del = await git(['push', remote, `:refs/heads/${branch}`], root);
  return del.code === 0 ? 'deleted' : 'kept';
}

// ---------- serial integrator landing ----------

export interface LandResult {
  landed: string[];
  held: { branch: string; conflictFiles: string[] }[];
  /** dev was pushed to the remote (false: local-only repo). */
  pushed: boolean;
  error: string | null;
}

export interface LandOptions {
  root: string;
  remote: string;
  branches: string[];
  skipVerify: boolean;
  log: (message: string) => void;
  /** Local integration branch checked out in root (default dev). The
   * land-queue daemon uses integrator/dev in its own worktree so a
   * dirty main dev checkout never blocks landing; it still pushes
   * that branch to remote dev, never to a branch of its own name. */
  targetBranch?: string;
  /** Extra gates on the merged tree, before the push; return a failure or null. */
  beforePush?: ((dir: string) => Promise<string | null>) | undefined;
}

/**
 * Land branches into `dev` the integrator way: clean dev checkout,
 * fetch, sync with the remote, merge each branch serially 3-way
 * (conflicting tips held, merge aborted), verify the batch once,
 * push `dev` directly. A rejected push (dev moved) re-fetches,
 * merges the new dev 3-way, re-verifies and retries. Local dev
 * ahead of the remote from an earlier interrupted batch is
 * verified and pushed first, so recovery is the same command.
 */
export async function landBranches(opts: LandOptions): Promise<LandResult> {
  const { root, remote, log } = opts;
  const target = opts.targetBranch ?? 'dev';
  const result: LandResult = { landed: [], held: [], pushed: false, error: null };
  const fail = (error: string): LandResult => ({ ...result, error });

  const current = (await git(['branch', '--show-current'], root)).out.trim();
  if (current !== target) {
    return fail(`run from the ${target} checkout (currently on ${current || 'detached HEAD'})`);
  }
  const dirty = (await git(['status', '--porcelain'], root)).out.trim();
  if (dirty) {
    return fail(`${target} checkout is dirty; slices land atomically from a clean tree:\n${dirty}`);
  }
  const hasRemote = (await git(['remote', 'get-url', remote], root)).code === 0;
  const remoteDev = `${remote}/dev`;
  if (hasRemote) {
    const fetched = await git(['fetch', remote, 'dev'], root);
    if (fetched.code !== 0) return fail(`fetch ${remote} dev failed: ${fetched.out.slice(-300)}`);
  }
  const hasRemoteDev =
    hasRemote && (await git(['rev-parse', '--verify', '--quiet', remoteDev], root)).code === 0;
  const batchBase = hasRemoteDev ? remoteDev : (await git(['rev-parse', target], root)).out.trim();

  const pushDev = async (): Promise<string | null> => {
    if (!hasRemote) {
      log('no remote configured: dev landed locally only, nothing pushed');
      return null;
    }
    for (let attempt = 1; attempt <= 3; attempt++) {
      const push = await git(['push', remote, `${target}:dev`], root);
      if (push.code === 0) {
        result.pushed = true;
        return null;
      }
      log(`push dev rejected (attempt ${attempt}); fetching and merging ${remoteDev} 3-way`);
      const fetched = await git(['fetch', remote, 'dev'], root);
      if (fetched.code !== 0) return `fetch after rejected push failed: ${fetched.out.slice(-300)}`;
      const merged = await mergeRef(root, remoteDev);
      if (!merged.ok) {
        return `${remoteDev} conflicts with the batch in ${merged.conflictFiles.join(', ')}; integrator resolves in dev, then re-runs`;
      }
      if (!opts.skipVerify) {
        const problem = await verifyTree(root, remoteDev);
        if (problem) return `verify after merging ${remoteDev}: ${problem}`;
      }
      if (opts.beforePush) {
        const gateFailure = await opts.beforePush(root);
        if (gateFailure) return `gate after merging ${remoteDev}: ${gateFailure}`;
      }
    }
    return 'push dev kept being rejected (dev kept moving); re-run to retry';
  };

  if (hasRemoteDev) {
    const localIsAncestor =
      (await git(['merge-base', '--is-ancestor', target, remoteDev], root)).code === 0;
    const remoteIsAncestor =
      (await git(['merge-base', '--is-ancestor', remoteDev, target], root)).code === 0;
    if (localIsAncestor && !remoteIsAncestor) {
      const ff = await git(['merge', '--ff-only', remoteDev], root);
      if (ff.code !== 0)
        return fail(`fast-forward dev to ${remoteDev} failed: ${ff.out.slice(-300)}`);
      log(`${target} fast-forwarded to ${remoteDev}`);
    } else if (!localIsAncestor && !remoteIsAncestor) {
      const merged = await mergeRef(root, remoteDev);
      if (!merged.ok) {
        return fail(
          `local ${target} diverged from ${remoteDev} and conflicts in ${merged.conflictFiles.join(', ')}; integrator resolves in ${target}, then re-runs`,
        );
      }
      log(`local ${target} merged ${remoteDev} 3-way (diverged integrator batch)`);
    } else if (remoteIsAncestor && !localIsAncestor) {
      log(`local ${target} is ahead of the remote (earlier batch); verifying and pushing it first`);
      if (!opts.skipVerify) {
        const problem = await verifyTree(root, remoteDev);
        if (problem)
          return fail(`verify of ahead ${target}: ${problem}; fix in ${target}, then re-run`);
      }
      if (opts.beforePush) {
        const gateFailure = await opts.beforePush(root);
        if (gateFailure)
          return fail(
            `gate failed on ahead ${target}: ${gateFailure}; batch stays local and unpushed, fix or revert deliberately, then re-run`,
          );
      }
      const pushError = await pushDev();
      if (pushError) return fail(pushError);
    }
  }

  for (const branch of opts.branches) {
    const ahead = (await git(['rev-list', '--count', `${target}..${branch}`], root)).out.trim();
    if (ahead === '0') {
      log(`${branch}: already integrated into ${target}`);
      result.landed.push(branch);
      continue;
    }
    const merged = await mergeRef(root, branch);
    if (merged.ok) {
      log(
        `${branch}: merged into ${target} serially 3-way` +
          (merged.resolvedFiles.length
            ? ` (rule-resolved: ${merged.resolvedFiles.join(', ')})`
            : ''),
      );
      result.landed.push(branch);
    } else {
      log(
        `${branch}: HELD, conflicts in ${merged.conflictFiles.join(', ')} — merge aborted, ` +
          `${target} untouched; integrator resolves once in the batch`,
      );
      result.held.push({ branch, conflictFiles: merged.conflictFiles });
    }
  }

  if (result.landed.length > 0 || result.held.length > 0) {
    if (!opts.skipVerify) {
      const problem = await verifyTree(root, batchBase);
      if (problem) {
        return fail(
          `batch verify failed: ${problem}; merged batch stays local and unpushed, fix in ${target} and re-run`,
        );
      }
    }
    if (opts.beforePush) {
      const gateFailure = await opts.beforePush(root);
      if (gateFailure) {
        return fail(
          `gate failed on the merged tree: ${gateFailure}; batch stays local and unpushed, fix or revert deliberately, then re-run`,
        );
      }
    }
    const pushError = await pushDev();
    if (pushError) return fail(pushError);
    if (result.pushed) log(`dev pushed directly to ${remote} (CI proves the dev push)`);
  }
  return result;
}
